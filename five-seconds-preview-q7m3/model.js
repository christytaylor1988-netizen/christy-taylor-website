export const VERSION=1;
export const clone=x=>structuredClone(x);
export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function validateSource(source){
 if(!source||!Number.isInteger(source.sampleRate)||source.sampleRate<8000||source.sampleRate>192000||!Array.isArray(source.channels)||source.channels.length<1||source.channels.length>2)throw Error('Invalid five-second recording');
 for(const c of source.channels){if(!(c instanceof Float32Array)||c.length!==source.sampleRate*5)throw Error('Recording is incomplete. Please record five seconds again.');for(const x of c)if(!Number.isFinite(x)||Math.abs(x)>1.0001)throw Error('Invalid audio sample');}return source;
}
export class CaptureBuffer{
 constructor(rate,channels=1){this.sampleRate=rate;this.length=rate*5;this.count=0;this.channels=Array.from({length:channels},()=>new Float32Array(this.length));}
 push(input){if(!input?.[0]?.length)return this.count===this.length;const n=Math.min(input[0].length,this.length-this.count);for(let ch=0;ch<this.channels.length;ch++)this.channels[ch].set((input[ch]||input[0]).subarray(0,n),this.count);this.count+=n;return this.count===this.length;}
 finish(){return validateSource({sampleRate:this.sampleRate,channels:this.channels.map(c=>c.slice(0,this.count))});}
}
export function trimBounds(start,end,rate){const total=rate*5;const a=clamp(Math.round(start*rate),0,total-64);return[a,clamp(Math.round(end*rate),a+64,total)];}
export function newSession(source){validateSource(source);return{schema:VERSION,id:crypto.randomUUID(),name:'An ordinary moment',created:new Date().toISOString(),edited:new Date().toISOString(),source,trim:[0,5],loop:true,view:'original',visual:{mode:'CLASSIC',colour:'mint',reduced:false},settings:{mode:'stretch',stretch:3,speed:1,pitch:0,reverse:false,grain:.12,spread:.2,wet:1,hall:.25,delay:.12,chorus:.1,crush:0,filter:12000,volume:.7,seed:314159},evolve:{enabled:false,intensity:.35,seed:271828,algorithm:1},sleep:{enabled:false,minutes:30,fade:60},preset:'Manual',fragments:[]};}
