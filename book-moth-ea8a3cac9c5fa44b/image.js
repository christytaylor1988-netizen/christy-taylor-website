function enhance(data,w,h){
 const out=new Uint8Array(w*h),cols=new Int32Array(256)
 for(let y=0;y<h;y++){
  cols.fill(0)
  for(let x=0;x<w;x++)cols[data[y*w+x]]++
  let bg=0,sum=0
  while(sum<w*0.5)sum+=cols[bg++]
  for(let x=0;x<w;x++){
   const p=data[y*w+x]
   out[y*w+x]=Math.max(0,Math.min(255,275+(bg<128?bg-p:p-bg)*2.7))
  }
 }
 return out
}
if(typeof module!=="undefined") module.exports=enhance
