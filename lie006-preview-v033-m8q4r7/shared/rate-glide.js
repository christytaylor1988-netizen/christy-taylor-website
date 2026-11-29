// Clock-driven control trajectory only: no audio nodes, timers or DOM work.
export const GLIDE_DEFAULTS=Object.freeze({from:.3,to:4,travel:8});
export const GLIDE_LIMITS=Object.freeze({from:[.05,12,.01],to:[.05,12,.01],travel:[.1,10,.01]});
export const glideHold=travel=>Math.min(1.5,Math.max(.015,travel*.15));
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function glideSettings(raw={},limits=GLIDE_LIMITS,defaults=GLIDE_DEFAULTS){
 const s={};for(const [key,[lo,hi]]of Object.entries(limits))s[key]=clamp(Number.isFinite(+raw[key])?+raw[key]:defaults[key],lo,hi);
 if(s.from>s.to)[s.from,s.to]=[s.to,s.from];const step=limits.from[2];if(s.to-s.from<step){s.from=Math.min(s.from,limits.to[1]-step);s.to=s.from+step;}return s;
}
export class RateGlide{
 constructor(settings,options={}){this.options=options;this.settings=glideSettings(settings,options.limits,options.defaults);this.enabled=false;this.value=1;}
 leg(phase,time,from,to,duration){Object.assign(this,{phase,start:time,from,to,duration});}
 startAt(time,value){
  this.enabled=true;const s=this.settings;this.value=clamp(value,s.from,s.to);
  if(Math.abs(this.value-s.from)<1e-8)this.leg('up',time,s.from,s.to,s.travel);
  else this.leg('entry',time,this.value,s.from,Math.max(.025,s.travel*Math.min(1,(this.options.linear?Math.abs(s.from-this.value)/Math.max(.01,s.to-s.from):Math.abs(Math.log(s.from/this.value))/Math.max(.1,Math.log(s.to/s.from))))));
  return this.value;
 }
 sample(time){
  if(!this.enabled)return this.value;
  const s=this.settings,hold=glideHold(s.travel),cycle=2*(s.travel+hold);
  // Skip whole cycles after long scheduling gaps instead of accumulating work.
  if(this.phase==='up'&&time-this.start>=cycle)this.start+=Math.floor((time-this.start)/cycle)*cycle;
  while(time>=this.start+this.duration){
   const end=this.start+this.duration;
   if(this.phase==='entry'||this.phase==='low')this.leg('up',end,s.from,s.to,s.travel);
   else if(this.phase==='up')this.leg('high',end,s.to,s.to,hold);
   else if(this.phase==='high')this.leg('down',end,s.to,s.from,s.travel);
   else this.leg('low',end,s.from,s.from,hold);
   if(this.phase==='up'&&time-this.start>=cycle)this.start+=Math.floor((time-this.start)/cycle)*cycle;
  }
  const u=clamp((time-this.start)/this.duration,0,1),ease=u*u*(3-2*u);
  this.value=this.from===this.to?this.from:clamp((this.options.linear?this.from+(this.to-this.from)*ease:Math.exp(Math.log(this.from)+(Math.log(this.to)-Math.log(this.from))*ease)),Math.min(this.from,this.to),Math.max(this.from,this.to));
  return this.value;
 }
 configure(raw,time){
  const next=glideSettings(raw,this.options.limits,this.options.defaults);if(JSON.stringify(next)===JSON.stringify(this.settings))return;
  const value=clamp(this.sample(time),next.from,next.to),phase=this.phase,elapsed=time-this.start;
  this.settings=next;if(!this.enabled)return;this.value=value;
  const target=phase==='up'||phase==='high'?next.to:next.from;
  if((phase==='high'||phase==='low')&&value===target){
   this.from=value;this.to=value;
   this.duration=glideHold(next.travel);
   if(elapsed>=this.duration)this.leg(phase==='high'?'down':'up',time,value,phase==='high'?next.from:next.to,next.travel);
  }else{
   const remaining=phase==='high'||phase==='low'?1:clamp(1-elapsed/this.duration,0,1);
   this.leg(phase==='high'?'up':phase==='low'?'down':phase,time,value,target,Math.max(.025,next.travel*remaining));
  }
 }
 stopAt(time){const value=this.sample(time);this.enabled=false;return value;}
 shift(seconds){if(this.enabled)this.start+=seconds;}
}
