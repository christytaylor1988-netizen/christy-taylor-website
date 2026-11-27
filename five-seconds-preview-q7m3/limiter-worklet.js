import{Limiter}from'./limiter.js';
class Safety extends AudioWorkletProcessor{constructor(){super();this.limiter=new Limiter(sampleRate);}process(inputs,outputs){const input=inputs[0],out=outputs[0];if(input?.[0])this.limiter.process(input[0],input[1]||input[0],out[0],out[1]);else for(const c of out)c.fill(0);return true;}}registerProcessor('five-seconds-limiter',Safety);
