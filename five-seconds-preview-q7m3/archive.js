import{makePatch}from'./patch.js';
import{validateSource}from'./model.js';
let connection;
export async function db(){if(connection)return connection;connection=await new Promise((resolve,reject)=>{const r=indexedDB.open('fsoyl-private-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('sessions',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});return connection;}
async function operation(mode,fn){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('sessions',mode);const r=fn(t.objectStore('sessions'));t.oncomplete=()=>resolve(r?.result);t.onerror=()=>reject(t.error||Error('Archive unavailable'));t.onabort=()=>reject(t.error||Error('Archive was not saved'));});}
export async function saveSession(session){validateSource(session.source);makePatch(session);if(session.schema!==1)throw Error('Unsupported session version');return operation('readwrite',s=>s.put(structuredClone(session)));}
export async function listSessions(){return(await operation('readonly',s=>s.getAll())).sort((a,b)=>b.edited.localeCompare(a.edited));}
export async function loadSession(id){const x=await operation('readonly',s=>s.get(id));validateSource(x?.source);if(x.schema!==1)throw Error('Unsupported session version');makePatch(x);return x;}
export async function deleteSession(id){return operation('readwrite',s=>s.delete(id));}
