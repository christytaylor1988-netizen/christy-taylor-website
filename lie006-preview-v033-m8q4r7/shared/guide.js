import {CURATED_INSTRUMENTS} from './instrument-selector-v03.js';

const instrumentNames={piano:'经典钢琴',grand:'三角钢琴',rhodes:'罗兹电钢琴',tonewheel:'音轮风琴',tape:'磁带弦乐',analogue:'温暖模拟合成器',glass:'玻璃音色模拟合成器'};
const instruments=zh=>CURATED_INSTRUMENTS.map(({key,name})=>zh?name+'（'+instrumentNames[key]+'）':name).join(zh?'、':', ');

// Authored copy only. The instrument list comes from the same menu as the transport.
const pages=[
 ['Make something play',
  '<p>Type a word or sentence and press <b>Play</b>. MIDIum turns the shape of the letters into notes. Higher marks on the piano roll make higher notes. Turn on <b>Loop</b> to hear the sequence repeat.</p>'+
  '<p>To change instruments, open the menu beside the playback buttons. It shows the current instrument, such as <b>Classic Piano</b>. Choose a sound from the list or use the arrows on either side of the menu to step through the instruments. Try a <b>Sound Preset</b> to load a ready-made set of sound settings.</p>'+
  '<p class="guideNote"><b>Instruments</b><br>'+instruments(false)+'.</p>',
  '让文字响起来',
  '<p>输入一个词或一句话，然后按 <b>Play（播放）</b>。MIDIum 会把字形变成音符。钢琴卷帘上位置越高，音也越高。开启 <b>Loop（循环）</b> 就能重复播放。</p>'+
  '<p>想换乐器，打开播放按钮旁边的菜单。菜单上显示的是当前乐器，比如 <b>Classic Piano（经典钢琴）</b>。你可以从列表里选，也可以用菜单两侧的箭头逐个试听。想试试搭配好的声音，可以选一个 <b>Sound Preset（声音预设）</b>。</p>'+
  '<p class="guideNote"><b>可选乐器</b><br>'+instruments(true)+'。</p>'],
 ['Change the letters and timing',
  '<p>Open <b>Aa</b> and try a different font. MIDIum reads the shapes from left to right. Marks that line up vertically can sound together, and wider strokes can keep a note sounding for longer.</p>'+
  '<ul><li><b>Filled</b> turns the inside of the letter into notes, so more pitches can sound together. <b>Outline</b> plays the edges, leaving gaps inside the shape. Try looping a word and switching between them.</li>'+
  '<li><b>Bold</b> thickens the strokes and can make more notes overlap. <b>Italic</b> leans the letters, shifting when different notes come in. <b>Underline</b> adds a low line of notes below the text.</li>'+
  '<li><b>Font size</b> changes how much of the piano roll the letters take up. <b>Transpose</b> shifts the notes made from the letters higher or lower.</li>'+
  '<li><b>Scramble</b> slides slices of the letters sideways, changing when the notes land.</li>'+
  '<li><b>Stretch</b> spreads the notes out along the timeline or squeezes them closer together. <b>Speed</b> changes how fast the playhead travels through them. Try Stretch for a big change, then fine-tune with Speed.</li></ul>',
  '改变字形和节奏',
  '<p>打开 <b>Aa</b>，换一种字体试试。MIDIum 从左到右读取字形。同一竖列里的音符可以同时响起，横向更宽的笔画可以让音符持续更久。</p>'+
  '<ul><li><b>Filled（实心）</b> 会把字形内部也变成音符，所以可能有更多音高同时响起。<b>Outline（描边）</b> 只沿着字形边缘演奏，里面会留下空隙。试试循环播放同一个词，再来回切换听听。</li>'+
  '<li><b>Bold（粗体）</b> 加厚笔画，可能会让更多音符重叠。<b>Italic（斜体）</b> 让字形倾斜，改变一些音符进入的时间。<b>Underline（下划线）</b> 会在文字下面加上一排低音。</li>'+
  '<li><b>Font size（字号）</b> 改变字形在钢琴卷帘上占的空间。<b>Transpose（移调）</b> 将字形生成的音符整体升高或降低。</li>'+
  '<li><b>Scramble（打乱）</b> 把字形切成一片片，再左右移动，改变音符出现的时间。</li>'+
  '<li><b>Stretch（拉伸）</b> 在时间轴上拉开音符或缩短它们之间的距离。<b>Speed（速度）</b> 调整播放头经过音符的速度。可以先用拉伸做大幅调整，再用速度微调。</li></ul>'],
 ['Play in different languages',
  '<p>Choose <b>Aa → Language → As typed</b> to play what you type or paste, including accents and punctuation. You can use your own keyboard or input method. Choose another language and MIDIum translates the whole phrase when you pause typing. If your text is already in the selected language, it plays as entered. Your original text stays editable. Only translation requests send text to MIDIum’s translator. It does not save or log your text. While waiting or if translation fails, you can play and export the original.</p>'+
  '<p>Try <b>Simplified Chinese, Greek, Russian, Arabic, Hindi, Japanese or Korean</b>. Tap <b>+</b> beside <b>Language</b> to add, reorder or remove versions.</p>'+
  '<p class="guideNote">Type <b>“I like rain”</b> and choose <b>As typed → Greek → Korean</b>. The three versions run one after the other, with a normal word space between them. They play and export as one sequence. Edit the original once and all the versions update.</p>',
  '用不同语言演奏',
  '<p>选择 <b>Aa → Language（语言）→ As typed（按原文）</b>，就会按原样演奏你输入或粘贴的内容，重音符号和标点也会保留。你可以使用自己熟悉的键盘和输入法。选择另一种语言后，停一下，MIDIum 就会翻译整句话。如果输入的内容已经是所选语言，就会按原样演奏。原文随时可以编辑。只有需要翻译时，才会把文字发送到 MIDIum 的翻译服务。服务不会保存文字，也不会把文字写入日志。等待翻译时或翻译失败时，仍可播放和导出原文。</p>'+
  '<p>可以试试<b>简体中文、希腊语、俄语、阿拉伯语、印地语、日语或韩语</b>。点 <b>Language（语言）</b> 旁边的 <b>+</b>，可以添加语言版本、调整顺序或移除版本。</p>'+
  '<p class="guideNote">试试输入 <b>“I like rain”</b>，然后选择 <b>按原文 → 希腊语 → 韩语</b>。三个版本会依次排列，中间留一个普通词之间的空格，播放和导出时都是一整段。改一次原文，所有版本都会更新。</p>'],
 ['Draw on the piano roll',
  '<p>Tap the <b>Pencil</b> to draw notes over the words. Use <b>Clear text</b> if you want an empty roll. Draw <b>Freehand</b>, make a <b>Line</b>, or draw a <b>Square</b> or <b>Circle</b> outline. Choose <b>Thin</b>, <b>Medium</b> or <b>Thick</b> for your stroke.</p>'+
  '<p><b>Eraser</b> rubs out individual notes, including notes made from text. <b>Undo</b> takes you back a step. <b>Clear drawing</b> removes your hand-drawn notes and keeps the text.</p>'+
  '<p>Use <b>− Bars / + Bars</b> to shorten or lengthen the timeline. Use the <b>magnifying glasses</b> to zoom in or out, <b>Fit</b> to see the whole sequence, and <b>Pan</b> to move around. Drag the small handle under the roll to make the drawing area taller.</p>',
  '在钢琴卷帘上画画',
  '<p>点 <b>Pencil（铅笔）</b>，就能在文字上画音符。想从空白开始，选 <b>Clear text（清除文字）</b>。你可以用 <b>Freehand（徒手）</b> 随意画，也可以画 <b>Line（直线）</b>、<b>Square（方形）</b> 或 <b>Circle（圆形）</b>。方形和圆形只有轮廓。线条可以选 <b>Thin（细）</b>、<b>Medium（中）</b> 或 <b>Thick（粗）</b>。</p>'+
  '<p><b>Eraser（橡皮擦）</b> 可以擦掉单个音符，包括文字生成的音符。<b>Undo（撤销）</b> 可以退回上一步。<b>Clear drawing（清除绘图）</b> 会清除手绘音符，保留文字。</p>'+
  '<p>用 <b>− Bars / + Bars（减少／增加小节）</b> 调整时间轴长度。用<b>放大镜</b>放大或缩小，用 <b>Fit（适应窗口）</b> 查看整段序列，用 <b>Pan（平移）</b> 移动视野。拖动卷帘下方的小把手，就能让绘图区变高。</p>'],
 ['Give the sound some colour',
  '<p>With <b>Colour + Sound</b>, the colour you pick for the notes also changes how they sound.</p>'+
  '<ul class="guideHues"><li><b>Red and orange</b> add a grainy, crushed texture.</li><li><b>Yellow</b> brings out bright, pitched echoes.</li><li><b>Green</b> fades in softly, with a low drone and a long, spacious tail.</li><li><b>Blue</b> adds deep reverb and delayed repeats.</li><li><b>Violet</b> adds a wavering, layered chorus.</li><li><b>Pink</b> breaks the sound into short, glitchy bursts.</li></ul>'+
  '<p>More saturated colours give you a stronger effect at the same brightness. Move towards grey or darken the colour for a gentler change, or go back to <b>black</b> for zero colour effect. Turn on <b>Loop</b> and sweep through the colours to hear what each one does.</p>',
  '给声音加点颜色',
  '<p>用 <b>Colour + Sound（色彩与声音）</b> 给音符换颜色时，声音也会跟着变。</p>'+
  '<ul class="guideHues"><li><b>红色和橙色</b>让声音带上粗糙的颗粒感。</li><li><b>黄色</b>带来明亮、有音高变化的回声。</li><li><b>绿色</b>让声音柔和地淡入，伴有持续的低音和绵长的空间感。</li><li><b>蓝色</b>带来深沉的混响和延迟重复。</li><li><b>紫色</b>叠加轻轻摇晃的合唱效果。</li><li><b>粉色</b>把声音切成带有故障感的短促片段。</li></ul>'+
  '<p>亮度相同时，颜色越鲜艳，效果越强。往灰色调或降低亮度，变化会更轻。回到<b>黑色</b>，色彩效果就会归零。打开 <b>Loop（循环）</b>，边听边换颜色，试试每种颜色带来的变化。</p>'],
 ['Shape the sound',
  '<p>In <b>Master</b>, <b>Attack</b> controls how quickly a note comes in. <b>Release</b> controls how long you hear it fade after it ends. <b>Pitch</b> shifts the sound up or down. <b>Master Volume</b> controls the overall level. <b>Master FX</b> controls the overall strength of the effects on the notes. Turn up <b>Evolve</b> to let the sound settings shift as the sequence plays. Start low to hear a subtle change.</p>'+
  '<ul><li><b>Waver</b> adds a wobble. Try <b>Wooze</b> and <b>Drift</b> to change how it moves.</li>'+
  '<li><b>Delay</b> repeats the sound. <b>Reverb</b> gives it a sense of space.</li>'+
  '<li><b>Glitch + Crush</b> breaks up the sound and gives it a rough, digital texture.</li>'+
  '<li><b>Pitch Echo</b> repeats the sound at different pitches. <b>Harmony</b> adds notes alongside it.</li>'+
  '<li><b>Stereo</b> spreads the sound between left and right. <b>Tremolo</b> makes the volume pulse.</li>'+
  '<li>In <b>Tremolo</b>, switch on <b>Glide</b> to sweep the pulse rate between two markers. Drag the markers to set the range. Glide Speed sets the time for each journey. The <b>Glider</b> buttons under <b>Glitch + Crush</b> sweep Crush or Warmth. Their time is for a full round trip.</li>'+
  '<li>In <b>Delay → Master Filter</b>, choose a filter and turn up <b>Glide</b> to smooth changes in cutoff. In <b>Pitch Echo → Harmony &amp; Echo Texture</b>, <b>Pitch Glide</b> slides between echo pitches. Try it while a loop plays.</li></ul>'+
  '<p class="guideNote"><b>Hold Stutter while the sequence is playing. Keep holding and drag your mouse or finger horizontally. Left makes the repeat shorter, right makes it longer. Move about 43 pixels to halve or double it, from 5 to 250 ms. Short repeats buzz or chatter. Longer repeats loop a bigger piece of the sound. Let go to return to normal playback.</b></p>',
  '调整声音',
  '<p>在 <b>Master（总控）</b> 里，<b>Attack（起音）</b> 控制音进来得有多快。<b>Release（释音）</b> 控制音结束后还会持续多久才完全消失。<b>Pitch（音高）</b> 升高或降低声音。<b>Master Volume（总音量）</b> 调整整体音量。<b>Master FX（总效果量）</b> 控制音符上整体效果的强弱。调高 <b>Evolve（演变）</b>，声音设置就会在播放过程中变化。可以先调一点，听听细微的变化。</p>'+
  '<ul><li><b>Waver（摇摆）</b> 让声音晃动。试试调 <b>Wooze</b> 和 <b>Drift</b>，听听晃动怎么变。</li>'+
  '<li><b>Delay（延迟）</b> 让声音重复。<b>Reverb（混响）</b> 让声音有空间感。</li>'+
  '<li><b>Glitch + Crush（故障与失真）</b> 把声音打碎，添上一点粗糙的数字质感。</li>'+
  '<li><b>Pitch Echo（变调回声）</b> 用不同的音高重复声音。<b>Harmony（和声）</b> 会加上一起响的音符。</li>'+
  '<li><b>Stereo（立体声）</b> 把声音铺到左右两边。<b>Tremolo（音量颤动）</b> 让音量起伏。</li>'+
  '<li>在 <b>Tremolo</b> 里开启 <b>Glide（滑动）</b>，脉冲速度就会在两个标记之间来回变化。拖动标记设定范围。Glide Speed 设置单程时间。<b>Glitch + Crush</b> 里的 <b>Glider</b> 按钮让 Crush 或 Warmth 来回变化，时间表示一个完整的来回。</li>'+
  '<li>在 <b>Delay → Master Filter（总滤波器）</b> 中选择滤波器，调高 <b>Glide</b> 让截止频率的变化更平滑。在 <b>Pitch Echo → Harmony &amp; Echo Texture（和声与回声质感）</b> 中，<b>Pitch Glide（滑音）</b> 让回声的音高从上一个音滑到下一个音。可以在循环播放时试试。</li></ul>'+
  '<p class="guideNote"><b>播放时按住 Stutter（短段重复），别松手，用鼠标或手指水平拖动。向左缩短，向右加长。每移动约 43 像素，重复时长就减半或加倍，范围是 5 到 250 毫秒。短片段听起来会嗡嗡响，或像快速卡顿。长片段会循环一段更长的声音。松手后恢复正常播放。</b></p>'],
 ['Save, record or start again',
  '<p>Use <b>My Presets → +</b> to save a sound you like. <b>Reset FX</b> clears the effect settings. <b>Clear All</b> clears the current text and drawing and restores the defaults. Your saved presets stay in place. Choose <b>Undo Clear All</b> to bring the piece back.</p>'+
  '<p><b>Record</b> captures the sound. <b>Export MIDI</b> saves the notes so you can play or edit them in other music software. <b>Piano Score</b> shows those same MIDI notes as sheet music on a piano staff. Open it from the top view menu or the <b>Piano Score</b> button at the bottom. Use <b>MusicXML</b> to open the score in notation software.</p>'+
  '<p>The oscilloscope opens automatically. Tap the <b>wave icon</b> to hide or show it. Tap the waveform to cycle through its views.</p>'+
  '<p class="guideNote">Piano Score and PDF can show up to 96 bars and 40,000 symbols. For longer scores, use Export MIDI or MusicXML.</p>',
  '保存、录音或重新开始',
  '<p>用 <b>My Presets → +（我的预设 → +）</b> 保存你喜欢的声音。<b>Reset FX（重置效果）</b> 会清除效果设置。<b>Clear All（全部清空）</b> 会清空当前文字和绘图，并恢复默认设置。已保存的预设会保留。点 <b>Undo Clear All（撤销全部清空）</b> 可恢复作品。</p>'+
  '<p>用 <b>Record（录音）</b> 录下声音。<b>Export MIDI（导出 MIDI）</b> 会保存音符，方便在其他音乐软件里播放或编辑。<b>Piano Score（钢琴谱）</b> 会把同一组 MIDI 音符显示成可读的钢琴五线谱。可以用顶部的视图菜单打开，也可以点底部的 <b>Piano Score（钢琴谱）</b> 按钮。用 <b>MusicXML</b> 导出后，可以在制谱软件中打开。</p>'+
  '<p>示波器默认开启。点<b>波形图标</b>可隐藏或显示示波器。点波形可切换显示方式。</p>'+
  '<p class="guideNote">钢琴谱和 PDF 最多可预览 96 小节、40,000 个符号。更长的乐谱可以用 Export MIDI 或 MusicXML 导出。</p>']
];

// Help is local to this dialog. It never reads or updates the roll translator.
export function installGuide(){
 const $=id=>document.getElementById(id);
 const trigger=$('guideButton'),dialog=document.createElement('dialog');
 dialog.id='guide';
 dialog.setAttribute('aria-labelledby','guideTitle');
 dialog.innerHTML='<div class="guideHead">'+
  '<div role="group" id="guideLanguages"><button id="guideEnglish" lang="en">English</button><button id="guideChinese" lang="zh-Hans">简体中文</button></div>'+
  '<button id="guideClose" autofocus></button></div>'+
  '<article tabindex="0" aria-labelledby="guideTitle"><h2 id="guideTitle" aria-live="polite"></h2><div id="guideCopy"></div></article>'+
  '<div class="guideFoot"><button id="guidePrev">‹</button><span id="guideCount" aria-live="polite"></span><button id="guideNext">›</button></div>';
 $('desk').append(dialog);
 const reader=dialog.querySelector('article');
 const footer=dialog.querySelector('.guideFoot');
 const scrollHint=()=>footer.classList.toggle('hasMore',reader.scrollTop+reader.clientHeight<reader.scrollHeight-2);
 reader.addEventListener('scroll',scrollHint,{passive:true});
 new ResizeObserver(scrollHint).observe(reader);
 let index=0,zh=false;
 function show(i){
  index=Math.max(0,Math.min(i,pages.length-1));
  const page=pages[index];
  dialog.lang=zh?'zh-Hans':'en';
  $('guideTitle').textContent=page[zh?2:0];
  $('guideCopy').innerHTML=page[zh?3:1];
  $('guideCount').textContent=(index+1)+' / '+pages.length;
  $('guideLanguages').setAttribute('aria-label',zh?'帮助语言':'Help language');
  $('guideEnglish').setAttribute('aria-pressed',String(!zh));
  $('guideChinese').setAttribute('aria-pressed',String(zh));
  $('guideClose').textContent=zh?'关闭':'Close';
  $('guidePrev').setAttribute('aria-label',zh?'上一页':'Previous page');
  $('guideNext').setAttribute('aria-label',zh?'下一页':'Next page');
  $('guidePrev').disabled=index===0;
  $('guideNext').disabled=index===pages.length-1;
  reader.scrollTop=0;scrollHint();
 }
 $('guideEnglish').onclick=()=>{zh=false;show(index)};
 $('guideChinese').onclick=()=>{zh=true;show(index)};
 $('guidePrev').onclick=()=>show(index-1);
 $('guideNext').onclick=()=>show(index+1);
 $('guideClose').onclick=()=>dialog.close();
 dialog.onkeydown=e=>{
  e.stopPropagation();
  if(!e.altKey&&!e.metaKey&&!e.ctrlKey&&['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();show(index+(e.key==='ArrowLeft'?-1:1));
  }
 };
 trigger.onclick=()=>{
  show(0);dialog.showModal();
  trigger.setAttribute('aria-expanded','true');
 };
 dialog.onclose=()=>{
  trigger.setAttribute('aria-expanded','false');
  trigger.focus({preventScroll:true});
 };
}
