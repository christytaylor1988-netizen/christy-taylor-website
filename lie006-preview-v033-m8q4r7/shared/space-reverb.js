import {hallReverb} from './hall-reverb.js?v=pro-reverb-touch';
export const REVERB_TYPES=['room','hall','spring','reverse'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function reverbSettings(raw={}){return {space:clamp(Number.isFinite(raw.space)?raw.space:.18,0,1),tone:clamp(Number.isFinite(raw.tone)?raw.tone:.5,0,1),decay:clamp(Number.isFinite(raw.decay)?raw.decay:3.4,.5,8),reverbType:REVERB_TYPES.includes(raw.reverbType)?raw.reverbType:'hall'};}
function graph(ctx){const nodes=[],sources=[],targets=new WeakMap();return {nodes,sources,gain(v=1){const n=ctx.createGain();n.gain.value=v;nodes.push(n);return n;},node(kind,...args){const n=ctx[kind](...args);nodes.push(n);return n;},smooth(p,v,initial=false,tau=.035){if(targets.get(p)===v)return;targets.set(p,v);if(initial)p.setValueAtTime(v,ctx.currentTime);else p.setTargetAtTime(v,ctx.currentTime,tau);},dispose(){for(const n of sources)n.stop();for(const n of nodes)n.disconnect();}};}
function mixGraph(ctx){const g=graph(ctx),input=g.gain(),output=g.gain(),dry=g.gain(),wet=g.gain(0),tone=g.node('createBiquadFilter');tone.type='highshelf';tone.frequency.value=900;input.connect(dry);dry.connect(output);tone.connect(wet);wet.connect(output);return {...g,input,output,dry,wet,tone,setMix(s,initial=false){g.smooth(dry.gain,Math.cos(s.space*Math.PI/2),initial);g.smooth(wet.gain,Math.sin(s.space*Math.PI/2),initial);g.smooth(tone.gain,s.tone<.5?(s.tone-.5)*42:(s.tone-.5)*18,initial);}};}
// Six independent damped combs, followed by all-pass diffusion and early reflections.
// Independent feedback loops avoid browser-dependent compound-cycle rendering.
export function roomReverb(ctx,raw={}){
 const g=mixGraph(ctx),split=g.node('createChannelSplitter',2),merge=g.node('createChannelMerger',2);g.input.channelCount=2;g.input.channelCountMode='explicit';g.input.connect(split);merge.connect(g.tone);
 const lengths=[.0197,.0239,.0293,.0317,.0371,.0437];
 const lines=lengths.map((time,i)=>{const feed=g.gain(),delay=g.node('createDelay',.1),damp=g.node('createBiquadFilter'),feedback=g.gain(),injection=g.gain();delay.delayTime.value=time;damp.type='lowpass';damp.Q.value=-6;split.connect(injection,i%2);injection.connect(feed);feed.connect(delay);delay.connect(damp);damp.connect(feedback);return {feed,damp,feedback,injection,time};});
 for(const line of lines)line.feedback.connect(line.feed);
 for(let c=0;c<2;c++){
  const sum=g.gain();for(let i=0;i<lines.length;i++){const gain=g.gain((c===0||i%2===0?1:-1)*.3);lines[i].damp.connect(gain);gain.connect(sum);}
  let last=sum;for(const time of [.0047,.0017]){const feed=g.gain(),delay=g.node('createDelay',.02),feedback=g.gain(.55),direct=g.gain(-.55),out=g.gain();delay.delayTime.value=time*(c?1.13:1);last.connect(feed);feed.connect(delay);delay.connect(feedback);feedback.connect(feed);feed.connect(direct);direct.connect(out);delay.connect(out);last=out;}
  last.connect(merge,0,c);
 }
 for(const [i,time]of [.008,.013,.021,.034].entries()){const delay=g.node('createDelay',.1),gain=g.gain(.16/(1+i*.35));delay.delayTime.value=time;split.connect(delay,i%2);delay.connect(gain);gain.connect(merge,0,i%2);}
 const set=(raw,initial=false)=>{const s=reverbSettings(raw);g.setMix(s,initial);for(const line of lines){const feedback=Math.min(.98,Math.pow(.001,line.time/(s.decay*.65)));g.smooth(line.feedback.gain,feedback,initial,.07);g.smooth(line.injection.gain,Math.sqrt(1-feedback*feedback)*.72,initial,.07);g.smooth(line.damp.frequency,1800*Math.pow(5,s.tone),initial,.045);}};set(raw,true);return {...g,set};
}
// Two dispersive feedback waveguides; all-pass phase dispersion creates the spring chirp.
export function springReverb(ctx,raw={}){
 const g=mixGraph(ctx),split=g.node('createChannelSplitter',2),merge=g.node('createChannelMerger',2);g.input.channelCount=2;g.input.channelCountMode='explicit';g.input.connect(split);merge.connect(g.tone);
 const tanks=[.0373,.0469].map((time,c)=>{
  const feed=g.gain(),injection=g.gain(),delay=g.node('createDelay',.1),hp=g.node('createBiquadFilter'),lp=g.node('createBiquadFilter'),feedback=g.gain();delay.delayTime.value=time;hp.type='highpass';hp.frequency.value=110;hp.Q.value=-6;lp.type='lowpass';lp.Q.value=-6;
  split.connect(injection,c);injection.connect(feed);feed.connect(delay);let last=delay;
  for(const [i,hz]of [160,390,970,2400,4300].entries()){const ap=g.node('createBiquadFilter');ap.type='allpass';ap.frequency.value=hz*(c?1.13:1);ap.Q.value=.65+i*.07;last.connect(ap);last=ap;}
  last.connect(hp);hp.connect(lp);lp.connect(feedback);feedback.connect(feed);const out=g.gain(1);lp.connect(out);out.connect(merge,0,c);
  const lfo=g.node('createOscillator'),depth=g.gain(.00009);lfo.frequency.value=c?.41:.31;lfo.connect(depth);depth.connect(delay.delayTime);lfo.start();g.sources.push(lfo);
  return {time,injection,feedback,lp};
 });
 const set=(raw,initial=false)=>{const s=reverbSettings(raw);g.setMix(s,initial);for(const tank of tanks){const feedback=Math.min(.975,Math.pow(.001,tank.time/s.decay));g.smooth(tank.feedback.gain,feedback,initial,.08);g.smooth(tank.injection.gain,Math.sqrt(1-feedback*feedback)*1.1,initial,.08);g.smooth(tank.lp.frequency,2100*Math.pow(3.5,s.tone),initial,.045);}};set(raw,true);return {...g,set};
}
export function reverseImpulse(rate,length){
 const n=Math.ceil(rate*(length+.04)),arrays=[new Float32Array(n),new Float32Array(n)];
 for(let c=0;c<2;c++){let seed=43013+c*131,lp=0;const a=arrays[c];for(let i=0;i<n;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const noise=seed/4294967296*2-1;lp+=.18*(noise-lp);const t=i/rate,build=Math.pow(Math.min(1,t/length),2.8),end=t<=length?1:Math.max(0,1-(t-length)/.04);a[i]=(lp*.85+noise*.15)*build*end;}}
 return arrays;
}
// Causal preverb: buffer the direct sound by LENGTH so the rising response leads it.
// This does NOT predict future input or anticipate the undelayed transport.
export function reverseReverb(ctx,raw={}){
 const g=graph(ctx),input=g.gain(),output=g.gain(),bypass=g.gain(),effect=g.gain(),dry=g.gain(),wet=g.gain(),tone=g.node('createBiquadFilter');tone.type='highshelf';tone.frequency.value=900;input.connect(bypass);bypass.connect(output);dry.connect(effect);tone.connect(wet);wet.connect(effect);effect.connect(output);
 const directTaps=[0,1].map(()=>{const delay=g.node('createDelay',8.1),gain=g.gain(0);input.connect(delay);delay.connect(gain);gain.connect(dry);return {delay,gain};});
 let state=reverbSettings(raw),current,retiring=null,timer,cleanup,disposed=false,worker,workerURL,request=0,busy=false;const cache=new Map();
 const length=()=>Math.round(state.decay*10)/10;
 const destroy=slot=>{if(!slot)return;input.disconnect(slot.conv);slot.conv.disconnect();slot.cloud.disconnect();};
 const install=(seconds,arrays,initial=false)=>{
  if(disposed)return;const buffer=ctx.createBuffer(2,arrays[0].length,ctx.sampleRate);arrays.forEach((a,c)=>buffer.copyToChannel(a,c));
  const conv=ctx.createConvolver(),cloud=ctx.createGain(),tap=initial?0:1-current.tap,{delay,gain:direct}=directTaps[tap];conv.buffer=buffer;delay.delayTime.setValueAtTime(seconds,ctx.currentTime);cloud.gain.value=initial?1:0;if(initial)direct.gain.value=1;input.connect(conv);conv.connect(cloud);cloud.connect(tone);
  // Both delay taps continuously retain input history. Replacing a newly empty
  // delay would insert a hard edge when its first mid-note sample arrived.
  const old=current;current={conv,cloud,direct,tap,length:seconds};if(old){retiring=old;const t=ctx.currentTime;for(const n of [direct,cloud])n.gain.setTargetAtTime(1,t,.12);for(const n of [old.direct,old.cloud])n.gain.setTargetAtTime(0,t,.12);
   const end=t+.9,finish=()=>{if(disposed)return;if(ctx.currentTime<end){cleanup=setTimeout(finish,30);return;}destroy(old);retiring=null;if(current.length!==length())queue();};cleanup=setTimeout(finish,950);}
 };
 const replace=()=>{
  if(disposed||busy||retiring||current.length===length())return;const seconds=length();if(cache.has(seconds)){install(seconds,cache.get(seconds));return;}
  if(!worker){const source=`const reverseImpulse=${reverseImpulse.toString()};onmessage=e=>{const {rate,length,id}=e.data;const arrays=reverseImpulse(rate,length);postMessage({id,length,arrays},arrays.map(a=>a.buffer));};`;workerURL=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));worker=new Worker(workerURL);worker.onmessage=e=>{if(workerURL){URL.revokeObjectURL(workerURL);workerURL=null;}busy=false;if(disposed)return;const {length:seconds,arrays}=e.data;if(seconds===length()){cache.set(seconds,arrays);if(cache.size>3)cache.delete(cache.keys().next().value);install(seconds,arrays);}else queue();};worker.onerror=()=>{if(workerURL){URL.revokeObjectURL(workerURL);workerURL=null;}busy=false;worker.terminate();worker=null;console.warn('Reverse reverb keeps its current buffer after a worker error.');};}
  busy=true;worker.postMessage({rate:ctx.sampleRate,length:seconds,id:++request});
 };
 const queue=()=>{clearTimeout(timer);timer=setTimeout(replace,140);};
 const set=(raw,initial=false)=>{state=reverbSettings({...state,...raw});g.smooth(bypass.gain,state.space===0?1:0,initial);g.smooth(effect.gain,state.space===0?0:1,initial);g.smooth(dry.gain,Math.cos(state.space*Math.PI/2),initial);g.smooth(wet.gain,Math.sin(state.space*Math.PI/2),initial);g.smooth(tone.gain,state.tone<.5?(state.tone-.5)*42:(state.tone-.5)*18,initial);if(current&&current.length!==length()&&state.space>0)queue();};
 install(length(),reverseImpulse(ctx.sampleRate,length()),true);set(raw,true);
 return {input,output,set,get latency(){return state.space>0?current.length:0;},get activeConvolvers(){return 1+Number(!!retiring);},dispose(){disposed=true;worker?.terminate();if(workerURL)URL.revokeObjectURL(workerURL);clearTimeout(timer);clearTimeout(cleanup);destroy(current);destroy(retiring);g.dispose();}};
}
const factories={room:roomReverb,hall:hallReverb,spring:springReverb,reverse:reverseReverb};
// One reusable slot per visited type, at most four during rapid switches. Old inputs
// fade closed; their existing returns drain naturally before disposal.
export function spaceReverb(ctx,raw={}){
 const input=ctx.createGain(),output=ctx.createGain(),slots=new Map();let state=reverbSettings(raw),active,disposed=false;
 const retire=slot=>{clearTimeout(slot.timer);const end=ctx.currentTime+slot.length+1;slot.gate.gain.setTargetAtTime(0,ctx.currentTime,.035);slot.retiring=true;
  const finish=()=>{if(disposed||!slot.retiring)return;if(ctx.currentTime<end){slot.timer=setTimeout(finish,80);return;}input.disconnect(slot.gate);slot.gate.disconnect();slot.effect.dispose();slot.returnGain.disconnect();slots.delete(slot.type);};slot.timer=setTimeout(finish,(slot.length+1)*1000);
 };
 const set=(raw,initial=false)=>{
  state=reverbSettings({...state,...raw});const type=state.reverbType;
  if(!active||active.type!==type){
   if(active)retire(active);let next=slots.get(type);
   if(!next){const effect=factories[type](ctx,state),gate=ctx.createGain(),returnGain=ctx.createGain();gate.gain.value=initial?1:0;input.connect(gate);gate.connect(effect.input);effect.output.connect(returnGain);returnGain.connect(output);next={type,effect,gate,returnGain,length:state.decay,retiring:false};slots.set(type,next);}
   clearTimeout(next.timer);next.retiring=false;next.gate.gain.setTargetAtTime(1,ctx.currentTime,.035);next.returnGain.gain.setTargetAtTime(1,ctx.currentTime,.035);active=next;
  }
  active.length=state.decay;active.effect.set(state);if(state.space===0)for(const slot of slots.values())if(slot!==active)slot.returnGain.gain.setTargetAtTime(0,ctx.currentTime,.025);
 };
 set(raw,true);
 return {input,output,set,get type(){return state.reverbType;},get activeTypes(){return [...slots.keys()];},get latency(){return active.effect.latency||0;},dispose(){disposed=true;for(const s of slots.values()){clearTimeout(s.timer);s.gate.disconnect();s.effect.dispose();s.returnGain.disconnect();}slots.clear();input.disconnect();output.disconnect();}};
}
