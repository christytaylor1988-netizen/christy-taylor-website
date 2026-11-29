// Compact, immutable sweep of sounding pitch classes. Built outside the audio callback.
export class HarmonyTimeline {
 constructor(notes,mapPitch=n=>n.pitch){
  const edges=[];for(const n of notes){const pc=((Math.round(mapPitch(n))%12)+12)%12;edges.push([n.start,pc,1],[n.start+n.duration,pc,-1]);}
  edges.sort((a,b)=>a[0]-b[0]);const counts=new Int32Array(12),ticks=[],masks=[];
  for(let i=0;i<edges.length;){const tick=edges[i][0];do{counts[edges[i][1]]+=edges[i][2];i++;}while(i<edges.length&&edges[i][0]===tick);let mask=0;for(let p=0;p<12;p++)if(counts[p]>0)mask|=1<<p;ticks.push(tick);masks.push(mask);}
  this.ticks=Float64Array.from(ticks);this.masks=Uint16Array.from(masks);
 }
 at(tick){let lo=0,hi=this.ticks.length;while(lo<hi){const mid=(lo+hi)>>>1;if(this.ticks[mid]<=tick)lo=mid+1;else hi=mid;}return lo?this.masks[lo-1]:0;}
}
