import {sliderGesture} from './touch-sliders.js?v=slider-touch';
import {RateGlide,GLIDE_DEFAULTS,glideSettings} from './rate-glide.js?v=pro-audio-refinement';
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
// Logarithmic speed control gives short and long journeys useful slider space.
export const glideSeconds=position=>.1*Math.pow(100,clamp(position,0,100)/100);
export const glidePosition=seconds=>50*Math.log10(clamp(seconds,.1,10)/.1);
export class RateGlideControls{
 constructor(onRate,onEdit,options={}){
  const prefix=options.prefix||'wob',storageKey=options.storageKey||'midium.pro.wobGlide';this.options=options;this.storageKey=storageKey;this.low=options.limits?.from[0]??.05;this.high=options.limits?.to[1]??12;this.step=options.limits?.from[2]??.01;this.range=this.high-this.low;this.format=options.format||((v)=>v.toFixed(2)+' Hz');this.travelOutput=document.getElementById(prefix+'GlideTravelValue');
  this.onRate=onRate;this.onEdit=onEdit;this.rate=document.getElementById(options.rateId||'wobRate');this.output=document.getElementById((options.rateId||'wobRate')+'Value');this.button=document.getElementById(options.buttonId||'wobGlide');this.panel=document.getElementById(prefix+'GlidePanel');
  this.track=this.rate.closest('.glide-track');this.markers=this.track.querySelector('.glide-markers');this.bounds=Object.fromEntries([...this.markers.children].map(el=>[el.dataset.glideBound,el]));this.travel=document.getElementById(prefix+'GlideTravel');
  let saved=options.defaults||GLIDE_DEFAULTS;try{saved=glideSettings(JSON.parse(localStorage.getItem(storageKey))||saved,options.limits,options.defaults);}catch{}
  this.model=new RateGlide(saved,options);this.travel.value=this.position(saved.travel);
  this.travel.oninput=()=>this.configure({...this.read(),travel:this.seconds(+this.travel.value)});
  this.button.onclick=()=>{this.setEnabled(!this.enabled);this.onEdit();};
  const finish=sliderGesture(this.markers,{
   start:e=>{
    if(!this.enabled)return;const rect=this.track.getBoundingClientRect(),x=e.clientX-rect.left,s=this.read(),px=rate=>this.inset()+(rect.width-2*this.inset())*(rate-this.low)/this.range;
    const a=Math.abs(x-px(s.from)),b=Math.abs(x-px(s.to)),key=Math.abs(a-b)<8?(e.clientY<rect.top+rect.height/2?'from':'to'):a<b?'from':'to';
    this.bounds[key].focus({preventScroll:true});this.drag={key,rate:s[key],width:Math.max(1,rect.width-2*this.inset())};return this.drag;
   },
   tap:()=>{},
   move:(e,d,dx)=>{this.bounds[d.key].classList.add('is-dragging');this.setBound(d.key,d.rate+dx/d.width*this.range);},
   end:()=>{this.drag=null;for(const el of Object.values(this.bounds))el.classList.remove('is-dragging');}
  });
  this.finishDrag=finish;this.markers.addEventListener('click',e=>e.preventDefault());
  for(const [key,el]of Object.entries(this.bounds))el.onkeydown=e=>{
   if(!this.enabled)return;const s=this.read(),step=this.step*(e.shiftKey?10:1);let value=s[key];
   if(['ArrowRight','ArrowUp'].includes(e.key))value+=step;else if(['ArrowLeft','ArrowDown'].includes(e.key))value-=step;else if(e.key==='Home')value=this.low;else if(e.key==='End')value=this.high;else return;
   e.preventDefault();this.setBound(key,value);
  };
  document.addEventListener('visibilitychange',()=>{
   if(document.hidden){finish();this.paused=this.now();clearInterval(this.timer);this.timer=null;}
   else {if(this.paused!==undefined)this.model.shift(this.now()-this.paused);this.paused=undefined;if(this.enabled)this.run();}
  });
  window.addEventListener('pagehide',()=>{finish();clearInterval(this.timer);this.timer=null;});
  window.addEventListener('pageshow',()=>{if(this.enabled&&!document.hidden)this.run();});
  this.labels();this.paintState();
 }
 inset(){return parseFloat(getComputedStyle(this.rate).getPropertyValue('--range-inset'))||9.5;}
 seconds(position){return this.options.seconds?.(position)??glideSeconds(position);}
 position(seconds){return this.options.position?.(seconds)??glidePosition(seconds);}
 now(){return performance.now()/1000;}
 get enabled(){return this.model.enabled;}
 get current(){return this.model.value;}
 read(){return {...this.model.settings};}
 configure(settings){
  this.model.configure(settings,this.now());this.labels();if(this.enabled)this.tick();
  try{localStorage.setItem(this.storageKey,JSON.stringify(this.model.settings));}catch{}this.onEdit();
 }
 setBound(key,rate){const s=this.read();s[key]=clamp(Math.round(rate*100)/100,key==='from'?this.low:s.from+this.step,key==='from'?s.to-this.step:this.high);this.configure(s);}
 labels(){
  const s=this.read();const duration=this.options.duration?.(s.travel)??s.travel;this.travelOutput.value=duration.toFixed(2)+' s';this.travel.setAttribute('aria-valuetext',duration.toFixed(2)+(this.options.duration?' seconds per complete cycle':' seconds per journey'));
  for(const [key,el]of Object.entries(this.bounds)){
   const v=s[key],fraction=(v-this.low)/this.range;el.style.left=`calc(${fraction*100}% + ${this.inset()*(1-2*fraction)}px)`;
   el.setAttribute('aria-valuemin',String(key==='from'?this.low:s.from+this.step));el.setAttribute('aria-valuemax',String(key==='from'?s.to-this.step:this.high));el.setAttribute('aria-valuenow',String(v));el.setAttribute('aria-valuetext',this.format(v));el.dataset.value=this.format(v);
  }
 }
 restore(snapshot={},exactStart=false){this.setEnabled(false);this.model.settings=glideSettings(snapshot,this.options.limits,this.options.defaults);this.travel.value=this.position(this.model.settings.travel);if(Number.isFinite(snapshot.value))this.send(clamp(snapshot.value,this.low,this.high));this.labels();this.setEnabled(snapshot.enabled===true,exactStart?snapshot.value:undefined);}
 snapshot(){return {...this.read(),enabled:this.enabled,value:this.enabled?this.current:+this.rate.value};}
 paintState(){this.button.textContent=(this.options.label||'GLIDE')+' '+(this.enabled?'ON':'OFF');this.button.setAttribute('aria-pressed',String(this.enabled));this.button.setAttribute('aria-expanded',String(this.enabled));this.panel.classList.toggle('is-open',this.enabled);this.panel.inert=!this.enabled;this.panel.setAttribute('aria-hidden',String(!this.enabled));this.markers.hidden=!this.enabled;this.rate.disabled=this.enabled;}
 send(rate){this.rate.value=rate;this.output.value=this.format(+this.rate.value);this.onRate(rate);}
 tick(){if(!this.enabled||document.hidden)return;this.send(this.model.sample(this.now()));}
 run(){if(this.timer)return;this.tick();this.timer=setInterval(()=>this.tick(),25);}
 setEnabled(enabled,initial){
  if(enabled===this.enabled)return;
  if(enabled){// A saved glide can start between two display increments.
   this.model.startAt(this.now(),initial??+this.rate.value);
   if(!document.hidden){
    if(initial===undefined)this.run();
    else{this.send(this.current);this.timer=setInterval(()=>this.tick(),25);}
   }}
  else{this.finishDrag();this.send(this.model.stopAt(this.paused??this.now()));clearInterval(this.timer);this.timer=null;}
  this.paintState();
 }
}
