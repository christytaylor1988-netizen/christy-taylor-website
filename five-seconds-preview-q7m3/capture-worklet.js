import{CaptureBuffer}from'./model.js';
class Capture extends AudioWorkletProcessor{
 constructor(){super();this.capture=null;this.last=0;this.sent=false;}
 process(inputs,outputs){for(const c of outputs[0])c.fill(0);const input=inputs[0];if(!input?.[0]?.length||this.sent)return true;
  if(!this.capture)this.capture=new CaptureBuffer(sampleRate,Math.min(2,input.length));
  const done=this.capture.push(input);if(this.capture.count-this.last>=sampleRate/20){this.port.postMessage({progress:this.capture.count/this.capture.length});this.last=this.capture.count;}
  if(done){this.sent=true;const source=this.capture.finish();this.port.postMessage({source},source.channels.map(c=>c.buffer));}return true;
 }
}registerProcessor('five-second-capture',Capture);
