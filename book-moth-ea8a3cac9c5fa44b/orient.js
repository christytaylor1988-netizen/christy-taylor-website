'use strict'
const Orient=(()=>{
 // Map OCR boxes from individual quarter turns back to the original photo.
 function rect(r,x,y,w,h){
  return [[x,y,w,h],[1-y-h,x,h,w],[1-x-w,1-y-h,w,h],[y,1-x-w,h,w]][r]
 }
 function turn(image,r){
  if(!r)return image
  const {w,h,data}=image,p=new Uint8Array(w*h)
  for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j++)
    p[r===1?(w-x-1)*h+y:r===3?x*h+h-1-y:p.length-1-j]=data[j]
  return {w:r%2?h:w,h:r%2?w:h,data:p}
 }
 function mono(p,w,h){
  const data=new Uint8Array(w*h)
  for(let j=0;j<data.length;j++)data[j]=Math.round(p[4*j]*.213+p[4*j+1]*.715+p[4*j+2]*.072)
  return {data,w,h}
 }
 function clean(image,range=1){
  const {w,h,data:p}=image,d=new Uint8Array(p.length)
  const step=Math.max(3,Math.round(Math.max(w,h)*.003*range)),rad=8*step
  const sample=new Uint8Array(17)
  for(let y=0;y<h;y++)for(let x=0;x<w;x+=step){
   for(let i=0;i<17;i++)sample[i]=p[y*w+Math.min(w-1,Math.max(0,x+i*step-rad))]
   sample.sort()
   const bg=sample[8]
   for(let u=x;u<Math.min(w,x+step);u++){
    const g=p[y*w+u]
    d[y*w+u]=Math.min(255,Math.max(0,275+2.65*(bg<128?bg-g:g-bg)))
   }
  }
  return {w,h,data:d}
 }
 function decode(data,image,r,mode){
  const rows=[]
  for(const block of data.blocks||[])for(const par of block.paragraphs)for(const l of par.lines){
    const a=l.bbox,x=a.x0/image.w,y=a.y0/image.h,w=(a.x1-a.x0)/image.w,h=(a.y1-a.y0)/image.h
    rows.push({text:l.text.trim(),conf:l.confidence,r,x,y:y+h/2,w,h,box:rect(r,x,y,w,h),mode})
  }
  return rows
 }
 return {turn,mono,clean,decode,rect}
})()
if(typeof module!=='undefined')module.exports=Orient
