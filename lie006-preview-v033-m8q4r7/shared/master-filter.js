export const FILTER_DEFAULTS=Object.freeze({mode:'off',cutoff:16000,resonance:0,auto:false,speed:.03,depth:.4,glide:.2});
export function filterSettings(raw={}){const s={...FILTER_DEFAULTS};for(const [key,lo,hi]of [['cutoff',30,18000],['resonance',0,1],['speed',.002,2],['depth',0,1],['glide',0,2]])if(Number.isFinite(+raw[key]))s[key]=Math.max(lo,Math.min(hi,+raw[key]));s.mode=['lowpass','highpass'].includes(raw.mode)?raw.mode:'off';s.auto=raw.auto===true;return s;}
export const filterFrequency=(s,phase)=>Math.max(30,Math.min(18000,s.cutoff*2**(s.auto?s.depth*4*Math.sin(phase):0)));
export function masterFilter(ctx,raw={}){
 const input=ctx.createGain(),output=ctx.createGain(),dry=ctx.createGain(),lp=ctx.createBiquadFilter(),hp=ctx.createBiquadFilter(),lg=ctx.createGain(),hg=ctx.createGain();
 lp.type='lowpass';hp.type='highpass';input.connect(dry);dry.connect(output);input.connect(lp);input.connect(hp);lp.connect(lg);hp.connect(hg);lg.connect(output);hg.connect(output);
 let state=filterSettings(raw),phase=0,previous=ctx.currentTime,lastCutoff=null;
 const tick=(now=ctx.currentTime)=>{const dt=Math.max(0,Math.min(.2,now-previous));previous=now;if(state.mode==='off')return;phase=(phase+dt*state.speed*Math.PI*2)%(Math.PI*2);const cutoff=Math.min(ctx.sampleRate*.45,filterFrequency(state,phase));if(cutoff===lastCutoff)return;lastCutoff=cutoff;for(const f of [lp,hp])f.frequency.setTargetAtTime(cutoff,now,Math.max(.005,state.glide));};
 const set=(raw,initial=false)=>{state=filterSettings(raw);lastCutoff=null;for(const [param,value]of [[dry.gain,state.mode==='off'?1:0],[lg.gain,state.mode==='lowpass'?1:0],[hg.gain,state.mode==='highpass'?1:0],[lp.Q,.5+state.resonance*5],[hp.Q,.5+state.resonance*5]]){if(initial)param.value=value;else param.setTargetAtTime(value,ctx.currentTime,.025);}tick();};
 set(raw,true);return {input,output,set,tick,dispose(){for(const n of [input,output,dry,lp,hp,lg,hg])n.disconnect();}};
}
