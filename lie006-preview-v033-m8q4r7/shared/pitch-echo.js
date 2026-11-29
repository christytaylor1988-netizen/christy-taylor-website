import {echoInstrument} from './echo-instruments.js?v=stereo-echo';
// Playback-only repeats. Composition notes and exports are never modified.
export const ECHO_MODES=['ascend','descend','scatter'];
export const DEFAULT_ECHO=Object.freeze({pitch:12,random:0,feedback:.35,dry:1,level:0,scale:'follow',interval:'octaves',pattern:'updown',decay:.35,wooze:0,density:.5,mode:'ascend',notes:3,frequency:2,instrument:'same',crush:0,reverse:0,reverseTime:1,glide:0});
const scales={pentatonic:[0,2,4,7,9],minor:[0,2,3,5,7,8,10],major:[0,2,4,5,7,9,11],drone:[0,7]};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function echoSettings(raw={}){
 const s={...DEFAULT_ECHO,...raw};for(const k of ['random','feedback','dry','level','decay','wooze','density','crush','reverse','glide'])s[k]=clamp(Number(s[k])||0,0,1);
 s.instrument=echoInstrument(raw.instrument);s.reverseTime=clamp(Number(s.reverseTime)||1,.5,4);
 s.pitch=clamp(Math.abs(Number(s.pitch)||0),0,24);
 s.mode=ECHO_MODES.includes(raw.mode)?raw.mode:raw.pattern==='random'?'scatter':raw.pattern==='down'?'descend':'ascend';
 s.notes=Math.round(clamp(Number.isFinite(+raw.notes)?+raw.notes:1+Math.floor(s.feedback*7),0,12));
 s.frequency=clamp(Number.isFinite(+raw.frequency)?+raw.frequency:.25*Math.pow(32,s.density),.25,8);
 return s;
}
// Translate old saved/preset controls once; no second hidden intensity multiplier.
export function echoControls(raw={}){
 const s=echoSettings({pitch:raw.echoPitch,feedback:raw.echoFeedback??.35,density:raw.density??.5,pattern:raw.echoPattern,mode:raw.echoMode,notes:raw.echoNotes,frequency:raw.echoFrequency});
 return {echoMode:s.mode,echoNotes:s.notes,echoFrequency:s.frequency,echoPitch:raw.echoPitch===undefined?12:s.pitch};
}
function random(note,repeat){let h=(Math.imul((note.id??note.pitch)+1,73856093)^Math.imul(repeat+1,19349663)^Math.round(note.start||0))>>>0;h=Math.imul(h^(h>>>16),0x45d9f3b);return ((h^(h>>>16))>>>0)/4294967296;}
export function echoPitch(note,repeat,raw,harmony='original',activeMask=0){
 const s=echoSettings(raw),mode=s.scale==='follow'?harmony:s.scale;let scale=scales[mode];
 if(s.scale==='follow'&&activeMask){const active=Array.from({length:12},(_,p)=>p).filter(p=>activeMask&(1<<p));const intersection=scale?active.filter(p=>scale.includes(p)):active;scale=intersection.length?intersection:active;}
 const fraction=s.mode==='scatter'?random(note,repeat)*2-1:Math.min(1,repeat/Math.max(1,s.notes))*(s.mode==='descend'?-1:1);
 const desired=clamp(Math.round(note.pitch+s.pitch*fraction),0,127);
 if(!scale||s.pitch===0)return desired;
 // Constrain quantisation to the selected range and direction; ascending stays ascending.
 const low=Math.max(0,note.pitch-(s.mode==='ascend'?0:s.pitch)),high=Math.min(127,note.pitch+(s.mode==='descend'?0:s.pitch));
 let closest=desired,best=Infinity;for(let p=Math.ceil(low);p<=high;p++)if(scale.includes(p%12)&&Math.abs(p-desired)<best){closest=p;best=Math.abs(p-desired);}return closest;
}
// FREQUENCY is events per quarter-note beat, including SPEED. No probability gate.
export const echoSpacing=(s,tempo=120,speed=1)=>clamp(60/(tempo*speed*s.frequency),.025,12);
export const echoAttenuation=(s,repeat)=>Math.exp(-Math.max(0,repeat-1)/Math.max(1,s.notes-1)*(2.4-2.1*s.feedback));
export function echoFragment(e,s){
 if(e.repeat>s.notes||s.notes===0)return null;
 const duration=.07+.65*s.decay,release=.08+2.5*s.decay*s.decay;
 const normalization=Math.min(.4,e.normalization)*.85/Math.sqrt(1+.18*Math.max(0,s.notes-1)+.1*Math.max(0,s.frequency-1)+1.4*s.decay);
 return {when:e.when,duration,normalization,shape:{attack:.009,decay:.08+.42*s.decay,sustain:.08+.22*s.decay,release}};
}
export const echoJitter=(note,repeat,s)=>1+s.random*.25*(random(note,repeat+123)*2-1);
