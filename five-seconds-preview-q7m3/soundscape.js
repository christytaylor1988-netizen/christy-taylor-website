import FFT from './vendor/fft.js';
import {Motion,randomGenerator,stretchFactor,clamp01} from './motion.js';
const TAU=Math.PI*2;
export class Soundscape {
 constructor(source,bank,rate=source.sampleRate,seed=71){
  this.source=source;this.bank=bank;this.rate=rate;this.n=bank.size;this.hop=this.n/4;this.bins=bank.bins;this.fft=new FFT(this.n);this.spec=new Float64Array(this.n*2);this.ifft=new Float64Array(this.n*2);this.mag=new Float32Array(this.bins);this.memory=new Float32Array(this.bins);this.ring=[new Float32Array(this.n*2),new Float32Array(this.n*2)];this.mask=this.n*2-1;
  this.motion=new Motion(seed);this.random=randomGenerator(seed+999);this.sample=0;this.position=0;this.travel=0;this.loop=true;this.ended=false;this.frameStart=512;this.stage=-1;this.master=1;this.masterTarget=1;this.sourceEnvelope=0;this.spectralEnvelope=0;this.stopRequested=false;this.tailSamples=0;
  this.grains=Array.from({length:12},()=>({age:0,length:0,start:0,step:1,pan:0}));this.nextGrain=0;
  this.lines=[.0299,.0371,.0437,.0533,.0671,.0797,.0971,.1139].map((s,i)=>({data:new Float32Array(Math.round(rate*s)),pos:0,low:0,gain:.9,sign:i%2?1:-1}));this.taps=new Float64Array(8);
  this.ap=[0,1].map(ch=>[.0047,.0083,.0127,.0179].map(s=>({data:new Float32Array(Math.round(rate*(s+ch*.00073))),pos:0})));
  this.reverse=[new Float32Array(Math.ceil(rate*1.7)),new Float32Array(Math.ceil(rate*1.7))];this.reverseWrite=0;this.reversePhases=[0,.5];this.revLow=[0,0];this.filter=[0,0];this.dcIn=[0,0];this.dcOut=[0,0];this.values=this.motion.values;this.cut=.3;this.lastPeak=0;
 }
 configure(data){if(data.dial!==undefined)this.motion.configure(data.dial,data);if(typeof data.loop==='boolean'){if(this.loop&&!data.loop)this.travel=this.position;if(data.loop&&!this.loop&&this.stopRequested){this.stopRequested=false;this.ended=false;this.tailSamples=0;this.travel=0;}this.loop=data.loop;}if(Number.isFinite(data.volume))this.masterTarget=clamp01(data.volume);if(data.stop)this.stopRequested=true;}
 readSource(position){const c=this.source.channels[0],len=c.length;let p=((position%len)+len)%len;const i=Math.floor(p),f=p-i;let v=c[i]*(1-f)+c[(i+1)%len]*f;
  // Equal-power overlap across the original capture seam for granular layers.
  const edge=Math.min(1024,len*.01);if(p<edge){const j=len-edge+p,jj=Math.floor(j),q=j-jj;const tail=c[jj]*(1-q)+c[Math.min(len-1,jj+1)]*q;const u=p/edge;v=tail*Math.cos(u*Math.PI/2)+v*Math.sin(u*Math.PI/2);}return v*this.bank.gain;
 }
 spectralFrame(){const b=this.bank,v=this.values,t=this.sample/this.rate;const wander=v[4]*(.085*Math.sin(t*.017)+.035*Math.sin(t*.031+1));const frame=((this.position/b.sourceLength+wander)%1+1)%1*b.frames;const a=Math.floor(frame),f=frame-a,aa=a*b.bins,bb=((a+1)%b.frames)*b.bins;
  const memory=.08+v[3]*.86;for(let k=0;k<this.bins;k++){const x=b.magnitudes[aa+k]*(1-f)+b.magnitudes[bb+k]*f;this.memory[k]=this.memory[k]*memory+x*(1-memory);}
  const semi=-24*v[1]+v[4]*.7*Math.sin(t*.023);const ratio=2**(semi/12);const oct=.32*v[1],fifth=.14*v[4]*(.5+.5*Math.sin(t*.013));
  const pick=k=>{if(k<1||k>=this.bins-2)return 0;const i=k|0,f=k-i;const smear=v[3]*.45;return((this.memory[i]*(1-f)+this.memory[i+1]*f)*(1-smear)+(this.memory[i-1]+this.memory[i+2])*.5*smear);};
  for(let k=1;k<this.bins-1;k++){const hz=k*this.rate/this.n;const highpass=hz/(hz+45+v[1]*45);const erosion=1-v[3]*.8*(.5+.5*Math.sin(k*.137+t*.027));this.mag[k]=(pick(k/ratio)/Math.sqrt(ratio)+oct*pick(k/(ratio*.5))/Math.sqrt(ratio*.5)+fifth*pick(k/(ratio*1.5))/Math.sqrt(ratio*1.5))/(1+oct+fifth)*highpass*erosion;}
  this.stage=1;this.frameStart=this.sample+512;
 }
 synthChannel(ch){const v=this.values,t=this.sample/this.rate;this.spec.fill(0);const detune=1+(ch?1:-1)*(.0009+.002*v[4])*Math.sin(t*.19+.5);for(let k=1;k<this.bins-1;k++){const p=k/detune,ki=p|0,frac=p-ki;const m=ki>=this.bins-1?0:this.mag[ki]*(1-frac)+this.mag[ki+1]*frac;const phase=this.random()*TAU;this.spec[2*k]=m*Math.cos(phase);this.spec[2*k+1]=m*Math.sin(phase);}
  this.fft.completeSpectrum(this.spec);this.fft.inverseTransform(this.ifft,this.spec);const ring=this.ring[ch],win=this.bank.window;
  // Four Hann-window overlaps; RMS compensation for independent phase frames.
  for(let k=0;k<this.n;k++)ring[(this.frameStart+k)&this.mask]+=this.ifft[2*k]*win[k]*1.12;
 }
 spawnGrain(){const g=this.grains.find(x=>x.age>=x.length);if(!g)return;const v=this.values;g.age=0;g.length=Math.round(this.rate*(.16+.7*(1-v[3])));g.start=this.position+(this.random()-.5)*this.source.sampleRate*(.08+v[4]*1.4);g.step=this.source.sampleRate/this.rate*2**((-24*v[1]+(this.random()-.5)*.18)/12)*(this.random()<v[3]*.3?-1:1);g.pan=(this.random()-.5)*1.4;this.nextGrain=this.sample+Math.round(g.length/4);}
 control(){const v=this.motion.step(128/this.rate);this.values=v;this.cut=1-Math.exp(-TAU*(1800+11500*(1-v[3])*(.8+.2*Math.sin(this.sample/this.rate*.039)*v[4]))/this.rate);const rt=2+63*v[2]*v[2];for(const line of this.lines)line.gain=Math.min(.993,Math.pow(.001,line.data.length/this.rate/rt));}
 process(left,right){let peak=0;const n=this.n,rate=this.rate,mask=this.mask;
  for(let i=0;i<left.length;i++,this.sample++){
   if(this.sample%128===0)this.control();const s=this.sample,v=this.values,t=s/rate;
   if(s%this.hop===0)this.spectralFrame();else if(s%this.hop===128)this.synthChannel(0);else if(s%this.hop===256)this.synthChannel(1);
   const advance=this.source.sampleRate/rate/stretchFactor(v[0]);if(!this.stopRequested){this.position=(this.position+advance)%this.bank.sourceLength;this.travel+=advance;if(!this.loop&&this.travel>=this.bank.sourceLength)this.stopRequested=true;}
   const target=this.stopRequested?0:1;this.sourceEnvelope+=(target-this.sourceEnvelope)*(1-Math.exp(-1/(rate*.12)));if(this.stopRequested)this.tailSamples++;
   const ri=s&mask;let l=this.ring[0][ri],r=this.ring[1][ri];this.ring[0][ri]=this.ring[1][ri]=0;
   if(s>=this.nextGrain&&!this.stopRequested)this.spawnGrain();let gl=0,gr=0;for(const g of this.grains){if(g.age>=g.length)continue;const w=.5-.5*Math.cos(TAU*g.age/g.length);const tape=1+.002*v[3]*Math.sin(t*TAU*.61)+.0005*v[3]*Math.sin(t*TAU*7.1);const x=this.readSource(g.start+g.age*g.step*tape)*w;gl+=x*(1-g.pan)*.25;gr+=x*(1+g.pan)*.25;g.age++;}
   const grainMix=.08+.24*v[3]+.12*v[4];l=(l*(1-grainMix)+gl*grainMix)*this.sourceEnvelope;r=(r*(1-grainMix)+gr*grainMix)*this.sourceEnvelope;
   // Windowed reverse grains of the diffuse feed: overlapping backwards reverb tails.
   const rn=this.reverse[0].length;let revL=0,revR=0;for(let j=0;j<2;j++){const phase=((s/(rate*.6))+j*.5)%1,w=Math.sin(Math.PI*phase)**2;const offset=(.1+phase*1.2)*rate;const p=(this.reverseWrite-offset+rn*2)%rn,k=p|0,f=p-k;revL+=(this.reverse[0][k]*(1-f)+this.reverse[0][(k+1)%rn]*f)*w;revR+=(this.reverse[1][k]*(1-f)+this.reverse[1][(k+1)%rn]*f)*w;}
   const input=(l+r)*.5;let sum=0;for(let j=0;j<8;j++){const line=this.lines[j];const tap=line.data[line.pos];line.low+=(tap-line.low)*(.22+.34*(1-v[3]));this.taps[j]=line.low;sum+=line.low;}
   let wetL=0,wetR=0;for(let j=0;j<8;j++){const line=this.lines[j];const x=input*.20*line.sign+(sum*.25-this.taps[j])*line.gain;line.data[line.pos]=Math.abs(x)<1e-20?0:x;line.pos=(line.pos+1)%line.data.length;if(j%2)wetR+=this.taps[j]*.5;else wetL+=this.taps[j]*.5;}
   for(let ch=0;ch<2;ch++){let wet=ch?wetR:wetL;for(const ap of this.ap[ch]){const delayed=ap.data[ap.pos],y=delayed-wet*.62;ap.data[ap.pos]=wet+y*.62;ap.pos=(ap.pos+1)%ap.data.length;wet=y;}this.reverse[ch][this.reverseWrite]=wet;let x=(ch?r:l)*(1-v[2]*.42)+wet*v[2]*.95+(ch?revR:revL)*v[2]*v[4]*.28;
    this.filter[ch]+=(x-this.filter[ch])*this.cut;x=this.filter[ch];const drive=1+v[3]*2.2;x=Math.tanh(x*drive)/Math.sqrt(drive);const hp=x-this.dcIn[ch]+.995*this.dcOut[ch];this.dcIn[ch]=x;this.dcOut[ch]=hp;if(ch)r=hp;else l=hp;}
   this.reverseWrite=(this.reverseWrite+1)%rn;this.master+=(this.masterTarget-this.master)/(rate*.04);const fade=Math.min(1,s/(rate*.65));l*=fade*this.master*2.4;r*=fade*this.master*2.4;
   if(!Number.isFinite(l)||!Number.isFinite(r)){l=r=0;}left[i]=l;right[i]=r;peak=Math.max(peak,Math.abs(l),Math.abs(r));
  }this.lastPeak=peak;if(this.stopRequested&&this.tailSamples>this.rate*90)this.ended=true;return peak;
 }
 get bufferBytes(){return this.bank.magnitudes.byteLength+this.bank.window.byteLength+this.source.channels.reduce((n,c)=>n+c.byteLength,0)+this.spec.byteLength+this.ifft.byteLength+this.mag.byteLength+this.memory.byteLength+this.ring.reduce((n,c)=>n+c.byteLength,0)+this.lines.reduce((n,l)=>n+l.data.byteLength,0)+this.ap.flat().reduce((n,l)=>n+l.data.byteLength,0)+this.reverse.reduce((n,c)=>n+c.byteLength,0);}
}
