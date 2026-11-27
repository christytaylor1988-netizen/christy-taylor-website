import{evolveInto,sleepGain}from'./evolve.js';
import{clamp,trimBounds}from'./model.js';
export const ALGORITHM=1;
export function rng(seed){let a=seed>>>0;return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
export function shuffle(n,seed){const r=rng(seed),a=Array.from({length:n},(_,i)=>i);for(let i=n-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a;}
export const LIMITS={stretch:[.5,16],speed:[.25,2],pitch:[-24,24],grain:[.025,.5],spread:[0,1],wet:[0,1],hall:[0,.8],delay:[0,.65],chorus:[0,.65],crush:[0,.85],filter:[200,18000],volume:[0,.85]};
export const AUDIO_MODES=['stretch','varispeed','scramble','granular','freeze'];
export function safeSettings(s){const o={mode:AUDIO_MODES.includes(s.mode)?s.mode:'stretch',reverse:!!s.reverse,seed:Number.isInteger(s.seed)?s.seed>>>0:314159};for(const[k,[lo,hi]]of Object.entries(LIMITS)){if(!Number.isFinite(s[k]))throw Error('Invalid '+k);o[k]=clamp(s[k],lo,hi)}return o;}
export function durationFor(session){const s=session.settings,len=s.mode==='scramble'&&session.fragments?.length?session.fragments.reduce((n,f)=>n+f.end-f.start,0):session.trim[1]-session.trim[0];if(s.mode==='varispeed')return len/s.speed;if(s.mode==='freeze'||s.mode==='granular')return len*s.stretch;return len*s.stretch;}
export class DSP{
 constructor(source,session,rate=source.sampleRate){this.rate=rate;this.source=source;this.session=session;this.s=safeSettings(session.settings);this.base={...this.s};const[a,b]=trimBounds(...session.trim,source.sampleRate);this.a=this.s.mode==='scramble'&&session.fragments?.length?0:a;this.b=this.s.mode==='scramble'&&session.fragments?.length?source.channels[0].length:b;this.span=this.b-this.a;if(session.sleep?.enabled){Object.assign(this.s,{mode:'granular',wet:1,crush:0,filter:Math.min(2000,this.s.filter),volume:Math.min(.42,this.s.volume),spread:Math.min(.15,this.s.spread)});this.base={...this.s};}this.time=0;this.random=rng(this.s.seed);this.order=shuffle(8,this.s.seed);this.grains=Array.from({length:32},()=>({age:0,length:0,start:0,step:0,pan:0,boundA:0,boundB:source.channels[0].length}));this.nextGrain=0;this.write=0;this.delay=Array.from({length:2},()=>new Float32Array(Math.ceil(rate*2)));this.chorus=Array.from({length:2},()=>new Float32Array(Math.ceil(rate*.06)));this.combs=Array.from({length:2},(_,ch)=>[.0297,.0371,.0411,.0437].map(t=>({data:new Float32Array(Math.round(rate*(t+ch*.0017))),pos:0,low:0})));this.low=[0,0];this.hold=[0,0];this.duration=durationFor(session);this.finished=false;this.maximumVoices=0;}
 sample(ch,position,a=this.a,b=this.b){const c=this.source.channels[Math.min(ch,this.source.channels.length-1)];const span=b-a,p=a+((position-a)%span+span)%span;const i=Math.floor(p),f=p-i;return c[i]*(1-f)+c[i+1<b?i+1:a]*f;}
 spawn(){const s=this.s;const length=Math.max(32,Math.round(s.grain*this.rate));const t=this.time/this.rate;let sourceTime=t/s.stretch,pan=0,direction=s.reverse?-1:1,boundA=this.a,boundB=this.b,explicitFragment=false;
 if(s.mode==='freeze')sourceTime=this.span/this.source.sampleRate*.5;
 if(s.mode==='granular'){sourceTime+=(this.random()-.5)*s.spread*2;pan=(this.random()-.5)*s.spread;}
 if(s.mode==='scramble'){
  const fragments=this.session.fragments||[];if(fragments.length){const total=fragments.reduce((n,f)=>n+f.end-f.start,0);let local=sourceTime%total,f=fragments[fragments.length-1];for(const candidate of fragments){if(local<candidate.end-candidate.start){f=candidate;break;}local-=candidate.end-candidate.start;}const reversed=f.reverse!==s.reverse;direction=reversed?-1:1;sourceTime=(reversed?f.end-local:f.start+local)-this.a/this.source.sampleRate;boundA=Math.round(f.start*this.source.sampleRate);boundB=Math.max(boundA+1,Math.round(f.end*this.source.sampleRate));explicitFragment=true;}
  else{const unit=this.span/this.source.sampleRate/8;const n=Math.floor(sourceTime/unit);sourceTime=this.order[n%8]*unit+(sourceTime%unit);}
 }
 let start=this.a+sourceTime*this.source.sampleRate;if(s.reverse&&!explicitFragment)start=this.b-1-sourceTime*this.source.sampleRate;if(explicitFragment&&direction<0)start-=1;
 // WSOLA: align adjacent grains by local waveform correlation, preserving pitch.
 if(s.mode==='stretch'||s.mode==='freeze'||s.mode==='granular'){
  let reference=null;for(const v of this.grains)if(v.age<v.length&&(!reference||v.age<reference.age))reference=v;
  if(reference){const ref=reference.start+reference.age*reference.step,step=this.source.sampleRate/this.rate*2**(s.pitch/12)*(s.reverse?-1:1);const radius=Math.round(this.source.sampleRate*.009);let best=start,bestScore=-Infinity;
   const score=p=>{let dot=0,a=1e-9,b=1e-9;for(let j=0;j<32;j++){const u=this.sample(0,ref+j*step*2),v=this.sample(0,p+j*step*2);dot+=u*v;a+=u*u;b+=v*v;}return dot/Math.sqrt(a*b)-Math.abs(p-start)/(radius||1)*.0001;};
   for(let off=-radius;off<=radius;off+=4){const value=score(start+off);if(value>bestScore){bestScore=value;best=start+off;}}
   const coarse=best;for(let off=-3;off<=3;off++){const value=score(coarse+off);if(value>bestScore){bestScore=value;best=coarse+off;}}start=best;
  }
 }
 const g=this.grains.find(g=>g.age>=g.length);if(g){g.start=start;g.length=length;g.age=0;g.step=this.source.sampleRate/this.rate*2**(s.pitch/12)*direction;g.pan=pan;g.boundA=boundA;g.boundB=boundB;}
 this.nextGrain=this.time+Math.max(16,Math.round(length/4));
 }
 process(left,right){const s=this.s,rate=this.rate;const ratio=this.source.sampleRate/rate;const delayN=this.delay[0].length,chorusN=this.chorus[0].length;let peak=0;
 for(let i=0;i<left.length;i++,this.time++){
  const t=this.time/rate;if(this.time%128===0)evolveInto(this.base,this.session.evolve||{enabled:false,seed:0},t,s);const sleep=sleepGain(t,this.session.sleep||{enabled:false});if(sleep===0){left[i]=right[i]=0;this.finished=true;continue;}if(!this.session.loop&&t>=this.duration){left[i]=right[i]=0;this.finished=true;continue;}
  if(s.mode!=='varispeed'&&this.time>=this.nextGrain)this.spawn();let l=0,r=0,weight=0,voices=0;
  if(s.mode==='varispeed'){let p=this.a+this.time*ratio*s.speed;if(s.reverse)p=this.b-1-this.time*ratio*s.speed;l=this.sample(0,p);r=this.sample(1,p);const phase=((p-this.a)%this.span+this.span)%this.span;const fade=Math.min(1,phase/(this.source.sampleRate*.004),(this.span-phase)/(this.source.sampleRate*.004));l*=fade;r*=fade;}
  else{for(const g of this.grains){if(g.age>=g.length)continue;voices++;const win=.5-.5*Math.cos(2*Math.PI*g.age/g.length);const p=g.start+g.age*g.step;l+=this.sample(0,p,g.boundA,g.boundB)*win*(1-g.pan);r+=this.sample(1,p,g.boundA,g.boundB)*win*(1+g.pan);weight+=win;g.age++;}if(weight>.001){l/=Math.max(1,weight);r/=Math.max(1,weight);}}
  this.maximumVoices=Math.max(this.maximumVoices,voices);
  const dryPos=this.a+this.time*ratio;l=l*s.wet+this.sample(0,dryPos)*(1-s.wet);r=r*s.wet+this.sample(1,dryPos)*(1-s.wet);
  const holdN=1+Math.floor(s.crush*20);if(this.time%holdN===0){const quant=2**(16-s.crush*12);this.hold[0]=Math.round(l*quant)/quant;this.hold[1]=Math.round(r*quant)/quant;}l=l*(1-s.crush)+this.hold[0]*s.crush;r=r*(1-s.crush)+this.hold[1]*s.crush;
  for(let ch=0;ch<2;ch++){
   let v=ch?r:l;const ci=this.time%chorusN;this.chorus[ch][ci]=v;const cd=(.018+.005*Math.sin(t*1.3+ch*Math.PI/2))*rate;let p=(ci-cd+chorusN)%chorusN;const pi=Math.floor(p);const cv=this.chorus[ch][pi]*(1-p+pi)+this.chorus[ch][(pi+1)%chorusN]*(p-pi);v=v*(1-s.chorus*.35)+cv*s.chorus*.35;
   const di=this.time%delayN;const dt=Math.round(rate*(ch?.413:.327));const echo=this.delay[ch][(di-dt+delayN)%delayN];this.delay[ch][di]=v+echo*.38;v=v*(1-s.delay*.3)+echo*s.delay*.6;
   let hall=0;for(const comb of this.combs[ch]){const tap=comb.data[comb.pos];comb.low=comb.low*.45+tap*.55;comb.data[comb.pos]=v*.18+comb.low*.72;comb.pos=(comb.pos+1)%comb.data.length;hall+=tap;}v=v*(1-s.hall*.45)+hall*s.hall;
   const alpha=1-Math.exp(-2*Math.PI*Math.min(s.filter,rate*.45)/rate);this.low[ch]+=alpha*(v-this.low[ch]);v=this.low[ch];const edge=Math.min(1,this.time/(rate*.03),this.session.loop?1:Math.max(0,(this.duration-t)/.03));v*=edge*s.volume*sleep;
   // Smooth bounded saturation; no compressor lookahead and no runaway feedback.
   const av=Math.abs(v);if(av>.75)v=Math.sign(v)*(.75+.17*Math.tanh((av-.75)/.17));v=clamp(v,-.92,.92);if(ch)r=v;else l=v;
  }left[i]=l;right[i]=r;peak=Math.max(peak,Math.abs(l),Math.abs(r));
 }return peak;
 }
}
export function renderAudio(source,session,seconds,{sampleRate=source.sampleRate,startSeconds=0}={}){if(!Number.isFinite(seconds)||seconds<=0||seconds>60||startSeconds<0||startSeconds>120)throw Error('Preview render supports up to 60 seconds and a 120-second start offset.');const dsp=new DSP(source,{...session,loop:true},sampleRate),tmpL=new Float32Array(128),tmpR=new Float32Array(128);for(let pos=0;pos<Math.round(startSeconds*sampleRate);pos+=128)dsp.process(tmpL.subarray(0,Math.min(128,Math.round(startSeconds*sampleRate)-pos)),tmpR.subarray(0,Math.min(128,Math.round(startSeconds*sampleRate)-pos)));const n=Math.round(seconds*sampleRate),channels=[new Float32Array(n),new Float32Array(n)];for(let pos=0;pos<n;pos+=128)dsp.process(channels[0].subarray(pos,Math.min(n,pos+128)),channels[1].subarray(pos,Math.min(n,pos+128)));return{sampleRate,channels};}
