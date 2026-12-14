'use strict'
// Locate text runs by the alternating light and dark strokes along each row.
function textBands(im){
 const {data:d,w,h}=im,step=Math.max(12,Math.round(w/58)),cx=Math.ceil(w/step)
 let tracks=[]
 for(let y=1;y<h-1;y++){
  let hits=0,score=0
  const strength=[]
  for(let i=0;i<cx;i++){
   let s=0
   for(let x=Math.max(i*step,3);x<Math.min((i+1)*step,w);x++){
    let j=y*w+x
    s+=Math.min(100,Math.abs(d[j]-d[j-3]))
   }
   strength.push(s/step)
   if(s/step>18)hits++
   score+=Math.max(0,s/step-14)
  }
  tracks.push({y,score:score/cx,hits:hits/cx,strength})
 }
 let active=[],rows=[]
 function push(){
  if(!active.length)return
  const first=active[0],last=active[active.length-1],height=last.y-first.y+1
  active=[]
  if(height<Math.max(6,.006*h)||height>h*.135)return
  const inside=tracks.slice(first.y-1,last.y)
  const cols=[]
  for(let i=0;i<cx;i++)if(inside.reduce((s,t)=>s+(t.strength[i]>16),0)/height>.28)cols.push(i)
  if(cols.length<4)return
  const x0=Math.max(0,(cols[0]-1)*step),x1=Math.min(w,(cols.at(-1)+2)*step)
  if((x1-x0)/height<4)return
  const density=cols.length/(cols.at(-1)-cols[0]+1)
  if(density<.18)return
  const pad=Math.min(Math.round(.35*height),15)
  const y0=Math.max(0,first.y-pad),y1=Math.min(h,last.y+pad)
  rows.push({x:x0/w,y:(first.y+last.y)/2/h,h:height/h,w:(x1-x0)/w,x0,x1,y0,y1,score:cols.length*height})
 }
 for(let t of tracks){
  if(t.hits>.135&&t.score>2.8)active.push(t)
  else if(active.length&&t.y-active.at(-1).y>3)push()
 }
 push()
 return rows.sort((a,b)=>b.score-a.score).slice(0,22).sort((a,b)=>a.y-b.y)
}
function mosaic(im,bands){
 const {w,h,data:d}=im,width=1550,step=86,height=bands.length*step+20,data=new Uint8Array(width*height).fill(255)
 bands.forEach((b,i)=>{
  const {x0,x1,y0,y1}=b
  const scale=Math.min(62/(y1-y0),(width-48)/(x1-x0))
  const bins=new Uint32Array(256)
  for(let y=y0;y<y1;y+=2)for(let x=x0;x<x1;x+=2)bins[d[y*w+x]]++
  function quantile(q){let n=bins.reduce((a,b)=>a+b,0)*q,k=0;while(n>0)n-=bins[k++];return k}
  const bg=quantile(.5),light=bg<131,delta=light?quantile(.95)-bg:bg-quantile(.05)
  for(let y=0;y<(y1-y0)*scale;y++)for(let x=0;x<(x1-x0)*scale;x++){
    const u=x/scale+x0,v=y/scale+y0,j=(v|0)*w+(u|0),fx=u%1,fy=v%1
    const px=(d[j]*(1-fx)+d[j+1]*fx)*(1-fy)+(d[j+w]*(1-fx)+d[j+w+1]*fx)*fy
    data[(step*i+20+y)*width+20+x]=Math.min(255,Math.max(0,267+(light?bg-px:px-bg)*240/Math.max(42,delta)))
  }
 })
 return {w:width,h:height,data}
}
if(typeof module!=='undefined')module.exports={textBands,mosaic}
