// Linear spatial processing depends only on pitch, source format and echo
// index. Overlapping notes on the same route keep independent envelopes.
// Release the common path only after the last contributing note has ended.
export function spatialRoutes(pro){
  const groups=new WeakMap();
  return {voice(destination,note,hz){
    let routes=groups.get(destination);
    if(!routes){routes=new Map();groups.set(destination,routes);}
    const key=[note.pitch,note.echoIndex||0,!!note.stereoSource].join('/');
    let entry=routes.get(key);
    if(!entry){
      entry={count:0,route:pro.voice(destination,note,hz)};
      routes.set(key,entry);
    }
    entry.count++;
    let disposed=false;
    return {input:entry.route.input,dispose(){
      if(disposed)return;
      disposed=true;
      if(--entry.count===0){routes.delete(key);entry.route.dispose();}
    }};
  }};
}
