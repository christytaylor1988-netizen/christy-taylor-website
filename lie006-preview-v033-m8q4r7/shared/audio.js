import {spatialRoutes} from './spatial-routes.js';
import {retirePlayback} from './playback-tail.js';
import {DisplayPitch,originalNotes} from './note-display.js';
import {evolveOffsets,evolvedSettings} from './evolve.js';
import {HarmonyTimeline} from './harmony-timeline.js';
import {masterFilter,FILTER_DEFAULTS} from './master-filter.js';
import {echoReturn} from './echo-return.js';
import {randomVelocity} from './expression.js';
import {hybridNote} from './hybrid-voice.js';
import {instrumentPacks} from './instrument-packs.js';
import {echoVoice,ECHO_INSTRUMENTS} from './echo-instruments.js?v=stereo-echo';
import {ProEffects,PRO_DEFAULTS,proSettings} from './pro-effects.js?v=interface-v2';
import {noteCloud,cloudSettings,cloudMix,prepareClouds} from './note-cloud.js?v=echo-crush-fix';
import {DEFAULT_ECHO,echoSettings,echoPitch,echoAttenuation,echoFragment,echoSpacing,echoJitter} from './pitch-echo.js?v=stereo-echo';
import {spaceReverb} from './space-reverb.js?v=pro-reverb-touch';
import {DEFAULT_TEXTURE,prepareTextures,textureStage} from './texture-core.js?v=aligned-v15';
import {PPQ,INSTRUMENTS,maxPolyphony,scaleComposition} from './events.js?v=aligned-v15';
// Playback-only settings: never written into the composition or exported notes.
export const DEFAULT_SOUND=Object.freeze({attack:.175,decay:.35,sustain:.35,release:1.25,hall:0,chorus:0,pitch:0});
export function soundSettings(s={}){
  const ranges={attack:[.001,2],decay:[.01,3],sustain:[0,1],release:[.01,6],hall:[0,1],chorus:[0,1],pitch:[-12,12]};
  return Object.fromEntries(Object.entries(ranges).map(([k,[lo,hi]])=>[k,Math.max(lo,Math.min(hi,Number.isFinite(s[k])?s[k]:DEFAULT_SOUND[k]))]));
}
// Live pitch/mix targets use setTargetAtTime: a completed ramp has no new start
// anchor after cancelAndHoldAtTime, so another ramp could jump from a past event.
// Two short modulated delays; independent slow drift avoids a rigid, shared wobble.
export function woozyChorus(ctx,amount=0){
  const input=ctx.createGain(),output=ctx.createGain(),dry=ctx.createGain(),wet=ctx.createGain(),merger=ctx.createChannelMerger(2),split=ctx.createChannelSplitter(2),nodes=[input,output,dry,wet,merger,split],lfos=[],depths=[];
  input.channelCount=2;input.channelCountMode='explicit';input.connect(split);input.connect(dry);dry.connect(output);merger.connect(wet);wet.connect(output);
  for(let channel=0;channel<2;channel++){
    const delay=ctx.createDelay(.06);delay.delayTime.value=.018+channel*.003;split.connect(delay,channel);delay.connect(merger,0,channel);nodes.push(delay);
    for(let layer=0;layer<2;layer++){
      const lfo=ctx.createOscillator(),depth=ctx.createGain(),phase=channel*1.7+layer*.8;
      lfo.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0,Math.sin(phase)]),new Float32Array([0,Math.cos(phase)])));
      lfo.frequency.value=layer===0?.23+channel*.047:.041+channel*.013;
      lfo.connect(depth);depth.connect(delay.delayTime);lfo.start();lfos.push(lfo);depths.push({param:depth.gain,depth:layer===0?.0045:.002});nodes.push(lfo,depth);
    }
  }
  const setAmount=(raw,initial=false)=>{const a=Math.max(0,Math.min(1,raw)),t=ctx.currentTime;
    for(const [param,value]of [[dry.gain,1-.42*a],[wet.gain,.55*a],...depths.map(d=>[d.param,d.depth*a])]){
      if(initial)param.value=value;else param.setTargetAtTime(value,t,.012);
    }
  };
  setAmount(amount,true);return {input,output,setAmount,dispose(){lfos.forEach(lfo=>lfo.stop());nodes.forEach(n=>n.disconnect());}};
}
// Playback-only master settings: the composition and export modules never see EQ.
export const DEFAULT_EQ=Object.freeze({low:0,mid:0,high:0});
export function eqSettings(settings={}){
  return Object.fromEntries(Object.keys(DEFAULT_EQ).map(k=>[k,Number.isFinite(settings[k])?Math.max(-12,Math.min(12,settings[k])):0]));
}
export function masterEQ(ctx,settings=DEFAULT_EQ){
  const low=ctx.createBiquadFilter(),mid=ctx.createBiquadFilter(),high=ctx.createBiquadFilter();
  low.type='lowshelf';low.frequency.value=200;
  mid.type='peaking';mid.frequency.value=1000;mid.Q.value=.7;
  high.type='highshelf';high.frequency.value=4000;
  low.connect(mid);mid.connect(high);
  let previousEQ={};const set=(raw,initial=false)=>{const values=eqSettings(raw),t=ctx.currentTime;
    for(const [key,node] of Object.entries({low,mid,high})){if(!initial&&values[key]===previousEQ[key])continue;previousEQ[key]=values[key];
      if(initial)node.gain.value=values[key];
      else node.gain.setTargetAtTime(values[key],t,.008);
    }
  };
  set(settings,true);return {input:low,output:high,set,dispose(){low.disconnect();mid.disconnect();high.disconnect();}};
}
// Digital delay is audio-only; its fixed-size buffer never changes the note data.
export const DEFAULT_DELAY=Object.freeze({time:.35,mix:0,feedback:.35});
export function delaySettings(raw={}){
  const ranges={time:[.01,2.5],mix:[0,1],feedback:[0,1]};
  return Object.fromEntries(Object.entries(ranges).map(([k,[lo,hi]])=>[k,Math.max(lo,Math.min(hi,Number.isFinite(raw[k])?raw[k]:DEFAULT_DELAY[k]))]));
}
export function digitalDelay(ctx,settings=DEFAULT_DELAY){
 const input=ctx.createGain(),output=ctx.createGain(),dry=ctx.createGain(),wet=ctx.createGain(),sum=ctx.createGain(),dc=ctx.createBiquadFilter(),guard=ctx.createWaveShaper(),feedback=ctx.createGain(),returnBus=ctx.createGain(),feedbackHP=ctx.createBiquadFilter(),feedbackLP=ctx.createBiquadFilter();
 dc.type='highpass';dc.frequency.value=8;dc.Q.value=-6;
 const curve=new Float32Array(8193);for(let i=0;i<curve.length;i++){const x=i/(curve.length-1)*2-1;curve[i]=Math.abs(x)<=.5?x:Math.sign(x)*(.5+.48*Math.tanh((Math.abs(x)-.5)/.48));}guard.curve=curve;
 input.connect(dry);dry.connect(output);input.connect(sum);sum.connect(dc);dc.connect(guard);returnBus.connect(wet);wet.connect(output);returnBus.connect(feedback);feedback.connect(feedbackHP);feedbackHP.type='highpass';feedbackHP.frequency.value=45;feedbackHP.Q.value=-6;feedbackHP.connect(feedbackLP);feedbackLP.type='lowpass';feedbackLP.frequency.value=8500;feedbackLP.Q.value=-6;feedbackLP.connect(sum);
 const taps=[0,1].map(()=>{const delay=ctx.createDelay(2.5),gain=ctx.createGain();gain.gain.value=0;guard.connect(delay);delay.connect(gain);gain.connect(returnBus);return {delay,gain,time:null};});
 let state=delaySettings(settings),active=0,busy=false,timer,disposed=false;const previous=new Map();
 taps[0].time=state.time;taps[0].delay.delayTime.value=state.time;taps[0].gain.gain.value=1;
 const changeTime=()=>{if(disposed||busy||taps[active].time===state.time)return;const old=taps[active],next=taps[1-active],t=ctx.currentTime;busy=true;
  // Move only a silent read head. Sweeping a live delay read head was producing pitch/alias bursts.
  next.time=state.time;next.delay.delayTime.setValueAtTime(state.time,t);next.gain.gain.setValueAtTime(0,t);next.gain.gain.linearRampToValueAtTime(1,t+.035);old.gain.gain.setValueAtTime(1,t);old.gain.gain.linearRampToValueAtTime(0,t+.035);active=1-active;
  const end=t+.035;const finish=()=>{if(disposed)return;if(ctx.currentTime<end){timer=setTimeout(finish,20);return;}busy=false;changeTime();};timer=setTimeout(finish,45);
 };
 const set=(raw,initial=false)=>{state=delaySettings(raw);const t=ctx.currentTime;for(const [p,v]of [[dry.gain,1-state.mix],[wet.gain,state.mix],[feedback.gain,Math.min(.9,state.feedback*.9995)]]){if(previous.get(p)===v)continue;previous.set(p,v);if(initial)p.value=v;else{p.cancelAndHoldAtTime(t);p.setTargetAtTime(v,t,.008);}}changeTime();};set(settings,true);
 return {input,output,set,dispose(){if(disposed)return;disposed=true;clearTimeout(timer);output.gain.cancelAndHoldAtTime(ctx.currentTime);output.gain.linearRampToValueAtTime(0,ctx.currentTime+.025);setTimeout(()=>{for(const n of [input,output,dry,wet,sum,dc,guard,feedback,returnBus,feedbackHP,feedbackLP,...taps.flatMap(t=>[t.delay,t.gain])])n.disconnect();},60);}};
}
// Resettable voice-effects stage. STOP clears its tails without destroying the master bus.
function soundStage(ctx,hall,chorus,destination,textures=DEFAULT_TEXTURE,onStatus=()=>{}){
 const input=ctx.createGain(),output=ctx.createGain(),woozy=woozyChorus(ctx,chorus),texture=textureStage(ctx,textures,onStatus,'reverse'),reverb=spaceReverb(ctx,textures);
 input.connect(texture.input);texture.output.connect(woozy.input);woozy.output.connect(reverb.input);reverb.output.connect(output);output.connect(destination);
 return {input,echoInput:woozy.input,setHall(){},setChorus:woozy.setAmount,setTextures(s){texture.set(s);reverb.set(s);},dispose(){output.gain.cancelAndHoldAtTime(ctx.currentTime);output.gain.linearRampToValueAtTime(0,ctx.currentTime+.025);setTimeout(()=>{texture.dispose();woozy.dispose();reverb.dispose();input.disconnect();output.disconnect();},60);}};
}
export function outputBus(ctx,volume=.65,hall=DEFAULT_SOUND.hall,chorus=0,eq=DEFAULT_EQ,delay=DEFAULT_DELAY,textures=DEFAULT_TEXTURE,onStatus=()=>{},recordingTap=null,proSettings=PRO_DEFAULTS){
  // Stable master processing boundary, downstream of the resettable source/delay stages.
  const processingInput=ctx.createGain(),equalizer=masterEQ(ctx,eq),cleanEQ=masterEQ(ctx,eq),cleanInput=ctx.createGain(),cleanMix=ctx.createGain(),processedMix=ctx.createGain(),compressor=ctx.createDynamicsCompressor(),limit=ctx.createWaveShaper(),out=ctx.createGain(),playbackFade=ctx.createGain();
  compressor.threshold.value=-14;compressor.knee.value=15;compressor.ratio.value=8;compressor.attack.value=.003;compressor.release.value=.1;
  const curve=new Float32Array(4097);for(let i=0;i<curve.length;i++){const x=i/(curve.length-1)*2-1;curve[i]=Math.abs(x)<.8?x:Math.sign(x)*(.8+.2*Math.tanh((Math.abs(x)-.8)/.2));}limit.curve=curve;
  // Mobile output: +15% before compression/limiting; final trim keeps 10% peak headroom.
  // EQ covers dry sound AND effect returns, before the original protection stages.
  const filter=masterFilter(ctx),echoOnly=echoReturn(ctx);const pro=new ProEffects(ctx,proSettings);processingInput.connect(equalizer.input);equalizer.output.connect(pro.input);pro.output.connect(processedMix);processedMix.connect(filter.input);cleanInput.connect(cleanEQ.input);cleanEQ.output.connect(cleanMix);cleanInput.gain.value=1.4*1.15;filter.output.connect(compressor);compressor.connect(limit);limit.connect(out);out.connect(playbackFade);playbackFade.connect(ctx.destination);if(recordingTap)playbackFade.connect(recordingTap);out.gain.value=volume*.9;processingInput.gain.value=1.4*1.15;
  // At 100% FX the clean bank contributes exactly zero. Keep its scheduled
  // envelopes and display gates, but don't pull this silent graph per sample.
  let fxMix=-1,cleanConnected=false,cleanTimer;
  const setFxMix=(value,initial=false)=>{
    const next=Math.max(0,Math.min(1,value));if(next===fxMix)return;
    fxMix=next;clearTimeout(cleanTimer);
    if(next<1&&!cleanConnected){cleanMix.connect(filter.input);cleanConnected=true;}
    const now=ctx.currentTime;
    for(const [param,target]of [[cleanMix.gain,1-next],[processedMix.gain,next]]){
      if(initial)param.value=target;else param.setTargetAtTime(target,now,.025);
    }
    if(next===1&&cleanConnected){
      const detach=()=>{
        if(disposed||fxMix!==1)return;
        if(ctx.currentTime<now+.4){cleanTimer=setTimeout(detach,60);return;}
        cleanMix.disconnect(filter.input);cleanConnected=false;
      };
      cleanTimer=setTimeout(detach,420);
    }
  };
  setFxMix(proSettings.masterFxMix??1,true);
  // Glitch repeats are cut AFTER ambience/delay, so their attacks are not smeared.
  let glitch=textureStage(ctx,textures,onStatus,'glitch'),echo=digitalDelay(ctx,delay);echo.output.connect(glitch.input);glitch.output.connect(processingInput);
  let stage=soundStage(ctx,hall,chorus,echo.input,textures,onStatus),disposed=false;const sourceGain=ctx.createGain(),echoGain=ctx.createGain();sourceGain.connect(stage.input);echoGain.connect(stage.echoInput);echoOnly.output.connect(echoGain);echoGain.gain.value=0;let dryTarget=1,echoTarget=0;
  return {pro,routes:spatialRoutes(pro),filter,echoOnly,cleanInput,setFxMix,get fxMix(){return fxMix;},get mix(){return sourceGain;},get echoInput(){return echoOnly.input;},get droneInput(){return stage.input;},setEchoLevels(dry,level){const t=ctx.currentTime;if(dry!==dryTarget){dryTarget=dry;sourceGain.gain.cancelAndHoldAtTime(t);sourceGain.gain.setTargetAtTime(dry,t,.008);}if(level!==echoTarget){echoTarget=level;echoGain.gain.cancelAndHoldAtTime(t);echoGain.gain.setTargetAtTime(level,t,.008);}},processingInput,out,playbackFade,setEQ(settings){equalizer.set(settings);cleanEQ.set(settings);},
    setTextures(settings){textures={...DEFAULT_TEXTURE,...settings};stage.setTextures(textures);glitch.set(textures);},
    setDelay(settings){delay=delaySettings(settings);echo.set(delay);},
    setHall(amount){hall=amount;stage.setHall(amount);},
    setChorus(amount){chorus=amount;stage.setChorus(amount);},
    clear(){if(disposed)return;stage.dispose();echo.dispose();glitch.dispose();glitch=textureStage(ctx,textures,onStatus,'glitch');glitch.output.connect(processingInput);echo=digitalDelay(ctx,delay);echo.output.connect(glitch.input);stage=soundStage(ctx,hall,chorus,echo.input,textures,onStatus);sourceGain.disconnect();echoGain.disconnect();sourceGain.connect(stage.input);echoGain.connect(stage.echoInput);},
    dispose(){if(disposed)return;disposed=true;clearTimeout(cleanTimer);stage.dispose();echo.dispose();glitch.dispose();out.gain.cancelAndHoldAtTime(ctx.currentTime);out.gain.linearRampToValueAtTime(0,ctx.currentTime+.025);setTimeout(()=>{pro.dispose();filter.dispose();echoOnly.dispose();equalizer.dispose();cleanEQ.dispose();for(const n of [cleanInput,cleanMix,processedMix,processingInput,compressor,limit,out,playbackFade,sourceGain,echoGain])n.disconnect();},60);}
  };
}
const voiceWaves=new WeakMap();
function voiceWave(ctx,instrument){
 let waves=voiceWaves.get(ctx);if(!waves){waves=new Map();voiceWaves.set(ctx,waves);}
 if(!waves.has(instrument)){const p=typeof instrument==='object'?instrument:INSTRUMENTS[instrument],real=new Float32Array(p.partials.length+1),imag=new Float32Array(real.length);p.partials.forEach((v,i)=>imag[i+1]=v);waves.set(instrument,ctx.createPeriodicWave(real,imag));}
 return waves.get(instrument);
}
function prepareVoiceWaves(ctx){
 // First-time waveform compilation belongs before transport scheduling, not in
 // an instrument change while a dense batch of echoes is already due.
 INSTRUMENTS.forEach((p,i)=>{if(!p.engine)voiceWave(ctx,i);});
 for(const p of Object.values(ECHO_INSTRUMENTS))if(p.source!==undefined&&!INSTRUMENTS[p.source]?.engine)voiceWave(ctx,p.source);
}
export function synthNote(ctx,bus,n,instrument,when,duration,normalization=1,settings=DEFAULT_SOUND,cloudOptions=null,pro=null){
  const descriptor=typeof instrument==='object'?instrument:INSTRUMENTS[instrument];
  if(descriptor?.engine)return hybridNote(ctx,bus,n,descriptor,when,duration,normalization,settings,cloudOptions,pro);
  const p=typeof instrument==='object'?instrument:INSTRUMENTS[instrument],osc=ctx.createOscillator(),amp=ctx.createGain(),nodes=[osc,amp],sources=[osc],pitchSources=[osc];
  const hz=440*2**((n.pitch-69)/12);
  const proVoice=pro?.voice(bus,n,hz);if(proVoice)bus=proVoice.input;
  osc.setPeriodicWave(voiceWave(ctx,instrument));
  const peak=.13*normalization*n.velocity/127;let off=when+duration,cloudAmount=0,fmDepth=null;let points=[],ended=false,cancelled=false,cloud=null,lastShape=settings,lastSemitones=soundSettings(settings).pitch,pitchApplied=false,cleanTarget=1;const clean=ctx.createGain();nodes.push(clean);
  // A queued oscillator must remain silent before its envelope begins.
  amp.gain.value=0;
  const held=(t,s)=>{const age=t-when;if(age<=0)return 0;if(age<s.attack)return peak*age/s.attack;if(age<s.attack+s.decay)return peak*(1-(1-s.sustain)*(age-s.attack)/s.decay);return peak*s.sustain;};
  const valueAt=t=>{if(!points.length||t<points[0][0])return 0;for(let i=1;i<points.length;i++)if(t<=points[i][0]){const [a,x]=points[i-1],[b,y]=points[i];return x+(y-x)*(t-a)/(b-a);}return points.at(-1)[1];};
  const handle={end:0,visualNote(time){return ended||cancelled||time<when||time>=off?null:{pitch:n.pitch+lastSemitones,start:when};},setCloud(raw,t=ctx.currentTime){if(ended||cancelled)return;const s=cloudSettings(raw),amount=s.crush*s.blend;
    if(!cloud&&amount>0&&t<handle.end){cloud=noteCloud(ctx,bus,hz,peak,when,off,s);if(cloud){cloud.setPitch(lastSemitones,t);handle.end=Math.max(handle.end,cloud.envelope(soundSettings(lastShape),t));for(const source of sources)source.stop(handle.end);}}
    // A cloud can outlive the original amplitude envelope. Bypassing it must
    // hand that remaining release back to the SAME pitched oscillator, not
    // crossfade to an envelope that has already reached zero. Never extend the
    // voice lifetime or retrigger its attack; untouched CRUSH sounds are identical.
    if(cloud&&amount<cloudAmount&&t>=off){
      t=Math.max(t,points[0][0]); // Release may already have scheduled the next block. Earlier samples are no longer in points.
      const tail=cloud.releaseTail(t),level=held(off,soundSettings(lastShape));
      const bridge=Math.min(t+.025,tail.end),current=valueAt(t),target=level*tail.at(bridge);
      if(bridge>t&&target>valueAt(bridge)){
        const next=[[t,current],[bridge,target],...tail.points.filter(([time])=>time>bridge).map(([time,fraction])=>[time,level*fraction])];
        amp.gain.cancelAndHoldAtTime(t);amp.gain.setValueAtTime(current,t);
        for(const [time,value]of next.slice(1))amp.gain.linearRampToValueAtTime(value,time);
        points=next;
      }
    }
    cloudAmount=amount;cloud?.set(s,t);const target=cloudMix(cloud?amount:0).clean;if(target!==cleanTarget){cleanTarget=target;clean.gain.cancelAndHoldAtTime(t);clean.gain.setTargetAtTime(target,t,.004);}
  },setPitch(semitones,t=ctx.currentTime,tau=.008){if(ended||cancelled||pitchApplied&&semitones===lastSemitones)return;pitchApplied=true;lastSemitones=semitones;cloud?.setPitch(semitones,t);const cents=Math.max(-60,Math.min(60,semitones))*100;for(const source of pitchSources){const param=source.detune;if(t<=when){param.cancelScheduledValues(ctx.currentTime);param.setValueAtTime(cents,ctx.currentTime);}else{param.setTargetAtTime(cents,t,Math.max(.003,tau));}}},cancel(t){if(ended||cancelled)return;cancelled=true;cloud?.cancel(t);amp.gain.cancelAndHoldAtTime(t);amp.gain.linearRampToValueAtTime(0,t+.025);for(const source of sources)source.stop(t+.03);handle.end=t+.03;},update(raw,t=ctx.currentTime){
    if(ended||cancelled||t>=handle.end&&points.length)return;
    const previousShape=soundSettings(lastShape);lastShape=raw;const s=soundSettings(raw);if(points.length&&t>=off&&s.release===previousShape.release)return;const initial=!points.length||t<when,start=initial?when:t;
    const current=initial?0:valueAt(t),next=[[start,current]];
    if(start<off){
      if(!initial){const bridge=Math.min(off,start+.012);next.push([bridge,held(bridge,s)]);}
      const from=next.at(-1)[0];for(const x of [when+s.attack,when+s.attack+s.decay])if(x>from&&x<off)next.push([x,held(x,s)]);
      next.push([off,held(off,s)]);
      next.push([off+s.release*.65,held(off,s)*.08],[off+s.release,0]);
    }else {
      // Slider edits must not restart a released voice's lifetime on every event.
      const end=Math.max(start+.012,off+s.release),knee=off+s.release*.65;
      if(knee>start&&knee<end)next.push([knee,Math.min(current,held(off,s)*.08)]);
      next.push([end,0]);
    }
    if(initial)amp.gain.cancelScheduledValues(start);else amp.gain.cancelAndHoldAtTime(start);amp.gain.setValueAtTime(current,start);for(let i=1;i<next.length;i++)amp.gain.linearRampToValueAtTime(next[i][1],next[i][0]);
    points=next;handle.end=Math.max(next.at(-1)[0]+.015,cloud?cloud.envelope(s,t):0);for(const source of sources)source.stop(handle.end);
  }};
  if(p.formants){for(const [frequency,q,level]of p.formants){const filter=ctx.createBiquadFilter(),gain=ctx.createGain();filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=q;gain.gain.value=level;osc.connect(filter);filter.connect(gain);gain.connect(amp);nodes.push(filter,gain);}}else osc.connect(amp);amp.connect(clean);clean.connect(bus);
  if(p.fm){const mod=ctx.createOscillator(),depth=ctx.createGain();mod.frequency.value=hz*p.fm;fmDepth=depth.gain;mod.connect(depth);depth.connect(osc.frequency);sources.push(mod);pitchSources.push(mod);nodes.push(mod,depth);}
  if(p.vibrato){const lfo=ctx.createOscillator(),depth=ctx.createGain();lfo.frequency.value=p.vibrato;depth.gain.value=7;lfo.connect(depth);depth.connect(osc.detune);sources.push(lfo);nodes.push(lfo,depth);}
  // The audio clock keeps advancing while JS constructs voices. Starting a
  // late source against an envelope in the past skips its attack (especially
  // on instrument changes under load). Anchor ALL of this voice's automation
  // together after graph construction, with two render quanta for late notes.
  // Already scheduled, on-time notes retain their exact original timing.
  const now=ctx.currentTime;if(when<=now)when=now+256/ctx.sampleRate;off=when+duration;
  osc.frequency.setValueAtTime(hz*(p.glide||1),when);if(p.glide)osc.frequency.exponentialRampToValueAtTime(hz,when+.035);
  if(fmDepth){fmDepth.setValueAtTime(hz*p.depth,when);fmDepth.exponentialRampToValueAtTime(hz*.02,when+Math.min(.5,duration));}
  // Establish the envelope/lifetime before creating the selected Crush layer.
  // Previously end was still zero here, so static Crush was skipped on every
  // new Classic voice and only a later slider event could activate it.
  for(const source of sources)source.start(when);handle.setPitch(soundSettings(settings).pitch,when);handle.update(settings,when);if(cloudOptions)handle.setCloud(cloudOptions,when);osc.onended=()=>{ended=true;cloud?.dispose();proVoice?.dispose();nodes.forEach(x=>x.disconnect());};return handle;
}
// Deterministic, playback-only scale selection. Amount selects a stable subset of notes.
export function harmonyPitch(note,mode='original',amount=1){
 const scales={pentatonic:[0,2,4,7,9],minor:[0,2,3,5,7,8,10],drone:[0,7]},scale=scales[mode];
 if(!scale||amount<=0)return note.pitch;
 const threshold=((Math.imul(note.pitch+1,73856093)^Math.imul(Math.round(note.start)+1,19349663))>>>0)/4294967296;
 if(threshold>=amount)return note.pitch;
 for(let d=0;d<=12;d++)for(const pitch of [note.pitch-d,note.pitch+d])if(pitch>=0&&pitch<=127&&scale.includes(pitch%12))return pitch;
 return note.pitch;
}
export function dronePitch(c,mode='original',note='auto',octave='low'){
 let pc=Number(note);
 if(note==='auto'){const weights=Array(12).fill(0);for(const n of c?.notes||[])weights[harmonyPitch(n,mode,1)%12]+=Math.max(1,n.duration);pc=weights.indexOf(Math.max(...weights));}
 return ({low:36,mid:48,high:60}[octave]??36)+Math.max(0,Math.min(11,pc||0));
}
// Mobile startup: request media playback rather than iOS's mute-switch-sensitive
// ambient category. Do this and resume synchronously in the PLAY gesture, before
// awaiting worklet registration. No separate unlock button or audible test tone.
export function resumeMobileAudio(ctx){
  try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch(e){/* Optional API; ordinary Web Audio remains available. */}
  const resumed=ctx.resume();
  const unlock=ctx.createBufferSource();unlock.buffer=ctx.createBuffer(1,1,ctx.sampleRate);
  unlock.connect(ctx.destination);unlock.onended=()=>unlock.disconnect();unlock.start();
  return audioReady(resumed,'Audio startup timed out. Press PLAY to retry.').then(()=>{
    if(ctx.state!=='running')throw Error('Audio is '+ctx.state+'. Press PLAY to retry.');
  });
}
function audioReady(promise,message){
  let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),5000);})]).finally(()=>clearTimeout(timer));
}
const densePiano=c=>c.instrument===0&&c.notes.length>=1500;
export class Player{
  constructor(onTick,onEnd){this.onTick=onTick;this.onEnd=onEnd;this.handles=[];this.playing=false;this.volume=.65;this.generation=0;this.pro={...PRO_DEFAULTS};this.sound={...DEFAULT_SOUND};this.eq={...DEFAULT_EQ};this.delay={...DEFAULT_DELAY};this.textures={...DEFAULT_TEXTURE};this.drone={on:false,note:'auto',octave:'low',level:.25,wooze:0};this.speed=1;this.speedMode='time';this.loop=true;this.pitchEcho={...DEFAULT_ECHO};this.echoQueue=[];this.echoHandles=[];this.filter={...FILTER_DEFAULTS};this.velocityAmount=0;this.velocitySeed=9127;this.evolve=0;this.evolveSeed=5107;this.lastEvolution=-Infinity;}
  async recordingInput(){
    const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Context)throw Error('Web Audio is unavailable in this browser.');
    if(this.ctx?.state==='closed'){this.stop(false);this.ctx=null;this.recordTap=null;}
    this.ctx??=new Context({latencyHint:'interactive'});
    const ready=resumeMobileAudio(this.ctx);this.recordTap??=this.ctx.createGain();
    await ready;return this.recordTap;
  }
  async prepareInstruments(main,echo=this.pitchEcho.instrument){
    const other=ECHO_INSTRUMENTS[echo]?.source,ids=[main,other].map(i=>INSTRUMENTS[i]?.pack).filter(Boolean);
    for(const id of new Set(ids))await instrumentPacks.load(id,this.ctx);
    instrumentPacks.retain(ids);
  }
  async play(c,startTick=0){
    this.stop(false);const generation=this.generation;if(this.ctx?.state==='closed'){this.ctx=null;this.recordTap=null;}
    const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Context)throw Error('Web Audio is unavailable in this browser.');
    this.ctx??=new Context({latencyHint:'interactive'});this.recordTap??=this.ctx.createGain();
    await resumeMobileAudio(this.ctx);if(generation!==this.generation)return;
    await audioReady(prepareTextures(this.ctx),'Audio effects could not initialise. Press PLAY to retry.');
    if(generation!==this.generation)return;
    if(this.ctx.state!=='running')throw Error('Audio was interrupted during startup. Press PLAY to retry.');
    await this.prepareInstruments(c.instrument);if(generation!==this.generation)return;
    prepareClouds(this.ctx);prepareVoiceWaves(this.ctx);
    this.bus??=outputBus(this.ctx,this.volume,this.sound.hall,this.sound.chorus,this.eq,this.delay,this.textures,(m,e)=>this.onAudioStatus?.(m,e),this.recordTap,this.pro);
    this.ctx.onstatechange=()=>{if(!this.playing||this.ctx.state==='running')return;this.stop();this.onAudioStatus?.('Audio interrupted. Press PLAY to resume.',true);};
    this.bus.setEchoLevels(this.pitchEcho.dry,this.pitchEcho.level);this.bus.filter.set(this.filter);this.bus.echoOnly.set(this.pitchEcho.reverse,this.pitchEcho.reverseTime);this.c=c;this.harmonyTimeline=new HarmonyTimeline(c.notes,n=>harmonyPitch(n,this.harmonyMode,this.harmonyAmount??0));this.startTick=startTick;
    // Finish the overlap calculation before starting the countdown to
    // the first note. A large initial chord also needs time to queue.
    this.normalize();
    this.evolveOrigin=this.ctx.currentTime;
    this.origin=this.evolveOrigin+(densePiano(c) ? .07 : .035);
    this.lastEvolution=-Infinity;this.index=0;this.cycle=0;this.endAt=this.loop?Infinity:c.end;this.playing=true;
    while(this.index<c.notes.length&&c.notes[this.index].start<startTick)this.index++;
    for(const n of c.notes)if(n.start<startTick&&n.start+n.duration>startTick)this.schedule({...n,start:startTick,duration:n.start+n.duration-startTick});
    this.lastPump=0;this.updateDrone();this.pump();this.timer=setInterval(()=>{try{this.pump();}catch(e){this.stop();this.onAudioStatus?.('Audio stopped: '+e.message+'. Press PLAY to retry.',true);}},25);this.animate();
  }
  normalize(c=this.c,speed=this.speed){
    if(!c)return;
    const tail=this.sound.release*c.tempo*speed*PPQ/60;
    const notes=c.notes.map(n=>({start:n.start,duration:n.duration+tail}));
    let count=this.loop?0:maxPolyphony(notes);
    if(this.loop){let base=0;const edges=[],length=c.end;for(const n of notes){base+=Math.floor(n.duration/length);const rem=n.duration%length,end=n.start+rem;if(rem===0)continue;if(end>length){base++;edges.push([end-length,-1],[n.start,1]);}else edges.push([n.start,1],[end,-1]);}edges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);count=base;for(const [,change]of edges){base+=change;count=Math.max(count,base);}}
    this.normalization=1/Math.sqrt(Math.max(4,count));
  }
  schedule(n){
    n={...n,velocity:randomVelocity(n,this.velocityAmount,this.velocitySeed)};
    if(INSTRUMENTS[this.c.instrument]?.engine){
      this.handles=this.handles.filter(h=>Math.max(h.end,h.original?.end||0)>this.ctx.currentTime);
      while(this.handles.length>=48)this.handles.shift().cancel(this.ctx.currentTime);
    }
    const seconds=60/(this.c.tempo*this.speed*PPQ),when=this.origin+(n.start-this.startTick)*seconds;if(when+n.duration*seconds<this.ctx.currentTime)return;
    const start=Math.max(this.ctx.currentTime,when),h=synthNote(this.ctx,this.bus.mix,n,this.c.instrument,Math.max(this.ctx.currentTime,when+this.textures.drift*.025*Math.sin(n.start*.017)),n.duration*seconds,this.normalization,this.sound,this.textures,this.bus.routes);
    const original=synthNote(this.ctx,this.bus.cleanInput,n,this.c.instrument,start,n.duration*seconds,this.normalization,this.sound);
    // Record the actual source gate, including the render guard on late attacks.
    // A one-column note can start AND finish between two display refreshes.
    const gate=original.visualNote(start+n.duration*seconds*.5);
    h.attackTime=gate?.start??start;
    h.gateSeconds=n.duration*seconds;
    h.noteOff=h.attackTime+h.gateSeconds;
    h.original=original;const cancel=h.cancel;h.cancel=t=>{cancel(t);original.cancel(t);};
    original.setPitch(this.playbackPitch(),start);h.note=n;h.harmony=harmonyPitch(n,this.harmonyMode,this.harmonyAmount??0)-n.pitch;h.startTick=n.start;h.drift=this.textures.drift*1.5*Math.sin(n.start*.003+this.ctx.currentTime*.19);h.setPitch(this.playbackPitch()+h.harmony+h.drift,start);this.handles.push(h);
    if(this.pitchEcho.level>0&&this.pitchEcho.notes>0)this.queueEcho({note:{...n,pitch:n.pitch+h.harmony},when:start+echoSpacing(this.pitchEcho,this.c.tempo,this.speed),duration:n.duration*seconds,instrument:this.c.instrument,repeat:1,normalization:this.normalization,sourceTick:n.start});
  }
  pump(){
    if(!this.playing)return;
    this.updateEvolution();this.bus.filter.tick();
    // A dense roll redraw can delay WebKit's timer by over 300 ms.
    // Prequeue that work on the audio clock. Timing edits still cancel and
    // replace only future attacks. Keep the shorter queue for small rolls.
    const aheadSeconds=densePiano(this.c) ? .36 : .12;
    const nowTick=this.tick();
    if(this.lastPump&&this.ctx.currentTime-this.lastPump>(this.lastLookahead??.12)+.03){
      this.cycle=Math.floor(nowTick/this.c.end);
      this.index=this.c.notes.findIndex(n=>n.start>=nowTick%this.c.end);
      if(this.index<0)this.index=this.c.notes.length;
    }
    this.lastLookahead=aheadSeconds;
    this.lastPump=this.ctx.currentTime;
    const ahead=nowTick+this.c.tempo*this.speed*PPQ/60*aheadSeconds;
    while(this.c.notes.length){
      if(this.index>=this.c.notes.length){const boundary=(this.cycle+1)*this.c.end;if(boundary>=ahead||boundary>=this.endAt)break;this.index=0;this.cycle++;if(this.pendingComposition&&this.loop)this.adoptPending(boundary);if(!this.c.notes.length)break;}
      const n=this.c.notes[this.index],start=n.start+this.cycle*this.c.end;
      if(start>=ahead||start>=this.endAt)break;
      this.schedule({...n,start});this.index++;
    }
    const now=this.ctx.currentTime;
    this.handles=this.handles.filter(h=>Math.max(h.end,h.original?.end||0)>now);
    this.balanceTails(now);
    this.pumpEcho();
  }
  // Dense text + long releases can leave thousands of oscillators running
  // (two layers per key). Only retire quiet tails. Never steal an attack,
  // a held key or a queued note. Both layers use the same 25 ms fade.
  balanceTails(now){
    const budget=256;
    if(this.handles.length<=budget||this.c.instrument!==0)return;
    const {attack,release}=this.sound;
    const tails=[];
    for(const h of this.handles){
      const age=now-h.noteOff;
      if(!(age>.1))continue;
      const u=Math.min(1,age/release);
      const envelope=u<.65?1-.92*u/.65:.08*(1-u)/.35;
      const level=envelope*h.note.velocity*Math.min(1,h.gateSeconds/attack);
      tails.push({h,level});
    }
    const count=Math.min(tails.length,this.handles.length-budget);
    if(!count)return;
    tails.sort((a,b)=>a.level-b.level);
    // Keep WebKit's cancel-and-hold away from the render quantum already
    // in flight. The fade starts at one common future sample on both buses.
    const fadeAt=now+384/this.ctx.sampleRate;
    const retiring=new Set();
    for(let i=0;i<count;i++){
      const h=tails[i].h;
      retiring.add(h);h.cancel(fadeAt);
    }
    this.handles=this.handles.filter(h=>!retiring.has(h));
  }
  // Change the tick grid at the current column. Keep the bus, clock, held
  // voices and releases. Only unsounded lookahead needs new start times.
  changeScale(next){
    if(!this.playing||this.c.unit===next.unit)return;
    const previous=this.c,ratio=next.unit/previous.unit;
    if(this.pendingComposition)this.pendingComposition=scaleComposition(this.pendingComposition,next.scale);
    if(this.pendingVisual){
      next=scaleComposition(previous,next.scale);
      this.pendingVisual={c:next,boundary:this.pendingVisual.boundary*ratio};
    }
    this.retimeQueue(next,this.speed,this.speedMode);
  }
  // Compute the dense overlap sweep before sampling the clock. Hold attacks
  // already committed to the next render quanta, then hand both timing
  // controls to the same queue at the same musical column.
  retimeQueue(next,speed,mode){
    const previous=this.c,ratio=next.unit/previous.unit;
    this.normalize(next,speed);
    if(ratio!==1&&this.harmonyTimeline)
      this.harmonyTimeline.ticks=this.harmonyTimeline.ticks.map(t=>Math.round(t*ratio));
    const now=this.ctx.currentTime;
    // Cancelling and remapping a full piano queue can take more than
    // two render blocks in WebKit. Leave attacks already within the next
    // six blocks alone on dense runs. Only the later gates need requeuing.
    const guard=this.handles.length>=128?768:256;
    const boundary=now+(this.ctx.sampleRate?guard/this.ctx.sampleRate:0);
    const preRoll=boundary<this.origin;
    const tick=this.tick(boundary);
    this.handles=this.handles.filter(h=>{
      if(preRoll||h.startTick>tick){h.cancel(now);return false;}
      if(ratio!==1){
        h.startTick=Math.round(h.startTick*ratio);
        h.note={...h.note,start:h.startTick,duration:Math.round(h.note.duration*ratio)};
      }
      return true;
    });
    this.echoQueue=this.echoQueue.filter(e=>!preRoll&&e.sourceTick<=tick);
    if(ratio!==1)for(const e of this.echoQueue)e.sourceTick=Math.round(e.sourceTick*ratio);
    this.c=next;this.speed=speed;this.speedMode=mode;
    this.startTick=tick*ratio;this.origin=Math.max(boundary,this.origin);
    this.cycle=Math.floor(tick/previous.end);
    this.endAt=this.loop?Infinity:Math.round(this.endAt*ratio);
    const pos=tick%previous.end;
    // Lower bound at startup, upper bound once the gate is committed.
    let lo=0,hi=previous.notes.length;
    while(lo<hi){
      const mid=(lo+hi)>>>1,at=previous.notes[mid].start;
      if(at<pos||(!preRoll&&at===pos))lo=mid+1;
      else hi=mid;
    }
    this.index=lo;
    this.lastPump=now;
    this.pump();
  }
  // A roll edit may change the loop length. Rebase once at the audible
  // position rather than seeking, restarting the transport or replaying
  // the lookahead queue from the previous loop.
  editRoll(next){
    if(!this.playing)return;
    const now=this.ctx.currentTime,oldTick=this.tick(),pos=!this.loop&&oldTick>=this.endAt?this.c.end:oldTick%this.c.end;
    const origin=Math.max(now,this.origin),offset=oldTick-pos;
    const byStart=new Map(next.notes.map(n=>[n.start+':'+n.pitch,n]));
    this.pendingComposition=null;this.pendingVisual=null;
    this.handles=this.handles.filter(h=>{
      const start=h.startTick-offset;
      const n=byStart.get(start+':'+h.note.pitch);
      if(h.startTick>oldTick||now<this.origin||(!n&&start>=0)||
         (n&&n.duration!==h.note.duration&&start+h.note.duration>pos)){
        h.cancel(now);return false;
      }
      h.startTick=start;
      h.note={...h.note,start,id:n?.id};
      return true;
    });
    this.echoQueue=this.echoQueue.filter(e=>e.sourceTick<=oldTick);
    for(const e of this.echoQueue)e.sourceTick-=offset;
    this.c=next;
    this.startTick=pos<next.end?pos:this.loop?pos%next.end:next.end;
    this.origin=origin;this.cycle=0;this.endAt=this.loop?Infinity:next.end;
    this.lastPump=now;
    this.index=next.notes.findIndex(n=>n.start>=this.startTick);
    if(this.index<0)this.index=next.notes.length;
    this.normalize();
    this.harmonyTimeline=new HarmonyTimeline(next.notes,n=>harmonyPitch(n,this.harmonyMode,this.harmonyAmount??0));
    // A note already sounding at the edit boundary must not attack twice.
    while(this.index<next.notes.length&&next.notes[this.index].start===this.startTick){
      const n=next.notes[this.index++];
      if(!this.handles.some(h=>h.note.id===n.id))this.schedule(n);
    }
    this.updateDrone();
    this.pump();
  }
  adoptPending(boundary=null){
    if(this.pendingComposition){this.c=this.pendingComposition;this.pendingComposition=null;this.normalize();this.harmonyTimeline=new HarmonyTimeline(this.c.notes,n=>harmonyPitch(n,this.harmonyMode,this.harmonyAmount??0));this.pendingVisual={c:this.c,boundary:boundary??0};}
    this.flushComposition(boundary===null);
  }
  flushComposition(force=false){if(this.pendingVisual&&(force||this.tick()>=this.pendingVisual.boundary)){const next=this.pendingVisual.c;this.pendingVisual=null;this.onComposition?.(next);}}
  setLoop(on){
    this.loop=!!on;this.normalize();if(!this.playing)return;
    this.endAt=this.loop?Infinity:(Math.floor(this.tick()/this.c.end)+1)*this.c.end;
    if(!this.loop){for(const h of this.handles)if(h.startTick>=this.endAt)h.cancel(this.ctx.currentTime);this.handles=this.handles.filter(h=>h.startTick<this.endAt);this.cycle=Math.min(this.cycle,this.endAt/this.c.end);if(this.cycle===this.endAt/this.c.end)this.index=0;}
    this.pump();
  }
  position(){const t=this.tick();return this.loop||t<this.endAt? t%this.c.end:this.c.end;}
  tick(at=this.ctx.currentTime){return this.startTick+Math.max(0,at-this.origin)*this.c.tempo*this.speed*PPQ/60;}
  animate(){if(!this.playing)return;this.flushComposition();const t=this.tick();this.onTick(this.position());if(t>=this.endAt){clearInterval(this.timer);this.adoptPending();this.playing=false;this.stopDrone();this.echoTimer=setInterval(()=>{try{this.pumpEcho();if(!this.echoQueue.length){clearInterval(this.echoTimer);}}catch(e){clearInterval(this.echoTimer);this.clearEcho();this.onAudioStatus?.('Echo stopped: '+e.message,true);}},25);this.onEnd();return;}this.frame=requestAnimationFrame(()=>this.animate());}
  finishFade(){
    const fading=this.fading;
    this.fading=null;
    fading?.finish();
  }
  releaseTransport(seconds,reset){
    this.adoptPending();
    this.generation++;
    clearInterval(this.timer);clearInterval(this.echoTimer);cancelAnimationFrame(this.frame);
    const bus=this.bus,handles=this.handles,echoes=this.echoHandles,drone=this.droneVoice;
    this.playing=false;this.bus=null;this.handles=[];this.echoHandles=[];this.droneVoice=null;
    this.echoQueue=[];this.nextSparseEcho=-Infinity;this.lastEchoPitch=null;
    if(bus&&this.ctx){
      const now=this.ctx.currentTime,tick=this.c?this.tick():0;
      // Scheduled notes must never make a fresh attack during the tail.
      for(const h of handles)if(h.startTick>tick)h.cancel(now);
      for(const h of echoes)if(h.echoWhen>now)h.cancel(now);
      const tail=retirePlayback(this.ctx,bus,seconds,()=>{
        const t=tail.ctx.currentTime;
        for(const list of [handles,echoes])for(const h of list)if(Math.max(h.end,h.original?.end||0)>t)h.cancel(t);
        if(drone){
          const {osc,gain,lfo,depth,proVoice}=drone;
          osc.onended=()=>{proVoice?.dispose();osc.disconnect();gain.disconnect();lfo.disconnect();depth.disconnect();};
          osc.stop(t);lfo.stop(t);
        }
        if(this.fading===tail)this.fading=null;
      });
      if(seconds>0)this.fading=tail;
    }
    if(reset)this.onTick(0);
    this.onEnd();
  }
  stopWithFade(){
    if(!this.fading)this.releaseTransport(1.5,true);
  }
  stop(reset=true){
    this.finishFade();
    this.releaseTransport(0,reset);
  }
  displayPitch(){this.pitchDisplay??=new DisplayPitch();return this.pitchDisplay.set(this.playbackPitch(),this.ctx?.currentTime||0,!this.playing);}
  soundingNotes(){return !this.playing||!this.ctx?[]:originalNotes(this.handles,this.ctx.currentTime,this.displayPitch());}
  displayNotes(){
    if(!this.playing||!this.ctx)return [];
    const time=this.ctx.currentTime,offset=this.displayPitch();
    const notes=originalNotes(this.handles,time,offset);
    // Give a sub-frame note one brief exposure in its own colour. Do not
    // extend its audio gate or leave a second trail behind the playhead.
    for(const h of this.handles){
      if(time>=h.noteOff&&time-h.attackTime<.055)
        notes.push({pitch:h.note.pitch+offset,start:h.attackTime,noteId:h.note.id});
    }
    return notes;
  }
  playbackPitch(){return this.sound.pitch+(this.speedMode==='pitch'?12*Math.log2(this.speed):0);}
  setSpeed(value,mode=this.speedMode){
    const speed=Number.isFinite(value)?Math.max(.125,Math.min(4,value)):1;if(speed===this.speed&&mode===this.speedMode)return;
    const oldPitch=this.playbackPitch();
    mode=mode==='pitch'?'pitch':'time';
    if(this.playing)this.retimeQueue(this.c,speed,mode);
    else{this.speed=speed;this.speedMode=mode;this.normalize();}
    const pitch=this.playbackPitch();
    if(this.ctx&&oldPitch!==pitch)for(const h of this.handles){
      h.setPitch(pitch+(h.harmony||0)+(h.drift||0));
      h.original?.setPitch(pitch);
    }
  }
  setHarmony(mode,amount){this.harmonyMode=mode;if(this.c)this.harmonyTimeline=new HarmonyTimeline(this.c.notes,n=>harmonyPitch(n,mode,amount));this.updateDrone();this.harmonyAmount=Math.max(0,Math.min(1,amount));if(this.ctx)for(const h of this.handles){h.harmony=harmonyPitch(h.note,mode,this.harmonyAmount)-h.note.pitch;h.setPitch(this.playbackPitch()+h.harmony+(h.drift||0));}}
  setTextures(settings){const before=cloudSettings(this.textures);this.textures={...DEFAULT_TEXTURE,...settings};this.bus?.setTextures(this.textures);const after=cloudSettings(this.textures);if(Object.keys(after).some(k=>after[k]!==before[k]))for(const h of this.handles)h.setCloud(this.textures);}
  // Cloud-only control path: automation never posts to GLITCH or updates reverb.
  setCloudControls(raw){const next=cloudSettings({...this.textures,...raw});if(Object.keys(next).every(k=>next[k]===this.textures[k]))return;Object.assign(this.textures,next);for(const h of this.handles)h.setCloud(this.textures);}
  setDrone(settings){this.drone={...this.drone,...settings};this.updateDrone();}
  updateDrone(){
   if(!this.playing||!this.c?.notes.length){this.stopDrone();return;}
   if(!this.drone.on){if(this.droneVoice){const p=this.droneVoice.gain.gain,t=this.ctx.currentTime;this.droneVoice.targets.set(p,0);p.cancelAndHoldAtTime(t);p.setTargetAtTime(0,t,.015);}return;}
   const ctx=this.ctx,t=ctx.currentTime,hz=440*Math.pow(2,(dronePitch(this.c,this.harmonyMode,this.drone.note,this.drone.octave)+this.sound.pitch-69)/12);
   if(!this.droneVoice){const gain=ctx.createGain(),osc=ctx.createOscillator();osc.type='sine';gain.gain.value=0;osc.frequency.value=hz;osc.connect(gain);const proVoice=this.bus.pro.voice(this.bus.droneInput,{pitch:dronePitch(this.c,this.harmonyMode,this.drone.note,this.drone.octave)},hz);gain.connect(proVoice.input);osc.start();const lfo=ctx.createOscillator(),depth=ctx.createGain();lfo.frequency.value=.19;depth.gain.value=0;lfo.connect(depth);depth.connect(osc.detune);lfo.start();this.droneVoice={osc,gain,lfo,depth,proVoice,baseHz:hz,visualStart:t,targets:new Map()};}
   this.droneVoice.visualPitch=69+12*Math.log2(hz/440);
   const {osc,gain,lfo,depth,targets}=this.droneVoice;
   for(const [param,value,kind,seconds] of [[depth.gain,this.drone.wooze*this.drone.wooze*85,'target',.15],[lfo.frequency,.12+this.drone.wooze*.7,'target',.15],[osc.frequency,hz,'exponential',.12],[gain.gain,Math.max(0,Math.min(1,this.drone.level))*.16,'linear',.08]]){if(targets.get(param)===value)continue;targets.set(param,value);param.setTargetAtTime(value,t,kind==='target'?seconds:seconds/3);}
  }
  stopDrone(){if(!this.droneVoice)return;const {osc,gain,lfo,depth,proVoice}=this.droneVoice;this.droneVoice=null;const t=this.ctx.currentTime;gain.gain.cancelAndHoldAtTime(t);gain.gain.linearRampToValueAtTime(0,t+.05);osc.stop(t+.06);lfo.stop(t+.06);osc.onended=()=>{proVoice?.dispose();osc.disconnect();gain.disconnect();lfo.disconnect();depth.disconnect();};}
  setPitchEcho(s){const old=this.pitchEcho;this.pitchEcho=echoSettings({...old,...s});if(this.playing&&old.frequency!==this.pitchEcho.frequency){const now=this.ctx.currentTime,ratio=old.frequency/this.pitchEcho.frequency;for(const e of this.echoQueue)e.when=now+Math.max(.006,(e.when-now)*ratio);this.echoQueue.sort((a,b)=>a.when-b.when);}this.bus?.setEchoLevels(this.pitchEcho.dry,this.pitchEcho.level);this.bus?.echoOnly.set(this.pitchEcho.reverse,this.pitchEcho.reverseTime);const cloud={crush:this.pitchEcho.crush,warmth:this.textures.warmth,grain:this.textures.grain,blend:1};if(!this.echoCloudState||Object.keys(cloud).some(k=>cloud[k]!==this.echoCloudState[k])){this.echoCloudState=cloud;for(const h of this.echoHandles)h.setCloud(cloud);}if(this.pitchEcho.level===0)this.clearEcho();}
  clearEcho(){if(this.ctx)for(const h of this.echoHandles)h.cancel(this.ctx.currentTime);this.echoHandles=[];this.echoQueue=[];this.nextSparseEcho=-Infinity;this.lastEchoPitch=null;}
  queueEcho(e){if(this.echoQueue.length<256){this.echoQueue.push(e);this.echoQueue.sort((a,b)=>a.when-b.when);}}
  pumpEcho(){const now=this.ctx.currentTime,s=this.pitchEcho;this.echoHandles=this.echoHandles.filter(h=>h.end>now);if(s.level===0)return;
   while(this.echoQueue.length&&this.echoQueue[0].when<now+.12){const e=this.echoQueue.shift();if(e.when<now-.1)continue;
    const fragment=echoFragment(e,s);
    if(fragment&&this.echoHandles.length<64){const n={...e.note,pitch:echoPitch(e.note,e.repeat,s,this.harmonyMode,this.harmonyTimeline?.at(((this.startTick+(e.when-this.origin)*this.c.tempo*this.speed*PPQ/60)%this.c.end+this.c.end)%this.c.end)||0),echoIndex:e.repeat},voice=echoVoice(s.instrument,e.instrument,fragment.shape?{...this.sound,...fragment.shape}:{...this.sound,attack:Math.max(.005,this.sound.attack),release:Math.min(this.sound.release,1.5)},n.pitch+this.sound.pitch),h=synthNote(this.ctx,this.bus.echoInput,n,voice.instrument,Math.max(now,fragment.when),fragment.duration,fragment.normalization*echoAttenuation(s,e.repeat)*voice.gain,voice.shape,{crush:s.crush,warmth:this.textures.warmth,grain:this.textures.grain,blend:1},this.bus.routes);if(s.glide>0&&Number.isFinite(this.lastEchoPitch)){h.setPitch(this.sound.pitch+this.lastEchoPitch-n.pitch,Math.max(now,fragment.when));h.setPitch(this.sound.pitch,Math.max(now,fragment.when)+.001,.01+s.glide*.5);}this.lastEchoPitch=n.pitch;h.echoInstrument=s.instrument;h.echoWhen=fragment.when;h.echoBase=this.sound.pitch;this.echoHandles.push(h);}
    if(e.repeat<s.notes)this.queueEcho({...e,when:e.when+echoSpacing(s,this.c.tempo,this.speed)*echoJitter(e.note,e.repeat,s),repeat:e.repeat+1});
   }
   if(s.wooze>0||this.echoWooze){for(const h of this.echoHandles)h.setPitch(this.sound.pitch+s.wooze*.3*Math.sin((now-h.echoWhen)*2.1),now);}this.echoWooze=s.wooze>0;
  }
  setEvolve(amount){this.evolve=Math.max(0,Math.min(1,amount));if(!this.evolve&&this.bus){this.bus.setChorus(this.sound.chorus);this.bus.setTextures(this.textures);this.bus.filter.set(this.filter);for(const h of this.handles)h.setCloud(this.textures);}this.lastEvolution=-Infinity;}
  updateEvolution(){if(!this.evolve||!this.bus||this.ctx.currentTime-this.lastEvolution<.1)return;this.lastEvolution=this.ctx.currentTime;const offsets=evolveOffsets(this.ctx.currentTime-this.evolveOrigin,this.evolve,this.evolveSeed),effective=evolvedSettings({sound:this.sound,texture:this.textures,filter:this.filter},offsets);this.bus.setChorus(effective.chorus);this.bus.setTextures(effective.texture);if(this.filter.mode!=='off')this.bus.filter.set(effective.filter);for(const h of this.handles)h.setCloud(effective.texture);}
  setFilter(settings){this.filter={...this.filter,...settings};this.bus?.filter.set(this.filter);}
  setDelay(settings){this.delay=delaySettings(settings);this.bus?.setDelay(this.delay);}
  setWobRate(rate){this.pro.wobRate=Math.max(.05,Math.min(12,rate));this.bus?.pro.setWobRate(this.pro.wobRate);this.fading?.bus.pro.setWobRate(this.pro.wobRate);}
  setPro(settings){this.pro=proSettings(settings);this.bus?.pro.set(this.pro);this.bus?.setFxMix(this.pro.masterFxMix);}
  setEQ(settings){this.eq=eqSettings(settings);this.bus?.setEQ(this.eq);}
  dispose(){this.stop();this.bus?.dispose();this.bus=null;return this.ctx?.close();}
  setVolume(v){this.volume=v;if(this.bus)this.bus.out.gain.setTargetAtTime(v*.9,this.ctx.currentTime,.02);}
  setSound(s,fromColour=false){const previous=this.sound;this.sound=soundSettings(s);if(previous.pitch!==this.sound.pitch)this.updateDrone();if(previous.hall!==this.sound.hall)this.bus?.setHall(this.sound.hall);if(previous.chorus!==this.sound.chorus)this.bus?.setChorus(this.sound.chorus);if(previous.pitch!==this.sound.pitch&&this.ctx){const t=this.ctx.currentTime;for(const h of this.handles){h.setPitch(this.playbackPitch()+(h.harmony||0)+(h.drift||0),t);h.original?.setPitch(this.playbackPitch(),t);}for(const h of this.echoHandles)h.setPitch(this.sound.pitch+this.pitchEcho.wooze*.3*Math.sin((t-h.echoWhen)*2.1),t);}if(['attack','decay','sustain','release'].some(k=>previous[k]!==this.sound[k])){if(previous.release!==this.sound.release)this.normalize();if(this.ctx){
      // Edit both layers at one future sample boundary. Never backdate an
      // envelope replacement into a block Safari has already rendered.
      const at=this.ctx.currentTime+384/this.ctx.sampleRate;
      // A continuous hue sweep updates every new attack, but must not
      // re-cut the release of dozens of already fading notes at frame rate.
      // Direct envelope edits still act on the complete set of voices.
      const tick=fromColour&&this.playing?this.tick():0;
      for(const h of this.handles){
        if(fromColour&&h.note&&h.startTick+h.note.duration<=tick)continue;
        h.update(this.sound,at);h.original?.update(this.sound,at);
      }
    }}}
  async retime(c){const tick=this.playing?this.position():0;if(this.pendingComposition||this.pendingVisual){this.adoptPending();c={...this.c,tempo:c.tempo,instrument:c.instrument};this.onComposition?.(c);}if(this.playing)await this.play(c,Math.min(tick,c.end));}
}
