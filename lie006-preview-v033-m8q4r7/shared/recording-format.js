// Stereo PCM/WAV layout retained from the V1.5 recording backup.
export const MAX_RECORD_SECONDS=30*60;
export function wavHeader(frames,rate){const a=new ArrayBuffer(44),v=new DataView(a),text=(p,s)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i));};text(0,'RIFF');v.setUint32(4,36+frames*4,true);text(8,'WAVE');text(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,rate,true);v.setUint32(28,rate*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);text(36,'data');v.setUint32(40,frames*4,true);return a;}
export function encodePCM(samples,start,rate){const bytes=new ArrayBuffer(samples.length*2),view=new DataView(bytes),fade=Math.max(1,Math.round(rate*.005));for(let i=0;i<samples.length;i++){const gain=Math.min(1,(start+(i>>1))/fade),s=Number.isFinite(samples[i])?samples[i]:0,x=Math.max(-1,Math.min(1,s*gain));view.setInt16(i*2,Math.round(x*(x<0?32768:32767)),true);}return new Uint8Array(bytes);}
// Genuine AAC-LC access units wrapped in standard ADTS frames, not renamed PCM.
export function adtsFrame(bytes,rate){const rates=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000],index=rates.indexOf(rate),length=bytes.length+7;if(index<0||length>8191)throw Error('Unsupported AAC frame format. The WAV is still safe.');const out=new Uint8Array(length);out.set([255,241,(1<<6)|(index<<2),(2<<6)|(length>>11),(length>>3)&255,((length&7)<<5)|31,252]);out.set(bytes,7);return out;}
// Chromium returns AudioSpecificConfig; current WebKit can return the containing
// MPEG-4 ES descriptor. Extract tag 5 instead of mistaking tag 3 for an audio type.
export function audioSpecificConfig(description){
 const bytes=description instanceof ArrayBuffer?new Uint8Array(description):new Uint8Array(description.buffer,description.byteOffset,description.byteLength);
 if(bytes[0]>>3===2)return bytes;
 function scan(start,end){for(let p=start;p<end;){const tag=bytes[p++];let size=0,n=0,b;do{if(p>=end||n++===4)return null;b=bytes[p++];size=(size<<7)|(b&127);}while(b&128);const limit=p+size;if(limit>end)return null;if(tag===5)return bytes.subarray(p,limit);let child=p;if(tag===3){const flags=bytes[p+2];child+=3;if(flags&128)child+=2;if(flags&64)child+=1+bytes[child];if(flags&32)child+=2;}else if(tag===4)child+=13;else{p=limit;continue;}const found=scan(child,limit);if(found)return found;p=limit;}return null;}
 const asc=scan(0,bytes.length);if(!asc)throw Error('AAC codec information is missing. The WAV is still safe.');return asc;
}
