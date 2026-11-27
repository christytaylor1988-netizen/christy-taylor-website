import{DSP}from'./dsp.js';
class Playback extends AudioWorkletProcessor{
 constructor(options){super();const{source,session}=options.processorOptions;this.dsp=new DSP(source,session,sampleRate);this.done=false;}
 process(inputs,outputs){const output=outputs[0];if(this.done){output.forEach(c=>c.fill(0));return false;}this.dsp.process(output[0],output[1]);if(this.dsp.finished){this.done=true;this.port.postMessage({ended:true});}return true;}
}registerProcessor('five-seconds-playback',Playback);
