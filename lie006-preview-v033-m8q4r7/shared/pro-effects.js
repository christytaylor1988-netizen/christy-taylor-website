import {Wobulator} from './wobulator.js?v=interface-v2';
// PRO-only processing. Neutral settings are transparent; exported notes are untouched.
export const PRO_DEFAULTS=Object.freeze({masterFxMix:1,wobTremolo:'on',wobVibrato:'off',wobRate:1,wobDepth:.5,wobSpread:0,wobWet:0,wobDry:1,stereoWidth:.5,stereoPan:0,autoPan:'off',panRate:.2,panDepth:.5,stereoSpread:0});
const limits={masterFxMix:[0,1],wobRate:[.05,12],wobDepth:[0,1],wobSpread:[0,1],wobWet:[0,1],wobDry:[0,1],stereoWidth:[0,1],stereoPan:[-1,1],panRate:[.02,8],panDepth:[0,1],stereoSpread:[0,1]};
export function proSettings(raw={}){const s={...PRO_DEFAULTS};for(const [k,[lo,hi]]of Object.entries(limits))if(Number.isFinite(+raw[k]))s[k]=Math.max(lo,Math.min(hi,+raw[k]));s.autoPan=raw.autoPan==='on'?'on':'off';s.wobTremolo=raw.wobTremolo==='off'?'off':'on';s.wobVibrato='off'; // Legacy setting is accepted but Vibrato is no longer available.
return s;}
// Pitch class plus register gives repeatable placement, independent of loop count.
export const notePosition=pitch=>.55*Math.sin(((Math.round(pitch)%12+12)%12)*Math.PI*7/6)+.45*Math.sin((pitch-60)*.47+.35);
export class ProEffects{
 constructor(ctx,raw={}){
  this.ctx=ctx;this.settings=proSettings(raw);this.voices=new Set();this.targets=new WeakMap();
  const input=ctx.createGain(),split=ctx.createChannelSplitter(2),merge=ctx.createChannelMerger(2),pan=ctx.createStereoPanner();input.channelCount=2;input.channelCountMode='explicit';this.wobulator=new Wobulator(ctx,this.settings);input.connect(this.wobulator.input);this.wobulator.output.connect(split);
  this.matrix=[];for(let from=0;from<2;from++)for(let to=0;to<2;to++){const gain=ctx.createGain();split.connect(gain,from);gain.connect(merge,0,to);this.matrix.push({gain,diagonal:from===to});}merge.connect(pan);
  this.panLFO=ctx.createOscillator();this.panDepth=ctx.createGain();this.panDepth.gain.value=0;this.panLFO.connect(this.panDepth);this.panDepth.connect(pan.pan);this.panQuadrature=ctx.createOscillator();this.panQuadrature.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0,1]),new Float32Array([0,0]),{disableNormalization:true}));const start=ctx.currentTime;this.panLFO.start(start);this.panQuadrature.start(start);
  // Keep shared quadrature phase advancing before the first spatial voice.
  // A disconnected native oscillator can otherwise resume from a frozen phase.
  this.phaseSink=ctx.createGain();this.phaseSink.gain.value=0;this.panQuadrature.connect(this.phaseSink);this.phaseSink.connect(pan);
  this.input=input;this.output=pan;this.nodes=[input,split,merge,pan,this.panLFO,this.panQuadrature,this.panDepth,this.phaseSink,...this.matrix.map(x=>x.gain)];this.set(raw,true);
 }
 smooth(param,value,initial=false,t=this.ctx.currentTime,tau=.018){if(this.targets.get(param)===value)return;this.targets.set(param,value);if(initial)param.setValueAtTime(value,t);else param.setTargetAtTime(value,t,tau);}
 set(raw,initial=false){const previous=this.settings;this.settings=proSettings(raw);this.wobulator.set(this.settings,initial);const s=this.settings,w=s.stereoWidth<=.5?s.stereoWidth*2:1+(s.stereoWidth-.5);
  // Keep the mid signal unchanged: the former width compensation attenuated mono.
  // Limit expansion to 1.5x side energy amplitude; never add time/phase decorrelation.
  for(const {gain,diagonal}of this.matrix)this.smooth(gain.gain,(1+(diagonal?w:-w))*.5,initial);
  this.smooth(this.output.pan,s.stereoPan,initial);this.smooth(this.panLFO.frequency,s.panRate,initial);this.smooth(this.panQuadrature.frequency,s.panRate,initial);
  this.smooth(this.panDepth.gain,s.autoPan==='on'?s.panDepth*(1-s.stereoSpread)*(1-Math.abs(s.stereoPan)):0,initial);
  if(initial||['stereoSpread','autoPan','panDepth'].some(k=>s[k]!==previous[k]))for(const v of this.voices)v.update();
 }
 setWobRate(rate){this.settings.wobRate=rate;this.wobulator.setRate(rate);}
 voice(destination,note,hz){
  const ctx=this.ctx,input=ctx.createGain();
  input.channelCount=note.stereoSource?2:1;input.channelCountMode='explicit';input.gain.value=1;input.connect(destination);
  // A centred voice is an exact identity. Do not render a panner and two
  // audio-rate modulation branches for every voice when spatial spread is off.
  // On first use, insert the old compensated panner at centre before smoothing
  // its position. Keep that graph for the rest of the voice to preserve tails.
  const nodes=[input];let pan,motionSin,motionCos,disposed=false,first=true;
  const v={input,get pan(){return pan;},update:()=>{
   if(disposed)return;const s=this.settings,position=notePosition(note.pitch)*s.stereoSpread*.85,phase=note.pitch*2.399963+(note.echoIndex||0)*1.7;
   // Independent audio-rate orbits, sharing two oscillators rather than one LFO per voice.
   const movement=s.autoPan==='on'?s.panDepth*s.stereoSpread*(1-Math.abs(position))*.9:0;
   if((position!==0||movement!==0)&&!pan){pan=ctx.createStereoPanner();pan.pan.value=0;nodes.push(pan);input.disconnect(destination);if(note.stereoSource)input.connect(pan);else{const compensation=ctx.createGain();compensation.gain.value=Math.SQRT2;input.connect(compensation);compensation.connect(pan);nodes.push(compensation);}pan.connect(destination);}
   if(movement!==0&&!motionSin){motionSin=ctx.createGain();motionCos=ctx.createGain();motionSin.gain.value=0;motionCos.gain.value=0;this.panLFO.connect(motionSin);this.panQuadrature.connect(motionCos);motionSin.connect(pan.pan);motionCos.connect(pan.pan);nodes.push(motionSin,motionCos);}
   if(pan)this.smooth(pan.pan,position,first,ctx.currentTime,.03);if(motionSin){this.smooth(motionSin.gain,Math.cos(phase)*movement,first,ctx.currentTime,.03);this.smooth(motionCos.gain,Math.sin(phase)*movement,first,ctx.currentTime,.03);}
   first=false;
  },dispose:()=>{if(disposed)return;disposed=true;if(motionSin){this.panLFO.disconnect(motionSin);this.panQuadrature.disconnect(motionCos);}nodes.forEach(n=>n.disconnect());this.voices.delete(v);}};
  this.voices.add(v);v.update();return v;
 }
 dispose(){this.wobulator.dispose();for(const v of [...this.voices])v.dispose();this.panLFO.stop();this.panQuadrature.stop();this.nodes.forEach(n=>n.disconnect());}
}
