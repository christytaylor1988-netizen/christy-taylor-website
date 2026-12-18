export function dialValue(value,delta,min,max,step){const next=Math.max(min,Math.min(max,value+delta));return Math.max(min,Math.min(max,Number((min+Math.round((next-min)/step)*step).toFixed(8))));}
export function installDials(){
 const controls=[];let mode='sliders';try{mode=localStorage.getItem('midium.pro.controls.v2')==='dials'?'dials':'sliders';}catch{}
 const row=document.createElement('label');row.className='select';row.textContent='CONTROL STYLE';const select=document.createElement('select');select.id='controlStyle';select.add(new Option('DIALS','dials'));select.add(new Option('SLIDERS','sliders'));row.append(select);document.getElementById('help').prepend(row);const choices=document.createElement('div');choices.className='control-style-buttons';select.hidden=true;const buttons=['dials','sliders'].map(value=>{const button=document.createElement('button');button.type='button';button.textContent=value.toUpperCase();button.onclick=()=>{select.value=value;select.onchange();};choices.append(button);return button;});row.append(choices);
 for(const input of document.querySelectorAll('input[type=range]')){
  const surface=input.closest('.range-control');if(!surface||input.dataset?.controlStyle==='slider')continue;
  const dial=document.createElement('button');dial.type='button';dial.className='rotary';dial.setAttribute('role','slider');
  const label=input.getAttribute('aria-label')||input.labels?.[0]?.querySelector('.control-name')?.textContent||input.labels?.[0]?.childNodes[0]?.textContent||input.id;
  dial.setAttribute('aria-label',label.trim());dial.innerHTML='<span aria-hidden="true"></span>';surface.append(dial);
  const limits=()=>({min:Number(input.min)||0,max:input.max===''?100:Number(input.max),step:input.step==='any'?.001:Number(input.step)||1});
  const initial=Number(input.defaultValue||input.value);let dragging=null,previousTap=-Infinity,changed=false;
  const sync=()=>{const {min,max}=limits(),value=Number(input.value);dial.style.setProperty('--dial-angle',(-135+(value-min)/(max-min)*270)+'deg');dial.setAttribute('aria-valuemin',String(min));dial.setAttribute('aria-valuemax',String(max));dial.setAttribute('aria-valuenow',String(value));const readout=document.getElementById(input.id+'Value');dial.setAttribute('aria-valuetext',readout?.value||String(value));dial.disabled=input.disabled;};
  const assign=value=>{const {min,max,step}=limits();const next=dialValue(value,0,min,max,step);if(next!==Number(input.value)){input.value=String(next);changed=true;input.dispatchEvent(new Event('input',{bubbles:true}));}sync();};
  const finish=()=>{const old=dragging;dragging=null;if(old&&dial.hasPointerCapture(old.id))dial.releasePointerCapture(old.id);if(changed)input.dispatchEvent(new Event('change',{bubbles:true}));changed=false;};
  dial.addEventListener('pointerdown',e=>{if(e.button!==0||dial.disabled)return;e.stopPropagation();e.preventDefault();dial.focus({preventScroll:true});dragging={id:e.pointerId,y:e.clientY,x:e.clientX,startY:e.clientY,value:Number(input.value),travel:0};changed=false;dial.setPointerCapture(e.pointerId);});
  dial.addEventListener('pointermove',e=>{if(!dragging||e.pointerId!==dragging.id)return;e.stopPropagation();e.preventDefault();const {min,max}=limits(),fine=e.shiftKey||Math.abs(e.clientX-dragging.x)>60;const dy=dragging.y-e.clientY;dragging.travel+=Math.abs(dy);dragging.y=e.clientY;dragging.value=Math.max(min,Math.min(max,dragging.value+dy*(max-min)/180*(fine?.15:1)));assign(dragging.value);});
  dial.addEventListener('pointerup',e=>{if(!dragging||dragging.id!==e.pointerId)return;e.stopPropagation();const tap=dragging.travel<4,now=performance.now();if(tap&&now-previousTap<350){assign(initial);previousTap=-Infinity;}else previousTap=tap?now:-Infinity;finish();});
  for(const type of ['pointercancel','lostpointercapture','blur'])dial.addEventListener(type,finish);
  dial.addEventListener('touchstart',e=>e.stopPropagation(),{passive:true});dial.addEventListener('touchmove',e=>e.stopPropagation(),{passive:false});dial.addEventListener('touchend',e=>e.stopPropagation(),{passive:false});
  dial.addEventListener('dblclick',e=>{e.preventDefault();e.stopPropagation();assign(initial);finish();});dial.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();});
  dial.addEventListener('keydown',e=>{const {min,max,step}=limits();let next=Number(input.value);if(['ArrowUp','ArrowRight'].includes(e.key))next+=step;else if(['ArrowDown','ArrowLeft'].includes(e.key))next-=step;else if(e.key==='Home')next=min;else if(e.key==='End')next=max;else if(e.key==='PageUp')next+=(max-min)/10;else if(e.key==='PageDown')next-=(max-min)/10;else return;e.preventDefault();e.stopPropagation();assign(next);finish();});
  input.addEventListener('input',sync);input.addEventListener('change',sync);controls.push({input,dial,finish,sync});sync();
 }
 const apply=()=>{const desktop=document.body.classList?.contains('wide');document.body.dataset.controls=desktop?'sliders':mode;select.value=mode;for(const b of buttons)b.setAttribute('aria-pressed',String(b.textContent.toLowerCase()===mode));for(const {input,dial,finish,sync}of controls){finish();const rotary=!desktop&&mode==='dials';
   dial.hidden=!rotary;input.tabIndex=rotary?-1:0;input.setAttribute('aria-hidden',String(rotary));sync();}try{localStorage.setItem('midium.pro.controls.v2',mode);}catch{}};
 document.addEventListener?.('midium-layout',apply);select.onchange=()=>{mode=select.value;apply();};apply();
 // Programmatic presets update native values without events. Refresh only the display, at low rate.
 const timer=setInterval(()=>{if(!document.hidden)for(const c of controls)if(!c.dial.hidden)c.sync();},200);
 window.addEventListener('pagehide',()=>{clearInterval(timer);for(const c of controls)c.finish();},{once:true});
}
