export const NAMES = ['TIME','GRAVITY','SPACE','DECAY','CHANGE'];
export const DEFAULTS = [.61,.36,.70,.24,.52];
export const clamp01 = x => Number.isFinite(x) ? Math.max(0,Math.min(1,x)) : 0;
export function randomGenerator(seed=1){let x=seed>>>0||1;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)/4294967296;};}
export const cycleSeconds = speed => 720 * (8/720)**clamp01(speed);
export const stretchFactor = time => 2 * 300**clamp01(time);
export class Motion {
 constructor(seed=42){this.values=Float64Array.from(DEFAULTS);this.channels=DEFAULTS.map((base,i)=>({base,mode:'off',speed:.3+i*.023,value:base,from:base,to:base,phase:1,duration:1,random:randomGenerator(seed+i*982451653),held:false}));}
 configure(i,patch){const c=this.channels[i];if(!c)return;if(Number.isFinite(patch.base))c.base=clamp01(patch.base);if(Number.isFinite(patch.speed))c.speed=clamp01(patch.speed);if(['off','glide','random'].includes(patch.mode)&&patch.mode!==c.mode){c.mode=patch.mode;c.phase=1;}if(typeof patch.held==='boolean'){if(c.held&&!patch.held){c.from=c.value;c.phase=1;}c.held=patch.held;}if(patch.base!==undefined){c.from=c.value;c.to=c.base;c.phase=0;c.duration=.3;}}
 step(dt){for(let i=0;i<5;i++){const c=this.channels[i];if(c.mode==='off'||c.held){c.value+=(c.base-c.value)*(1-Math.exp(-dt/.12));}else{c.phase+=dt/c.duration;if(c.phase>=1){c.from=c.value;const width=i===1?.22:.32;const lo=Math.max(.015,c.base-width),hi=Math.min(.985,c.base+width);c.to=c.mode==='glide'?(c.to>c.base?lo:hi):lo+c.random()*(hi-lo);c.duration=cycleSeconds(c.speed)*(c.mode==='glide'?.5:.16+c.random()*.42);c.phase=0;}const p=Math.min(1,c.phase);c.value=c.from+(c.to-c.from)*(p*p*(3-2*p));}this.values[i]=clamp01(c.value);}return this.values;}
}
