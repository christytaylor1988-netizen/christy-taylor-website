// HSV disc and value control. Keep the floating-point cursor independent of hex rounding.
export function themeWheel(panel,onColour){
 const get=id=>panel.querySelector('#'+id);
 const swatch=get('themeCustom'),area=get('wheelArea'),disc=get('themeDisc'),pin=get('wheelPin'),light=get('themeLight');
 const tau=2*Math.PI;
 let hue=0,sat=0,value=1,drag=null,editing=false;
 function render(){
  pin.style.left=(50+50*sat*Math.cos(hue*tau))+'%';
  pin.style.top=(50+50*sat*Math.sin(hue*tau))+'%';
  disc.style.setProperty('--darkness',1-value);
  light.value=Math.round(value*1000);
  get('lightValue').textContent=Math.round(value*100)+'%';
  disc.setAttribute('aria-valuenow',Math.round(hue*360));
  disc.setAttribute('aria-valuetext',Math.round(hue*360)+' degrees, '+Math.round(sat*100)+'% saturation');
 }
 function publish(){
  const channel=n=>{
   const k=(n+hue*6)%6;
   return Math.round(255*value*(1-sat*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,'0');
  };
  editing=true;
  try{onColour('#'+channel(5)+channel(3)+channel(1));}finally{editing=false;}
  render();
 }
 function point(e){
  const r=disc.getBoundingClientRect(),x=2*(e.clientX-r.left)/r.width-1,y=2*(e.clientY-r.top)/r.height-1;
  sat=Math.min(1,Math.hypot(x,y));hue=(Math.atan2(y,x)/tau+1)%1;
  publish();
 }
 disc.onpointerdown=e=>{
  if(e.button!==0||drag!==null)return;
  e.preventDefault();drag=e.pointerId;disc.setPointerCapture(drag);point(e);
 };
 disc.onpointermove=e=>{if(drag===e.pointerId)point(e);};
 disc.onpointerup=e=>{if(drag===e.pointerId){point(e);drag=null;}};
 disc.onlostpointercapture=disc.onpointercancel=()=>{drag=null;};
 disc.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  const step=e.shiftKey?10:1;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft')hue=(hue+(e.key==='ArrowRight'?step:-step)/360+1)%1;
  else sat=Math.max(0,Math.min(1,sat+(e.key==='ArrowUp'?step:-step)/100));
  publish();
 };
 light.oninput=()=>{value=+light.value/1000;publish();};
 swatch.onclick=()=>{area.hidden=!area.hidden;swatch.setAttribute('aria-expanded',String(!area.hidden));};
 return hex=>{
  swatch.style.backgroundColor=hex;swatch.title='Colour wheel · '+hex;
  if(editing)return;
  const [r,g,b]=hex.slice(1).match(/../g).map(c=>parseInt(c,16)/255);
  value=Math.max(r,g,b);const d=value-Math.min(r,g,b);
  sat=value?d/value:0;
  if(d)hue=(((value===r?(g-b)/d:value===g?2+(b-r)/d:4+(r-g)/d)/6)+1)%1;
  render();
 };
}
