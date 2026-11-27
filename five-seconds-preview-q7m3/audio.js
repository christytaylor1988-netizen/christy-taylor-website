import {DSP} from './dsp.js';
import {CaptureBuffer,trimBounds} from './model.js';
export class AudioEngine {
 constructor(onState=()=>{}) {this.context=null;this.onState=onState;this.playing=false;this.node=null;this.captureCancel=null;this.request=0;this.modules=new Map();this.captureGeneration=0;}
 async unlock() {
  if(!this.context){
   const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error('Web Audio is unavailable in this browser');
   this.context=new C({latencyHint:'interactive'});this.output=this.context.createGain();this.output.gain.value=1;
   this.analyser=this.context.createAnalyser();this.analyser.fftSize=2048;
   this.splitter=this.context.createChannelSplitter(2);this.rightAnalyser=this.context.createAnalyser();this.rightAnalyser.fftSize=2048;
   this.output.connect(this.splitter);this.splitter.connect(this.analyser,0);this.splitter.connect(this.rightAnalyser,1);this.output.connect(this.context.destination);
   this.context.onstatechange=()=>{if(this.context.state!=='running'){this.stop();this.captureCancel?.(Error('Audio was interrupted. Please record again.'));this.onState('Audio paused by the browser. Press PLAY to resume.');}};
  }
  await this.context.resume();return this.context;
 }
 async module(url){const key=String(url);if(!this.modules.has(key))this.modules.set(key,this.context.audioWorklet.addModule(url).catch(e=>{this.modules.delete(key);throw e}));return this.modules.get(key);}
 cancelCapture(){this.captureGeneration++;this.captureCancel?.(Error('Recording cancelled.'));}
 async record(progress) {
  const captureGeneration=++this.captureGeneration;
  await this.unlock();if(!isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('Microphone needs HTTPS or localhost and a supported browser.');this.stop();let stream;
  try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:{ideal:2}},video:false});}
  catch(e){throw Error(e.name==='NotAllowedError'?'Microphone permission was denied. Allow access in browser settings, then retry.':'Microphone unavailable: '+e.message);}
  if(captureGeneration!==this.captureGeneration){stream.getTracks().forEach(t=>t.stop());throw Error('Recording cancelled.');}
  const ctx=this.context;let input,node,mute,timer;
  return new Promise((resolve,reject)=>{
   let settled=false;
   const finish=(error,source)=>{if(settled)return;settled=true;clearTimeout(timer);this.captureCancel=null;stream.getTracks().forEach(t=>{t.onended=null;t.onmute=null;t.stop()});input?.disconnect();node?.disconnect();mute?.disconnect();if(node?.port)node.port.close();if(node?.onaudioprocess)node.onaudioprocess=null;error?reject(error):resolve(source);};
   this.captureCancel=e=>finish(e||Error('Recording cancelled'));
   timer=setTimeout(()=>finish(Error('Five seconds of audio did not arrive. Please retry.')),15000);
   for(const track of stream.getAudioTracks()){track.onended=()=>finish(Error('Microphone disconnected before five seconds completed.'));track.onmute=()=>finish(Error('Microphone interrupted. Please retry.'));}
   const setup=async()=>{
    input=ctx.createMediaStreamSource(stream);mute=ctx.createGain();mute.gain.value=0;mute.connect(ctx.destination);
    if(ctx.audioWorklet){await this.module(new URL('./capture-worklet.js',import.meta.url));if(settled)return;node=new AudioWorkletNode(ctx,'five-second-capture');node.port.onmessage=({data})=>{if(data.progress!=null)progress(data.progress);if(data.source){progress(1);finish(null,data.source)}};node.onprocessorerror=()=>finish(Error('Audio capture failed. Please retry.'));}
    else{const capture=new CaptureBuffer(ctx.sampleRate,Math.min(2,stream.getAudioTracks()[0].getSettings().channelCount||1));node=ctx.createScriptProcessor(2048,capture.channels.length,1);node.onaudioprocess=e=>{const channels=Array.from({length:e.inputBuffer.numberOfChannels},(_,i)=>e.inputBuffer.getChannelData(i));if(capture.push(channels))finish(null,capture.finish());else progress(capture.count/capture.length)};}
    if(settled)return;input.connect(node);node.connect(mute);progress(0);
   };
   setup().catch(e=>finish(e));
  });
 }
 async play(session) {
  const request=++this.request;await this.unlock();if(request!==this.request)return;this.stop(false);
  if(session.view==='processed')return this.playProcessed(session,request);
  const c=this.context,src=session.source,[a,b]=trimBounds(...session.trim,src.sampleRate);
  const buffer=c.createBuffer(src.channels.length,b-a,src.sampleRate);src.channels.forEach((v,i)=>buffer.copyToChannel(v.subarray(a,b),i));
  const n=c.createBufferSource();n.buffer=buffer;n.loop=session.loop;this.attach(n,session.settings.volume);
  n.onended=()=>{if(this.node===n){this.stop();this.onState('Stopped')}};
  this.node=n;this.playing=true;this.started=c.currentTime;n.start();this.onState('Playing original');
 }
 async playProcessed(session,request) {
  const c=this.context;let n;
  if(c.audioWorklet){await this.module(new URL('./playback-worklet.js',import.meta.url));if(request!==this.request)return;
   n=new AudioWorkletNode(c,'five-seconds-playback',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{source:session.source,session}});
   n.port.onmessage=({data})=>{if(data.ended&&this.node===n){this.stop();this.onState('Stopped')}};
   n.onprocessorerror=()=>{if(this.node===n){this.stop();this.onState('Audio processing interrupted. Press PLAY to retry.')}};
  }else{const dsp=new DSP(session.source,session,c.sampleRate);n=c.createScriptProcessor(1024,0,2);n.onaudioprocess=e=>{dsp.process(e.outputBuffer.getChannelData(0),e.outputBuffer.getChannelData(1));if(dsp.finished&&this.node===n){this.stop();this.onState('Stopped')}};}
  this.node=n;this.attach(n,1);this.playing=true;this.started=c.currentTime;this.onState('Playing transformed sound');
 }
 attach(node,level=1){const c=this.context,g=c.createGain();g.gain.setValueAtTime(0,c.currentTime);g.gain.linearRampToValueAtTime(level,c.currentTime+.025);node.connect(g);g.connect(this.output);this.voiceGain=g;}
 stop(invalidate=true){if(invalidate)this.request++;const n=this.node,g=this.voiceGain;if(n){this.node=null;this.voiceGain=null;const c=this.context;if(g){g.gain.cancelScheduledValues(c.currentTime);g.gain.setValueAtTime(g.gain.value,c.currentTime);g.gain.linearRampToValueAtTime(0,c.currentTime+.025);}try{n.stop(c.currentTime+.03)}catch{}setTimeout(()=>{if(n.port)n.port.close();if(n.onaudioprocess)n.onaudioprocess=null;n.disconnect();g?.disconnect();},60);}this.playing=false;}
}
