import {desktop} from './desktop.js';
let workspace;
const wide=()=>document.body.classList.contains('wide');
import {CONTROL_IDS,NUMERIC,validateSound} from './sound-presets-v03.js';
import {installUserPresets} from './preset-controls-v03.js';
import {ensureInstruments} from './instrument-selector-v03.js';
import {installInstrumentSelectors} from './instrument-selector-v03.js';
import {installGlideEditor} from './glide-editors-v03.js';
import {organizeInterface} from './interface-v03.js';
import {installOffline} from './offline-v02.js';
import {installAppearance} from './appearance-v03.js';
import {installDials} from './dials.js';
import {installV02Controls,readV02Echo} from './v02-controls.js';
import {scrambleRaster} from './scramble.js';
import {installPackControls} from './pack-controls.js';
import {Recorder} from './recorder.js?v=recording-30';
import {STEREO_PRESETS} from './stereo-presets.js?v=stereo-echo';
import {instrumentPreferences,ECHO_INSTRUMENTS} from './echo-instruments.js?v=stereo-echo';
import {installTouchSliders} from './touch-sliders.js?v=slider-touch';
import {RateGlideControls} from './rate-glide-ui.js?v=slider-touch';
import {TextureGliders} from './texture-gliders.js?v=slider-touch';
import {PRO_DEFAULTS} from './pro-effects.js?v=interface-v2';
import {Oscilloscope} from './oscilloscope.js?v=visual-refinement';
import {PARAMETERS,DEFAULT_CONTROLS as defaults} from './parameters.js?v=texture-notation';
import {exportMidi,download} from './midi.js?v=aligned-v15';
import {exportMusicXML,scoreCredit,creditGap} from './notation.js?v=texture-notation';
import {spectrumPicker} from './spectrum-picker.js?v=aligned-v15';
import {colourConfiguration,PRESET_COLOURS} from './colour-sound.js?v=pro-reverb-touch';
import {PRESETS} from './presets.js?v=aligned-v15';
import {FONTS,loadFonts,rasterize} from './glyphs.js?v=aligned-v15';
import {makeComposition,INSTRUMENTS,PPQ,filenameOf} from './events.js?v=aligned-v15';
import {Player,DEFAULT_SOUND} from './audio.js?v=texture-notation';
import {DEFAULT_TEXTURE} from './texture-core.js?v=aligned-v15';
import {DEFAULT_ECHO,echoControls} from './pitch-echo.js?v=stereo-echo';
import {PianoRoll} from './piano-roll.js?v=fx-tiles';
const $=id=>document.getElementById(id),roll=new PianoRoll($('rollViewport'),$('roll'),$('rollSurface'),$('playhead'));
const mobile=document.body.dataset.layout==='mobile';
// A presentation preference only: toggling never loads a preset or edits sound.
let presetsVisible=true;
try{presetsVisible=localStorage.getItem('midium.pro.presetsVisible.v1')!=='false';}catch{}
function showPresetTiles(){
 $('presetTiles').hidden=!presetsVisible;
 $('presetVisibility').textContent=presetsVisible?'HIDE':'SHOW';
 $('presetVisibility').setAttribute('aria-expanded',String(presetsVisible));
 document.querySelector('.presets').classList.toggle('presets-collapsed',!presetsVisible);
}
showPresetTiles();
$('presetVisibility').onclick=()=>{presetsVisible=!presetsVisible;showPresetTiles();try{localStorage.setItem('midium.pro.presetsVisible.v1',String(presetsVisible));}catch{}};
for(const [id,p] of Object.entries(PARAMETERS)){const el=$(id);if(el){for(const k of ['min','max','step'])el[k]=p[k];}}
let echoFeedbackOffset=0,stereoPreset='natural',instrumentStore=instrumentPreferences(),persistInstrument=false,instrumentSaved='';
try{instrumentStore=instrumentPreferences(JSON.parse(localStorage.getItem('midium.pro.echoInstrument.v1')));}catch{}
function saveEchoInstrument(){if(!persistInstrument)return;instrumentStore.current=$('echoInstrument').value;const encoded=JSON.stringify(instrumentStore);if(encoded!==instrumentSaved){instrumentSaved=encoded;try{localStorage.setItem('midium.pro.echoInstrument.v1',encoded);}catch{}}}
let legacyEcho={echoScale:'follow',echoInterval:'octaves',echoPattern:'updown',density:.5};
let restoringSound=false;
let scrambleAmount=0,scrambleSeed=24601;
let composition,timer,ready=false,starting=false,texture,echo;
let scoreDesktop=null,scorePage=0;let displayView='piano',scoreRendered=null,scoreBusy=false,notationReady;
function loadNotation(){return notationReady??=(async()=>{await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL('../vendor/opensheetmusicdisplay.min.js',import.meta.url).href;script.onload=resolve;script.onerror=()=>reject(Error('Could not load notation. Please retry.'));document.head.append(script);});const {Score}=await import('./notation.js?v=texture-notation');return new Score($('score'));})().catch(e=>{notationReady=null;throw e;});}
async function showScore(){
 if(displayView!=='sheet'||scoreBusy||(scoreRendered===composition&&scoreDesktop===wide()))return;
 if(!composition?.notes.length){$('score').replaceChildren();$('sheetStatus').textContent='Type a phrase to create sheet music.';return;}
 const source=composition,desktopScore=wide();scoreBusy=true;$('sheetStatus').textContent='Preparing notation…';
 try{const score=await loadNotation();$('score').style.width='700px';await score.render(source,desktopScore);scoreDesktop=desktopScore;scoreRendered=source;frameScore(source);$('sheetStatus').textContent=score.plan.count+' bars · Scroll to read the full score.';}catch(e){$('sheetStatus').textContent=e.message;}
 finally{scoreBusy=false;if(source!==composition||desktopScore!==wide())showScore();}
}
let viewRequest=0;
for(const b of document.querySelectorAll('[data-view]'))b.onclick=async()=>{const request=++viewRequest;displayView=b.dataset.view;for(const button of document.querySelectorAll('[data-view]'))button.setAttribute('aria-pressed',String(button===b));$('pianoView').hidden=displayView!=='piano';$('sheetView').hidden=displayView!=='sheet';$('textView').hidden=displayView!=='text';if(displayView==='sheet'){sheetZoom=initialScoreZoom();await showScore();layoutScore();document.querySelector('.sheet-scroll').scrollTo(0,0);}else roll.draw();if(mobile&&!wide()&&request===viewRequest)$(displayView==='sheet'?'sheetView':displayView==='text'?'textView':'pianoView').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});};
function initialScoreZoom(){return wide()&&desktopMedia.matches ? .5 : 1;}
let sheetZoom=1;
document.addEventListener('midium-layout',()=>{if(displayView==='sheet'){sheetZoom=initialScoreZoom();showScore();layoutScore();}});
function layoutScore(){const viewport=document.querySelector('.sheet-scroll');const width=Math.max(100,viewport.clientWidth-20)*sheetZoom;$('score').style.width=width+'px';const first=$('score').querySelector('.score-page');
 if(first&&wide()){
  // Size the header in the same proportion as the notation's drawable width.
  const scale=first.querySelector('svg').getBoundingClientRect().width/555;
  first.style.setProperty('--score-scale',scale);
  first.style.setProperty('--score-unit',scale+'px');
  first.style.setProperty('--credit-gap',creditGap*scale+'px');
 }
 if(first&&!wide()&&sheetZoom===1)viewport.style.height=Math.min(650,first.getBoundingClientRect().height+20)+'px';}
function styleScoreTitle(){const preview=$('textPreview');preview.textContent=sourceText();Object.assign(preview.style,{fontFamily:'"'+FONTS[$('font').value].family+'",sans-serif',fontWeight:$('bold').getAttribute('aria-pressed')==='true'?'700':'400',fontStyle:$('italic').getAttribute('aria-pressed')==='true'?'italic':'normal',textDecoration:$('underline').getAttribute('aria-pressed')==='true'?'underline':'none',color:$('noteColour').value});for(const title of document.querySelectorAll('.composition-title')){title.textContent=sourceText();Object.assign(title.style,{fontFamily:'"'+FONTS[$('font').value].family+'",sans-serif',fontWeight:$('bold').getAttribute('aria-pressed')==='true'?'700':'400',fontStyle:$('italic').getAttribute('aria-pressed')==='true'?'italic':'normal',textDecoration:$('underline').getAttribute('aria-pressed')==='true'?'underline':'none',color:$('noteColour').value});}}
function frameScore(source){for(const page of [...$('score').querySelectorAll('.score-page')]){const svg=page.querySelector('svg');if(svg)page.replaceWith(svg);}let first=true;for(const svg of [...$('score').querySelectorAll('svg')]){const page=document.createElement('div');page.className='score-page';svg.before(page);if(first){first=false;const brand=document.createElement('div');brand.className='score-brand';const title=document.createElement('strong');title.className='composition-title';const line=document.createElement('small');line.textContent=wide()?scoreCredit:'MIDIum / Lorem Ipsum Editions / LIE006';if(wide()){
 const text=document.createElement('span');text.textContent=scoreCredit;line.replaceChildren(text);
}brand.append(title,line);page.append(brand);}page.append(svg);}styleScoreTitle();layoutScore();scorePage=0;turnScore(0);}
$('sheetFit').onclick=()=>{sheetZoom=1;layoutScore();document.querySelector('.sheet-scroll').scrollTo(0,0);};
$('sheetOut').onclick=()=>{sheetZoom=Math.max(wide() ? .25:.5,sheetZoom/1.25);layoutScore();};
$('sheetIn').onclick=()=>{sheetZoom=Math.min(4,sheetZoom*1.25);layoutScore();};
new ResizeObserver(()=>{if(displayView==='sheet')layoutScore();}).observe(document.querySelector('.sheet-scroll'));
function updateNoteColour(syncPicker=true){if(syncPicker)picker.sync();styleScoreTitle();if(composition){composition.presentation.ink=$('noteColour').value;if(player.pendingComposition)player.pendingComposition.presentation.ink=$('noteColour').value;roll.draw();renderScramble(composition.raster);}}
function loadControls(settings){if(Object.hasOwn(settings,'wobRate'))glide.setEnabled(false);if(Object.hasOwn(settings,'crush')||Object.hasOwn(settings,'warmth'))textureGliders.stop();const migrated=Object.hasOwn(settings,'level')?{...settings,...echoControls(settings)}:settings;for(const [id,val] of Object.entries(migrated)){if(id==='masterFxMix'||id==='wobVibrato')continue;if(id==='droneOn')droneOn=val;else if(id==='glitchRandom')texture.glitchRandom=val;else if(id in legacyEcho){legacyEcho[id]=val;if(id==='echoScale'&&$('echoScaleV2'))$('echoScaleV2').value=val;}else if($(id))$(id).value=val;}if(settings.autoPan==='off')$('panDepth').value=0;if(Object.hasOwn(settings,'stereoSpread'))stereoPreset='natural';if('echoFeedback' in settings||'echoDecay' in settings)echoFeedbackOffset=+$('echoFeedback').value-+$('echoDecay').value;}
let colourFrame=0;
const picker=spectrumPicker($('colourButton'),$('colourPicker'),$('colourField'),$('colourHue'),$('noteColour'),()=>{
 selectPreset('free');
 // One latest-value transaction per animation frame, never a backlog of pointer events.
 if(!colourFrame)colourFrame=requestAnimationFrame(()=>{colourFrame=0;loadControls(colourConfiguration($('noteColour').value));updateNoteColour(false);apply();textureGliders.save();});
});
const DEFAULT_TEXT='ENTER some text?';
// Keep the original example playable while the desktop field shows its prompt.
const sourceText=()=>wide()&&$('source').dataset.demo==='true'?DEFAULT_TEXT:$('source').value;
const formatTime=s=>{s=Math.floor(s);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
const status=(text,error=false)=>{$('status').textContent=text;$('status').classList.toggle('error',error);};
let scope;
const player=new Player(t=>{scope?.wake();if(!composition)return;roll.setPitchOffset(player.displayPitch());roll.setActiveNotes(player.soundingNotes(),player.ctx?.currentTime||0);roll.cursor(t);const s=Math.floor(t/PPQ*60/composition.tempo);$('elapsed').textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');},()=>{$('playText').textContent='PLAY';roll.setActiveNotes([],0);roll.cursor(roll.tick,false);});
const glide=new RateGlideControls(rate=>player.setWobRate(rate),()=>selectPreset('free'));
const textureGliders=new TextureGliders((id,v)=>{if(!texture)return;texture[id]=v;player.setCloudControls({[id]:v});},()=>selectPreset('free'));
player.onAudioStatus=status;
const recorder=new Recorder(player);
scope=new Oscilloscope($('scopeCanvas'),$('scopeToggle'),()=>({ctx:player.ctx,tap:player.recordTap,active:player.playing||!!player.fading}));
INSTRUMENTS.forEach((p,i)=>{const option=new Option(p.name,String(i));option.disabled=!!p.unavailable;$('instrument').add(option);});
for(const [key,p]of Object.entries(ECHO_INSTRUMENTS))if(![...$('echoInstrument').options].some(o=>o.value===key))$('echoInstrument').add(new Option(p.name,key));
function generate(){if($('charCount'))$('charCount').textContent=Array.from(sourceText()).length+' characters';if($('fontInfo'))$('fontInfo').textContent='Using '+(FONTS[$('font').value].actual||FONTS[$('font').value].name);for(const [id,lo,hi,fallback]of [['fontSize',12,72,24],['transpose',-48,48,0],['tempo',20,480,120]])$(id).value=Math.max(lo,Math.min(hi,Number($(id).value)||fallback));$('scaleValue').value=Number($('scale').value).toFixed(2)+'×';for(const b of document.querySelectorAll('[data-scale]'))b.setAttribute('aria-pressed',String(+b.dataset.scale===+$('scale').value));styleScoreTitle();endStutter();clearTimeout(timer);player.stop();try{const style=Object.fromEntries(['bold','italic','underline'].map(k=>[k,$(k).getAttribute('aria-pressed')==='true']));Object.assign($('source').style,{fontFamily:'"'+FONTS[$('font').value].family+'",sans-serif',fontWeight:style.bold?'700':'400',fontStyle:style.italic?'italic':'normal',textDecoration:style.underline?'underline':'none'});const raster=scrambleRaster(rasterize(sourceText(),$('font').value,+$('fontSize').value,$('letterform').value,style,desktopMedia.matches),scrambleAmount,scrambleSeed);composition=makeComposition(raster,{scale:+$('scale').value,transpose:+$('transpose').value,tempo:+$('tempo').value||120,instrument:Number($('instrument').value),size:+$('fontSize').value,mode:$('letterform').value});composition.presentation={ink:$('noteColour').value,background:'#fff1da'};roll.set(composition);renderScramble(composition.raster);showScore();$('count').textContent=composition.notes.length+' NOTES';$('duration').textContent=formatTime(composition.end/PPQ*60/composition.tempo);$('play').disabled=!composition.notes.length;$('elapsed').textContent='00:00';status(composition.notes.length?'Ready. Press PLAY.':'Type a phrase to begin.');}catch(e){composition=null;$('play').disabled=true;status(e.message,true);}}
$('source').addEventListener('input',()=>{delete $('source').dataset.demo;styleScoreTitle();player.stop();$('play').disabled=true;clearTimeout(timer);if(ready)timer=setTimeout(generate,220);});
$('play').onclick=async()=>{if(starting||player.playing||!composition)return;starting=true;status('Starting audio…');try{await player.play(composition);if(player.playing){$('playText').textContent='PLAYING';status('Playing. Explore the effects.');}}catch(e){player.stop();status('Audio could not start: '+e.message,true);}finally{starting=false;}};
$('stop').onclick=()=>{endStutter();player.stopWithFade();roll.cursor(0);$('elapsed').textContent='00:00';status('Stopped.');};
$('loop').onclick=()=>{player.setLoop(!player.loop);$('loop').setAttribute('aria-pressed',String(player.loop));$('loop').textContent=player.loop?'LOOP ON':'LOOP OFF';};player.setLoop(true);
for(const id of ['font','letterform','fontSize','transpose','scale'])$(id).onchange=generate;for(const id of ['bold','italic','underline'])$(id).onclick=()=>{$(id).setAttribute('aria-pressed',String($(id).getAttribute('aria-pressed')!=='true'));generate();};
$('tempo').onchange=async()=>{selectPreset('free');const playing=player.playing,tick=playing?player.position():0;$('tempo').value=Math.max(20,Math.min(480,+$('tempo').value||120));generate();if(playing&&composition){try{await player.play(composition,tick);$('playText').textContent='PLAYING';}catch(e){status('Press PLAY to restart.',true);}}};
$('instrument').onchange=async()=>{selectPreset('free');if(!composition)return;composition={...composition,instrument:Number($('instrument').value)};showScore();try{await player.retime(composition);if(player.playing)$('playText').textContent='PLAYING';}catch(e){player.stop();status('Press PLAY to restart audio.',true);}};
for(const b of document.querySelectorAll('[data-scale]'))b.onclick=()=>{$('scale').value=b.dataset.scale;generate();};
$('fit').onclick=()=>{roll.toggleView();$('fit').querySelector('span').textContent=roll.fitMode?'FIT':'ZOOM';$('fit').setAttribute('aria-pressed',String(!roll.fitMode));$('fit').setAttribute('aria-label','Piano roll view: '+(roll.fitMode?'fit composition; switch to zoom':'zoom; switch to fit composition'));};
for(const button of document.querySelectorAll('[data-effect]'))button.onclick=()=>{endStutter();for(const b of document.querySelectorAll('[data-effect]')){const active=b===button;b.setAttribute('aria-pressed',String(active));if(mobile)$(b.dataset.effect).hidden=!active;}};
const applied={};function changed(key,value,fn){const encoded=JSON.stringify(value);if(applied[key]!==encoded){fn(value);applied[key]=encoded;}}
let droneOn=false;
const value=id=>+$(id).value;
function apply(){
 changed('pro',Object.fromEntries(Object.keys(PRO_DEFAULTS).map(k=>[k,k==='wobVibrato'?'off':k==='wobRate'&&glide.enabled?glide.current:['autoPan','wobTremolo','wobVibrato'].includes(k)?$(k).value:+$(k).value])),v=>player.setPro(v));
 if($('masterVolume'))$('masterVolume').value=$('volume').value;
 changed('eq',{low:value('eqlow'),mid:value('eqmid'),high:value('eqhigh')},v=>player.setEQ(v));
 $('performancePitch').value=$('pitch').value;
 echo={...echo,instrument:$('echoInstrument').value,pitch:value('echoPitch'),random:value('echoRandom'),feedback:value('echoFeedback'),dry:value('dry'),level:value('level'),decay:value('echoDecay'),wooze:value('echoWooze'),notes:value('echoNotes'),frequency:value('echoFrequency'),mode:$('echoMode').value,scale:legacyEcho.echoScale,interval:legacyEcho.echoInterval,pattern:legacyEcho.echoPattern,...readV02Echo()};
 texture={...texture,reverse:value('reverse'),reverseTime:value('reverseTime'),drift:value('drift'),crush:textureGliders.value('crush'),warmth:textureGliders.value('warmth'),grain:value('grain'),blend:value('blend'),glitch:value('glitchAmount'),glitchWet:value('glitchWet'),glitchRate:value('glitchRate'),space:value('mix'),tone:value('tone'),decay:value('length'),reverbType:$('reverbType').value};
 changed('sound',{...DEFAULT_SOUND,attack:value('attack'),release:value('release'),chorus:value('chorus'),pitch:value('pitch')},v=>player.setSound(v));
 if(!player.playing)roll.setPitchOffset(player.displayPitch());
 changed('echo',echo,v=>player.setPitchEcho(v));changed('texture',texture,v=>player.setTextures(v));
 changed('delay',{time:value('delayTime'),mix:value('delayMix'),feedback:value('feedback')},v=>player.setDelay(v));
 changed('speed',value('speed'),v=>player.setSpeed(v,'time'));changed('volume',value('volume'),v=>player.setVolume(v/100));
 changed('harmony',[$('mode').value,value('amount')],v=>player.setHarmony(...v));
 changed('drone',{on:droneOn,note:$('droneNote').value,octave:$('octave').value,level:value('droneLevel'),wooze:value('droneWooze')},v=>player.setDrone(v));
 for(const input of document.querySelectorAll('.slider input:not([data-rate-glide])'))updateControlReadout(input);
 for(const [id,on,label]of [['wobTremolo','on','TREMOLO']]){$(id).textContent=label+' '+$(id).value.toUpperCase();$(id).setAttribute('aria-pressed',String($(id).value===on));}
 saveEchoInstrument();
 for(const b of document.querySelectorAll('[data-stereo-preset]'))b.setAttribute('aria-pressed',String(b.dataset.stereoPreset===stereoPreset));
 for(const b of document.querySelectorAll('[data-echo-mode]'))b.setAttribute('aria-pressed',String(b.dataset.echoMode===$('echoMode').value));
 for(const b of document.querySelectorAll('[data-reverb]'))b.setAttribute('aria-pressed',String(b.dataset.reverb===$('reverbType').value));
 $('reverseReverbHint').hidden=$('reverbType').value!=='reverse';$('reverseReverbHint').textContent='At nonzero Reverb, buffered swell: '+value('length').toFixed(1)+' s before the delayed sound. Playhead shows source timing.';
 $('randomGlitchText').textContent='GLITCH RANDOM '+(texture.glitchRandom?'ON':'OFF');$('randomGlitch').setAttribute('aria-pressed',String(!!texture.glitchRandom));$('drone').textContent=droneOn?'DRONE ON':'DRONE OFF';$('drone').setAttribute('aria-pressed',String(droneOn));
}
for(const [id,a,b,label]of [['wobTremolo','on','off','TREMOLO']])$(id).onclick=()=>{selectPreset('free');$(id).value=$(id).value===a?b:a;apply();};
for(const b of document.querySelectorAll('[data-reverb]'))b.onclick=()=>{selectPreset('free');$('reverbType').value=b.dataset.reverb;apply();};
for(const b of document.querySelectorAll('[data-echo-mode]'))b.onclick=()=>{selectPreset('free');$('echoMode').value=b.dataset.echoMode;apply();};
function useStereoPreset(name){if(!STEREO_PRESETS[name])return;for(const [id,v]of Object.entries(STEREO_PRESETS[name]))$(id).value=v;stereoPreset=name;selectPreset('free');apply();}
for(const b of document.querySelectorAll('[data-stereo-preset]'))b.onclick=()=>useStereoPreset(b.dataset.stereoPreset);
$('stereoReset').onclick=()=>useStereoPreset(stereoPreset);
$('echoInstrument').onchange=()=>{const selected=document.querySelector('[data-preset][aria-pressed="true"]')?.dataset.preset;if(selected&&selected!=='free')instrumentStore.presets[selected]=$('echoInstrument').value;selectPreset('free');apply();};
function updateControlReadout(input){const k=input.id,v=+input.value;$(k+'Value').value=k==='echoNotes'?String(v):k==='echoFrequency'?v.toFixed(2)+'/beat':['panRate','wobRate'].includes(k)?v.toFixed(2)+' Hz':k==='stereoPan'?(v===0?'CENTRE':Math.round(Math.abs(v)*100)+'% '+(v<0?'L':'R')):['attack','release','reverseTime','delayTime','length'].includes(k)?(v<1?Math.round(v*1000)+' ms':v.toFixed(2)+' s'):['pitch','performancePitch','echoPitch'].includes(k)?v+' st':k.startsWith('eq')?v.toFixed(1)+' dB':k==='speed'||k==='scale'?v.toFixed(2)+'×':k==='glitchRate'?Math.round(v)+' ms':k==='volume'||k==='masterVolume'?v+'%':Math.round(v*100)+'%';}
let frame=0;function queue(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;apply();});}
for(const el of document.querySelectorAll('.slider input:not([data-rate-glide])'))el.oninput=()=>{textureGliders.manual();selectPreset('free');if(el.id==='panDepth')$('autoPan').value=+el.value>0?'on':'off';if(el.id==='echoDecay')$('echoFeedback').value=Math.max(0,Math.min(1,+el.value+echoFeedbackOffset));if(el.id==='scale'){generate();return;}if(el.id==='masterVolume')$('volume').value=el.value;if(el.id==='volume'&&$('masterVolume'))$('masterVolume').value=el.value;if(el.id==='performancePitch')$('pitch').value=el.value;if(el.id==='pitch')$('performancePitch').value=el.value;updateControlReadout(el);queue();};
for(const id of ['mode','droneNote','octave'])$(id).onchange=()=>{selectPreset('free');apply();};
$('randomGlitch').onclick=()=>{selectPreset('free');texture.glitchRandom=1-texture.glitchRandom;apply();};$('drone').onclick=()=>{selectPreset('free');droneOn=!droneOn;apply();};
let stutterPointer=null,stutterX=0,stutterStart=60,stutterFrame=0;
const stutter=$('stutter');
function sendStutter(){changed('texture',texture,v=>player.setTextures(v));stutter.setAttribute('aria-pressed',String(!!texture.stutter));$('stutterText').textContent='HOLD STUTTER · '+Math.round(texture.stutterMs)+' ms';
 const length=$('repeatLength');
 if(length){
  length.hidden=!texture.stutter;
  $('holdHint').textContent=texture.stutter?'Release to resume':'Hold + drag';
  length.textContent='Repeat length  '+Math.round(texture.stutterMs)+' ms';
 }
}
function endStutter(){if(stutterFrame){cancelAnimationFrame(stutterFrame);stutterFrame=0;}const id=stutterPointer;stutterPointer=null;if(texture){texture.stutter=0;sendStutter();}if(id!==null&&stutter.hasPointerCapture(id))stutter.releasePointerCapture(id);}
stutter.onpointerdown=e=>{if(e.button!==0||stutterPointer!==null)return;e.preventDefault();selectPreset('free');stutterPointer=e.pointerId;stutterX=e.clientX;stutterStart=texture.stutterMs;stutter.setPointerCapture(e.pointerId);texture.stutter=1;sendStutter();};
stutter.onpointermove=e=>{if(e.pointerId!==stutterPointer)return;e.preventDefault();texture.stutterMs=Math.max(5,Math.min(250,stutterStart*Math.pow(50,(e.clientX-stutterX)/240)));if(!stutterFrame)stutterFrame=requestAnimationFrame(()=>{stutterFrame=0;sendStutter();});};
for(const name of ['pointerup','pointercancel'])stutter.addEventListener(name,e=>{if(e.pointerId===stutterPointer)endStutter();});
stutter.onlostpointercapture=endStutter;stutter.oncontextmenu=e=>e.preventDefault();
stutter.onkeydown=e=>{if((e.key===' '||e.key==='Enter')&&!e.repeat){e.preventDefault();selectPreset('free');texture.stutter=1;sendStutter();}};
stutter.onkeyup=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();endStutter();}};stutter.onblur=endStutter;window.addEventListener('blur',endStutter);

$('resetEQ').onclick=()=>{selectPreset('free');for(const id of ['eqlow','eqmid','eqhigh'])$(id).value=0;apply();};
function reset(){$('echoInstrument').value='same';stereoPreset='natural';glide.setEnabled(false);textureGliders.stop();$('masterFxMix').value=1;$('noteColour').value='#000000';picker.sync();selectPreset('free');endStutter();texture={...DEFAULT_TEXTURE};echo={...DEFAULT_ECHO};droneOn=false;for(const [key,val] of Object.entries(defaults))if($(key))$(key).value=val;loadControls(colourConfiguration('#000000'));player.setEQ({low:0,mid:0,high:0});apply();textureGliders.save();sendStutter();}
$('reset').onclick=()=>{reset();$('source').value=DEFAULT_TEXT;generate();status('Default phrase and sound restored.');};
$('randomise').onclick=()=>{textureGliders.stop();selectPreset('free');endStutter();const rand=(a,b)=>a+Math.random()*(b-a),choose=a=>a[Math.floor(Math.random()*a.length)];$('attack').value=rand(.015,.4);$('release').value=rand(.3,2);$('chorus').value=rand(.05,.55);$('dry').value=1;$('level').value=rand(.25,.6);$('echoNotes').value=choose([2,3,4,5]);$('echoFrequency').value=choose([.5,1,2,4]);$('echoMode').value=choose(['ascend','descend','scatter']);legacyEcho.echoScale=choose(['pentatonic','minor','major','follow']);if($('echoScaleV2'))$('echoScaleV2').value=legacyEcho.echoScale;$('glitchAmount').value=Math.random()<.45?0:rand(.04,.28);$('glitchRate').value=rand(25,140);$('mix').value=rand(.2,.55);$('tone').value=rand(.1,.9);$('length').value=rand(1.5,7);texture.glitchRandom=1;$('echoFeedback').value=rand(.15,.4);$('echoRandom').value=rand(.05,.3);echoFeedbackOffset=+$('echoFeedback').value-+$('echoDecay').value;apply();status('New sound. Your phrase is unchanged.');};
document.addEventListener('visibilitychange',()=>{if(document.hidden){endStutter();player.stop();status('Paused. Press PLAY to resume.');}});
window.addEventListener('pagehide',()=>{endStutter();player.stop();});
function selectPreset(name){workspace?.clear();if(colourFrame){cancelAnimationFrame(colourFrame);colourFrame=0;}for(const b of document.querySelectorAll('[data-preset]'))b.setAttribute('aria-pressed',String(b.dataset.preset===name));}
async function usePreset(name){
 selectPreset(name);if(name==='free')return;
 endStutter();if(frame){cancelAnimationFrame(frame);frame=0;}
 if(colourFrame){cancelAnimationFrame(colourFrame);colourFrame=0;}loadControls({...PRO_DEFAULTS,glitchWet:1,reverbType:'hall',...PRESETS[name],echoInstrument:instrumentStore.presets[name]||'same'});$('noteColour').value=PRESET_COLOURS[name];updateNoteColour();
 textureGliders.loadPreset(name);apply();
 // Call the existing PLAY handler within this gesture, preserving iOS audio unlock.
 if(!player.playing)await $('play').onclick();
}
for(const b of document.querySelectorAll('[data-preset]'))b.onclick=()=>usePreset(b.dataset.preset);
if($('source').value===DEFAULT_TEXT)$('source').dataset.demo='true';
reset();$('instrument').value='0';
// Only the untouched starter text follows the viewport's default size.
const desktopMedia=matchMedia('(min-width: 980px)');
const sizeField=$('fontSize');
let starterSize=sizeField.defaultValue;
function applyStarterSize(){
 if($('source').dataset.demo!=='true'||sizeField.value!==starterSize||player.playing)return;
 starterSize=desktopMedia.matches?'50':sizeField.defaultValue;
 sizeField.value=starterSize;
}
sizeField.addEventListener('input',()=>{starterSize=null;});
sizeField.addEventListener('change',()=>{starterSize=null;});
applyStarterSize();
const initialValues=Object.fromEntries([...document.querySelectorAll('input,select,button[id]')].filter(e=>e.id).map(e=>[e.id,e.value]));
textureGliders.restoreSession();$('echoInstrument').value=instrumentStore.current;persistInstrument=true;apply();try{await loadFonts();ready=true;generate();}catch(e){status('Unable to load typefaces. Reload to retry.',true);}

for(const [id,ext,mime,fn]of [['midi','mid','audio/midi',exportMidi],['musicxml','musicxml','application/vnd.recordare.musicxml+xml',exportMusicXML]])$(id).onclick=()=>{try{if(composition)download(fn(composition),filenameOf(composition)+'.'+ext,mime);}catch(e){status(e.message,true);}};
let pdfReady;
const pdfScript=file=>new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL('../vendor/'+file,import.meta.url).href;script.onload=resolve;script.onerror=()=>{script.remove();reject(Error('PDF library could not load. Please retry.'));};document.head.append(script);});
$('pdf').onclick=async()=>{if(!composition||$('pdf').disabled)return;$('pdf').disabled=true;const source=composition;
const heading=wide()?{text:sourceText(),family:FONTS[$('font').value].family,colour:$('noteColour').value,...source.raster.style}:null;
try{pdfReady??=(async()=>{if(!window.jspdf)await pdfScript('jspdf.umd.min.js');if(!window.jspdf.jsPDF.API.svg)await pdfScript('svg2pdf.umd.min.js');})().catch(e=>{pdfReady=null;throw e;});await pdfReady;const score=await loadNotation();const data=await score.pdf(source,heading);if(source===composition&&(!heading||!$('score').querySelector('.score-page'))){scoreDesktop=!!heading;scoreRendered=source;frameScore(source);}download(data,filenameOf(source)+'.pdf','application/pdf');}catch(e){status(e.message,true);}finally{$('pdf').disabled=false;}};
$('about').onclick=()=>$('help').showModal();$('closeHelp').onclick=()=>$('help').close();

function turnScore(delta){const pages=[...$('score').querySelectorAll('.score-page')];scorePage=Math.max(0,Math.min(pages.length-1,scorePage+delta));if(pages[scorePage])document.querySelector('.sheet-scroll').scrollTo({top:wide()&&scorePage===0?0:pages[scorePage].offsetTop,behavior:'instant'});$('pageCount').textContent=(pages.length?scorePage+1:0)+' / '+pages.length;}
$('previousPage').onclick=()=>turnScore(-1);$('nextPage').onclick=()=>turnScore(1);

installPackControls(player,status,{main:()=>String(composition?.instrument??0),echo:()=>player.pitchEcho.instrument});
function adoptComposition(next){composition=next;if(wide())$('duration').textContent=formatTime(next.end/PPQ*60/next.tempo);roll.set(next,true);showScore();$('count').textContent=next.notes.length+' NOTES';renderScramble(next.raster);}
function renderScramble(raster){let canvas=$('scramblePreview');if(!canvas){canvas=document.createElement('canvas');canvas.id='scramblePreview';canvas.setAttribute('aria-label','Fragmented text, matching the generated notes');$('textPreview').after(canvas);}canvas.hidden=!raster.scramble;document.body.dataset.scramble=raster.scramble?'on':'off';if(!raster.scramble)return;canvas.width=raster.width;canvas.height=raster.height;const ctx=canvas.getContext('2d');ctx.fillStyle=$('noteColour').value;for(const r of raster.runs)ctx.fillRect(r.x,r.y,r.width,1);}
player.onComposition=next=>{adoptComposition(next);status('Scramble applied.');};
let scrambleBaseKey,scrambleBase;
function changeScramble(amount,seed){if(restoringSound)return;scrambleAmount=amount;scrambleSeed=seed;if(!composition)return;try{const style=Object.fromEntries(['bold','italic','underline'].map(k=>[k,$(k).getAttribute('aria-pressed')==='true'])),key=JSON.stringify([sourceText(),$('font').value,$('fontSize').value,$('letterform').value,style,desktopMedia.matches]);if(key!==scrambleBaseKey){scrambleBase=rasterize(sourceText(),$('font').value,+$('fontSize').value,$('letterform').value,style,desktopMedia.matches);scrambleBaseKey=key;}const raster=scrambleRaster(scrambleBase,amount,seed),next=makeComposition(raster,{scale:+$('scale').value,transpose:+$('transpose').value,tempo:+$('tempo').value,instrument:+$('instrument').value,size:+$('fontSize').value,mode:$('letterform').value});next.presentation={...composition.presentation};if(wide()&&player.playing){
 const pos=player.position();player.stop(false);adoptComposition(next);
 player.play(next,Math.min(pos,next.end)).then(()=>{if(player.playing){$('playText').textContent='PLAYING';status('Scramble applied.');}}).catch(e=>status(e.message,true));
}else if(player.playing){player.pendingComposition=next;status('Scramble queued for the next loop or stop.');}else adoptComposition(next);}catch(e){status(e.message,true);}}
const v02Controls=installV02Controls(player,{apply,status,scramble:changeScramble});
organizeInterface();const instrumentSelectors=installInstrumentSelectors(player,status);for(const c of [glide,...Object.values(textureGliders.controls)])installGlideEditor(c);installTouchSliders();installDials();installAppearance({onChange:p=>{roll.setTheme(p);scope.setTheme(p);}});

const soundGlides={wob:glide,...textureGliders.controls};
function captureSound(){
 return validateSound({musicalColour:$('noteColour').value,controls:Object.fromEntries(CONTROL_IDS.map(id=>[id,id==='wobVibrato'?'off':id in NUMERIC?+$(id).value:$(id).value])),glides:Object.fromEntries(Object.entries(soundGlides).map(([k,c])=>[k,c.snapshot()])),engine:{loop:player.loop,droneOn,glitchRandom:texture.glitchRandom,stutterMs:texture.stutterMs,density:legacyEcho.density,echoInterval:legacyEcho.echoInterval,echoPattern:legacyEcho.echoPattern,stereoPreset}});
}
async function restoreSound(raw,keepPhrase=false){
 const sound=validateSound(raw),next=sound.controls;
 instrumentSelectors.cancel();
 // Complete validation and sample preparation before changing the current sound.
 await ensureInstruments([next.instrument,ECHO_INSTRUMENTS[next.echoInstrument]?.source],player.ctx,(name,p)=>status('Loading '+name+' · '+Math.round(p*100)+'%'));
 if(keepPhrase){
  for(const key of ['tempo','transpose','scale','scrambleAmount','generativeSeed','speed','volume'])next[key]=+$(key).value;
  sound.engine.loop=player.loop;
 }
 const playing=player.playing,position=playing?player.position():0,rebuild=['instrument','tempo','transpose','scale'].some(id=>+$(id).value!==next[id]);
 restoringSound=true;
 try{
  endStutter();selectPreset('free');if(frame){cancelAnimationFrame(frame);frame=0;}
  for(const c of Object.values(soundGlides))c.setEnabled(false);
  for(const id of CONTROL_IDS)if($(id))$(id).value=next[id];
  droneOn=sound.engine.droneOn;texture.glitchRandom=sound.engine.glitchRandom;texture.stutterMs=sound.engine.stutterMs;
  legacyEcho={...legacyEcho,density:sound.engine.density,echoInterval:sound.engine.echoInterval,echoPattern:sound.engine.echoPattern,echoScale:next.echoScaleV2};echo.density=legacyEcho.density;
  stereoPreset=sound.engine.stereoPreset;echoFeedbackOffset=next.echoFeedback-next.echoDecay;
  for(const [key,c]of Object.entries(soundGlides))c.restore(sound.glides[key],wide());
  for(const key of Object.keys(applied))delete applied[key];
  if(sound.musicalColour!==null){$('noteColour').value=sound.musicalColour;updateNoteColour();}v02Controls.refresh();apply();player.setLoop(sound.engine.loop);$('loop').setAttribute('aria-pressed',String(player.loop));$('loop').textContent=player.loop?'LOOP ON':'LOOP OFF';
 }finally{restoringSound=false;}
 if(keepPhrase){
  if(composition&&next.instrument!==composition.instrument){
   composition={...composition,instrument:next.instrument};
   await player.retime(composition);showScore();
  }
 }else if(rebuild){scrambleAmount=+$('scrambleAmount').value;scrambleSeed=next.generativeSeed;generate();if(playing&&composition)await player.play(composition,Math.min(position,composition.end));}
 else changeScramble(+$('scrambleAmount').value,next.generativeSeed);
 instrumentSelectors.sync();textureGliders.save();if(player.playing)$('playText').textContent='PLAYING';
}
const bank=installUserPresets({capture:captureSound,restore:sound=>restoreSound(sound,wide())});
async function resetFX(){
 const clean=captureSound();
 for(const key of CONTROL_IDS)if(key in initialValues&&key!=='instrument')clean.controls[key]=key in NUMERIC?+initialValues[key]:initialValues[key];
 Object.assign(clean.controls,{echoInstrument:'same',wobVibrato:'off'});
 Object.assign(clean.engine,{droneOn:false,glitchRandom:0,stereoPreset:'natural',density:.5,stutterMs:60,echoInterval:'octaves',echoScale:'follow',echoPattern:'updown'});
 for(const [k,g] of Object.entries(clean.glides)){g.enabled=false;g.value=clean.controls[k==='wob'?'wobRate':k];}
 clean.musicalColour='#000000';
 await restoreSound(clean,true);
}
document.addEventListener('midium-layout',()=>{
 const previous=sizeField.value;
 applyStarterSize();
 if(ready&&sizeField.value!==previous)generate();
});
workspace=desktop({bank,restore:restoreSound,resetFX,voices:instrumentSelectors,roll,status,endStutter});

// Display preference only: never enters the sound-parameter callbacks.
const explanationKey='midium.pro.controlExplanations.v1';
let showExplanations=true;try{showExplanations=localStorage.getItem(explanationKey)!=='false';}catch{}
function showControlExplanations(){document.body.dataset.controlExplanations=showExplanations?'on':'off';$('controlExplanations').textContent=showExplanations?'ON':'OFF';$('controlExplanations').setAttribute('aria-pressed',String(showExplanations));}
showControlExplanations();
$('controlExplanations').onclick=()=>{showExplanations=!showExplanations;showControlExplanations();try{localStorage.setItem(explanationKey,String(showExplanations));}catch{}};

installOffline();
