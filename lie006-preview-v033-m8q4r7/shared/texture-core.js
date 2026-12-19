// Bounded, audio-derived MK1 textures. Shared by AudioWorklet and fallback.
export const DEFAULT_TEXTURE=Object.freeze({reverse:0,reverseTime:.6,crush:0,drift:0,glitch:0,glitchWet:1,glitchRate:25,glitchRandom:0,space:.18,tone:.5,decay:3.4,stutter:0,stutterMs:60});
export class TextureCore {
 constructor(rate,mode='all'){this.mode=mode;this.rate=rate;this.p={...DEFAULT_TEXTURE};this.s={...DEFAULT_TEXTURE};this.n=mode==='glitch'?1:Math.ceil(rate*12);this.hist=[new Float32Array(this.n),new Float32Array(this.n)];this.recent=[new Float32Array(mode==='reverse'?1:Math.ceil(rate)),new Float32Array(mode==='reverse'?1:Math.ceil(rate))];this.rev=[];this.pos=0;this.phase=0;this.holdBlend=0;
  this.held=false;this.pendingCapture=false;
  this.releaseSamples=Math.max(1,Math.round(rate*.007));this.releaseLeft=0;this.releaseFrom=0;
  this.revNext=0;this.glitchLeft=0;this.glitchNext=rate;this.randomSeed=77123;this.keys=mode==='reverse'?['reverse','reverseTime']:mode==='glitch'?['glitch','glitchRate','glitchRandom','stutter','stutterMs']:['reverse','reverseTime','glitch','glitchRate','glitchRandom','stutter','stutterMs'];this.grainLists=[this.rev];this.holdReader=this.reader();this.glitchIntensity=1;this.autoHeld=false;this.manualHeld=false;this.randomRate=1;this.window=Float32Array.from({length:1025},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/1024));}
 rand(){this.randomSeed=(Math.imul(this.randomSeed,1664525)+1013904223)>>>0;return this.randomSeed/4294967296;}
 set(raw){
  const previous=this.p.glitchWet>0?this.p.glitch:0;
  raw={...raw,...(this.mode==='reverse'?{glitch:0,stutter:0}:this.mode==='glitch'?{reverse:0}:{})};
  for(const k in this.p)if(Number.isFinite(raw[k]))this.p[k]=k==='decay'?Math.max(.5,Math.min(60,raw[k])):k==='reverseTime'?Math.max(.1,Math.min(5,raw[k])):['stutterMs','glitchRate'].includes(k)?Math.max(5,Math.min(250,raw[k])):Math.max(0,Math.min(1,raw[k]));
  // Stop the automatic scheduler even when manual stutter owns the reader.
  // Leave the current audio intact until it has faded back to the input.
  const amount=this.p.glitchWet>0?this.p.glitch:0;
  if(!amount){
   this.glitchLeft=this.glitchNext=0;
   this.randomRate=this.glitchIntensity=1;
  }else if(amount>previous+.001&&this.glitchLeft<=0)this.glitchNext=0;
 }

 read(a,x){x=((x%a.length)+a.length)%a.length;const i=Math.floor(x),f=x-i;return (a[i%a.length]||0)*(1-f)+(a[(i+1)%a.length]||0)*f;}
 spawn(list,reverse=false){if(list.length>=6)return;const len=Math.round(this.rate*(reverse?this.s.reverseTime:.6));list.push({start:this.pos-this.rate*(reverse?.003:.8),age:0,len,rate:reverse?-1:2});}
 windowAt(phase){const x=Math.max(0,Math.min(1,phase))*1024,i=Math.min(1023,Math.floor(x));return this.window[i]+(this.window[i+1]-this.window[i])*(x-i);}
 grain(list,c){let sum=0,weight=0;for(const g of list){const w=this.windowAt(g.age/g.len);sum+=this.read(this.hist[c],g.start+g.age*g.rate)*w;weight+=w;}return sum/Math.max(1,weight);}
 loopSample(a,len,phase){const seam=Math.min(this.rate*.001,len*.2),period=len-seam,p=phase%period,start=a.length-len;if(p<period-seam)return this.read(a,start+seam+p);const mix=(p-period+seam)/seam;return this.read(a,start+seam+p)*(1-mix)+this.read(a,start+p-period+seam)*mix;}
 reader(){return {buffers:[new Float32Array(Math.ceil(this.rate*.25)),new Float32Array(Math.ceil(this.rate*.25))],previous:[new Float32Array(Math.ceil(this.rate*.25)),new Float32Array(Math.ceil(this.rate*.25))],length:this.rate*.06,oldLength:this.rate*.06,phase:0,oldPhase:0,fade:0,total:Math.max(1,Math.round(this.rate*.006))};}
 captureReader(r,source,length){const spare=r.previous;r.previous=r.buffers;r.buffers=spare;r.oldLength=r.length;r.oldPhase=r.phase;r.length=length;r.phase=0;
  // From dry, the attack itself is the crossfade. The last captured
  // fragment may be seconds old and must never be mixed back in.
  r.fade=this.holdBlend>0?r.total:0;
  for(let c=0;c<2;c++){const dest=r.buffers[c],src=source[c],start=((this.pos-dest.length)%src.length+src.length)%src.length,first=Math.min(dest.length,src.length-start);dest.set(src.subarray(start,start+first));if(first<dest.length)dest.set(src.subarray(0,dest.length-first),first);}r.oldBuffers=r.previous;}
 lengthReader(r,length){if(r.fade||Math.abs(length-r.length)<.5)return;r.oldLength=r.length;r.oldPhase=r.phase;r.oldBuffers=r.buffers;r.phase=(r.phase%r.length)/r.length*length;r.length=length;r.fade=r.total;}
 sampleReader(r,c){const next=this.loopSample(r.buffers[c],r.length,r.phase);if(!r.fade)return next;const mix=1-r.fade/r.total;return this.loopSample(r.oldBuffers[c],r.oldLength,r.oldPhase)*(1-mix)+next*mix;}
 advanceReader(r){r.phase++;r.oldPhase++;if(r.fade)r.fade--;}
 process(input,output){
  const frames=output[0].length,amount=this.p.glitchWet>0?this.p.glitch:0;
  // Keep capture history warm while bypassed, without running per-sample
  // modulation/read-head bookkeeping. Closed-form smoothing is the same
  // recurrence; re-enabling an effect retains its full recent audio history.
  if(this.p.reverse+amount+this.p.stutter===0&&this.s.reverse+this.s.glitch+this.s.stutter<=.00001&&this.holdBlend===0){
   for(const k of this.keys){
    const target=k==='glitch'?amount:this.p[k];
    this.s[k]=target+(this.s[k]-target)*Math.pow(1-(k==='stutter'||k==='glitch'||k==='glitchRate'?.006:.001),frames);
   }
   for(let c=0;c<2;c++){const a=input[c]||input[0],b=output[c],hist=this.hist[c],recent=this.recent[c];let h=this.pos%hist.length,r=this.pos%recent.length;for(let i=0;i<frames;i++){const v=a?.[i]??0;hist[h]=v;recent[r]=v;if(b)b[i]=v;if(++h===hist.length)h=0;if(++r===recent.length)r=0;}}
   this.rev.length=0;this.pos+=frames;return;
  }
  for(let i=0;i<frames;i++){
   // Fixed field accesses avoid per-sample property iteration on the audio
   // thread. Keep the exact coefficients, including the slower stutterMs.
   const s=this.s,p=this.p;
   if(this.mode!=='glitch'){
    s.reverse+=(p.reverse-s.reverse)*.001;
    s.reverseTime+=(p.reverseTime-s.reverseTime)*.001;
   }
   if(this.mode!=='reverse'){
    s.glitch+=(amount-s.glitch)*.006;
    s.glitchRate+=(p.glitchRate-s.glitchRate)*.006;
    s.glitchRandom+=(p.glitchRandom-s.glitchRandom)*.001;
    s.stutter+=(p.stutter-s.stutter)*.006;
    s.stutterMs+=(p.stutterMs-s.stutterMs)*.001;
   }
   const active=s.reverse+s.glitch+s.stutter> .00001;
   if(!active&&this.holdBlend===0){for(let c=0;c<2;c++){const v=input[c]?.[i]??input[0]?.[i]??0;this.hist[c][this.pos%this.n]=v;this.recent[c][this.pos%this.recent[c].length]=v;if(output[c])output[c][i]=v;}this.rev.length=0;this.pos++;continue;}

   // One captured-fragment reader serves manual and automatic stutter.
   // Manual input owns it until release; automatic timing pauses underneath.
   const manual=s.stutter>.5,enabled=amount>0;
   let trigger=false;
   if(!manual&&enabled&&this.glitchLeft<=0){
    // Recalculate a shrinking wait immediately when AMOUNT is raised.
    const gap=.012+1.8*Math.pow(1-s.glitch,2);
    if(!this.p.glitchRandom)this.glitchNext=Math.min(this.glitchNext,this.rate*gap);
    if(--this.glitchNext<=0){
     const random=this.p.glitchRandom>.5,a=s.glitch;
     const duration=random?.008*Math.pow(225,this.rand()):.07+.48*a;
     this.glitchLeft=this.rate*duration;
     this.glitchNext=this.rate*(random?(this.rand()<.23?1+this.rand()*5:.015+this.rand()*gap*1.8):gap);
     this.glitchIntensity=random?.75+.25*this.rand():1;
     this.randomRate=random?(.005*Math.pow(50,this.rand())*1000/Math.max(5,s.glitchRate)):1;
     trigger=true;
    }
   }
   const automatic=!manual&&enabled&&this.glitchLeft>0;
   const held=manual||automatic;
   const reader=this.holdReader;
   if(held){
    this.releaseLeft=0;
    const length=(automatic?Math.max(5,Math.min(250,s.glitchRate*this.randomRate)):s.stutterMs)*this.rate/1000;
    if((manual&&!this.manualHeld)||(automatic&&(trigger||this.manualHeld)))this.pendingCapture=true;
    // Do not overwrite either buffer in the middle of a rate crossfade.
    if(this.pendingCapture&&!reader.fade){
     this.captureReader(reader,this.recent,length);
     this.pendingCapture=false;
    }else if(!this.pendingCapture)this.lengthReader(reader,length);
   }else if(this.held){
    // Release the original loop at its existing length. Switching to the
    // manual stutter length here would splice in a different slice of audio.
    this.pendingCapture=false;
    this.releaseFrom=this.holdBlend;this.releaseLeft=this.releaseSamples;
   }
   this.held=held;this.manualHeld=manual;this.autoHeld=automatic;

   if(s.reverse>.001&&(this.revNext=Math.min(this.revNext,this.rate*s.reverseTime*.5))-1<=0){this.spawn(this.rev,true);this.revNext=this.rate*s.reverseTime*.5;}else this.revNext--;

   // Random choices stay fixed per burst; live RATE moves the same reader smoothly.
   let left=0,right=0;
   for(let c=0;c<2;c++){
    const raw=input[c]?.[i]??input[0]?.[i]??0,dry=Number.isFinite(raw)?raw:0;this.hist[c][this.pos%this.n]=dry;
    let v=s.reverse===0?dry:dry*(1-s.reverse)+this.grain(this.rev,c)*s.reverse;
    if(!Number.isFinite(v))v=dry;
    this.recent[c][this.pos%this.recent[c].length]=v;
    if(this.holdBlend>.00001){const held=this.sampleReader(this.holdReader,c);v=v*(1-this.holdBlend)+held*this.holdBlend;}
    if(c===0)left=v;else right=v;
   }
   if(held)this.holdBlend+=((manual?1:this.glitchIntensity)-this.holdBlend)*.01;
   else if(this.releaseLeft>0){
    // Half a Hann window reaches exact dry before the next scheduled burst.
    this.holdBlend=this.releaseFrom*this.windowAt(.5*(--this.releaseLeft)/this.releaseSamples);
   }
   this.phase++;
   output[0][i]=Math.max(-1,Math.min(1,left));if(output[1])output[1][i]=Math.max(-1,Math.min(1,right));
   this.advanceReader(this.holdReader);this.pos++;if(automatic)this.glitchLeft--;
   for(let j=this.rev.length-1;j>=0;j--)if(++this.rev[j].age>=this.rev[j].len)this.rev.splice(j,1);
  }
 }
}
const texturePreparations=new WeakMap();
export async function prepareTextures(ctx){
 if(!ctx.audioWorklet)return;
 // A second PLAY must await registration, not mistake its pending flag for failure.
 if(texturePreparations.has(ctx))return texturePreparations.get(ctx);
 if(ctx._midiumTextures!==undefined)return;
 const ready=(async()=>{ctx._midiumTextures=false;
 const source=`const DEFAULT_TEXTURE=${JSON.stringify(DEFAULT_TEXTURE)};const TextureCore=${TextureCore.toString()};class Processor extends AudioWorkletProcessor{constructor(options){super();this.core=new TextureCore(sampleRate,options.processorOptions?.mode);this.port.onmessage=e=>{if(e.data.dispose)this.dead=true;else this.core.set(e.data);};}process(ins,outs){if(this.dead)return false;this.core.process(ins[0]||[],outs[0]);return true;}}registerProcessor('midium-mk1',Processor);`;
 const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));try{await ctx.audioWorklet.addModule(url);ctx._midiumTextures=true;}catch(e){console.warn('MIDIum uses main-thread audio fallback:',e.message);}finally{URL.revokeObjectURL(url);}
 })();texturePreparations.set(ctx,ready);return ready;
}
export function textureStage(ctx,settings=DEFAULT_TEXTURE,onStatus=()=>{},mode='all'){
 const input=ctx.createGain(),output=ctx.createGain(),dry=ctx.createGain(),wet=ctx.createGain();input.connect(dry);dry.connect(output);wet.connect(output);
 let node,core,state={...DEFAULT_TEXTURE,...settings},initial=true,disposed=false,retries=0,retryTimer,failed=false,lastActive=null;
 // Keep the two gains complementary. A finite ramp lands on exactly
 // 100% dry, even after several adjustments within the same audio block.
 const ramp=.016;
 let startTime=0,startMix=0;
 function blend(active){
  const mix=active?(mode==='glitch'?Math.max(0,Math.min(1,state.glitchWet??1)):1):0;
  if(mix===lastActive)return;
  const now=ctx.currentTime;
  if(initial){
   dry.gain.value=1-mix;wet.gain.value=mix;
   startMix=mix;
  }else if(mode==='glitch'){
   const progress=Math.min(1,Math.max(0,(now-startTime)/ramp));
   startMix+=(lastActive-startMix)*progress;
   for(const [param,from,to] of [[dry.gain,1-startMix,1-mix],[wet.gain,startMix,mix]]){
    param.cancelScheduledValues(now);
    param.setValueAtTime(from,now);
    param.linearRampToValueAtTime(to,now+ramp);
   }
  }else{
   dry.gain.setTargetAtTime(1-mix,now,.008);
   wet.gain.setTargetAtTime(mix,now,.008);
  }
  startTime=now;lastActive=mix;
 }
 const detach=()=>{if(!node)return;input.disconnect(node);node.disconnect();node.onprocessorerror=null;if(core)node.onaudioprocess=null;else{node.port.postMessage({dispose:true});node.port.close();}node=null;};
 const recover=()=>{if(disposed)return;failed=true;blend(false);onStatus('Audio effect interrupted; restoring sound.');clearTimeout(retryTimer);retryTimer=setTimeout(()=>{if(disposed)return;detach();if(++retries>2){onStatus('Texture processor unavailable. Dry audio continues; press STOP then PLAY to retry.',true);return;}try{create();failed=false;set(state,true);onStatus('Audio recovered.');}catch(e){onStatus('Texture processor unavailable. Dry audio continues; press STOP then PLAY to retry.',true);}},60);};
 const create=()=>{if(ctx._midiumTextures){core=null;node=new AudioWorkletNode(ctx,'midium-mk1',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{mode}});node.onprocessorerror=recover;}else{core=new TextureCore(ctx.sampleRate,mode);node=ctx.createScriptProcessor(2048,2,2);node.onaudioprocess=e=>{try{core.process([e.inputBuffer.getChannelData(0),e.inputBuffer.getChannelData(1)],[e.outputBuffer.getChannelData(0),e.outputBuffer.getChannelData(1)]);}catch(error){recover();}};}input.connect(node);node.connect(wet);};
 // Colour moves also change crush, space and pitch. None of those
 // parameters belongs to the reverse or glitch processor.
 const relevant=mode==='reverse'?['reverse','reverseTime']:mode==='glitch'?['glitch','glitchWet','glitchRandom','glitchRate','stutter','stutterMs']:null;
 const set=(s,force=false)=>{if(!initial&&!force&&(relevant||Object.keys(s)).every(k=>!(k in s)||s[k]===state[k]))return;state={...state,...s};if(failed)return;if(core)core.set(state);else node.port.postMessage(state);blend((mode==='reverse'?['reverse']:mode==='glitch'?['glitch','stutter']:['reverse','glitch','stutter']).some(k=>state[k]>0));initial=false;};
 create();set(settings);
 return {input,output,set,get processor(){return node;},dispose(){disposed=true;clearTimeout(retryTimer);detach();for(const n of [input,output,dry,wet])n.disconnect();}};
}
