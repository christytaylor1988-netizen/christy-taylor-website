import {INSTRUMENTS} from './events.js?v=aligned-v15';
import {ECHO_INSTRUMENTS} from './echo-instruments.js?v=stereo-echo';
import {instrumentPacks} from './instrument-packs.js';
export const CURATED_INSTRUMENTS=Object.freeze([
 {id:0,key:'piano',category:'PIANO',name:'Classic Piano'},
 {id:12,key:'grand',category:'PIANO',name:'Grand Piano'},
 {id:13,key:'rhodes',category:'PIANO',name:'Rhodes'},
 {id:14,key:'tonewheel',category:'ORGAN',name:'Tonewheel Organ'},
 {id:18,key:'tape',category:'SYNTH',name:'Tape Strings'},
 {id:15,key:'analogue',category:'SYNTH',name:'Analogue Warm'},
 {id:16,key:'glass',category:'SYNTH',name:'Analogue Glass'}
]);
const symbols={
 piano:'<path d="M9 12h30v25H9zM15 12v25m6-25v25m6-25v25m6-25v25"/><path d="M13 12v13m6-13v13m12-13v13m6-13v13" stroke-width="3.5"/>',
 grand:'<path d="M10 32V17c0-7 10-10 17-8 5 1 4 7 8 10l4 4v9H10zm0 0v7m29-7v7M10 27h29m-23 0v5m6-5v5m6-5v5m6-5v5"/>',
 rhodes:'<path d="M8 18h32v17H8zM9 23h30m-24 0v12m6-12v12m6-12v12m6-12v12M12 35l-3 5m27-5 3 5"/><path d="m22 8-4 6h8l-4 6"/>',
 tonewheel:'<path d="M9 25h30v12H9zM15 25v12m6-12v12m6-12v12m6-12v12M13 9v11m11-11v11m11-11v11M10 12h6m5 5h6m5-7h6"/>',
 tape:'<rect x="7" y="12" width="34" height="24" rx="3"/><circle cx="16" cy="24" r="5"/><circle cx="32" cy="24" r="5"/><path d="M16 19h16M16 29h16m-18 7 3-5h14l3 5"/>',
 analogue:'<path d="M7 30 17 16v16l14-16v16l10-14"/>',
 glass:'<path d="m7 31 9-16 16 18 9-17M7 22h7m20 0h7"/>'
};
export async function ensureInstruments(ids,ctx,onProgress=()=>{},signal){
 const packs=[...new Set(ids.map(id=>INSTRUMENTS[id]?.pack).filter(Boolean))];
 for(const id of packs){const pack=(await instrumentPacks.catalogue()).find(p=>p.id===id);if(!pack)throw Error('This instrument pack is unavailable.');if(!await instrumentPacks.installed(pack))await instrumentPacks.install(pack,{signal,onProgress:(done,total)=>onProgress(pack.name,done/total)});if(ctx)await instrumentPacks.load(id,ctx);}
}
export function installInstrumentSelectors(player,status){
 const controllers=[];
 for(const which of ['main','echo']){
  const select=document.getElementById(which==='main'?'instrument':'echoInstrument'),oldLabel=select.closest('label');oldLabel.hidden=true;
  const panel=document.createElement('section');panel.className='instrument-panel'+(which==='main'?' main-instruments':'');if(which==='main')panel.id='mainInstruments';panel.setAttribute('aria-label',which==='main'?'Instrument':'Echo instrument');
  const title=document.createElement('h3');title.textContent=which==='main'?'Instrument':'Echo instrument';panel.append(title);
  const categories=document.createElement('div'),choices=document.createElement('div'),message=document.createElement('p');categories.className='instrument-categories';choices.className=which==='main'?'instrument-circles':'instrument-buttons';message.className='instrument-status';message.setAttribute('role','status');if(which==='echo')panel.append(categories);panel.append(choices,message);
  if(which==='main')document.querySelector('.performance').after(panel);else oldLabel.after(panel);
  let category='PIANO',ticket=0,abort=null;
  const selected=()=>which==='main'?+select.value:ECHO_INSTRUMENTS[select.value]?.source;
  const value=p=>which==='main'?String(p.id):p.key;
  const paint=()=>{for(const b of choices.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.value===select.value));for(const b of categories.children)b.setAttribute('aria-pressed',String(b.textContent===category));};
  const describe=()=>{const id=selected(),name=CURATED_INSTRUMENTS.find(p=>p.id===id)?.name;message.textContent=(which==='main'?(name||INSTRUMENTS[id]?.name||'Saved legacy voice'):'')+(id===12?' · sampled partial pack':id===18?' · original synthesis; no Mellotron samples':which==='echo'&&select.value==='same'?'Follows the main instrument.':which==='echo'?INSTRUMENTS[id]?.name||'Saved legacy voice':'');};
  const choose=async value=>{const n=++ticket;abort?.abort();abort=new AbortController();const id=which==='main'?+value:ECHO_INSTRUMENTS[value]?.source;try{message.textContent='Loading instrument…';await ensureInstruments([id],player.ctx,(name,progress)=>{message.textContent='Installing '+name+' · '+Math.round(progress*100)+'%';},abort.signal);if(n!==ticket)return;select.value=value;await select.onchange?.();if(n===ticket){paint();describe();}}catch(e){if(n===ticket){message.textContent=e.name==='AbortError'?'Instrument loading cancelled.':e.message;status(message.textContent,true);}}};
  const show=()=>{choices.replaceChildren();const options=which==='main'?CURATED_INSTRUMENTS:CURATED_INSTRUMENTS.filter(p=>p.category===category);if(which==='echo')options.unshift({key:'same',name:'Same as main'});for(const p of options){const button=document.createElement('button');button.type='button';button.dataset.value=value(p);button.onclick=()=>choose(value(p));if(which==='main'){button.className='instrument-circle';button.setAttribute('aria-label',p.name);button.title=p.name;button.innerHTML='<svg aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+symbols[p.key]+'</svg>';const item=document.createElement('div'),label=document.createElement('span');item.className='instrument-option';label.textContent=p.name;item.append(button,label);choices.append(item);}else{button.textContent=p.name;choices.append(button);}}paint();};
  if(which==='echo')for(const name of ['PIANO','ORGAN','SYNTH']){const button=document.createElement('button');button.textContent=name;button.onclick=()=>{category=name;show();};categories.append(button);}
  const sync=()=>{category=CURATED_INSTRUMENTS.find(p=>p.id===selected())?.category||category;if(which==='main'&&choices.childElementCount)paint();else show();describe();};
  const original=select.onchange;select.onchange=async()=>{await original?.();sync();};sync();controllers.push({sync,choose,cancel(){ticket++;abort?.abort();}});
 }
 return {choose:id=>controllers[0].choose(id),sync(){controllers.forEach(x=>x.sync());},cancel(){controllers.forEach(x=>x.cancel());}};
}
