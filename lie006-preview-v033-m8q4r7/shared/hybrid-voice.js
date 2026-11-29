import {instrumentPacks,chooseLayers} from './instrument-packs.js';
import {instrumentShape} from './instruments-v02.js';
import {noteCloud,cloudSettings,cloudMix} from './note-cloud.js?v=echo-crush-fix';
const organWaves=new WeakMap(),tapeWaves=new WeakMap();
function tonewheel(ctx){
 if(!organWaves.has(ctx)){
  const imaginary=new Float32Array(17);for(const [h,v] of [[1,.6],[2,1],[3,.35],[4,.7],[6,.25],[8,.15],[10,.08],[12,.05],[16,.04]])imaginary[h]=v;
  organWaves.set(ctx,ctx.createPeriodicWave(new Float32Array(17),imaginary));
 }
 return organWaves.get(ctx);
}
export function hybridNote(ctx,bus,n,p,when,duration,normalization,settings,cloudOptions,pro){
 if(p.unavailable)throw Error(p.name);
 const bank=p.pack?instrumentPacks.banks.get(p.pack):null;
 if(p.pack&&!bank)throw Error('Install and load '+p.name+' before playing');
 const hz=440*2**((n.pitch-69)/12),velocity=Math.max(0,Math.min(127,n.velocity))/127;
 const voice=pro?.voice(bus,{...n,stereoSource:true},hz);if(voice)bus=voice.input;
 const amp=ctx.createGain(),clean=ctx.createGain(),filter=ctx.createBiquadFilter(),nodes=[amp,clean,filter],sources=[],pitched=[],onset=[];
 filter.type='lowpass';filter.Q.value=p.engine==='analogue'?.65:.4;
 filter.frequency.value=Math.min(ctx.sampleRate*.45,(p.cutoff||14000)*(.35+.65*velocity));
 filter.connect(amp);amp.connect(clean);clean.connect(bus);amp.gain.value=0;
 const add=(source,gain=1)=>{const level=ctx.createGain();level.gain.value=gain;source.connect(level);level.connect(filter);nodes.push(source,level);sources.push(source);pitched.push(source);};
 if(bank){
  for(const layer of chooseLayers(bank.samples,n.pitch,n.velocity)){
   const source=ctx.createBufferSource();source.buffer=bank.buffers.get(layer.sample.url);
   source.playbackRate.value=2**((n.pitch-layer.sample.root)/12);
   if(layer.sample.loop){source.loop=true;[source.loopStart,source.loopEnd]=layer.sample.loop;}
   add(source,layer.gain);
  }
 }else if(p.engine==='organ'){
  const source=ctx.createOscillator();source.setPeriodicWave(tonewheel(ctx));source.frequency.value=hz/2;add(source);
  // Key percussion is an original, short third-harmonic envelope.
  const percussion=ctx.createOscillator(),level=ctx.createGain();percussion.frequency.value=hz*3;
  percussion.connect(level);level.connect(filter);nodes.push(percussion,level);sources.push(percussion);pitched.push(percussion);
  level.gain.value=0;onset.push(start=>{level.gain.setValueAtTime(0,start);level.gain.linearRampToValueAtTime(.12*velocity,start+.004);level.gain.exponentialRampToValueAtTime(.0001,start+.12);});
 }else if(p.engine==='tape'){
  const partials=new Float32Array([0,1,.48,.61,.27,.29,.16,.18,.08,.11,.06,.07,.04]);
  if(!tapeWaves.has(ctx))tapeWaves.set(ctx,ctx.createPeriodicWave(new Float32Array(partials.length),partials));const wave=tapeWaves.get(ctx);
  for(const detune of [-5,0,4]){const source=ctx.createOscillator();source.setPeriodicWave(wave);source.frequency.value=hz*2**(detune/1200);add(source,1/3);}
  const wow=ctx.createOscillator(),depth=ctx.createGain();wow.frequency.value=.73;depth.gain.value=2.2;wow.connect(depth);for(const source of pitched)depth.connect(source.detune);nodes.push(wow,depth);sources.push(wow);
 }else{
  for(const detune of [-4,4]){const source=ctx.createOscillator();source.type=p.glass?'triangle':'sawtooth';source.frequency.value=hz*2**(detune/1200);add(source,.5);}
  const cutoff=filter.frequency.value;onset.push(start=>{filter.frequency.setValueAtTime(Math.min(ctx.sampleRate*.45,cutoff*1.7),start);filter.frequency.exponentialRampToValueAtTime(Math.max(100,cutoff),start+.12+.3*(1-velocity));});
 }
 // Anchor every onset after graph construction, including filter/percussion automation.
 when=Math.max(when,ctx.currentTime+256/ctx.sampleRate);for(const start of onset)start(when);
 const off=when+duration,peak=p.gain*normalization*Math.pow(velocity,p.engine==='organ'?.6:1.25);
 let shape=instrumentShape(p,settings),cancelled=false,ended=false,cloud=null,pitch=0,pitchSet=false,points=[],remaining=sources.length,cleanupTimer=null,cloudState=null,cleanTarget=1;
 const at=t=>{if(t<when)return 0;for(let i=1;i<points.length;i++)if(t<=points[i][0]){const [a,x]=points[i-1],[b,y]=points[i];return x+(y-x)*Math.max(0,Math.min(1,(t-a)/(b-a)));}return 0;};
 const cleanup=()=>{if(ended)return;ended=true;clearTimeout(cleanupTimer);cloud?.dispose();voice?.dispose();nodes.forEach(x=>x.disconnect());};
 const finishWhenSilent=()=>{if(remaining>0)return;clearTimeout(cleanupTimer);const left=handle.end-ctx.currentTime;if(left>.005)cleanupTimer=setTimeout(finishWhenSilent,Math.max(10,left*1000));else cleanup();};
 const handle={end:off+shape.release+.02,
  visualNote(t){return ended||cancelled||t<when||t>=off?null:{pitch:n.pitch+pitch,start:when};},
  setPitch(semitones,t=ctx.currentTime,tau=.008){if(ended||cancelled||pitchSet&&semitones===pitch)return;pitchSet=true;pitch=semitones;for(const source of pitched){if(t<=when)source.detune.setValueAtTime(semitones*100,when);else source.detune.setTargetAtTime(semitones*100,t,Math.max(.003,tau));}cloud?.setPitch(semitones,t);},
  update(s,t=ctx.currentTime){
   if(ended||cancelled)return;const next=instrumentShape(p,s);
   if(points.length&&t>=off&&next.release===shape.release)return;shape=next;
   const start=Math.max(when,t),current=points.length?at(start):0;
   const attackEnd=when+shape.attack,held=(p.pack==='rhodes'?peak*Math.exp(-Math.max(0,off-when)/3):peak)*Math.min(1,duration/shape.attack);
   // A short note releases from the level its attack actually reached.
   const desired=time=>time<attackEnd?peak*Math.max(0,(time-when)/shape.attack):peak+(held-peak)*Math.min(1,(time-attackEnd)/Math.max(.000001,off-attackEnd));
   const initial=!points.length;points=[[start,current]];
   if(start<off){if(!initial){const bridge=Math.min(off,start+.012);points.push([bridge,bridge===off?held:desired(bridge)]);}const from=points.at(-1)[0];if(attackEnd>from&&attackEnd<off)points.push([attackEnd,peak]);if(points.at(-1)[0]<off)points.push([off,held]);}
   points.push([Math.max(start+.025,off+shape.release),0]);
   amp.gain.cancelAndHoldAtTime(start);amp.gain.setValueAtTime(current,start);for(const [time,value]of points.slice(1))amp.gain.linearRampToValueAtTime(value,time);
   handle.end=points.at(-1)[0]+.02;for(const source of sources)source.stop(handle.end);
   if(cloud)handle.end=Math.max(handle.end,cloud.envelope({...s,...shape},t));if(!remaining)finishWhenSilent();
  },
  setCloud(raw,t=ctx.currentTime){if(ended||cancelled)return;const s=cloudSettings(raw),amount=s.crush*s.blend;
   if((cloud||amount===0)&&cloudState&&s.crush===cloudState.crush&&s.warmth===cloudState.warmth&&s.grain===cloudState.grain&&s.blend===cloudState.blend)return;cloudState=s;
   if(!cloud&&amount>0&&t<handle.end){cloud=noteCloud(ctx,bus,hz,.13*normalization*velocity,when,off,s);if(cloud)handle.end=Math.max(handle.end,cloud.envelope({...settings,...shape},t));cloud?.setPitch(pitch,t);}
   cloud?.set(s,t);const target=cloudMix(cloud?amount:0).clean;if(target!==cleanTarget){cleanTarget=target;clean.gain.setTargetAtTime(target,Math.max(t,when),.004);}
  },
  cancel(t){if(ended||cancelled)return;cancelled=true;cloud?.cancel(t);amp.gain.cancelAndHoldAtTime(t);amp.gain.linearRampToValueAtTime(0,t+.025);for(const source of sources)source.stop(t+.03);handle.end=t+.03;if(!remaining)finishWhenSilent();}
 };
 for(const source of sources){source.onended=()=>{if(--remaining===0)finishWhenSilent();};source.start(when);}
 handle.update(settings,when);handle.setPitch(settings.pitch||0,when);if(cloudOptions)handle.setCloud(cloudOptions,when);
 return handle;
}
