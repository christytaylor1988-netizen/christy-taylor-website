import {FILTER_DEFAULTS} from './master-filter.js';
const $=id=>document.getElementById(id);
export const readV02Echo=()=>!$('echoCrush')?{}:{crush:+$('echoCrush').value,reverse:+$('echoReverse').value,reverseTime:+$('echoReverseTime').value,glide:+$('echoGlide').value,scale:$('echoScaleV2').value};
export function installV02Controls(player,{apply,status,scramble}){
 const ranges=[];
 const group=(parent,title)=>{const details=document.createElement('details'),summary=document.createElement('summary');details.className='v02-group';summary.textContent=title;details.append(summary);parent.append(details);return details;};
 const range=(parent,id,label,min,max,step,value,format,change)=>{
  const row=document.createElement('label');row.className='v02-slider';row.htmlFor=id;
  const name=document.createElement('span');name.className='control-name';name.textContent=label;
  const input=document.createElement('input');Object.assign(input,{id,type:'range',min,max,step,defaultValue:String(value),value:String(value)});
  const out=document.createElement('output');out.id=id+'Value';out.value=format(value);
  input.oninput=()=>{out.value=format(+input.value);change?.(+input.value);};row.append(name,input,out);parent.append(row);ranges.push({input,format});return input;
 };
 const select=(parent,id,label,options,change)=>{const row=document.createElement('label');row.className='select';row.textContent=label;const el=document.createElement('select');el.id=id;for(const [value,name]of options)el.add(new Option(name,value));row.append(el);parent.append(row);el.onchange=change;return el;};
 const percent=x=>Math.round(x*100)+'%',seconds=x=>x.toFixed(2)+' s';
 const echo=group($('echo').querySelector('.effect-body'),'HARMONY & ECHO TEXTURE');
 select(echo,'echoScaleV2','HARMONY',[['follow','FOLLOW ACTIVE CHORD'],['major','C MAJOR'],['minor','C MINOR'],['pentatonic','C PENTATONIC'],['chromatic','CHROMATIC']],apply);
 range(echo,'echoCrush','CRUSH',0,1,.01,0,percent,apply);range(echo,'echoReverse','REVERSE REVERB',0,1,.01,0,percent,apply);range(echo,'echoReverseTime','SWELL LENGTH',.5,4,.1,1,seconds,apply);range(echo,'echoGlide','PITCH GLIDE',0,1,.01,0,percent,apply);
 const hint=document.createElement('p');hint.textContent='Reverse delays only the echo by the swell length. Main notes and the playhead keep their timing.';echo.append(hint);
 const filter=group($('time').querySelector('.effect-body'),'MASTER FILTER');
 const updateFilter=()=>player.setFilter({mode:$('filterMode').value,auto:$('filterMotion').value==='auto',cutoff:30*600**(+$('filterCutoff').value),resonance:+$('filterResonance').value,speed:+$('filterSpeed').value,depth:+$('filterDepth').value,glide:+$('filterGlide').value});
 select(filter,'filterMode','FILTER',[['off','OFF'],['lowpass','LOW-PASS'],['highpass','HIGH-PASS']],updateFilter);
 select(filter,'filterMotion','MOVEMENT',[['manual','MANUAL'],['auto','AUTO']],updateFilter);
 range(filter,'filterCutoff','CUTOFF',0,1,.001,Math.log(16000/30)/Math.log(600),x=>Math.round(30*600**x)+' Hz',updateFilter);
 range(filter,'filterResonance','RESONANCE',0,1,.01,0,percent,updateFilter);range(filter,'filterSpeed','AUTO SPEED',.002,1,.001,.03,x=>(1/x).toFixed(1)+' s/cycle',updateFilter);range(filter,'filterDepth','AUTO DEPTH',0,1,.01,.4,percent,updateFilter);range(filter,'filterGlide','GLIDE',0,2,.01,.2,seconds,updateFilter);
 // Note velocity is retained internally; no user-facing velocity control.
 const generative=document.createElement('section');generative.className='v02-generative';document.querySelector('.performance').after(generative);
 range(generative,'evolveAmount','Evolve',0,1,.01,0,percent,value=>player.setEvolve(value));
 let pending;
 const commitScramble=()=>{clearTimeout(pending);pending=null;scramble(+$('scrambleAmount').value,+$('generativeSeed').value);};
 range(generative,'scrambleAmount','Word Scramble',0,1,.01,0,percent,()=>{clearTimeout(pending);pending=setTimeout(commitScramble,180);});
 $('scrambleAmount').addEventListener('change',()=>{if(pending&&document.body.classList.contains('wide'))commitScramble();});
 for(const [id,text]of [['evolveAmount','Slowly varies chorus, reverb and filter; adds texture at higher settings.'],['scrambleAmount','Rearranges text fragments and notes at the next loop.']]){const hint=document.createElement('small');hint.textContent=text;$(id).closest('label').append(hint);}
 const advanced=group($('help'),'Advanced composition');advanced.id='advancedComposition';const seedLabel=document.createElement('label');seedLabel.textContent='SEED ';const seed=document.createElement('input');seed.type='number';seed.id='generativeSeed';seed.min='0';seed.max='2147483647';seed.value='24601';player.evolveSeed=24601;player.velocitySeed=24601;seedLabel.append(seed);advanced.append(seedLabel);
 seed.onchange=()=>{seed.value=String(Math.max(0,Math.min(2147483647,Math.round(+seed.value)||0)));player.evolveSeed=+seed.value;player.velocitySeed=+seed.value;scramble(+$('scrambleAmount').value,+seed.value);};
 const restore=document.createElement('button');restore.id='resetComposition';restore.textContent='Reset Composition';restore.onclick=()=>{clearTimeout(pending);$('scrambleAmount').value='0';$('scrambleAmountValue').value='0%';scramble(0,+seed.value);};advanced.append(restore);
 const note=document.createElement('p');note.textContent='Seed repeats a scramble pattern. Reset Composition restores the notes from your current text.';advanced.append(note);
 const previous=$('reset').onclick;$('reset').onclick=()=>{clearTimeout(pending);for(const {input,format}of ranges){input.value=input.defaultValue;$(input.id+'Value').value=format(+input.value);}player.setEvolve(0);player.velocityAmount=0;player.setFilter(FILTER_DEFAULTS);$('filterMode').value='off';$('filterMotion').value='manual';$('echoScaleV2').value='follow';scramble(0,+seed.value);previous?.();};
 return {cancelScramble(){clearTimeout(pending);pending=null;},refresh(){updateFilter();player.setEvolve(+$('evolveAmount').value);player.evolveSeed=+$('generativeSeed').value;player.velocitySeed=+$('generativeSeed').value;for(const {input,format}of ranges)$(input.id+'Value').value=format(+input.value);}};
}
