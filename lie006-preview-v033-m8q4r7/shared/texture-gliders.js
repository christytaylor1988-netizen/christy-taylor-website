import {RateGlideControls} from './rate-glide-ui.js?v=slider-touch';
import {glideHold} from './rate-glide.js?v=pro-audio-refinement';
// Duration includes both journeys and both endpoint holds. Tremolo's existing
// per-journey speed mapping remains unchanged.
export const textureCycle=travel=>2*(travel+glideHold(travel));
export const textureTravel=cycle=>cycle<=23?cycle/2.3:cycle/2-1.5;
export const textureGlideOptions=key=>({prefix:key,rateId:key,buttonId:key+'Glider',label:'GLIDER',storageKey:'midium.pro.'+key+'Glide',defaults:{from:key==='crush'?.1:.25,to:key==='crush'?.85:.85,travel:textureTravel(12)},limits:{from:[0,1,.01],to:[0,1,.01],travel:[textureTravel(.3),textureTravel(30),.001]},linear:true,format:v=>Math.round(v*100)+'%',seconds:p=>textureTravel(.3*Math.pow(100,p/100)),position:t=>50*Math.log10(textureCycle(t)/.3),duration:textureCycle});
const key='midium.pro.textureGliders.v1';
export class TextureGliders{
 constructor(onValue,onEdit){
  this.profile='free';this.ready=false;this.store={presets:{},current:null};try{const saved=JSON.parse(localStorage.getItem(key));if(saved&&typeof saved==='object')this.store={presets:saved.presets&&typeof saved.presets==='object'&&!Array.isArray(saved.presets)?saved.presets:{},current:saved.current&&typeof saved.current==='object'?saved.current:null};}catch{}
  this.controls=Object.fromEntries(['crush','warmth'].map(id=>[id,new RateGlideControls(v=>onValue(id,v),()=>{if(this.profile!=='free')this.store.presets[this.profile]=this.snapshot();this.save();onEdit();},textureGlideOptions(id))]));
  window.addEventListener('pagehide',()=>this.save());document.addEventListener('visibilitychange',()=>{if(document.hidden)this.save();});
 }
 snapshot(){return Object.fromEntries(Object.entries(this.controls).map(([k,c])=>[k,c.snapshot()]));}
 save(){if(!this.ready)return;this.store.current=this.snapshot();try{localStorage.setItem(key,JSON.stringify(this.store));}catch{}}
 restoreSession(){const saved=this.store.current;if(saved)for(const [k,c]of Object.entries(this.controls))if(saved[k])c.restore(saved[k]);this.ready=true;}
 loadPreset(name){this.profile=name;const saved=this.store.presets[name];for(const [k,c]of Object.entries(this.controls)){c.setEnabled(false);if(saved?.[k])c.restore(saved[k]);}this.save();}
 manual(){this.profile='free';this.save();}
 stop(){for(const c of Object.values(this.controls))c.setEnabled(false);this.profile='free';}
 value(id){const c=this.controls[id];return c.enabled?c.current:+c.rate.value;}
}
