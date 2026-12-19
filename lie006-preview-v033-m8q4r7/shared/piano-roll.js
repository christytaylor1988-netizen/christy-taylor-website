import {pitchName,extendStroke,shapeRows,inkRows,eraseSegment} from './events.js?v=aligned-v15';
const black=p=>[1,3,6,8,10].includes(((p%12)+12)%12);
// The extended viewport has twelve pitches of headroom. Snap the two
// boundaries independently, so neighbours share a pixel edge at any zoom.
// Leave subpixel rows continuous to avoid rounding away an entire pitch.
const topPitch=139;
export function pitchRow(pitch,row,scroll=0,dpr=1,highest=topPitch){
 const i=highest-Math.round(pitch);
 const edge=index=>row*dpr<1?index*row-scroll:Math.round((index*row-scroll)*dpr)/dpr;
 const top=edge(i),bottom=edge(i+1);
 return {top,bottom,centre:(top+bottom)/2,height:bottom-top};
}
// White keys meet under the intervening black key. At E/F and B/C they
// meet directly on the same boundary as the grid.
export function keyGeometry(p,row,scroll=0,dpr=1,highest=127){
 const cell=pitchRow(p,row,scroll,dpr,highest);
 if(black(p))return {y:cell.top,height:cell.height,centre:cell.centre,black:true};
 const y=black(p+1)?pitchRow(p+1,row,scroll,dpr,highest).centre:cell.top;
 const end=black(p-1)?pitchRow(p-1,row,scroll,dpr,highest).centre:cell.bottom;
 return {y,height:end-y,centre:cell.centre,black:false};
}
// Draw the same gate at rest, under the Pencil and on the playback layer.
// All insets are symmetric. Continuous strokes meet on the row boundary.
function paintGate(ctx,x,width,cell,dpr,continuous,edge,active=false){
 const snap=continuous||width*dpr<1;
 let left=snap?Math.round(x*dpr)/dpr:x;
 let w=snap?Math.max(1/dpr,Math.round((x+width)*dpr)/dpr-left):width;
 if(active&&w<6){left-=(6-w)/2;w=6;}
 const gap=continuous?0:Math.min(1,Math.round(cell.height*dpr*.075)/dpr);
 const y=cell.top+gap,h=cell.height-2*gap;
 ctx.fillRect(left,y,w,h);
 if(edge){
  // Inset the outline so it cannot paint the adjacent pitch or cover
  // the centre of a one-pixel gate.
  const line=Math.min(.65,h/4,w/4);
  ctx.strokeStyle=edge;ctx.lineWidth=line;
  ctx.strokeRect(left+line/2,y+line/2,w-line,h-line);
 }
}
// The source colour is literal, including black. Lighten toward white,
// preserving hue for playback highlights.
export function glowColour(ink){
 const rgb=parseInt(ink.slice(1),16);
 return '#'+[16,8,0].map(shift=>{
  const channel=(rgb>>shift)&255;
  return Math.round(channel+(255-channel)*.65).toString(16).padStart(2,'0');
 }).join('');
}
// In daylight only the note edge responds to brightness. Keep every grid
// colour independent of the chosen ink and surrounding theme.
export function rollPalette(ink,base,night){
 const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 const [r,g,b]=rgb(ink);
 const luma=(.2126*r+.7152*g+.0722*b)/255;
 if(!night){
  const amount=Math.max(0,Math.min(1,(luma-.38)/.52));
  return {paper:'#f2f2f2',grid:'#dcdcdc',octave:'#b5b5b5',beat:'#cdcdcd',
   edge:.46*amount*amount*(3-2*amount)};
 }
 const t=Math.max(0,Math.min(1,(luma-.18)/.56));
 const blend=t*t*(3-2*t);
 function mix(a,b){
  const start=rgb(a),end=rgb(b);
  return '#'+start.map((c,i)=>Math.round(c+(end[i]-c)*blend).toString(16).padStart(2,'0')).join('');
 }
 const paper=mix('#acaeaf','#303439');
 const grid=mix('#999d9f','#44494e');
 const octave=mix('#757b7e','#62696e');
 const beat=mix('#868c8e','#51585f');
 // A fine dark edge keeps mid-tones distinct as the paper passes their brightness.
 const [pr,pg,pb]=rgb(paper);
 const gap=Math.abs(luma-(.2126*pr+.7152*pg+.0722*pb)/255);
 return {paper,grid,octave,beat,edge:Math.max(0,1-gap/.27)*.68};
}

export class PianoRoll{
 constructor(viewport,canvas,surface,head){Object.assign(this,{viewport,canvas,surface,head});this.pitchOffset=0;this.zoom=3;this.verticalZoom=1;this.fitMode=true;this.tick=0;this.padding=36;this.active=new Map();this.noteActivity=new Map();this.background=document.createElement('canvas');this.manualUntil=0;this.followFrame=0;
 this.visible=true;
 if(typeof IntersectionObserver!=='undefined')new IntersectionObserver(entries=>{
  // A quick switch to Score and back can deliver both transitions at once.
  this.visible=entries[entries.length-1].isIntersecting;
  if(this.visible){this.draw();this.followPitch(true);}
 }).observe(viewport);
 const manual=()=>{this.manualUntil=performance.now()+2500;};viewport.addEventListener('wheel',manual,{passive:true});viewport.addEventListener('pointerdown',manual,{passive:true});
 viewport.addEventListener('scroll',()=>{this.limitEditScroll();this.queueDraw();});
 new ResizeObserver(()=>{
  if(!viewport.clientWidth||!viewport.clientHeight||this.stroke)return;
  this.grip?.setAttribute('aria-valuenow',String(viewport.clientHeight));
  if(this.editing&&this.editFrame&&(this.extended||this.gripDragging)){
   this.draw();this.limitEditScroll();return;
  }
  this.editFrame=null;
  // Scale just the keyboard gutter with the desktop. Notes still fit the
  // actual viewport and retain the same pitch and timing.
  this.padding=viewport.closest('#desk')&&matchMedia('(min-width: 980px)').matches?25:36;
  this.draw();this.followPitch(true);
 }).observe(viewport);}
 queueDraw(){if(this.drawFrame||this.visible===false)return;this.drawFrame=requestAnimationFrame(()=>{this.drawFrame=0;this.draw();});}
 set(c,preserve=false,edit=false){
  this.c=c;
  this.byId=new Map(c.notes.map(n=>[n.id,n]));
  if(edit&&this.editing){this.draw();return;}
  this.editFrame=null;if(!preserve){this.tick=0;this.active.clear();this.noteActivity.clear();this.head.style.display='none';this.viewport.scrollLeft=0;}this.draw();this.followPitch(true);}
 centreTop(){const centre=((this.c.viewHigh??this.c.high)+(this.c.viewLow??this.c.low))/2+this.pitchOffset;return Math.max(0,(139-centre+.5)*this.rowHeight()-this.viewport.clientHeight/2);}
 followPitch(immediate=false){if(!this.c||this.visible===false||this.stroke||(this.editing&&(!immediate||this.editFrame)))return;const v=this.viewport,target=this.centreTop();if(immediate){cancelAnimationFrame(this.followFrame);this.followFrame=0;v.scrollTop=target;this.limitEditScroll();this.draw();return;}if(this.followFrame)return;let last=performance.now();const step=now=>{this.followFrame=0;if(this.visible===false)return;if(now<this.manualUntil){this.followFrame=requestAnimationFrame(step);last=now;return;}const target=this.centreTop(),delta=target-v.scrollTop,dt=Math.min(.05,(now-last)/1000);last=now;v.scrollTop=Math.abs(delta)<.5?target:v.scrollTop+delta*(1-Math.exp(-dt/.12));this.queueDraw();if(Math.abs(target-v.scrollTop)>.5)this.followFrame=requestAnimationFrame(step);};this.followFrame=requestAnimationFrame(step);}
 toggleView(){if(this.stroke)return;this.editFrame=null;this.fitMode=!this.fitMode;this.viewport.dataset.view=this.fitMode?'fit':'zoom';this.zoom=this.fitMode?this.fitZoom():Math.max(3,this.fitZoom()*2);this.verticalZoom=1;this.manualUntil=0;this.draw();this.viewport.scrollLeft=this.fitMode?0:Math.max(0,this.padding+this.tick/(this.c?.unit||1)*this.zoom-this.viewport.clientWidth/2);this.followPitch(true);}
 fitZoom(){return Math.max(.001,(this.viewport.clientWidth-this.padding-25)/Math.max(1,this.c?.columns||this.c?.raster.width||1));}
 setTheme(theme){this.theme=theme;this.draw();}
 setPitchOffset(value){if(this.stroke){this.deferredPitch=value;return;}if(Math.abs(value-this.pitchOffset)<.001)return;this.pitchOffset=value;this.canvas.dataset.pitchOffset=String(value);this.canvas.setAttribute('aria-label','Piano roll notes, master pitch '+value.toFixed(1)+' semitones');this.followPitch();this.queueDraw();}
 rowHeight(){if(this.editFrame)return this.editFrame.row;if(!this.c)return 3;const count=(this.c.viewHigh??this.c.high)-(this.c.viewLow??this.c.low)+5;return Math.max(this.editing?this.viewport.clientHeight/128:.75,(this.viewport.clientHeight-4)/count);}
 fit(){
  if(this.stroke)return this.zoom;
  this.fitMode=false;this.toggleView();
  if(this.extended&&this.editing)this.frameExtremes();
  return this.zoom;
 }
 setActiveNotes(notes,time){
  this.active.clear();this.noteActivity??=new Map();this.noteActivity.clear();
  for(const n of notes){
   const age=Math.max(0,time-n.start),p=Math.round(n.pitch);
   if(n.noteId!==undefined)this.noteActivity.set(n.noteId,age);
   if(p>=-12&&p<=139)this.active.set(p,Math.min(this.active.get(p)??Infinity,age));
  }
 }
 // Scroll and resize events can land between the background and cursor
 // paints. Overlay the exact rows used to draw the cached grid for this frame.
 rowLayout(){
  return {row:this.rowHeight(),scroll:this.viewport.scrollTop,dpr:globalThis.devicePixelRatio||1,offset:this.pitchOffset};
 }
 keyboard(ctx,height){
  const {row,scroll,dpr}=this.paintedRows||this.rowLayout();
  const w=this.padding,night=this.viewport.closest?.('body.wide.night');
  const white=night?(this.theme?.keyWhite||'#fff9ee'):'#fff';
  const dark=night?(this.theme?.keyBlack||'#302421'):'#000';
  ctx.save();ctx.beginPath();ctx.rect(0,0,w,height);ctx.clip();
  ctx.textBaseline='middle';ctx.font=(w<36?'6.5px':'8px')+' Helvetica,Arial,sans-serif';
  const high=Math.min(topPitch,topPitch+2-Math.floor(scroll/row));
  const low=Math.max(-12,topPitch-2-Math.ceil((scroll+height)/row));
  for(const isBlack of [false,true])for(let p=low;p<=high;p++){
   if(black(p)!==isBlack)continue;
   const g=keyGeometry(p,row,scroll,dpr,topPitch),width=isBlack?w*.64:w;
   ctx.fillStyle=isBlack?dark:white;ctx.fillRect(0,g.y,width,g.height);
   const age=this.active.get(p);
   if(age!==undefined){
    ctx.globalAlpha=this.theme?.keyOpacity??.7;ctx.fillStyle=this.theme?.keyActive||'#ce714e';
    ctx.fillRect(0,g.y,width,g.height);ctx.globalAlpha=1;
    if(age<.045){ctx.fillStyle=white;ctx.fillRect(width-3,g.y,2,g.height);}
   }
   if(night||!isBlack){
    ctx.strokeStyle=night?(isBlack?'#231c18':'#9f9486'):'#999';
    ctx.lineWidth=.5;ctx.strokeRect(0,g.y,width,g.height);
   }
   if(!isBlack&&p%12===0){ctx.fillStyle=dark;ctx.fillText(pitchName(p),w*.65,g.centre);}
  }
  ctx.restore();
 }
 drawStroke(ctx){
  if(!this.stroke||this.stroke.hits)return;
  const v=this.viewport,{row,scroll,dpr,offset}=this.paintedRows||this.rowLayout();
  ctx.save();
  ctx.beginPath();ctx.rect(this.padding,0,v.clientWidth-this.padding,v.clientHeight);ctx.clip();
  ctx.fillStyle=this.c.presentation?.ink||'#000000';
  for(const [key,spans]of this.stroke.rows){
   const pitch=Math.max(0,Math.min(127,key+this.c.transpose));
   const cell=pitchRow(pitch+offset,row,scroll,dpr);
   for(const [a,b]of spans){
    const x=this.padding+a*this.zoom-v.scrollLeft;
    paintGate(ctx,x,(b-a+1)*this.zoom,cell,dpr,true,this.liveEdge);
   }
  }
  ctx.restore();
 }
 setEditTool(tool){
  const v=this.viewport;
  const wasEditing=this.editing;
  this.editing=!!tool;
  v.classList.toggle('drawing',this.editing);
  v.dataset.tool=tool||'';
  if(this.grip)this.grip.hidden=false;
  if(wasEditing===this.editing)return;
  cancelAnimationFrame(this.followFrame);this.followFrame=0;
  this.editFrame=null;
  if(this.grip)this.grip.setAttribute('aria-valuenow',String(v.clientHeight));
  if(!this.editing&&this.fitMode)v.scrollLeft=0;
  // The tools change the roll height. Frame once, then allow only explicit
  // navigation to move it while editing.
  this.draw();this.followPitch(true);
 }
 limitEditScroll(){
  const v=this.viewport;
  if(this.stroke){
   const {left,top}=this.stroke.geometry;
   if(Math.abs(v.scrollLeft-left)>.1)v.scrollLeft=left;
   if(Math.abs(v.scrollTop-top)>.1)v.scrollTop=top;
  }else if(this.editing&&this.c){
   // The renderer has 12 spare display rows at either end for pitch bend.
   // In the editor, keep the visible rows inside the playable MIDI range.
   const row=this.rowHeight(),lo=Math.max(0,(12-this.pitchOffset)*row);
   const hi=Math.max(lo,(140-this.pitchOffset)*row-v.clientHeight);
   if(v.scrollTop<lo-.6)v.scrollTop=lo;
   else if(v.scrollTop>hi+.6)v.scrollTop=hi;
  }
 }
 fitTime(){
  if(!this.editing||!this.c||this.stroke)return;
  const row=this.rowHeight();
  this.editFrame={row,zoom:this.fitZoom()};
  this.viewport.scrollLeft=0;this.draw();
 }
 scaleEditor(factor){
  if(this.stroke||!this.c||!this.viewport.clientWidth||!this.viewport.clientHeight)return;
  const v=this.viewport,h=v.clientHeight,centre=(v.scrollTop+h/2)/this.rowHeight();
  const row=Math.max(h/128,Math.min(Math.max(48,h/5),this.rowHeight()*factor));
  const zoom=Math.max(Math.max(.001,this.fitZoom()/8),Math.min(Math.max(128,4*this.fitZoom()),this.zoom*factor));
  const mid=(v.clientWidth-this.padding)/2;
  const cursor=this.tick/this.c.unit*this.zoom-v.scrollLeft;
  const follow=!this.editing&&this.tick>0&&cursor>=0&&cursor<=mid*2;
  const anchor=follow?cursor:mid;
  const left=!follow&&v.scrollLeft<1?0:(v.scrollLeft+anchor)*zoom/this.zoom-anchor;
  this.fitMode=false;v.dataset.view='zoom';this.zoom=zoom;this.editFrame={row,zoom};
  this.draw();v.scrollTop=centre*row-h/2;v.scrollLeft=Math.max(0,left);
  this.limitEditScroll();this.draw();
 }
 frameExtremes(){
  const c=this.c,v=this.viewport;
  if(!this.editing||!c?.notes.length)return;
  const h=v.clientHeight,row=this.rowHeight(),top=v.scrollTop;
  const high=139-c.high-this.pitchOffset,low=140-c.low-this.pitchOffset;
  if(high*row>=top+row&&low*row<=top+h-row)return;
  const fit=Math.max(h/128,Math.min(row,(h-2)/(low-high+4)));
  this.editFrame={row:fit,zoom:this.zoom};
  this.draw();
  // Use minimal travel if both extremes already fit at this scale.
  const lower=(low+2)*fit-h,upper=(high-2)*fit;
  v.scrollTop=fit<row?(high+low)*fit/2-h/2:Math.max(lower,Math.min(upper,top));
  this.limitEditScroll();this.draw();
 }
 installGrip(grip){
  const v=this.viewport;
  let drag;
  const resize=height=>{
   const centre=(v.scrollTop+v.clientHeight/2)/this.rowHeight();
   const row=this.rowHeight(),zoom=this.zoom;
   const size=Math.round(Math.min(900,Math.max(76,height)));
   v.style.setProperty('--edit-height',size+'px');
   grip.setAttribute('aria-valuenow',String(size));
   if(!this.editing){
    this.editFrame=null;
    this.draw();this.followPitch(true);
    return;
   }
   this.editFrame={zoom,row:Math.max(v.clientHeight/128,row)};
   this.draw();v.scrollTop=centre*this.rowHeight()-v.clientHeight/2;
   this.limitEditScroll();this.draw();
  };
  grip.setAttribute('aria-valuemin','76');grip.setAttribute('aria-valuemax','900');
  grip.addEventListener('pointerdown',e=>{
   if(e.button!==0||drag||this.stroke)return;
   e.preventDefault();grip.setPointerCapture(e.pointerId);this.gripDragging=true;
   drag={id:e.pointerId,offset:e.clientY-grip.getBoundingClientRect().top};
  });
  grip.addEventListener('pointermove',e=>{
   if(e.pointerId!==drag?.id)return;
   // The main panel centres itself when short. Its lower edge then moves
   // by only half the height change. Solve against the actual grip, even
   // when the layout switches from centred to scrolling during the drag.
   const target=e.clientY-drag.offset;
   for(let i=0;i<3;i++){
    const dy=target-grip.getBoundingClientRect().top;
    if(Math.abs(dy)<1)break;
    const main=v.closest('main');
    const centred=matchMedia('(min-width: 980px)').matches&&
     main.getBoundingClientRect().top>parseFloat(getComputedStyle(document.body).paddingTop)+1;
    resize(v.clientHeight+dy*(centred?2:1));
   }
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
   grip.addEventListener(event,e=>{if(e.pointerId===drag?.id){drag=null;this.gripDragging=false;}});
  }
  grip.addEventListener('keydown',e=>{
   if(!this.stroke&&['ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();resize(v.clientHeight+(e.key==='ArrowUp'?-24:24));
   }
  });
  this.grip=grip;
  grip.setAttribute('aria-valuenow',String(v.clientHeight));
 }
 enablePencil({size,tool=()=>"freehand",commit,prepare,getInk}){
  const v=this.viewport,canvas=this.canvas;
  let pointer=null,kind,last,frame=0,pan,edgeFrame=0,edgeClock,edgeStart,sample,releaseTimer;
  const stamp=()=>{
   const s=this.stroke,{bounds,zoom,row,offset,left,top}=s.geometry;
   const localX=Math.max(this.padding,Math.min(bounds.width-.01,sample.x));
   const localY=Math.max(0,Math.min(bounds.height-.01,sample.y));
   const x=(localX+left-this.padding)/zoom,y=Math.max(12,Math.min(139.999,(localY+top)/row+offset));
   if(s.hits){
    const p={x,y},before=s.hits.size;
    eraseSegment(s.index,s.hits,last||p,p);
    last=p;
    if(s.hits.size===before)return;
   }else{
    const half=s.thickness>>1;
    const p={x:Math.floor(x),pitch:Math.max(half,Math.min(127-half,139-Math.floor(y)))};
    if(!last||last.x!==p.x||last.pitch!==p.pitch){
     if(s.tool==='freehand')extendStroke(s.rows,last||p,p,s.thickness);
     else{
      s.anchor??=p;
      s.rows=shapeRows(s.tool,s.anchor,p,s.thickness,zoom,row);
     }
    }
    last=p;
   }
   if(!frame)frame=requestAnimationFrame(()=>{
    frame=0;
    if(s.hits)this.draw();else this.cursor(this.tick,false);
   });
  };
  // Only the time and pitch offsets can advance during a stroke. All
  // samples, including those taken while held still, share the same scale.
  const advance=now=>{
   edgeFrame=0;
   if(!this.stroke||!sample)return;
   const g=this.stroke.geometry;
   const pressure=distance=>Math.min(1,Math.max(0,1-distance/16));
   const right=pressure(g.bounds.width-sample.x);
   const vertical=pressure(g.bounds.height-sample.y)-pressure(sample.y);
   if(!right&&!vertical){edgeStart=0;return;}
   if(!edgeStart)edgeStart=now;
   const dt=Math.min(.05,Math.max(0,(now-edgeClock)/1000));edgeClock=now;
   if(now-edgeStart>90){
    g.advanceX=(g.advanceX||0)+right*dt*Math.min(240,Math.max(60,g.zoom*36));
    g.advanceY=(g.advanceY||0)+vertical*dt*18*g.row;
    const nextLeft=g.left+g.advanceX;
    const min=(12-g.offset)*g.row,max=(140-g.offset)*g.row-v.clientHeight;
    const nextTop=Math.min(max,Math.max(min,g.top+g.advanceY));
    if(nextLeft+v.clientWidth>v.scrollWidth-4)this.surface.style.width=Math.ceil(nextLeft+v.clientWidth+100)+'px';
    v.scrollLeft=nextLeft;v.scrollTop=nextTop;
    g.advanceX=nextLeft-v.scrollLeft;g.advanceY=nextTop-v.scrollTop;
    if(v.scrollLeft!==g.left||v.scrollTop!==g.top){
     g.left=v.scrollLeft;g.top=v.scrollTop;stamp();this.draw();
    }
   }
   edgeFrame=requestAnimationFrame(advance);
  };
  const extend=e=>{
   const s=this.stroke,{bounds}=s.geometry;
   sample={x:e.clientX-bounds.left,y:e.clientY-bounds.top};
   stamp();
   if(this.extended&&!s.hits&&!edgeFrame){
    edgeClock=performance.now();edgeFrame=requestAnimationFrame(advance);
   }
  };
  const finish=save=>{
   if(pointer===null)return;
   const id=pointer,s=this.stroke;
   pointer=null;this.stroke=null;last=null;pan=null;sample=null;
   clearTimeout(releaseTimer);releaseTimer=0;cancelAnimationFrame(frame);frame=0;
   cancelAnimationFrame(edgeFrame);edgeFrame=0;edgeStart=0;
   if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
   if(!s)return;
   if(save&&(!s.hits||s.hits.size)){
    if(s.hits)commit({hits:s.hits});
    else {
     commit({rows:s.rows,columns:s.columns,bottom:s.bottom,top:s.top});
     if(this.extended)this.frameExtremes();
    }
   }
   this.draw();
   if(this.deferredPitch!=null){
    const next=this.deferredPitch;this.deferredPitch=null;this.setPitchOffset(next);
   }
  };
  const capture=e=>{
   e.preventDefault();pointer=e.pointerId;kind=e.pointerType;
   // Embedded WebKit can lose capture or decline the request. Document
   // listeners below still receive the gesture in either case.
   try{canvas.setPointerCapture(pointer);}catch{}
  };
  canvas.addEventListener('pointerdown',e=>{
   if(!this.editing||e.button!==0)return;
   if(pointer!==null&&kind==='mouse'&&e.pointerType==='mouse')finish(true);
   if(pointer!==null)return;
   if(v.dataset.tool==='pan'){
    if(e.pointerType==='touch')return;
    capture(e);pan={x:e.clientX+v.scrollLeft,y:e.clientY+v.scrollTop};return;
   }
   if(!prepare()||!this.c)return;
   const bounds=canvas.getBoundingClientRect();
   if(e.clientX<bounds.left+this.padding)return;
   capture(e);
   cancelAnimationFrame(this.followFrame);this.followFrame=0;
   this.limitEditScroll();
   const c=this.c,row=this.rowHeight(),zoom=this.zoom;
   this.editFrame={row,zoom};
   this.stroke={rows:new Map(),tool:tool(),thickness:size(),columns:c.gridColumns||c.raster.width,
    bottom:(c.viewLow??c.low)-c.transpose,top:(c.viewHigh??c.high)-c.transpose,
    geometry:{bounds,zoom,row,offset:this.pitchOffset,left:v.scrollLeft,top:v.scrollTop}};
   if(v.dataset.tool==='eraser'){
    this.stroke.hits=new Set();
    this.stroke.index=inkRows(getInk(),c.transpose,c.typedNotes||c.notes,c.unit);
   }
   extend(e);
  });
  const release=e=>{
   if(pointer===null)return;
   if(!pan)extend(e);
   finish(true);
  };
  window.addEventListener('pointermove',e=>{
   if(e.pointerId!==pointer)return;
   if(kind==='mouse'&&e.buttons===0){finish(true);return;}
   clearTimeout(releaseTimer);
   if(pan){v.scrollLeft=pan.x-e.clientX;v.scrollTop=pan.y-e.clientY;return;}
   if(this.stroke?.hits||this.stroke?.tool==='freehand')
    for(const sample of e.getCoalescedEvents?.()||[])extend(sample);
   extend(e);
  },true);
  window.addEventListener('pointerup',e=>{if(e.pointerId===pointer)release(e);},true);
  window.addEventListener('mouseup',e=>{if(kind==='mouse'&&e.button===0)release(e);},true);
  canvas.addEventListener('lostpointercapture',e=>{
   if(e.pointerId!==pointer)return;
   // Capture loss may precede pointerup. Allow its final coordinates to
   // arrive. If the mouse has left the window, keep the last visible ink.
   if(kind==='mouse'){
    clearTimeout(releaseTimer);
    // A held mouse can still be intentionally scrolling at an edge.
    // Keep tracking until the actual release or window exit.
    if(!e.buttons)releaseTimer=setTimeout(()=>finish(true),0);
   }
  });
  window.addEventListener('mouseout',e=>{
   if(pointer!==null&&kind==='mouse'&&!e.relatedTarget&&!canvas.hasPointerCapture(pointer))finish(true);
  });
  window.addEventListener('click',e=>{
   if(pointer!==null&&kind==='mouse'&&!e.buttons)finish(true);
  },true);
  window.addEventListener('pointercancel',e=>{
   if(e.pointerId===pointer)finish(kind==='mouse'&&!this.stroke?.hits);
  },true);
  canvas.addEventListener('contextmenu',e=>{if(this.editing)e.preventDefault();});
  v.addEventListener('wheel',e=>{if(this.stroke)e.preventDefault();},{passive:false});
  window.addEventListener('blur',()=>finish(kind==='mouse'&&!this.stroke?.hits));
  return ()=>finish(false);
 }
 activeBlocks(ctx,height){
 if(!this.noteActivity?.size)return;
 const v=this.viewport,{row,scroll,dpr,offset}=this.paintedRows||this.rowLayout();ctx.save();ctx.beginPath();ctx.rect(this.padding,0,v.clientWidth-this.padding,height);ctx.clip();
 const ink=this.c.presentation?.ink||'#000000',glow=glowColour(ink);
 ctx.fillStyle=glow;
 // A short flash may widen horizontally, but stays inside its pitch row.
 for(const id of this.noteActivity.keys()){
  const n=this.byId?.get(id)??this.c.notes.find(n=>n.id===id);
  if(!n)continue;
  const x=this.padding+n.start/this.c.unit*this.zoom-v.scrollLeft,w=n.duration/this.c.unit*this.zoom;
  const cell=pitchRow(n.pitch+offset,row,scroll,dpr);
  if(x+w<this.padding||x>v.clientWidth||cell.bottom<0||cell.top>height)continue;
  paintGate(ctx,x,w,cell,dpr,n.ink||this.c.mode==='outline',this.liveEdge,true);
 }
 ctx.restore();
 }
 cursor(t,follow=true){this.tick=t;this.head.style.display='none';if(!this.c||!this.background.width||this.visible===false)return;const x=this.padding+t/this.c.unit*this.zoom,v=this.viewport;
 if(follow&&!this.editing&&!this.fitMode&&performance.now()>=this.manualUntil&&(x>v.scrollLeft+v.clientWidth-30||x<v.scrollLeft+this.padding)){const previous=v.scrollLeft;v.scrollLeft=Math.max(0,x-this.padding-40);if(v.scrollLeft!==previous){this.draw();return;}}
 const ctx=this.canvas.getContext('2d'),dpr=devicePixelRatio||1,height=this.canvas.height/dpr;ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(this.background,0,0);ctx.setTransform(dpr,0,0,dpr,0,0);const screenX=x-v.scrollLeft;this.drawStroke(ctx);
 if(t>0&&screenX>=this.padding&&screenX<=v.clientWidth){ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(screenX,0);ctx.lineTo(screenX,height);ctx.stroke();ctx.strokeStyle='#e92a93';ctx.lineWidth=1.5;ctx.stroke();ctx.fillStyle='#e92a93';ctx.beginPath();ctx.moveTo(screenX-4,0);ctx.lineTo(screenX+4,0);ctx.lineTo(screenX,7);ctx.closePath();ctx.fill();}
 this.activeBlocks(ctx,height);this.keyboard(ctx,height);ctx.restore();}
 draw(){if(!this.c||!this.viewport.clientWidth)return;const c=this.c,v=this.viewport,w=v.clientWidth,height=v.clientHeight,scroll=v.scrollLeft;
 this.paintedRows=this.rowLayout();
 const {row,scroll:sy,dpr,offset}=this.paintedRows;
 if(this.editFrame)this.zoom=this.editFrame.zoom;
 else if(this.fitMode)this.zoom=this.fitZoom();
 if(this.visible===false){
  // An explicit resize or colour draw can precede the visibility callback.
  const bounds=v.getBoundingClientRect();
  if(bounds.bottom<=0||bounds.top>=innerHeight||!height)return;
  this.visible=true;
 }
 // Navigation room after the end is visual only. It becomes part of the
 // phrase only when a drawn note occupies it.
 const extent=this.padding+(c.columns||c.raster.width)*this.zoom+25;
 const extra=this.editing?Math.ceil((w-this.padding)/2):0;
 this.surface.style.width=Math.max(w,extent+extra,this.editing?scroll+w+(this.stroke?30:0):0)+'px';this.surface.style.height=Math.max(height,152*row)+'px';
 const canvas=this.canvas;if(canvas.width!==Math.ceil(w*dpr))canvas.width=Math.ceil(w*dpr);if(canvas.height!==Math.ceil(height*dpr))canvas.height=Math.ceil(height*dpr);canvas.style.width=w+'px';canvas.style.height=height+'px';const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);const ink=c.presentation?.ink||'#000000';
 const night=!!v.closest?.('body.wide.night');
 const palette=rollPalette(ink,this.theme?.rollBackground||c.presentation?.background||'#f8f7f3',night);
 const edge=palette.edge>0?'rgba(18,21,25,'+palette.edge+')':null;
 this.liveEdge=night?null:edge;
 ctx.fillStyle=palette.paper;ctx.fillRect(0,0,w,height);ctx.font='9px Helvetica,Arial,sans-serif';ctx.save();ctx.beginPath();ctx.rect(this.padding,0,w-this.padding,height);ctx.clip();
 const line=Math.min(row/2,Math.max(.5,1/dpr));
 for(let p=topPitch;p>=-12;p--){
  const cell=pitchRow(p,row,sy,dpr);
  if(cell.bottom<0||cell.top>height)continue;
  if(night&&black(p)){ctx.fillStyle='rgba(105,115,110,.08)';ctx.fillRect(this.padding,cell.top,w,cell.height);}
  ctx.fillStyle=p%12===0?palette.octave:palette.grid;
  ctx.fillRect(this.padding,cell.bottom-line/2,w,line);
 }
 ctx.lineWidth=line;
 const beatWidth=c.meter.bar/c.unit*this.zoom,startBeat=Math.floor(Math.max(0,scroll-this.padding)/beatWidth);
 const spacing=2**Math.max(0,Math.ceil(Math.log2(5/beatWidth)));
 for(let beat=startBeat-startBeat%spacing;beat*beatWidth+this.padding-scroll<w;beat+=spacing){const x=this.padding+beat*beatWidth-scroll;ctx.strokeStyle=palette.beat;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke();}
 ctx.fillStyle=ink;
 // Preview both layers during an erase. Only commit the edit once on release.
 let notes=c.notes;
 const s=this.stroke;
 if(s?.hits?.size){
  const hiddenTyped=new Set();
  for(const span of s.hits)if(span.typed)hiddenTyped.add(span.typed);
  notes=(c.typedNotes||c.notes).filter(n=>!hiddenTyped.has(n));
  for(const [pitch,spans] of s.index)for(const span of spans){
   if(!span.typed&&!s.hits.has(span))notes.push({pitch,start:span[0]*c.unit,duration:(span[1]-span[0]+1)*c.unit,ink:true});
  }
 }
 for(const n of notes){
  const x=this.padding+n.start/c.unit*this.zoom-scroll,nw=n.duration/c.unit*this.zoom;
  if(x+nw<this.padding||x>w)continue;
  const cell=pitchRow(n.pitch+offset,row,sy,dpr);
  if(cell.bottom<0||cell.top>height)continue;
  paintGate(ctx,x,nw,cell,dpr,n.ink||c.mode==='outline',edge);
 }
 ctx.restore();
 this.keyboard(ctx,height);if(this.background.width!==canvas.width)this.background.width=canvas.width;if(this.background.height!==canvas.height)this.background.height=canvas.height;this.background.getContext('2d').drawImage(canvas,0,0);this.cursor(this.tick,false);}
}
