// PRO Tremolo. Keep the established amplitude modulation and Rate Glide.
export class Wobulator {
 constructor(ctx,s){
  this.ctx=ctx;this.targets=new WeakMap();this.nodes=[];this.sources=[];
  const gain=()=>{const n=ctx.createGain();this.nodes.push(n);return n;};
  this.input=gain();this.input.channelCount=2;this.input.channelCountMode='explicit';this.output=gain();this.dry=gain();this.wet=gain();this.wet.gain.value=0;
  this.input.connect(this.dry);this.dry.connect(this.output);this.wet.connect(this.output);
  const split=ctx.createChannelSplitter(2),merge=ctx.createChannelMerger(2);this.nodes.push(split,merge);this.input.connect(split);merge.connect(this.wet);
  // Shared quadrature sources permit continuous phase changes without restarting oscillators.
  this.lfos=[1,1,2,2].map((multiple,i)=>{const osc=ctx.createOscillator();if(i%2)osc.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0,1]),new Float32Array([0,0]),{disableNormalization:true}));this.nodes.push(osc);this.sources.push(osc);return {osc,multiple};});
  this.drift=ctx.createOscillator();this.drift.frequency.value=.113;this.driftGain=gain();this.driftGain.gain.value=0;this.drift.connect(this.driftGain);for(const {osc}of this.lfos)this.driftGain.connect(osc.detune);this.nodes.push(this.drift);this.sources.push(this.drift);
  this.channels=[0,1].map(ch=>{
   const mod=gain(),weights=this.lfos.map(({osc})=>{const g=gain();g.gain.value=0;osc.connect(g);g.connect(mod);return g;});
   const trem=gain(),tremDepth=gain();tremDepth.gain.value=0;
   split.connect(trem,ch);mod.connect(tremDepth);tremDepth.connect(trem.gain);trem.connect(merge,0,ch);
   return {weights,trem,tremDepth};
  });
  this.set(s,true);const when=ctx.currentTime;for(const source of this.sources)source.start(when);
 }
 smooth(p,v,initial,tau=.025){if(this.targets.get(p)===v)return;this.targets.set(p,v);if(initial)p.setValueAtTime(v,this.ctx.currentTime);else p.setTargetAtTime(v,this.ctx.currentTime,tau);}
 set(s,initial=false){
  const rate=s.wobRate,depth=s.wobDepth,trem=s.wobTremolo==='on'?depth:0;
  this.smooth(this.dry.gain,s.wobDry,initial);this.smooth(this.wet.gain,s.wobWet,initial);
  this.depth=depth;this.setRate(rate,initial);
  this.smooth(this.driftGain.gain,depth*4,initial,.12);
  this.channels.forEach((channel,ch)=>{
   const phase=(ch?1:-1)*s.wobSpread*Math.PI/3;
   const weights=[.94*Math.cos(phase),.94*Math.sin(phase),.06*Math.cos(2*phase),.06*Math.sin(2*phase)];channel.weights.forEach((g,i)=>this.smooth(g.gain,weights[i],initial,.045));
   this.smooth(channel.trem.gain,1-trem*.5,initial);this.smooth(channel.tremDepth.gain,trem*.5,initial);
  });
 }
 // A lightweight rate-only path: Glide never rebuilds the graph or updates other effects.
 setRate(rate,initial=false){
  for(const {osc,multiple}of this.lfos)this.smooth(osc.frequency,rate*multiple,initial,.045);
 }
 dispose(){for(const source of this.sources)source.stop();for(const node of this.nodes)node.disconnect();}
}
