// One final fader covers both audio paths and the recording tap. Disconnecting
// any effect or voice before this reaches zero can cut a non-zero sample.
const quickFade=.018;
export function retirePlayback(ctx,bus,seconds,cleanup){
  const gain=bus.playbackFade.gain;
  let timer,done=false,start=ctx.currentTime,end=start,level=1;
  function ramp(now,value,length){
    start=now;level=value;end=now+length;
    // A bare ramp on an unchanged AudioParam may interpolate from time zero.
    gain.cancelAndHoldAtTime(now);
    gain.setValueAtTime(value,now);
    gain.linearRampToValueAtTime(0,end);
  }
  function release(){
    if(done)return;
    clearTimeout(timer);
    // A delayed or suspended audio clock may lag wall time. Keep the old
    // graph connected through the last render block of its fade.
    const remaining=end+128/ctx.sampleRate-ctx.currentTime;
    if(remaining>0&&ctx.state==='running'){
      timer=setTimeout(release,Math.max(8,1000*remaining));return;
    }
    done=true;
    try{cleanup();}finally{bus.dispose();}
  }
  ramp(start,1,seconds||quickFade);
  timer=setTimeout(release,Math.ceil((seconds||quickFade)*1000)+6);
  return {ctx,bus,finish(){
    if(done)return;
    const t=ctx.currentTime;
    // A quick restart shortens STOP's remaining fade from its current
    // level. Restoring unity here would itself produce a click.
    if(end-t>quickFade)ramp(t,level*(end-t)/(end-start),quickFade);
    release();
  }};
}
