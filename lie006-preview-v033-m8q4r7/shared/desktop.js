import {installLanguage} from './language.js';
import {themeWheel} from './theme-wheel.js';
import {desktopSounds} from './desktop-sounds.js';
import {CURATED_INSTRUMENTS} from './instrument-selector-v03.js';
const $=id=>document.getElementById(id);
const q=s=>document.querySelector(s);

// A reversible placement map keeps the original controls and their listeners.
export function desktop({bank,restore,resetFX,voices,roll,status,endStutter,changeLanguage}){
 const compact=matchMedia('(max-width: 979px)');
 const main=q('main'),desk=document.createElement('div');
 desk.id='desk';
 desk.innerHTML=`
 <div id="entry">
  <button id="aa" aria-label="Typography" aria-expanded="false" aria-controls="typeDesk">Aa</button>
  <button id="pencil" aria-label="Pencil" title="Draw on the piano roll" aria-pressed="false" aria-expanded="false" aria-controls="pencilTools">
   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15 16.5 2.5a1.6 1.6 0 0 1 2.2 0l2.8 2.8a1.6 1.6 0 0 1 0 2.2L9 20l-6.4 1.4L4 15Z"/><path d="m14 5 5 5M4 15l5 5M3.6 18l2.4 2.4"/></svg>
  </button>
  <button id="eraser" aria-label="Eraser" title="Erase individual notes" aria-pressed="false" aria-expanded="false" aria-controls="pencilTools">
   <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M8 20 2.8 14.8a1.8 1.8 0 0 1 0-2.6L12.7 2.3a1.8 1.8 0 0 1 2.6 0l5.9 5.9a1.8 1.8 0 0 1 0 2.6L12 20H8Zm-.9-12.1 8.5 8.5M11 20h11"/></svg>
  </button>
  <div id="quick" role="group" aria-label="Text and timing">
   <label id="sizeQuick"><span class="control-name">Font size</span>
   <input id="sizeRange" type="range" aria-label="Font size"><output id="sizeReadout" for="sizeRange"></output>
   </label>
   <div id="timing" role="group" aria-label="Timing"></div>
  </div>
 </div>
 <div id="typeDesk" hidden></div>
 <div id="pencilTools" role="group" aria-label="Piano roll tools" hidden>
  <select id="drawTool" aria-label="Drawing tool" title="Drawing tool">
   <option value="freehand">Freehand</option><option value="line">Line</option>
   <option value="square">Square</option><option value="circle">Circle</option>
  </select>
  <div class="nibs" role="group" aria-label="Stroke width">
   <button data-rows="1" aria-pressed="true" title="One note row"><i></i>Thin</button>
   <button data-rows="3" aria-pressed="false" title="Three note rows"><i></i>Medium</button>
   <button data-rows="5" aria-pressed="false" title="Five note rows"><i></i>Thick</button>
   <button id="panRoll" aria-pressed="false" title="Drag the grid to move the view">Pan</button>
  </div>
  <div id="barTools" role="group" aria-label="Bar length">
   <button id="removeBars" title="Remove one empty bar from the end" disabled>− Bars</button>
   <button id="addBars" title="Extend by one bar">+ Bars</button>
   <output id="barLength" aria-live="polite"></output>
  </div>
  <button id="undoInk" aria-label="Undo edit" title="Undo the last roll edit" disabled><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4 3 10l6 6M4 10h10a7 7 0 0 1 7 7v2"/></svg>Undo</button>
  <button id="clearLetters" title="Remove text and keep the drawing">Clear text</button>
  <button id="clearDrawing" title="Remove all drawings and keep the text" disabled>Clear drawing</button>
  <button id="pencilDone">Done</button>
 </div>
 <div id="displayDesk"></div>

   <section id="sounds"><h2>Sound Presets</h2><div id="userRow"><h2 id="mine">My Presets</h2>
    <div id="myTabs"><button id="saveTab" aria-label="Save preset" title="Save preset…">+</button></div></div>
   </section>
 <div id="banks">
   <section id="master"><h2>Master</h2><div id="sliders"></div></section>
   <section id="rack"><div id="rackTop"><h2>Effects</h2>
     <button id="clearFX">Reset FX</button></div>
   </section>
 </div>
 <div id="voices"><button aria-label="Previous instrument" id="backVoice">‹</button>
     <select id="voice" aria-label="Instrument"></select><button aria-label="Next instrument" id="nextVoice">›</button></div>
 <footer><div class="liveTools">
   <button id="guideButton" type="button" title="Help · 帮助" aria-label="Help" aria-controls="guide" aria-expanded="false" aria-haspopup="dialog">?</button>
  </div>
  <button id="undoReset" hidden>Undo Clear All</button></footer>
 <dialog id="nameDialog"><form><label>Preset name<input required maxlength="64" id="tabName" autocomplete="off"></label>
 <p id="saveError" role="alert"></p><button type="button" id="dismiss">Cancel</button> <button id="confirmSave">Save preset</button></form></dialog>`;
 const view=document.createElement('select');
 view.id='viewChoice';view.setAttribute('aria-label','Display view');
 for(const [id,name] of Object.entries({piano:'Piano Roll',sheet:'Piano Score'}))view.add(new Option(name,id));
 view.onchange=()=>q('[data-view="'+view.value+'"]').click();
 const colourName=document.createElement('span');colourName.textContent='Colour + Sound';
 const more=document.createElement('details');more.innerHTML='<summary>More controls</summary>';
 let language,undo=[],selected='',pendingVoice=0;
 function move(el,to,before=null){
  const anchor=document.createComment('phone');
  el.before(anchor);to.insertBefore(el,before);undo.push(()=>anchor.replaceWith(el));
 }
 function label(el,value){
  const nodes=[...el.childNodes];el.textContent=value;undo.push(()=>el.replaceChildren(...nodes));
 }
 function mark(id){
  selected=id;
  for(const t of desk.querySelectorAll('[data-user]'))t.setAttribute('aria-pressed',String(t.dataset.user===id));
  if(id)for(const t of desk.querySelectorAll('[data-preset]'))t.setAttribute('aria-pressed','false');
 }
 function paint(){
  for(const t of desk.querySelectorAll('[data-user]'))t.remove();
  for(const p of bank?.items||[]){
   const t=document.createElement('button');t.textContent=p.name;t.dataset.user=p.id;
   t.onclick=async()=>{try{await restore(p.sound,true);mark(p.id);syncVoice();status('Loaded “'+p.name+'”.');}catch(e){status(e.message,true);}};
   $('saveTab').before(t);
  }
  mark(selected);
 }
 function syncVoice(){
  const v=$('instrument').value,select=desk.querySelector('#voice');
  if(!select)return;
  if(![...select.options].some(o=>o.value===v))select.add(new Option($('instrument').selectedOptions[0].text,v));
  select.value=v;
 }
 async function choose(id){
  const token=++pendingVoice;
  desk.querySelector('#voice').value=id;
  await voices.choose(id);
  if(token===pendingVoice)syncVoice();
 }
 function step(by){
  const v=$('voice');return choose(v.options[(v.selectedIndex+by+v.length)%v.length].value);
 }
 function toggleType(on){
  if(!on)language?.close();
  $('typeDesk').hidden=!on;$('aa').setAttribute('aria-expanded',String(on));
 }
 function mount(){
  main.prepend(desk);document.body.classList.add('wide');
  const evolve=$('evolveAmount').closest('label');
  const wasSlider=evolve.classList.contains('slider');
  evolve.classList.add('slider');
  undo.push(()=>evolve.classList.toggle('slider',wasSlider));
  const top=$('entry'),scope=q('.oscilloscope'),section=$('displayDesk'),perf=q('.performance');
  move(q('header'),desk,top);
  const logo=desk.querySelector('header h1'),originalLogo=[...logo.childNodes];
  logo.replaceChildren(...Array.from(logo.textContent,letter=>{
   const glyph=document.createElement('span');
   glyph.textContent=letter;
   return glyph;
  }));
  undo.push(()=>logo.replaceChildren(...originalLogo));
  move($('source'),top,$('aa'));$('source').placeholder='Enter text…';
  // The Aa number field owns the size and the existing note-generation path.
  const field=$('fontSize'),range=$('sizeRange'),readout=$('sizeReadout');
  for(const key of ['min','max','step'])range[key]=field[key];
  const syncSize=()=>{
   if(field.value!==''&&field.validity.valid){
    range.value=field.value;
    readout.value=range.value;
   }
  };
  let resizeFrame=0;
  function commitSize(){
   cancelAnimationFrame(resizeFrame);
   resizeFrame=0;
   field.dispatchEvent(new Event('change',{bubbles:true}));
  }
  range.oninput=()=>{
   field.value=readout.value=range.value;
   if(!resizeFrame)resizeFrame=requestAnimationFrame(commitSize);
  };
  range.onchange=()=>{if(resizeFrame)commitSize();};
  field.addEventListener('input',syncSize);
  field.addEventListener('change',syncSize);
  document.addEventListener('midium-layout',syncSize);
  syncSize();
  undo.push(()=>{
   if(resizeFrame)commitSize();
   field.removeEventListener('input',syncSize);
   field.removeEventListener('change',syncSize);
   document.removeEventListener('midium-layout',syncSize);
   range.oninput=range.onchange=null;
  });
  const timing=$('timing');
  const speed=$('speed').closest('label'),stretch=$('scale').closest('label');
  const scramble=$('scrambleAmount').closest('label');
  move(scramble,$('quick'),timing);
  label(scramble.querySelector('.control-name'),'Scramble');
  for(const control of [stretch,speed]){
   const caption=control.querySelector('span:first-child');
   if(!caption.classList.contains('control-name')){
    caption.classList.add('control-name');
    undo.push(()=>caption.classList.remove('control-name'));
   }
   move(control,timing);
  }
  const typePanel=$('typeDesk');
  // Move the existing inputs, keeping all font and size listeners intact.
  for(const [id,name] of [['font','Font'],['bold'],['italic'],['underline'],['letterform','Letterform']]){
   const control=$(id);
   if(name){
    control.setAttribute('aria-label',name);
    undo.push(()=>control.removeAttribute('aria-label'));
   }
   move(control,typePanel);
  }
  for(const [id,caption] of [['fontSize','Size'],['transpose','Transpose']]){
   const wrapper=document.createElement('label');
   wrapper.className='typeNumber';wrapper.textContent=caption;
   typePanel.append(wrapper);undo.push(()=>wrapper.remove());
   move($(id),wrapper);
  }
  language=installLanguage($('typeDesk'),$('aa'),changeLanguage);
  undo.push(()=>language.dispose());
  $('aa').onclick=()=>toggleType($('typeDesk').hidden);
  desk.onkeydown=e=>{
   if(e.key!=='Escape'||e.isComposing||e.keyCode===229||e.target.closest('dialog'))return;
   if(!$('typeDesk').hidden){toggleType(false);$('aa').focus();}
  };
  move(scope,section);
  // The shared display selector has two views.
  if(!$('textView').hidden)q('[data-view="piano"]').click();
  q('.scope-title').append(view);move(q('.scope-title'),q('header'),$('about'));
  const mode=document.createElement('button'),key='midium.desktop.night.v1';
  mode.id='nightMode';
  const themeKey='midium.desktop.themeColour.v1',defaultTint='#869edb';
  const tools=document.createElement('div');
  tools.id='themeTools';
  $('about').after(tools);
  tools.append(mode);
  tools.insertAdjacentHTML('beforeend',`
   <button id="themeColour" aria-label="Theme colour" title="Theme colour" aria-expanded="false" aria-controls="themePanel"></button>
   <section id="themePanel" role="dialog" aria-label="Theme colour" hidden>
    <div><strong>Theme colour</strong><button id="themeClose" aria-label="Close theme picker">×</button></div>
    <div id="themeSamples"></div>
    <div><button type="button" id="themeCustom" aria-label="Colour wheel" aria-controls="wheelArea" aria-expanded="false"></button><input type="text" id="themeHex" maxlength="7" aria-label="Theme hex colour" spellcheck="false"></div>
    <section id="wheelArea" hidden>
     <div id="themeDisc" role="slider" tabindex="0" aria-label="Hue and saturation" aria-valuemin="0" aria-valuemax="360" aria-description="Left and right adjust hue. Up and down adjust saturation."><i id="wheelPin"></i></div>
     <label for="themeLight">Brightness <output id="lightValue"></output></label>
     <input id="themeLight" type="range" min="0" max="1000" step="1">
    </section>
    <button id="themeReset">Reset to default</button>
   </section>`);
  const trigger=$('themeColour'),panel=$('themePanel'),hex=$('themeHex');
  const root=document.documentElement,valid=/^#[0-9a-f]{6}$/i;
  const syncWheel=themeWheel(panel,chooseTint);
  let tint=defaultTint;
  try{const saved=localStorage.getItem(themeKey);if(valid.test(saved))tint=saved;}catch{}
  function paintTint(){
   const colour=tint;
   document.body.classList.add('tinted');
   document.body.classList.toggle('default-blue',colour.toLowerCase()===defaultTint);
   root.style.setProperty('--desktop-tint',colour);
   // Shade the inactive tile in sRGB. Choose the higher-contrast foreground
   // from the actual resulting colour, including at either end of the wheel.
   const rgb=colour.slice(1).match(/../g).map(v=>parseInt(v,16));
   const shade=rgb.map((v,i)=>{
    const base=night ? v*.31+[39,40,47][i]*.69 : v*.52+255*.48;
    return Math.round(night ? base*.68 : base*.78);
   });
   const luminance=shade.reduce((sum,c,i)=>{
    const s=c/255;
    return sum+[.2126,.7152,.0722][i]*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4);
   },0);
   desk.style.setProperty('--highlight','rgb('+shade.join(',')+')');
   desk.style.setProperty('--highlight-ink',luminance>.179?'#000':'#fff');
   const chrome=document.querySelector('meta[name="theme-color"]');
   if(chrome)chrome.content=getComputedStyle(document.body).backgroundColor;
   hex.value=colour;syncWheel(colour);
   for(const b of $('themeSamples').children)b.setAttribute('aria-pressed',String(b.dataset.tint===colour));
  }
  function chooseTint(value){
   tint=value||defaultTint;paintTint();
   try{if(value)localStorage.setItem(themeKey,value);else localStorage.removeItem(themeKey);}
   catch{status('Colour applied for this visit only.');}
  }
  for(const [name,c] of Object.entries({Rose:'#e26686',Coral:'#f07a50',Amber:'#efb632',Leaf:'#8ebf4e',Mint:'#2fbe94',Ocean:'#268fd4',Iris:'#7863db',Plum:'#ab57a6'})){
   const b=document.createElement('button');b.dataset.tint=c;b.style.background=c;
   b.title=name;b.setAttribute('aria-label',name);b.onclick=()=>chooseTint(c);$('themeSamples').append(b);
  }
  function togglePicker(open){
   panel.hidden=!open;trigger.setAttribute('aria-expanded',String(open));
   if(!open){$('wheelArea').hidden=true;$('themeCustom').setAttribute('aria-expanded','false');}
  }
  trigger.onclick=()=>togglePicker(panel.hidden);
  $('themeClose').onclick=()=>{togglePicker(false);trigger.focus();};
  $('themeReset').onclick=()=>chooseTint(null);
  hex.oninput=()=>{const c='#'+hex.value.replace(/^#/,'');if(valid.test(c))chooseTint(c.toLowerCase());};
  hex.onblur=paintTint;
  hex.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();hex.blur();}};
  const outside=e=>{if(!panel.hidden&&!tools.contains(e.target))togglePicker(false);};
  const escape=e=>{if(!e.isComposing&&e.keyCode!==229&&e.key==='Escape'&&!panel.hidden){e.stopPropagation();$('themeClose').click();}};
  document.addEventListener('pointerdown',outside,true);
  document.addEventListener('keydown',escape,true);
  undo.push(()=>{
   document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape,true);
   tools.remove();document.body.classList.remove('tinted','default-blue');root.style.removeProperty('--desktop-tint');
  });

  let night=false;
  try{night=localStorage.getItem(key)==='1';}catch{}
  function renderMode(){
   document.body.classList.toggle('night',night);
   paintTint();
   mode.title=night?'Switch to Day Mode':'Switch to Night Mode';
   mode.setAttribute('aria-label',mode.title);
   const icon=night?'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>':'<path fill="currentColor" d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/>';
   mode.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">'+icon+'</svg>';
   roll.draw();
  }
  mode.onclick=()=>{night=!night;renderMode();try{localStorage.setItem(key,night?'1':'0');}catch{status('Mode changed. Browser storage is unavailable.');}};
  renderMode();
  undo.push(()=>{mode.remove();document.body.classList.remove('night');});

  for(const id of ['pianoView','sheetView','textView'])move($(id),section);
  const grip=document.createElement('div');
  grip.id='rollGrip';grip.tabIndex=0;
  grip.setAttribute('role','separator');grip.setAttribute('aria-label','Resize piano roll');
  grip.setAttribute('aria-controls','rollViewport');grip.setAttribute('aria-orientation','horizontal');
  grip.title='Drag to resize the piano roll';
  $('pianoView').append(grip);
  undo.push(()=>grip.remove());
  const scoreBar=document.createElement('div');
  scoreBar.className='scoreBar';$('sheetView').append(scoreBar);
  undo.push(()=>scoreBar.remove());
  move($('sheetStatus'),scoreBar);
  label(q('.sheet-tools h2'),'Piano Score');
  move(perf,section);
  const colour=$('colourButton');
  move($('voices'),q('.transport'),colour);
  colour.append(colourName);
  const aria=colour.getAttribute('aria-label');colour.setAttribute('aria-label','Colour + Sound');
  undo.push(()=>{colourName.remove();colour.setAttribute('aria-label',aria);});
  for(const id of ['volume','masterFxMix','attack','release','performancePitch','evolveAmount'])move($(id).closest('label'),$('sliders'));
  $('master').append(more);move($('masterControls'),more);
  move(q('.user-presets'),more);
  label(q('.user-presets summary'),'Manage saved presets');
  const factory=$('presetTiles'),hidden=factory.hidden;
  move(factory,$('sounds'),$('userRow'));factory.hidden=false;undo.push(()=>factory.hidden=hidden);
  move(q('.playback-time'),$('sounds'),$('userRow'));
  const art={
   fracture:'<path d="M2 10v4m4-8v12m4-15v18m4-20v22m4-19v16m4-13v10m4-8v6"/>',
   drift:'<path d="M1 8Q6 23 14 12T27 8 M1 16Q6 1 14 12T27 16"/>',
   dissolve:[[2,11],[6,6],[7,17],[11,12],[14,5],[16,18],[19,10],[23,15],[26,7]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="1.65" fill="currentColor" stroke="none"/>').join(''),
   free:'<path d="M1 19a13 13 0 0 1 26 0M5 19a9 9 0 0 1 18 0M9 19a5 5 0 0 1 10 0"/>',
   Slumberland:'<path d="M17 2a10 10 0 1 0 8 15A11 11 0 0 1 17 2ZM22 3v7m-3.5-3.5h7"/>',
   Chopper:'<path d="M2 17V7h5v10h5V7h5v10h5V7h5"/>',
   '6AD':'<path d="M2 20h24M4 17v-5q0-5 10-10 10 5 10 10v5M9 17v-4q0-3 5-6 5 3 5 6v4M14 12v5"/>'
  };
  for(const [key,name] of Object.entries({fracture:'Fracture',drift:'Drift',dissolve:'Dissolve',free:'Free Play',...Object.fromEntries(Object.keys(desktopSounds).map(k=>[k,k]))})){
   const added=Object.hasOwn(desktopSounds,key);
   const button=added?document.createElement('button'):q('[data-preset="'+key+'"]');
   if(added){
    factory.append(button);button.dataset.preset=key;button.setAttribute('aria-pressed','false');
    undo.push(()=>button.remove());
    button.onclick=async()=>{
     try{
      await restore(desktopSounds[key],false);
      if(!button.isConnected)return;
      mark('');syncVoice();
      for(const t of factory.children)t.setAttribute('aria-pressed',String(t===button));
      status('Loaded “'+name+'”.');
     }catch(e){status(e.message,true);}
    };
   }else label(button,'');
   button.innerHTML='<svg aria-hidden="true" viewBox="0 0 28 24" fill="none" stroke="currentColor" stroke-width="1.6">'+art[key]+'</svg>';
   button.append(name);
  }
  // Move the real Free Play button so tab order follows the drawing order.
  const free=factory.querySelector('[data-preset="free"]');
  move(free,factory);
  const rack=$('rack');
  move(q('.tabs'),rack);
  for(const [k,n] of Object.entries({sound:'Waver',time:'Delay',texture:'Glitch + Crush',space:'Reverb',echo:'Pitch Echo',harmony:'Harmony',stereo:'Stereo',wobulator:'Tremolo'})){
   const btn=q('[data-effect="'+k+'"]');
   label(btn.querySelector('span'),n);move($(k),rack);
  }
  const tiles=[...rack.querySelectorAll('[data-effect]')];
  let last=tiles.find(b=>b.getAttribute('aria-pressed')==='true')||tiles[0];
  function reveal(tile){
   for(const b of tiles){
    const expanded=b===tile;
    b.setAttribute('aria-expanded',String(expanded));
    b.setAttribute('aria-pressed',String(expanded));
    $(b.dataset.effect).hidden=!expanded;
   }
   if(tile)last=tile;
  }
  for(const b of tiles){
   const phoneClick=b.onclick,controls=b.getAttribute('aria-controls');
   b.setAttribute('aria-controls',b.dataset.effect);
   b.onclick=()=>reveal(b.getAttribute('aria-expanded')==='true'?null:b);
   undo.push(()=>{b.onclick=phoneClick;if(controls===null)b.removeAttribute('aria-controls');else b.setAttribute('aria-controls',controls);b.removeAttribute('aria-expanded');});
  }
  reveal(last);
  undo.push(()=>reveal(last));
  label(q('#sound .control-name'),'Wooze');
  const wooze=q('#sound .rotary');const oldLabel=wooze.getAttribute('aria-label');wooze.setAttribute('aria-label','Wooze');undo.push(()=>wooze.setAttribute('aria-label',oldLabel));


  const foot=desk.querySelector('footer'),hold=$('stutter'),hint=hold.previousElementSibling;
  if(hint?.matches('.texture-caption')){hint.hidden=true;undo.push(()=>hint.hidden=false);}
  move(hold,foot.querySelector('.liveTools'),$('guideButton'));
  hold.setAttribute('aria-label','Stutter');
  hold.setAttribute('aria-describedby','holdHint');
  const caption=document.createElement('span');caption.className='holdDesk';
  caption.innerHTML='<svg aria-hidden="true" viewBox="0 0 30 22" stroke="currentColor" stroke-width="2.3"><path d="M2 7v8M7 1v20M12 5v12M19 7v8M24 1v20M29 5v12"/></svg><span>Stutter<small id="holdHint">Hold + drag</small></span>';
  hold.append(caption);undo.push(()=>{caption.remove();$('repeatLength').remove();});
  hold.insertAdjacentHTML('beforeend','<output id="repeatLength" aria-live="off" hidden></output>');
  const preview=$('source');
  if(preview.dataset.demo==='true')preview.value='';
  undo.push(()=>{if(preview.dataset.demo==='true')preview.value=preview.defaultValue;});
  const refresh=()=>{
   for(const input of desk.querySelectorAll('input[type=range]')){
    const pos=((input.valueAsNumber-(+input.min))/(+input.max-(+input.min)))*100+'%';
    if(input.style.getPropertyValue('--fill')!==pos)input.style.setProperty('--fill',pos);
   }
  };
  refresh();const timer=setInterval(refresh,160);desk.addEventListener('input',refresh);
  undo.push(()=>{clearInterval(timer);desk.removeEventListener('input',refresh);
   for(const input of desk.querySelectorAll('input[type=range]'))input.style.removeProperty('--fill');
  });
  move($('reset'),foot);label($('reset'),'Clear All');
  $('reset').title='Stop playback, clear the text and drawing, and restore the default sound. Saved presets are kept.';
  for(const [k,n] of Object.entries({midi:'Export MIDI',musicxml:'MusicXML'})){
   move($(k),foot);label($(k),n);
  }
  const toggle=document.createElement('button'),pdf=$('pdf');
  toggle.id='pianoScore';toggle.innerHTML='<span aria-hidden="true">𝄞</span> Piano Score';
  toggle.setAttribute('aria-controls','sheetView');
  foot.insertBefore(toggle,$('musicxml'));
  move(pdf,foot,$('musicxml'));label(pdf,'Download Piano Score (PDF)');
  const syncScore=()=>{
   const open=!$('sheetView').hidden;
   toggle.setAttribute('aria-pressed',String(open));pdf.hidden=!open;
   view.value=open?'sheet':'piano';
  };
  toggle.onclick=()=>{
   const opening=$('sheetView').hidden;
   q(opening?'[data-view="sheet"]':'[data-view="piano"]').click();
   if(compact.matches)$(opening?'sheetView':'pianoView').scrollIntoView({block:'start'});
  };
  const scoreWatcher=new MutationObserver(syncScore);
  for(const id of ['sheetView','textView'])scoreWatcher.observe($(id),{attributes:true,attributeFilter:['hidden']});
  syncScore();
  undo.push(()=>{scoreWatcher.disconnect();toggle.remove();pdf.hidden=false;});
  const voice=$('voice');voice.replaceChildren(...CURATED_INSTRUMENTS.map(v=>new Option(v.name,v.id)));syncVoice();
  voice.onchange=()=>choose(voice.value);
  $('backVoice').onclick=()=>step(-1);$('nextVoice').onclick=()=>step(1);
  $('clearFX').onclick=async()=>{try{await resetFX();mark('');syncVoice();status('Effects reset.');}catch(e){status(e.message,true);}};
  $('saveTab').onclick=()=>{if(!bank)return status('Browser storage unavailable.',true);$('tabName').value='';$('saveError').textContent='';$('nameDialog').showModal();$('tabName').focus();};
  $('dismiss').onclick=()=>$('nameDialog').close();
  $('nameDialog').querySelector('form').onsubmit=e=>{
   e.preventDefault();
   try{const p=bank.save($('tabName').value);$('nameDialog').close();paint();mark(p.id);status('Saved “'+p.name+'”.');}
   catch(err){$('saveError').textContent=err.message;}
  };
  paint();
  const listObserver=new MutationObserver(()=>{paint();});
  listObserver.observe($('soundPresetChoice'),{childList:true});
  const voiceObserver=new MutationObserver(()=>{if(!q('#mainInstruments .instrument-status').textContent.startsWith('Loading'))syncVoice();});
  voiceObserver.observe(q('#mainInstruments .instrument-status'),{childList:true});
  undo.push(()=>{listObserver.disconnect();voiceObserver.disconnect();});
 }
 // Keep one set of live controls across rotations and window resizes.
 mount();
 document.dispatchEvent(new Event('midium-layout'));
 requestAnimationFrame(()=>{roll.draw();roll.followPitch(true);});
 return {
  clear(){if(selected)mark('');},
  language,
  syncEditor(userId=''){syncVoice();mark(userId);},
  dispose(){
   if(!desk.isConnected)return;
   if($('nameDialog').open)$('nameDialog').close();
   endStutter();toggleType(false);view.remove();$('source').removeAttribute('placeholder');
   undo.reverse().forEach(fn=>fn());undo=[];more.remove();desk.remove();document.body.classList.remove('wide');
   document.dispatchEvent(new Event('midium-layout'));
  }
 };
}
