'use strict'
// Continuous edges between two covers run much farther than individual letter strokes.
function edges(view){
 const {w,h,data}=view,trim=.16,step=Math.max(1,Math.floor(w/340))
 const t=Math.max(1,Math.round(h*.002)),points=[]
 for(let y=t*3;y<h-t*3;y++){
  let best=0,slope=0
  for(let k=-4;k<=4;k++){
   const angle=k*.01
   let s=0,n=0
   for(let x=w*trim|0;x<w*(1-trim);x+=step){
    const j=(y+Math.round(angle*(x-w/2)))*w+x
    if(j<3*t*w||j>=data.length-3*t*w)continue
    let d=Math.abs(data[j-t*w]-data[j+t*w])
    const outside=Math.abs(data[j-t*3*w]-data[j+t*3*w])
    s+=Math.min(1,(d*.7+outside*.3)/42)
    n++
   }
   if(n&&s/n>best){best=s/n;slope=angle}
  }
  points.push({y,slope,strength:best})
 }
 const radius=Math.max(8,h*.044)
 const peaks=[]
 for(const p of points.sort((a,b)=>b.strength-a.strength)){
  if(p.strength<.80)break
  if(!peaks.some(b=>Math.abs(p.y-b.y)<radius))peaks.push(p)
 }
 const lines=peaks.filter(p=>p.y>.025*h&&p.y<h*.975).sort((a,b)=>a.y-b.y)
 return lines
}
function segments(view,lines=edges(view)){
 const {w,h}=view
 if(lines.length<3)return []
 const limits=[{y:0,slope:0},...lines,{y:h,slope:0}],result=[]
 for(let i=1;i<limits.length;i++){
  const a=limits[i-1],b=limits[i],delta=b.y-a.y
  if(delta<h*.044||delta>h*.28||w/delta<3.1)continue
  result.push({a,b,h:delta/h,y:(a.y+b.y)/2/h})
 }
 return result
}
if(typeof module!=='undefined')module.exports={edges,segments}
function isolate(im,bands){
 const width=1440,step=142,height=step*bands.length+8,data=new Uint8Array(width*height).fill(255)
 const {data:p,w,h}=im
 for(let i=0;i<bands.length;i++){
  const {a,b}=bands[i],delta=b.y-a.y
  const scale=Math.min(125/delta,(width-36)/w)
  const sample=(x,y)=>{
   const u=x/scale,v=a.y+y/scale+((a.slope+b.slope)*.5)*(u-w/2)
   if(u>=w-1||v<0||v>=h-1)return 240
   const j=(v|0)*w+(u|0),fx=u%1,fy=v%1
   return (p[j]*(1-fx)+p[j+1]*fx)*(1-fy)+(p[j+w]*(1-fx)+p[j+w+1]*fx)*fy
  }
  let hist=new Uint32Array(256),total=0
  for(let x=scale*w*.15;x<scale*w*.85;x+=3)for(let y=scale*delta*.12;y<scale*delta*.88;y+=3){hist[Math.round(sample(x,y))]++;total++}
  function quantile(q){let t=total*q,n=0;while(t>0)t-=hist[n++];return n}
  const bg=quantile(.5),reverse=bg<128,min=quantile(.035),max=quantile(.965)
  for(let y=0;y<scale*delta*.82;y++)for(let x=0;x<scale*w*.96;x++){
   const v=sample(x+scale*w*.02,y+scale*delta*.09)
   const diff=reverse?v-bg:bg-v,denom=reverse?max-bg:bg-min
   data[(step*i+20+y)*width+18+x]=Math.max(0,Math.min(255,264-255*diff/Math.max(35,denom)))
  }
 }
 return {w:width,h:height,data}
}
if(typeof module!=='undefined')module.exports.isolate=isolate
