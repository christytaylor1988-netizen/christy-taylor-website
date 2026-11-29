// Silent side tap only. The instrument's destination and gain remain untouched.
class Capture extends AudioWorkletProcessor{
 constructor(){super();this.active=false;this.used=0;this.frames=0;this.pending=0;this.port.onmessage=({data})=>{if(data.type==='start'){this.sink=data.port;this.sink.onmessage=()=>{this.pending=Math.max(0,this.pending-1);};this.sink.start();this.chunkFrames=Math.round(sampleRate/4);this.chunk=new Float32Array(this.chunkFrames*2);this.limit=Math.min(Math.round(sampleRate*1800),data.maxFrames);this.active=true;}if(data.type==='stop')this.finish(data.reason||'user');};}
 flush(){if(!this.used)return;const pcm=this.used===this.chunkFrames?this.chunk:this.chunk.slice(0,this.used*2);this.sink.postMessage({pcm},[pcm.buffer]);this.pending++;this.used=0;this.chunk=new Float32Array(this.chunkFrames*2);}
 finish(reason){if(!this.active)return;this.active=false;this.flush();this.sink.postMessage({done:true,reason});}
 process(inputs,outputs){for(const ch of outputs[0]||[])ch.fill(0);if(!this.active)return true;if(this.pending>=8){this.finish('storage-slow');return true;}const a=inputs[0],size=outputs[0]?.[0]?.length||128;for(let i=0;i<size&&this.active;i++){this.chunk[this.used*2]=a?.[0]?.[i]||0;this.chunk[this.used*2+1]=a?.[1]?.[i]??a?.[0]?.[i]??0;this.used++;this.frames++;if(this.used===this.chunkFrames)this.flush();if(this.frames>=this.limit)this.finish('limit');}return true;}
}
registerProcessor('midium-pro-capture',Capture);
