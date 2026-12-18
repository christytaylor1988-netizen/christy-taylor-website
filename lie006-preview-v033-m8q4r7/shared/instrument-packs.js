// Optional packs are cached and verified before selection; playback never streams.
const PREFIX='midium-pro-pack-'+encodeURIComponent(new URL('../',import.meta.url).pathname)+'-', META=PREFIX+'index-v2';
export const PACK_MANIFEST=new URL('../samples/packs.json',import.meta.url);
const hex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
export const sampleURL=s=>new URL('../'+s.url,import.meta.url).href;
// Supply cyclic PCM beyond a file-end loop before browser sample-rate conversion.
// Otherwise the resampler interpolates the last loop samples against zero padding.
// Stored/licensed WAVs, loop positions, attack and instrument levels stay unchanged.
export function padLoopWav(data,sample){
 if(!sample.loop)return data;
 const view=new DataView(data),text=(at,n)=>String.fromCharCode(...new Uint8Array(data,at,n));
 if(data.byteLength<44||text(0,4)!=='RIFF'||text(8,4)!=='WAVE')throw Error('Invalid loop WAV');
 let offset=12,format=null,pcm=null;
 while(offset+8<=data.byteLength){const size=view.getUint32(offset+4,true),kind=text(offset,4);if(offset+8+size>data.byteLength)throw Error('Truncated loop WAV');if(kind==='fmt ')format=offset+8;if(kind==='data')pcm={header:offset,start:offset+8,size};offset+=8+size+(size%2);}
 if(!format||!pcm||view.getUint16(format,true)!==1||view.getUint16(format+14,true)!==16)throw Error('Unsupported loop PCM');
 const rate=view.getUint32(format+4,true),bytes=view.getUint16(format+12,true),frames=pcm.size/bytes,start=Math.round(sample.loop[0]*rate),end=Math.round(sample.loop[1]*rate);
 if(start<0||end<=start||end>=frames)throw Error('Invalid sample loop');
 // Only file-end loops need this: interior loops already have interpolation guards.
 if(frames-end>128)return data;
 const extra=128*bytes,result=new Uint8Array(pcm.start+pcm.size+extra);result.set(new Uint8Array(data,0,pcm.start+pcm.size));
 for(let i=0;i<128;i++){const frame=start+(frames-end+i)%(end-start);result.set(new Uint8Array(data,pcm.start+frame*bytes,bytes),pcm.start+pcm.size+i*bytes);}
 const header=new DataView(result.buffer);header.setUint32(4,result.length-8,true);header.setUint32(pcm.header+4,pcm.size+extra,true);return result.buffer;
}
const layerGroups=new WeakMap();
export function chooseLayers(samples,pitch,velocity){
  if(!samples.length)throw Error('This instrument has no samples');
  // A verified bank's samples are immutable. Index once, outside the stream of
  // note triggers, instead of allocating and sorting the full bank for each note.
  let groups=layerGroups.get(samples);if(!groups){groups=new Map();for(const sample of samples){if(!groups.has(sample.root))groups.set(sample.root,[]);groups.get(sample.root).push(sample);}for(const layers of groups.values())layers.sort((a,b)=>a.velocity-b.velocity);groups.roots=[...groups.keys()];layerGroups.set(samples,groups);}
  const roots=groups.roots;
  const root=roots.reduce((a,b)=>Math.abs(b-pitch)<Math.abs(a-pitch)?b:a);
  const layers=groups.get(root);
  let hi=layers.findIndex(s=>s.velocity>=velocity);if(hi<0)hi=layers.length-1;
  const lo=Math.max(0,hi-1),a=layers[lo],b=layers[hi];
  if(a===b)return [{sample:a,gain:1}];
  const mix=Math.max(0,Math.min(1,(velocity-a.velocity)/(b.velocity-a.velocity)));
  return [{sample:a,gain:1-mix},{sample:b,gain:mix}].filter(x=>x.gain>.001);
}
export class InstrumentPacks {
  // On a LAN preview Safari may expose neither CacheStorage nor SubtleCrypto.
  // Keep a verified copy for this tab only, using Fetch's SHA-256 integrity check.
  constructor(){this.temporary=new Map();this.banks=new Map();this.inflight=new Map();this.locks=new Set();this.status=new Map();}
  async catalogue(){return this.manifest??=fetch(PACK_MANIFEST).then(r=>{if(!r.ok)throw Error('Instrument catalogue unavailable');return r.json();}).catch(e=>{this.manifest=null;throw e;});}
  marker(p){return new URL('../samples/installed-'+p.id,import.meta.url).href;}
  async active(p){
    if(!globalThis.caches)return null;
    const meta=await caches.open(META),r=await meta.match(this.marker(p));if(!r)return null;
    const entry=await r.json();
    return entry.version===p.version&&entry.cache.startsWith(PREFIX+p.id+'-')?entry.cache:null;
  }
  get sessionOnly(){return !globalThis.caches||!globalThis.crypto?.subtle;}
  async installed(p){
    if(this.sessionOnly)return this.temporary.get(p.id)?.version===p.version;
    const name=await this.active(p);if(!name)return false;
    const cache=await caches.open(name);
    for(const s of p.samples)if(!await cache.match(sampleURL(s)))return false;
    return true;
  }
  async install(p,{signal,onProgress=()=>{}}={}){
    if(!p.samples.length)throw Error('This instrument is not available yet');
    if(this.locks.has(p.id)||this.inflight.has(p.id))throw Error('This pack is already being changed or loaded');
    this.locks.add(p.id);
    const name=PREFIX+p.id+'-'+p.version+'-'+Date.now()+'-'+Math.random().toString(36).slice(2);
    let committed=false;
    try {
      if(this.sessionOnly){
        const files=new Map();
        let bytes=0;
        for(const s of p.samples){
          if(!/^[0-9a-f]{64}$/i.test(s.sha256))throw Error('Invalid sample digest');
          const integrity='sha256-'+btoa(String.fromCharCode(...s.sha256.match(/../g).map(x=>parseInt(x,16))));
          const request=new Request(sampleURL(s),{integrity,signal,cache:'no-store'});
          if(request.integrity!==integrity)throw Error('Sample verification needs HTTPS in this browser.');
          const r=await fetch(request);
          if(!r.ok)throw Error('Could not download '+s.url);
          const data=await r.arrayBuffer();
          if(data.byteLength!==s.bytes)throw Error('Sample integrity check failed: '+s.url);
          files.set(s.url,data);bytes+=data.byteLength;onProgress(bytes,p.bytes);
        }
        if(signal?.aborted)throw new DOMException('Installation cancelled','AbortError');
        this.temporary.set(p.id,{version:p.version,files});
        this.banks.delete(p.id);
        return;
      }
      const estimate=await globalThis.navigator?.storage?.estimate?.();
      if(estimate?.quota&&estimate.quota-(estimate.usage||0)<p.bytes*1.15)throw Error('Not enough storage. Free space, then retry.');
      const cache=await caches.open(name);let bytes=0;
      for(const s of p.samples){
        if(signal?.aborted)throw new DOMException('Installation cancelled','AbortError');
        const r=await fetch(sampleURL(s),{signal,cache:'no-store'});if(!r.ok)throw Error('Could not download '+s.url);
        const data=await r.arrayBuffer();
        if(data.byteLength!==s.bytes||hex(await crypto.subtle.digest('SHA-256',data))!==s.sha256)throw Error('Sample integrity check failed: '+s.url);
        await cache.put(sampleURL(s),new Response(data,{headers:{'Content-Type':'audio/wav'}}));bytes+=data.byteLength;onProgress(bytes,p.bytes);
      }
      if(signal?.aborted)throw new DOMException('Installation cancelled','AbortError');
      const meta=await caches.open(META);
      await meta.put(this.marker(p),new Response(JSON.stringify({version:p.version,cache:name})));
      committed=true;if(this.banks.get(p.id)?.version!==p.version)this.banks.delete(p.id);this.status.set(p.id,'installed');
      await globalThis.navigator?.storage?.persist?.().catch(()=>false);
      try{for(const old of await caches.keys())if(old.startsWith(PREFIX+p.id+'-')&&old!==name)await caches.delete(old);}catch{}
    }catch(e){if(!committed&&!this.sessionOnly)await caches.delete(name);throw e;}
    finally{this.locks.delete(p.id);}
  }
  async remove(p){
    if(this.locks.has(p.id)||this.inflight.has(p.id))throw Error('Wait for the current pack operation');
    this.locks.add(p.id);
    try{
      this.banks.delete(p.id);
      if(this.sessionOnly){this.temporary.delete(p.id);return;}
      const meta=await caches.open(META);await meta.delete(this.marker(p));
      for(const n of await caches.keys())if(n.startsWith(PREFIX+p.id+'-'))await caches.delete(n);
      this.status.set(p.id,'missing');
    }finally{this.locks.delete(p.id);}
  }
  async load(id,ctx){
    if(!id)return;
    if(this.banks.has(id))return this.banks.get(id);
    if(this.inflight.has(id))return this.inflight.get(id);
    if(this.locks.has(id))throw Error('Wait for this instrument download to finish');
    const task=(async()=>{
      const p=(await this.catalogue()).find(p=>p.id===id);
      if(!p||!await this.installed(p))throw Error('Install '+(p?.name||id)+' in Options → Instruments first.');
      const memoryFiles=this.temporary.get(id)?.files;
      const cache=memoryFiles?null:await caches.open(await this.active(p)),buffers=new Map();let memory=0;
      for(const s of p.samples){
        let data;
        if(memoryFiles){
          // decodeAudioData transfers ownership of the buffer.
          data=memoryFiles.get(s.url).slice(0);
        }else{
          const r=await cache.match(sampleURL(s));if(!r)throw Error('Pack storage was cleared. Install '+p.name+' again.');
          data=await r.arrayBuffer();
          if(data.byteLength!==s.bytes||hex(await crypto.subtle.digest('SHA-256',data))!==s.sha256)throw Error('Damaged instrument cache. Reinstall '+p.name+'.');
        }
        const buffer=await ctx.decodeAudioData(padLoopWav(data,s));memory+=buffer.length*buffer.numberOfChannels*4;
        if(memory>64*1024*1024)throw Error('Instrument exceeds the mobile memory budget');
        buffers.set(s.url,buffer);
      }
      const bank={...p,buffers,memory};this.banks.set(id,bank);return bank;
    })();this.inflight.set(id,task);
    try{return await task;}finally{this.inflight.delete(id);}
  }
  retain(ids){for(const id of this.banks.keys())if(!ids.includes(id))this.banks.delete(id);}
}
export const instrumentPacks=new InstrumentPacks();

