// Local Wi-Fi previews can use getRandomValues without the HTTPS-only randomUUID.
export function presetId(){
 const c=globalThis.crypto;
 if(c.randomUUID)return c.randomUUID();
 const b=c.getRandomValues(new Uint8Array(16));
 b[6]=(b[6]&15)|64;
 b[8]=(b[8]&63)|128;
 const hex=Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');
 return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}
