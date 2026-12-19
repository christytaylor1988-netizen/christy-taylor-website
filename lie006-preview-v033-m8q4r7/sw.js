/* Only this PRO scope and its explicit core list. Instrument caches stay independent. */
importScripts('./offline-manifest.js');
const BASE=new URL('./',self.location.href),PREFIX='midium-pro-core-'+encodeURIComponent(BASE.pathname)+'-',CACHE=PREFIX+self.MIDIUM_OFFLINE.version;
const allowed=new Set(self.MIDIUM_OFFLINE.files.map(path=>new URL(path,BASE).href));
// Missing optional font files must not strand Safari on the old, broken
// loader. Keep all scripts, styles and licences mandatory for an update.
async function cacheAsset(cache,path){
 const url=new URL(path,BASE);
 const font=/^fonts\/[^/]+\.(ttf|otf|woff2)$/i.test(path);
 const controller=font?new AbortController():null;
 const timer=font?setTimeout(()=>controller.abort(),6000):null;
 try{
  const response=await fetch(url,{cache:'reload',signal:controller?.signal});
  if(!response.ok)throw Error('Offline file unavailable: '+path);
  await cache.put(url,response);
 }catch(error){
  if(!font)throw error;
 }finally{if(timer!==null)clearTimeout(timer);}
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 try{
  const files=self.MIDIUM_OFFLINE.files;
  for(let i=0;i<files.length;i+=6){
   const batch=await Promise.allSettled(files.slice(i,i+6).map(path=>cacheAsset(cache,path)));
   const problem=batch.find(r=>r.status==='rejected');
   if(problem)throw problem.reason;
  }
 }
 catch(error){await caches.delete(CACHE);throw error;}
 // Activate only after all required files are cached. Existing players
 // keep their current document and edits. Never navigate a client here.
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==CACHE)await caches.delete(name);
 await self.clients.claim();
})()));
// The offline snapshot is a fallback for executable code and layout, not
// the source of truth on a connected browser. Never overwrite the complete
// snapshot with individual responses from a deployment in progress.
async function appFile(request,key){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),4500);
 let response;
 try{
  response=await fetch(request,{cache:'no-cache',signal:controller.signal});
  if(response.ok)return response;
 }catch{}finally{clearTimeout(timer);}
 const cached=await caches.open(CACHE).then(cache=>cache.match(key));
 return cached||response||Response.error();
}
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const url=new URL(event.request.url);if(url.origin!==BASE.origin||!url.pathname.startsWith(BASE.pathname))return;
 url.search='';url.hash='';const path=url.pathname.slice(BASE.pathname.length);
 if(event.request.mode==='navigate'&&(path===''||path==='index.html'))url.pathname=BASE.pathname+'index.html';
 if(!allowed.has(url.href))return;
 if(/\.(?:html|css|js)$/.test(url.pathname)){
  event.respondWith(appFile(event.request,url.href));
  return;
 }
 event.respondWith((async()=>{const cache=await caches.open(CACHE),saved=await cache.match(url.href);return saved||fetch(event.request);})());
});
