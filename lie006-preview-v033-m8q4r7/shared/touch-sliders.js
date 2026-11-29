// Touch Events let Safari keep ordinary vertical scrolling until a horizontal
// adjustment is established. Capture then stays with that touch's start surface,
// even outside the track; preventing pointermove alone cannot guarantee this.
export function sliderGesture(surface,{start,move,tap,end=()=>{}}){
 let drag=null,touchPointer=null;
 const finish=()=>{if(!drag)return;const old=drag;drag=null;if(old.kind==='pointer'&&surface.hasPointerCapture(old.id))surface.releasePointerCapture(old.id);end(old);};
 const begin=(point,kind,id)=>{if(drag)return false;const state=start(point);if(!state)return false;drag={...state,kind,id,x:point.clientX,y:point.clientY,active:kind==='pointer'};return true;};
 const travel=(point,event)=>{
  if(!drag)return;const dx=point.clientX-drag.x,dy=point.clientY-drag.y;
  if(!drag.active){if(Math.abs(dy)>=5&&Math.abs(dy)>=Math.abs(dx)){finish();return;}if(Math.abs(dx)<5||Math.abs(dx)<=Math.abs(dy)*1.25)return;drag.active=true;}
  // Once native scrolling has started, never change a parameter underneath it.
  if(drag.kind==='touch'&&!event.cancelable){finish();return;}
  event.preventDefault();move(point,drag,dx,dy);
 };
 surface.addEventListener('touchstart',e=>{if(e.touches.length!==1){finish();return;}const t=e.changedTouches[0];begin(t,'touch',t.identifier);},{passive:true});
 surface.addEventListener('touchmove',e=>{if(e.touches.length!==1){finish();return;}const t=[...e.changedTouches].find(t=>t.identifier===drag?.id);if(t&&drag?.kind==='touch')travel(t,e);},{passive:false});
 surface.addEventListener('touchend',e=>{const t=[...e.changedTouches].find(t=>t.identifier===drag?.id);if(!t||drag?.kind!=='touch')return;const dx=t.clientX-drag.x,dy=t.clientY-drag.y;if(!drag.active&&Math.abs(dx)>=5&&Math.abs(dx)>Math.abs(dy)*1.25)travel(t,e);if(drag&&(drag.active||Math.hypot(dx,dy)<5)){if(e.cancelable)e.preventDefault();if(!drag.active)tap(t,drag);}finish();},{passive:false});
 surface.addEventListener('touchcancel',finish,{passive:true});
 surface.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){if(e.isPrimary)touchPointer=e.pointerId;return;}if(e.button!==0)return;if(begin(e,'pointer',e.pointerId)){e.preventDefault();surface.setPointerCapture(e.pointerId);tap(e,drag,true);}});
 // Raw pointer moves arrive before the browser's TouchEvent movement slop.
 // Use them for precision; touchmove above still owns native scroll prevention.
 surface.addEventListener('pointermove',e=>{if(drag?.kind==='pointer'&&e.pointerId===drag.id||drag?.kind==='touch'&&e.pointerId===touchPointer)travel(e,e);});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(type,e=>{if(drag?.kind==='pointer'&&e.pointerId===drag.id)finish();});
 surface.addEventListener('contextmenu',e=>{if(drag)e.preventDefault();});window.addEventListener('blur',finish);window.addEventListener('pagehide',finish);return finish;
}
export function installTouchSliders(root=document){
 for(const input of root.querySelectorAll('input[type=range]')){
  const surface=document.createElement('span'),hit=document.createElement('span');surface.className='range-control';if(input.dataset.controlStyle==='slider')surface.classList.add('always-slider');hit.className='range-hit';hit.setAttribute('aria-hidden','true');input.before(surface);surface.append(input,hit);input.style.pointerEvents='none';let changed=false;
  const limits=()=>({lo:Number(input.min)||0,hi:input.max===''?100:Number(input.max),step:input.step==='any'?0:Number(input.step)||1});
  const assign=value=>{const {lo,hi,step}=limits();let next=Math.max(lo,Math.min(hi,value));if(step)next=lo+Math.round((next-lo)/step)*step;next=Math.max(lo,Math.min(hi,Number(next.toFixed(8))));if(next===Number(input.value))return;input.value=next;changed=true;input.dispatchEvent(new Event('input',{bubbles:true}));};
  const focus=()=>{input.classList.add('is-adjusting');input.focus({preventScroll:true});};
  sliderGesture(surface,{
   start:p=>{if(input.disabled)return;const rect=input.getBoundingClientRect(),{lo,hi}=limits(),inset=parseFloat(getComputedStyle(input).getPropertyValue('--range-inset'))||9.5,travel=Math.max(1,rect.width-2*inset),value=Number(input.value),centre=rect.left+inset+travel*(value-lo)/(hi-lo);changed=false;return {value,scale:(hi-lo)/travel,tap:lo+(p.clientX-rect.left-inset)/travel*(hi-lo),onThumb:Math.abs(p.clientX-centre)<=22};},
   tap:(p,d,mouse=false)=>{if(input.disabled)return;focus();if(!mouse||!d.onThumb){assign(d.tap);d.value=Number(input.value);}},
   move:(p,d,dx)=>{if(input.disabled)return;focus();if(!d.initialised){if(!d.onThumb){assign(d.tap);d.value=Number(input.value);}d.initialised=true;}assign(d.value+dx*d.scale*(p.shiftKey?.1:1));},
   end:()=>{input.classList.remove('is-adjusting');if(changed)input.dispatchEvent(new Event('change',{bubbles:true}));changed=false;}
  });
  // Touch taps are handled above; suppress only native label activation on the
  // transparent hit surface. The real range remains keyboard/accessibility usable.
  surface.addEventListener('click',e=>{if(e.target===hit)e.preventDefault();});
 }
}
