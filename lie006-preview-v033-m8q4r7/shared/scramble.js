// Move the raster runs themselves: the piano roll and generated note timings share one geometry.
function hash(row,fragment,seed){let n=(Math.imul(row+1,73856093)^Math.imul(fragment+1,19349663)^seed)>>>0;n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296;}
export function scrambleRaster(raster,amount=0,seed=24601){
 const a=Math.max(0,Math.min(1,amount));if(!a)return raster;
 const extent=Math.min(160,Math.max(8,raster.height*2))*a*a;
 const fragmentWidth=Math.max(2,Math.round(22*(1-a)+2)),sliceHeight=Math.max(1,Math.round(4*(1-a)));
 const runs=[];
 for(const run of raster.runs){
  // Anchor pieces to a common x grid so horizontal rows of a letter stay connected at low amounts.
  for(let x=run.x;x<run.x+run.width;){
   const cell=Math.floor(x/fragmentWidth),width=Math.min(run.x+run.width-x,(cell+1)*fragmentWidth-x);
   const dx=Math.round((hash(Math.floor(run.y/sliceHeight),cell,seed)*2-1)*extent);
   runs.push({x:Math.max(0,Math.min(raster.width-width,x+dx)),y:run.y,width});x+=width;
  }
 }
 // Union overlapping ink. No duplicated simultaneous notes or unbounded note stacking.
 runs.sort((a,b)=>a.y-b.y||a.x-b.x);const merged=[];
 for(const run of runs){const previous=merged.at(-1);if(previous&&previous.y===run.y&&previous.x+previous.width>=run.x)previous.width=Math.max(previous.width,run.x+run.width-previous.x);else merged.push({...run});}
 if(merged.length>60000)throw Error('Scramble is too detailed for this phrase. Reduce font size or text length.');
 return {...raster,runs:merged,scramble:{amount:a,seed}};
}
