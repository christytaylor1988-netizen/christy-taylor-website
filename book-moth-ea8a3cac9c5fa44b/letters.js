// Find rows of similarly sized glyphs without relying on a particular cover layout.
function lettering(p,w,h,level=172,light=true){
 const mask=new Uint8Array(w*h),stack=new Int32Array(w*h),parts=[]
 for(let i=0;i<mask.length;i++){
  const value=(p[4*i]*2+p[4*i+1]*2+p[4*i+2])/5
  mask[i]=light?value>level:value<level
 }
 for(let i=w+1;i<mask.length-w-1;i++){
  if(!mask[i])continue
  let x0=w,x1=0,y0=h,y1=0,n=1,k=0
  stack[0]=i;mask[i]=0
  while(k<n){
   const j=stack[k++],x=j%w,y=(j/w)|0
   if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y
   if(!x||!y||x===w-1||y===h-1)continue
   for(let d=-w;d<=w;d+=w)for(let u=j+d-1;u<=j+d+1;u++)if(mask[u]){mask[u]=0;stack[n++]=u}
  }
  const H=y1-y0+1,W=x1-x0+1,fill=n/(W*H)
  if(H<Math.max(h*.009,7)||H>h*.185||W<.075*H||W>H*3.1||fill<.049||fill>.96||n<10)continue
  if(parts.length>3800)return []
  parts.push({x0,x1,y0,y1,H,W,cy:(y1+y0)/2,indices:stack.slice(0,n)})
 }
 const groups=[]
 for(const a of parts.sort((a,b)=>a.x0-b.x0)){
  let found,distance=Infinity
  for(const g of groups){
   const b=g.at(-1),gap=a.x0-b.x1
   if(gap>b.H*1.9||gap<-.35*b.W||Math.min(a.H,b.H)/Math.max(a.H,b.H)<.54)continue
   const dy=Math.min(Math.abs(a.cy-b.cy),Math.abs(a.y1-b.y1))
   if(dy<.24*Math.min(a.H,b.H)&&dy+Math.abs(gap)*.09<distance){found=g;distance=dy+Math.abs(gap)*.09}
  }
  if(found)found.push(a);else groups.push([a])
 }
 let bands=[]
 for(const g of groups){
  if(g.length<3)continue
  const l=g[0].x0,r=g.at(-1).x1,t=Math.min(...g.map(a=>a.y0)),b=Math.max(...g.map(a=>a.y1))
  if((r-l)<1.65*(b-t)||r-l<w*.07)continue
  const width=r-l+1,height=b-t+1,data=new Uint8Array(width*height).fill(255)
  for(const a of g)for(const j of a.indices)data[((j/w|0)-t)*width+j%w-l]=0
  if(height<24&&width>height*6){
   for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const off=((t+j)*w+l+i)*4
    const v=(p[off]*2+p[off+1]*2+p[off+2])/5
    data[j*width+i]=Math.min(255,Math.max(0,light?430-v*2.15:v*2-90))
   }
  }
  bands.push({data,width,height,y:(t+b)/2/h,x:l/w,h:height/h,score:g.length*height})
 }
 return bands.sort((a,b)=>b.score-a.score).slice(0,12).sort((a,b)=>a.y-b.y)
}
function sheet(bands){
 if(!bands.length)return null
 const width=1360,height=bands.length*100+24,data=new Uint8Array(width*height).fill(255)
 for(let i=0;i<bands.length;i++){
  const band=bands[i],s=Math.min(65/band.height,(width-60)/band.width)
  for(let j=0;j<s*band.height;j++)for(let k=0;k<s*band.width;k++){
   const v=band.data[Math.floor(j/s)*band.width+Math.floor(k/s)]
   const idx=(i*100+24+j)*width+30+k
   data[idx]=v
   if(!v&&band.height>=48)data[idx-1]=0
  }
 }
 return {data,width,height}
}
if(typeof module!=='undefined')module.exports={lettering,sheet}
