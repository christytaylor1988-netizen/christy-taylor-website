import {presetId as id} from './preset-id.js';
import {PARAMETERS} from './parameters.js?v=texture-notation';
import {INSTRUMENTS} from './events.js?v=aligned-v15';
import {ECHO_INSTRUMENTS} from './echo-instruments.js?v=stereo-echo';
export const FORMAT='MIDIum-PRO-sound-presets',VERSION=3,KEY='midium.pro.userSounds.v1';
const extra={tempo:[20,480],transpose:[-48,48],instrument:[0,18],echoCrush:[0,1],echoReverse:[0,1],echoReverseTime:[.5,4],echoGlide:[0,1],filterCutoff:[0,1],filterResonance:[0,1],filterSpeed:[.002,1],filterDepth:[0,1],filterGlide:[0,2],evolveAmount:[0,1],scrambleAmount:[0,1],generativeSeed:[0,2147483647]};
export const NUMERIC={...Object.fromEntries(Object.entries(PARAMETERS).map(([k,v])=>[k,[v.min,v.max]])),...extra};
export const CHOICES={reverbType:['room','hall','spring','reverse'],echoInstrument:Object.keys(ECHO_INSTRUMENTS),echoMode:['ascend','descend','scatter'],echoScaleV2:['follow','major','minor','pentatonic','chromatic'],filterMode:['off','lowpass','highpass'],filterMotion:['manual','auto'],mode:['original','pentatonic','minor','drone','chromatic'],droneNote:['auto',...Array.from({length:12},(_,i)=>String(i))],octave:['low','mid','high'],wobTremolo:['on','off'],wobVibrato:['off'],autoPan:['on','off']};
export const CONTROL_IDS=[...Object.keys(NUMERIC),...Object.keys(CHOICES)];
const number=(v,min,max,label)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error('Invalid '+label);return v;};
const choice=(v,values,label)=>{if(!values.includes(v))throw Error('Invalid '+label);return v;};
const bool=(v,label)=>{if(typeof v!=='boolean')throw Error('Invalid '+label);return v;};
export function validateSound(raw){
 if(!raw||typeof raw!=='object')throw Error('Missing sound settings');const controls={};
 for(const [key,[min,max]]of Object.entries(NUMERIC))controls[key]=number(key==='glitchWet'&&raw.controls?.[key]===undefined?1:raw.controls?.[key],min,max,key);
 for(const [key,values]of Object.entries(CHOICES))controls[key]=choice(raw.controls?.[key],values,key);
 if(!Number.isInteger(controls.instrument)||!INSTRUMENTS[controls.instrument]||INSTRUMENTS[controls.instrument].unavailable)throw Error('Instrument is unavailable');
 if(!Number.isInteger(controls.generativeSeed))throw Error('Seed must be a whole number');
 const glides={};for(const key of ['wob','crush','warmth']){const g=raw.glides?.[key],lo=key==='wob'?.05:0,hi=key==='wob'?12:1;const from=number(g?.from,lo,hi,key+' low'),to=number(g?.to,lo,hi,key+' high');if(to-from<.009999)throw Error('Glide high must exceed low');glides[key]={from,to,travel:number(g?.travel,key==='wob'?.1:.3/2.3,key==='wob'?10:13.5,key+' travel'),enabled:bool(g?.enabled,key),value:number(g?.value,lo,hi,key+' value')};}
 const e=raw.engine||{},engine={loop:bool(e.loop,'loop'),droneOn:bool(e.droneOn,'drone'),glitchRandom:number(e.glitchRandom,0,1,'glitch random'),stutterMs:number(e.stutterMs,5,250,'stutter length'),density:number(e.density,0,1,'echo density'),echoInterval:choice(e.echoInterval,['octaves','fifths','mixed','thirds','fourths'],'echo interval'),echoPattern:choice(e.echoPattern,['updown','up','down','random'],'echo pattern'),stereoPreset:choice(e.stereoPreset,['natural','wide','motion'],'stereo preset')};
 const musicalColour=raw.musicalColour??null;if(musicalColour!==null&&!/^#[0-9a-f]{6}$/i.test(musicalColour))throw Error('Invalid musical colour');
 return {controls,glides,engine,musicalColour};
}
export function presetName(value){if(typeof value!=='string'||!value.trim()||value.trim().length>64)throw Error('Enter a preset name (1–64 characters).');return value.trim();}
export function parsePresets(text){if(text.length>2_000_000)throw Error('Preset file is too large.');const doc=JSON.parse(text);if(doc.format!==FORMAT||![1,2,VERSION].includes(doc.version))throw Error('Unsupported preset format or version.');if(!Array.isArray(doc.presets)||!doc.presets.length||doc.presets.length>100)throw Error('Import 1–100 presets at a time.');return doc.presets.map(p=>({name:presetName(p.name),sound:validateSound(p.sound)}));}
export function exportPresets(presets){return JSON.stringify({format:FORMAT,version:VERSION,presets},null,2);}
export class PresetStore{
 constructor(storage=localStorage){this.storage=storage;this.items=[];const raw=storage.getItem(KEY);if(raw){const doc=JSON.parse(raw);if(!Array.isArray(doc.presets))throw Error('Saved presets could not be read.');this.items=doc.presets.length?parsePresets(raw).map((p,i)=>({...p,id:doc.presets[i].id||id()})):[];}}
 commit(items){if(items.length>100)throw Error('Maximum 100 saved presets; export and remove some first.');this.storage.setItem(KEY,exportPresets(items));this.items=items;}
 find(key){const p=this.items.find(p=>p.id===key);if(!p)throw Error('Choose a saved preset first.');return p;}
 unique(name){const original=presetName(name);let n=original,i=2;while(this.items.some(p=>p.name.toLowerCase()===n.toLowerCase()))n=original.slice(0,54)+' ('+i+++')';return n;}
 add(name,sound){name=presetName(name);if(this.items.some(p=>p.name.toLowerCase()===name.toLowerCase()))throw Error('That name exists. Choose another name or use Overwrite.');const item={id:id(),name,sound:validateSound(sound)};this.commit([...this.items,item]);return item;}
 rename(key,name){this.find(key);name=presetName(name);if(this.items.some(p=>p.id!==key&&p.name.toLowerCase()===name.toLowerCase()))throw Error('That name exists.');this.commit(this.items.map(p=>p.id===key?{...p,name}:p));}
 overwrite(key,sound){this.find(key);sound=validateSound(sound);this.commit(this.items.map(p=>p.id===key?{...p,sound}:p));}
 remove(key){this.find(key);this.commit(this.items.filter(p=>p.id!==key));}
 import(text){const incoming=parsePresets(text),items=[...this.items];for(const p of incoming){let name=p.name,i=2;while(items.some(x=>x.name.toLowerCase()===name.toLowerCase()))name=p.name.slice(0,52)+' (import '+i+++')';items.push({...p,name,id:id()});}this.commit(items);return incoming.length;}
}
