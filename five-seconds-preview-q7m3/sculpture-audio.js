import {AudioEngine} from './audio.js';
import {validateSource} from './model.js';
export class SculptureAudio extends AudioEngine {
 constructor(onState,onMeter){super(onState);this.onMeter=onMeter;this.readyGraph=null;this.preparation=0;this.worker=null;this.wake=null;this.volume=.72;this.telemetry=null;}
 async unlock(){
  try{if(navigator.audioSession&&!this.capturing)navigator.audioSession.type='playback';}catch{}
  const c=await super.unlock();
  if(!c.audioWorklet)throw Error('This prototype needs AudioWorklet. Please use a recent Safari or Chrome over HTTPS.');
  if(!this.readyGraph)this.readyGraph=(async()=>{await this.module(new URL('./limiter-worklet.js',import.meta.url));this.output.disconnect(c.destination);this.safety=new AudioWorkletNode(c,'five-seconds-limiter',{outputChannelCount:[2]});this.master=c.createGain();this.master.gain.value=this.volume;this.output.connect(this.safety);this.safety.connect(this.master);this.master.connect(c.destination);})();
  try{await this.readyGraph;}catch(e){this.readyGraph=null;throw e;}return c;
 }
 async prepare(source){validateSource(source);const token=++this.preparation;this.worker?.terminate();this.onState('Preparing your five seconds…');
  return new Promise((resolve,reject)=>{const worker=new Worker(new URL('./analyse-worker.js',import.meta.url),{type:'module'});this.worker=worker;worker.onerror=()=>{worker.terminate();reject(Error('Sound preparation failed. Please try recording again.'));};worker.onmessage=({data})=>{worker.terminate();if(token!==this.preparation)return reject(Error('Preparation replaced.'));this.worker=null;if(data.error)return reject(Error(data.error));this.bank=data.bank;this.source=source;this.onState(data.bank.rms<.0001?'Very quiet recording. Try recording closer to the sound.':'Ready. Press PLAY.');resolve(data.bank);};worker.postMessage({source});});
 }
 async record(progress){this.capturing=true;try{if(navigator.audioSession)navigator.audioSession.type='play-and-record';}catch{}try{return await super.record(progress);}finally{this.capturing=false;try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch{}}}
 async play(settings){if(!this.bank||!this.source)throw Error('Record five seconds first.');const request=++this.request;await this.unlock();if(request!==this.request)return;this.stop(false);await this.module(new URL('./soundscape-worklet.js',import.meta.url));if(request!==this.request)return;
  const node=new AudioWorkletNode(this.context,'five-seconds-sculpture',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{source:this.source,bank:this.bank,seed:Math.floor(Math.random()*0xffffffff)}});
  node.port.onmessage=({data})=>{if(this.node!==node)return;this.telemetry=data;this.onMeter?.(data);if(data.ended){this.stop();this.onState('Stopped.');}};
  node.onprocessorerror=()=>{if(this.node===node){this.stop();this.onState('Audio processing was interrupted. Press PLAY to restart.');}};
  this.node=node;this.attach(node,1);for(let i=0;i<5;i++)node.port.postMessage({dial:i,...settings.dials[i]});node.port.postMessage({loop:settings.loop});this.setVolume(settings.volume);this.playing=true;this.started=this.context.currentTime;this.onState('Playing');await this.keepAwake();
 }
 update(data){this.node?.port?.postMessage(data);}
 setVolume(value){this.volume=Math.max(0,Math.min(1,value));if(this.master)this.master.gain.setTargetAtTime(this.volume,this.context.currentTime,.04);}
 async keepAwake(){try{if(navigator.wakeLock&&document.visibilityState==='visible'&&this.playing)this.wake=await navigator.wakeLock.request('screen');}catch{}}
 stop(invalidate=true){super.stop(invalidate);this.wake?.release().catch(()=>{});this.wake=null;}
}
