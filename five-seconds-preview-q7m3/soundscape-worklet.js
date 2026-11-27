import {Soundscape} from './soundscape.js';
class Sculpture extends AudioWorkletProcessor{
 constructor(options){super();const p=options.processorOptions;this.dsp=new Soundscape(p.source,p.bank,sampleRate,p.seed);this.port.onmessage=({data})=>this.dsp.configure(data);this.count=0;}
 process(inputs,outputs){const [left,right]=outputs[0];this.dsp.process(left,right);if(++this.count%24===0)this.port.postMessage({values:Array.from(this.dsp.values),peak:this.dsp.lastPeak,ended:this.dsp.ended,finishing:this.dsp.stopRequested,seconds:this.dsp.sample/sampleRate});return true;}
}registerProcessor('five-seconds-sculpture',Sculpture);
