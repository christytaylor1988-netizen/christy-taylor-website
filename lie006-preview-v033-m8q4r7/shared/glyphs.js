export const FONTS = {
  helvetica: {name:'Helvetica', local:'Helvetica', fallback:'Arimo', file:'Arimo.ttf'},
  times: {name:'Times New Roman', local:'Times New Roman', fallback:'Tinos', file:'Tinos.ttf'},
  notoSC: {name:'Noto Sans SC',local:'Noto Sans SC',fallback:'Noto Sans SC',file:'NotoSansSC-Regular.woff2',lazy:true},
  comic: {name:'Comic Sans', local:'Comic Sans MS', fallback:'Comic Neue', file:'ComicNeue.ttf'}
};
// Canvas, the editor and the printed title must always have a usable face,
// even when Safari refuses to register local fonts or a download stalls.
const systemFaces={
  helvetica: '"Helvetica", Arial, sans-serif',
  times: '"Times New Roman", Times, serif',
  notoSC: '"Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif',
  comic: '"Comic Sans MS", "Chalkboard SE", "Marker Felt", cursive'
};

async function resolveFace(id, font, forceFallback) {
  const family='MIDIum-'+id;
  const sources=[
    [font.local, 'local("'+font.local+'")', 400],
    [font.fallback, 'url("'+new URL('../fonts/'+font.file,import.meta.url)+'")', font.lazy?12000:1400]
  ];
  for(const [name,source,limit] of sources.slice(forceFallback?1:0)){
    let timeout;
    try {
      const face=await Promise.race([
        new FontFace(family,source).load(),
        new Promise(resolve=>{timeout=setTimeout(()=>resolve(null),limit);})
      ]);
      // Never swap the letter shapes under a phrase already on the roll.
      if(font.used)return;
      if(!face)continue;
      document.fonts.add(face);
      Object.assign(font,{family,css:'"'+family+'", '+systemFaces[id],actual:name,substitute:name!==font.local});
      return;
    } catch {
      // Fall through to the bundled copy, then to the native CSS stack.
    } finally {clearTimeout(timeout);}
  }
}

export async function loadFonts(forceFallback=false,selected=null) {
  const pending={};
  for(const [id,font] of Object.entries(FONTS)){
    Object.assign(font,{family:font.local,css:systemFaces[id],actual:font.name+' (system fallback)',substitute:true,used:false});
    if(!font.lazy||selected===id)pending[id]=resolveFace(id,font,forceFallback);
  }
  // An unused, slow typeface must not hold up the first frame or Play.
  await (pending[selected] || Promise.all(Object.values(pending)));
}
// Keep the large Chinese face out of the startup path. Selecting it loads
// one same-origin file. A slow or missing face never blocks other choices.
export function prepareTypeface(id){
 const face=FONTS[id];
 if(!face?.lazy||face.used||face.family==='MIDIum-'+id||face.attempted)return null;
 return face.loading??=resolveFace(id,face,false).finally(()=>{face.attempted=true;});
}

const kana=/[\p{sc=Hiragana}\p{sc=Katakana}]/u;
const hangul=/\p{sc=Hangul}/u;
const han=/\p{sc=Han}/u;
const arabic=/\p{sc=Arabic}/u;
const indic=/\p{sc=Devanagari}/u;

export function phraseLanguage(text){
 if(kana.test(text))return 'ja';
 if(hangul.test(text))return 'ko';
 if(han.test(text))return 'zh-Hans';
 if(arabic.test(text))return 'ar';
 if(indic.test(text))return 'hi';
 if(/\p{sc=Greek}/u.test(text))return 'el';
 if(/\p{sc=Cyrillic}/u.test(text))return 'ru';
 return 'en';
}

// Canvas direction sets the paragraph's base level. The browser shapes
// complete runs and reorders numbers, punctuation and embedded Latin.
export function paragraphDirection(text){
 const first=text.match(/[\p{Letter}\u200e\u200f\u061c]/u)?.[0]||'';
 return arabic.test(first)||first==='\u200f'||first==='\u061c'?'rtl':'ltr';
}

export function phraseFont(id,text){
 const primary=FONTS[id].css||systemFaces[id];
 const extra=[];
 if(arabic.test(text))extra.push('Geeza Pro','Noto Sans Arabic');
 if(indic.test(text))extra.push('Kohinoor Devanagari','Devanagari Sangam MN','Noto Sans Devanagari');
 if(kana.test(text))extra.push('Hiragino Sans','Yu Gothic','Noto Sans JP');
 if(hangul.test(text))extra.push('Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR');
 if(han.test(text))extra.push('PingFang SC','Noto Sans SC','Microsoft YaHei');
 if(/[\p{sc=Cyrillic}\p{sc=Greek}]/u.test(text))extra.push('Arial');
 if(!extra.length)return primary;
 // Place script fallbacks after the chosen face and before generic CSS
 // families, which may otherwise resolve Han using the browser locale.
 const comma=primary.indexOf(',');
 return primary.slice(0,comma)+', '+extra.map(f=>'"'+f+'"').join(', ')+primary.slice(comma);
}

const scripts=/[\p{sc=Latin}\p{sc=Cyrillic}\p{sc=Greek}\p{sc=Arabic}\p{sc=Devanagari}\p{sc=Han}\p{sc=Hangul}\p{sc=Hiragana}\p{sc=Katakana}\p{M}\p{P}\p{Zs}\p{Nd}\u200c-\u200f\u061c\u202a-\u202e\u2066-\u2069\u3000-\u303f\u30fc\uff01-\uff60\uff61-\uff9f]/u;
const symbols=new Set(Array.from('£$€±×÷=≠≤≥∞√π∆∑°©®™←→↑↓•…–—‘’“”'));
export function unsupported(text) {
  return [...new Set(Array.from(text).filter(c=>{
    const n=c.codePointAt(0);return !((n>=32&&n<=126)||(n>=160&&n<=255)||c==='\n'||c==='\r'||c==='\t'||symbols.has(c)||scripts.test(c));
  }))];
}
export function rasterize(text,fontId,size,mode='filled',style={},connectedOutline=false,sections) {
  if(Array.from(text).length>2000)throw Error('Please use 2,000 characters or fewer. Your original text has been kept.');
  const bad=unsupported(text);if(bad.length)throw Error('Unsupported characters: '+bad.map(c=>`${c} (U+${c.codePointAt(0).toString(16).toUpperCase()})`).join(', ')+'. Please edit these before playing or exporting.');
  const font=FONTS[fontId];if(!font?.actual)throw Error('Typeface is not ready.');
  font.used=true;
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d',{willReadFrequently:true});
  const stack=phraseFont(fontId,text),lang=phraseLanguage(text);
  canvas.lang=lang;
  const setFont=(direction='ltr')=>{c.direction=direction;c.textAlign='left';c.font=`${style.italic?'italic':'normal'} ${style.bold?700:400} ${size}px ${stack}`;c.textBaseline='alphabetic';c.fillStyle='#000';};setFont();
  const reference=c.measureText('ÁÉHgyp£$€()[]');
  // Measure the same fully shaped lines that will be painted. Retain
  // the old baseline for Latin, allowing taller marks or tails extra room.
  let above=reference.actualBoundingBoxAscent,below=reference.actualBoundingBoxDescent;
  // Shape each language separately to preserve the visual order of
  // right-to-left sections. Use advance widths, never the bitmap padding,
  // for the one U+0020 between language versions.
  const wordSpace=c.measureText(' ').width;
  const groups=sections?.length>1&&text.trim()?sections:[{text}];
  const lines=groups.flatMap(({text},group)=>text.replace(/\r\n?/g,'\n').split('\n').map((original,lineNumber)=>{
    const line=original.replace(/\t/g,'    '),direction=paragraphDirection(line);
    setFont(direction);
    const metrics=c.measureText(line);
    if(line){
      above=Math.max(above,metrics.actualBoundingBoxAscent);
      below=Math.max(below,metrics.actualBoundingBoxDescent);
    }
    return {original,line,direction,metrics,join:group>0&&lineNumber===0};
  }));
  const ascent=Math.ceil(above)+2,descent=Math.ceil(below)+2;
  const height=ascent+Math.max(descent,style.underline?Math.ceil(size*.16)+3:0);
  if(height>128)throw Error('These marks need more than 128 pitch rows. Reduce Font size.');
  let offset=0,pen=0;const runs=[],lineMarkers=[];
  for(const {original,line,metrics,direction,join} of lines){
    const left=Math.ceil(Math.max(0,metrics.actualBoundingBoxLeft))+1;
    if(join)offset=Math.round(pen+wordSpace)-left;
    const origin=offset+left;
    pen=(join?pen+wordSpace:origin)+metrics.width;
    const width=Math.max(3,Math.ceil(Math.max(metrics.width,left+metrics.actualBoundingBoxRight))+3);
    if(offset+width>24000)throw Error('This text is too wide at this font size. Reduce the text or font size (24,000-column limit).');
    canvas.width=width;canvas.height=height;setFont(direction);c.fillText(line,left,ascent);
    if(style.underline&&line.length)c.fillRect(left,ascent+Math.max(2,Math.round(size*.09)),Math.ceil(metrics.width),Math.max(1,Math.round(size/18)));
    const pixels=c.getImageData(0,0,width,height).data,mask=new Uint8Array(width*height);
    for(let i=0;i<mask.length;i++)mask[i]=pixels[i*4+3]>=100?1:0;
    const ink=(x,y)=>x>=0&&x<width&&y>=0&&y<height&&mask[y*width+x];
    for(let y=0;y<height;y++){
      let start=-1;
      for(let x=0;x<=width;x++){
        const filled=ink(x,y),on=filled&&(mode==='filled'||!ink(x-1,y)||!ink(x+1,y)||!ink(x,y-1)||!ink(x,y+1)||
          // At a stair step, include the inside corner so successive rows share a column.
          (connectedOutline&&(!ink(x-1,y-1)||!ink(x+1,y-1)||!ink(x-1,y+1)||!ink(x+1,y+1))));
        if(on&&start<0)start=x;
        if(!on&&start>=0){runs.push({x:offset+start,y,width:x-start});start=-1;}
      }
    }
    lineMarkers.push({x:offset,width,text:original,direction,origin,advance:metrics.width});offset+=width+Math.max(6,Math.round(size*.4));
    if(runs.length>60000)throw Error('This composition exceeds 60,000 notes. Please shorten it or reduce the font size.');
  }
  return {runs,height,width:Math.max(1,offset-Math.max(6,Math.round(size*.4))),lines:lineMarkers,wordSpace,fontStack:stack,lang,font:font.actual,substitute:font.substitute,text,style:{bold:!!style.bold,italic:!!style.italic,underline:!!style.underline}};
}
