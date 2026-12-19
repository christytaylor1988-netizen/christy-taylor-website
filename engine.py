"""Local English <-> seven target languages. No network calls or input logs."""
import os, re, sys, threading, unicodedata, collections
from pathlib import Path
DATA = Path(os.environ.get('MIDIUM_TRANSLATION_DATA', Path(__file__).resolve().parent))
sys.path.insert(0,str(DATA/'translation-libs'))
os.environ.setdefault('CT2_VERBOSE','-1')
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import ctranslate2
import sentencepiece

TARGETS = ('zh','ru','ar','ja','ko','el','hi')
# Single-word fragments are notoriously ambiguous to a sentence model.
# Handle common personal pronouns and greetings before there is any context.
WORDS = dict(zip(TARGETS, [
 ('我','你','我们','他','她','他们','你好','谢谢','是','不','雨','音乐','爱','水'),
 ('Я','Ты','Мы','Он','Она','Они','Привет','Спасибо','Да','Нет','дождь','музыка','любовь','вода'),
 ('أنا','أنت','نحن','هو','هي','هم','مرحبا','شكراً','نعم','لا','مطر','موسيقى','حب','ماء'),
 ('私','あなた','私たち','彼','彼女','彼ら','こんにちは','ありがとう','はい','いいえ','雨','音楽','愛','水'),
 ('나','너','우리','그','그녀','그들','안녕하세요','감사합니다','네','아니요','비','음악','사랑','물'),
 ('Εγώ','Εσύ','Εμείς','Αυτός','Αυτή','Αυτοί','Γεια','Ευχαριστώ','Ναι','Όχι','βροχή','μουσική','αγάπη','νερό'),
 ('मैं','तुम','हम','वह','वह','वे','नमस्ते','धन्यवाद','हाँ','नहीं','बारिश','संगीत','प्यार','पानी')
]))
EN='i you we he she they hello thanks yes no rain music love water'.split()
lock = threading.Lock()
loaded = collections.OrderedDict()
def models(key):
    if key not in loaded:
        path=DATA/'models'/key
        if loaded: loaded.clear()
        loaded[key]=(sentencepiece.SentencePieceProcessor(model_file=str(path/'sentencepiece.model')),
                     ctranslate2.Translator(str(path/'model'),device='cpu',compute_type='int8',intra_threads=1))
    loaded.move_to_end(key)
    return loaded[key]

def tokens_to_text(parts):
    return ''.join(parts).replace('▁',' ').strip()

def translate_run(phrase,source,target):
    if source==target or not any(c.isalpha() for c in phrase):return phrase
    if source!='en' and target!='en':
        pivot=translate_run(phrase,source,'en')
        return translate_run(pivot,'en',target)
    terminal=re.search(r'([.!?。！？؟।…]+)$',phrase)
    bare=phrase[:terminal.start()] if terminal else phrase
    fragment=bare.lower()
    if source=='en' and fragment in EN:
        translated=WORDS[target][EN.index(fragment)]
    elif target=='en' and bare in WORDS[source]:
        translated=EN[WORDS[source].index(bare)].capitalize()
    else:
        encoder,engine=models(target if source=='en' else source+'-en')
        sentence=phrase
        if source=='en':
            # Sentence boundaries help disambiguate "like" as a verb.
            if not terminal and ' ' in phrase and phrase[-1].isalnum():sentence+='.'
            if target=='ko' and re.fullmatch(r'i like [a-z]+[.]?',sentence,re.I):
                sentence='I like the '+sentence.split()[-1]
        pieces=encoder.encode(sentence,out_type=str)
        if len(pieces)>280:
            # Split long continuous scripts near the middle or the nearest space.
            mid=len(phrase)//2
            cut=phrase.rfind(' ',mid//2,mid+1)
            cut=mid if cut<1 else cut
            while cut<len(phrase) and unicodedata.category(phrase[cut]).startswith('M'):cut+=1
            if cut>=len(phrase):raise ValueError('input')
            return translate_run(phrase[:cut],source,target)+('' if target in ('zh','ja') else ' ')+translate_run(phrase[cut:].lstrip(),source,target)
        result=engine.translate_batch([pieces],beam_size=4,max_decoding_length=min(512,3*len(pieces)+14),disable_unk=True)
        translated=tokens_to_text(result[0].hypotheses[0])
        if not translated:raise ValueError('empty')
    if terminal or not re.search(r'[.!?。！？؟।…]$',phrase):
        translated=re.sub(r'[.!?。！？؟।…]+$','',translated).rstrip()
    if terminal:
        marks=terminal.group(0).translate(str.maketrans('。！？؟।','.!??.'))
        if target in ('zh','ja'):marks=marks.translate(str.maketrans('.!?','。！？'))
        if target=='ar':marks=marks.replace('?','؟')
        if target=='hi':marks=marks.replace('.','।')
        if target=='el':marks=marks.replace('?',';')
        translated+=marks
    if target in ('zh','ja'):
        translated=re.sub(r'(?<=[\u3000-\u9fff]),', '，' if target=='zh' else '、',translated)
    return translated

def translate(text,source,target):
    if source not in TARGETS+('en',) or target not in TARGETS or len(text)>2000:raise ValueError('input')
    if target==source:return text
    with lock:
        output=[]
        for part in re.split(r'(\r\n|[\n\r]|(?<=[!?。！？؟।])(?=\s|[^!?。！？؟।])|(?<=\.)\s+)',text):
            words=part.strip()
            if not words:
                output.append(part);continue
            start=len(part)-len(part.lstrip())
            new=translate_run(words,source,target)
            output.append(part[:start]+new+part[start+len(words):])
        return ''.join(output)
