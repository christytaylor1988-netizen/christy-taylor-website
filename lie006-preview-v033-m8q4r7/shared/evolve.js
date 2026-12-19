const clamp=x=>Math.max(0,Math.min(1,x));
function hash(i,seed){let x=(Math.imul(i+1,374761393)^seed)>>>0;x=Math.imul(x^(x>>>13),1274126177);return ((x^(x>>>16))>>>0)/4294967296;}
function field(t,period,seed){const x=Math.max(0,t)/period,i=Math.floor(x),f=x-i,w=f*f*(3-2*f);return hash(i,seed)*(1-w)+hash(i+1,seed)*w;}
export function evolveOffsets(seconds,amount,seed=5107){
 const a=clamp(amount);if(!a)return {chorus:0,space:0,crush:0,glitch:0,filterOctaves:0};
 const texture=field(seconds,37.7,seed),breath=field(seconds,53.3,seed+7),space=field(seconds,71.9,seed+19);
 const segment=Math.floor(seconds/43.7),phase=seconds/43.7-segment;
 const event=hash(segment,seed+37)>.78?Math.sin(Math.PI*phase)**8:0;
 const adventurous=Math.max(0,(a-.55)/.45)**2;
 return {chorus:a*.18*breath,space:a*.13*space,crush:adventurous*.42*texture*event,glitch:adventurous*.38*(1-texture)*event,filterOctaves:a*(breath-.5)*1.4};
}
export function evolvedSettings(baseline,offsets){
 // A zero Amount is an explicit bypass, even during an Evolve event.
 const glitch=baseline.texture.glitch>0?clamp(baseline.texture.glitch+offsets.glitch):0;
 return {chorus:clamp(baseline.sound.chorus+offsets.chorus),texture:{...baseline.texture,space:clamp(baseline.texture.space+offsets.space),crush:clamp(baseline.texture.crush+offsets.crush),glitch},filter:{...baseline.filter,cutoff:Math.max(30,Math.min(18000,baseline.filter.cutoff*2**offsets.filterOctaves))}};
}
