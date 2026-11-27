import FFT from './vendor/fft.js';
import {validateSource} from './model.js';
export function analyse(source, size=16384){
 validateSource(source);const n=size,hop=n/4,bins=n/2+1,frames=Math.ceil(source.channels[0].length/hop),fft=new FFT(n),input=new Float64Array(n),out=new Float64Array(n*2),window=new Float32Array(n),magnitudes=new Float32Array(frames*bins);
 for(let i=0;i<n;i++)window[i]=.5-.5*Math.cos(2*Math.PI*i/n);
 let energy=0,peak=0;for(const c of source.channels)for(const x of c){energy+=x*x;peak=Math.max(peak,Math.abs(x));}
 const rms=Math.sqrt(energy/(source.channels.length*source.channels[0].length));
 // Fixed source calibration: no fast AGC pumping and no amplification of near silence.
 const gain=rms<.0001?1:Math.min(8,.22/Math.max(.0001,rms),.92/Math.max(.0001,peak));
 for(let f=0;f<frames;f++){
  for(const c of source.channels){for(let i=0;i<n;i++)input[i]=c[(f*hop+i)%c.length]*window[i]*gain;fft.realTransform(out,input);for(let k=0;k<bins;k++)magnitudes[f*bins+k]+=(out[2*k]**2+out[2*k+1]**2)/source.channels.length;}
  for(let k=0;k<bins;k++)magnitudes[f*bins+k]=Math.sqrt(magnitudes[f*bins+k]);
 }
 return {size:n,hop,bins,frames,magnitudes,window,sourceRate:source.sampleRate,sourceLength:source.channels[0].length,gain,rms,peak};
}
