import {reverseReverb} from './space-reverb.js?v=pro-reverb-touch';
// Lazy reverse-only return; source GLITCH never enters this path.
export function echoReturn(ctx){
 const input=ctx.createGain(),output=ctx.createGain(),dry=ctx.createGain();input.connect(dry);dry.connect(output);
 let reverse=null,gate=null,timer=null,disposed=false,lastAmount=null,lastLength=null;
 const set=(amount=0,length=1)=>{
  if(disposed||amount===lastAmount&&length===lastLength)return;lastAmount=amount;lastLength=length;clearTimeout(timer);
  if(amount>0&&!reverse){reverse=reverseReverb(ctx,{space:amount,decay:length,tone:.45});gate=ctx.createGain();gate.gain.value=0;input.connect(gate);gate.connect(reverse.input);reverse.output.connect(output);}
  dry.gain.setTargetAtTime(amount>0?0:1,ctx.currentTime,.025);
  if(reverse){reverse.set({space:amount,decay:length,tone:.45});gate.gain.setTargetAtTime(amount>0?1:0,ctx.currentTime,.025);}
  if(amount===0&&reverse)timer=setTimeout(()=>{if(disposed)return;input.disconnect(gate);gate.disconnect();reverse.dispose();reverse=null;gate=null;},(length+1)*1000);
 };
 return {input,output,set,dispose(){disposed=true;clearTimeout(timer);reverse?.dispose();gate?.disconnect();input.disconnect();output.disconnect();dry.disconnect();}};
}
