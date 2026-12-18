import {pitchName} from './events.js?v=aligned-v15';
const black=p=>[1,3,6,8,10].includes(((p%12)+12)%12);
// White key edges fall halfway between adjacent natural pitches. Black keys
// overlap those full-width keys, centred on their exact chromatic MIDI row.
export function keyGeometry(p,row){
 const centre=(127-p+.5)*row;
 if(black(p))return {y:centre-row*.44,height:row*.88,black:true};
 let above=p+1,below=p-1;while(black(above))above++;while(black(below))below--;
 return {y:centre-(above-p)*row/2,height:(above-below)*row/2,black:false};
}
export class PianoRoll{
 constructor(viewport,canvas,surface,head){Object.assign(this,{viewport,canvas,surface,head});this.pitchOffset=0;this.zoom=3;this.verticalZoom=1;this.fitMode=true;this.tick=0;this.padding=36;this.active=new Map();this.noteActivity=new Map();this.background=document.createElement('canvas');this.manualUntil=0;this.followFrame=0;
 this.visible=true;if(typeof IntersectionObserver!=='undefined')new IntersectionObserver(entries=>{this.visible=entries[0].isIntersecting;if(this.visible){this.draw();this.followPitch(true);}}).observe(viewport);
 const manual=()=>{this.manualUntil=performance.now()+2500;};viewport.addEventListener('wheel',manual,{passive:true});viewport.addEventListener('pointerdown',manual,{passive:true});
 viewport.addEventListener('scroll',()=>this.queueDraw());new ResizeObserver(()=>{this.draw();this.followPitch(true);}).observe(viewport);}
 queueDraw(){if(this.drawFrame||this.visible===false)return;this.drawFrame=requestAnimationFrame(()=>{this.drawFrame=0;this.draw();});}
 set(c,preserve=false){this.c=c;if(!preserve){this.tick=0;this.active.clear();this.noteActivity.clear();this.head.style.display='none';this.viewport.scrollLeft=0;}this.draw();this.followPitch(true);}
 centreTop(){const centre=(this.c.high+this.c.low)/2+this.pitchOffset;return Math.max(0,(139-centre+.5)*this.rowHeight()-this.viewport.clientHeight/2);}
 followPitch(immediate=false){if(!this.c||this.visible===false)return;const v=this.viewport,target=this.centreTop();if(immediate){cancelAnimationFrame(this.followFrame);this.followFrame=0;v.scrollTop=target;this.draw();return;}if(this.followFrame)return;let last=performance.now();const step=now=>{this.followFrame=0;if(this.visible===false)return;if(now<this.manualUntil){this.followFrame=requestAnimationFrame(step);last=now;return;}const target=this.centreTop(),delta=target-v.scrollTop,dt=Math.min(.05,(now-last)/1000);last=now;v.scrollTop=Math.abs(delta)<.5?target:v.scrollTop+delta*(1-Math.exp(-dt/.12));this.queueDraw();if(Math.abs(target-v.scrollTop)>.5)this.followFrame=requestAnimationFrame(step);};this.followFrame=requestAnimationFrame(step);}
 toggleView(){this.fitMode=!this.fitMode;this.viewport.dataset.view=this.fitMode?'fit':'zoom';this.zoom=this.fitMode?this.fitZoom():Math.max(3,this.fitZoom()*2);this.verticalZoom=1;this.manualUntil=0;this.draw();this.viewport.scrollLeft=this.fitMode?0:Math.max(0,this.padding+this.tick/(this.c?.unit||1)*this.zoom-this.viewport.clientWidth/2);this.followPitch(true);}
 fitZoom(){return Math.max(.001,(this.viewport.clientWidth-this.padding-25)/Math.max(1,this.c?.raster.width||1));}
 setTheme(theme){this.theme=theme;this.draw();}
 setPitchOffset(value){if(Math.abs(value-this.pitchOffset)<.001)return;this.pitchOffset=value;this.canvas.dataset.pitchOffset=String(value);this.canvas.setAttribute('aria-label','Original text-generated notes; master pitch '+value.toFixed(1)+' semitones');this.followPitch();this.queueDraw();}
 rowHeight(){if(!this.c)return 3;const count=this.c.high-this.c.low+5;return Math.max(.75,(this.viewport.clientHeight-4)/count);}
 fit(){this.fitMode=false;this.toggleView();return this.zoom;}
 setActiveNotes(notes,time){this.active.clear();this.noteActivity??=new Map();this.noteActivity.clear();for(const n of notes){if(n.noteId!==undefined)this.noteActivity.set(n.noteId,Math.max(0,time-n.start));const p=Math.round(n.pitch);if(p>=-12&&p<=139)this.active.set(p,Math.min(this.active.get(p)??Infinity,Math.max(0,time-n.start)));}}
 keyboard(ctx,height){const row=this.rowHeight(),scroll=this.viewport.scrollTop,w=this.padding;ctx.save();ctx.beginPath();ctx.rect(0,0,w,height);ctx.clip();
 for(const isBlack of [false,true])for(let p=-12;p<=139;p++){const g=keyGeometry(p-12,row);if(g.black!==isBlack)continue;const y=g.y-scroll;if(y+g.height<0||y>height)continue;const age=this.active.get(p);ctx.fillStyle=isBlack?(this.theme?.keyBlack||'#302421'):(this.theme?.keyWhite||'#fff9ee');const width=isBlack?w*.64:w;ctx.fillRect(0,y,width,g.height);if(age!==undefined){ctx.globalAlpha=this.theme?.keyOpacity??.7;ctx.fillStyle=this.theme?.keyActive||'#ce714e';ctx.fillRect(0,y,width,g.height);ctx.globalAlpha=1;if(age<.045){ctx.fillStyle=this.theme?.keyWhite||'#fff9ee';ctx.fillRect(width-3,y,2,g.height);}}ctx.strokeStyle=isBlack?'#231c18':'#9f9486';ctx.lineWidth=.5;ctx.strokeRect(0,y,width,g.height);if(!isBlack&&p%12===0){ctx.fillStyle=this.theme?.keyBlack||'#382721';ctx.font='8px Helvetica,Arial,sans-serif';ctx.fillText(pitchName(p),w*.67,(139-p+.5)*row-scroll+3);}}
 ctx.restore();}
 activeBlocks(ctx,height){
 if(!this.noteActivity?.size)return;
 const v=this.viewport,row=this.rowHeight();ctx.save();ctx.beginPath();ctx.rect(this.padding,0,v.clientWidth-this.padding,height);ctx.clip();
 // Keep each note's musical fill; a crisp inner outline identifies its gate.
 ctx.strokeStyle=this.theme?.keyWhite||'#fff9ee';ctx.lineWidth=1.5;
 for(const n of this.c.notes){if(!this.noteActivity.has(n.id))continue;const x=this.padding+n.start/this.c.unit*this.zoom-v.scrollLeft,w=n.duration/this.c.unit*this.zoom,y=(139-n.pitch-this.pitchOffset)*row-v.scrollTop,h=Math.max(.05,Math.min(row*.85,row-.6>0?row-.6:row*.85));if(x+w<this.padding||x>v.clientWidth||y+row<0||y>height)continue;if(v.closest?.('#desk')&&(h<4||w<4)){
 // Leave the ink intact when an inner stroke would cover the note.
 ctx.save();ctx.fillStyle='rgba(0,0,0,.32)';ctx.fillRect(x,y+.3,w,h);ctx.restore();continue;
 }ctx.strokeRect(x+.75,y+1.05,Math.max(.2,w-1.5),Math.max(.2,h-1.5));}
 ctx.restore();
 }
 cursor(t,follow=true){this.tick=t;this.head.style.display='none';if(!this.c||!this.background.width||this.visible===false)return;const x=this.padding+t/this.c.unit*this.zoom,v=this.viewport;
 if(follow&&!this.fitMode&&performance.now()>=this.manualUntil&&(x>v.scrollLeft+v.clientWidth-30||x<v.scrollLeft+this.padding)){const previous=v.scrollLeft;v.scrollLeft=Math.max(0,x-this.padding-40);if(v.scrollLeft!==previous){this.draw();return;}}
 const ctx=this.canvas.getContext('2d'),dpr=devicePixelRatio||1,height=this.canvas.height/dpr;ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(this.background,0,0);ctx.setTransform(dpr,0,0,dpr,0,0);const screenX=x-v.scrollLeft;this.activeBlocks(ctx,height);
 if(t>0&&screenX>=this.padding&&screenX<=v.clientWidth){ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(screenX,0);ctx.lineTo(screenX,height);ctx.stroke();ctx.strokeStyle='#e92a93';ctx.lineWidth=1.5;ctx.stroke();ctx.fillStyle='#e92a93';ctx.beginPath();ctx.moveTo(screenX-4,0);ctx.lineTo(screenX+4,0);ctx.lineTo(screenX,7);ctx.closePath();ctx.fill();}
 this.keyboard(ctx,height);ctx.restore();}
 draw(){if(!this.c||!this.viewport.clientWidth||this.visible===false)return;const c=this.c,v=this.viewport,w=v.clientWidth,height=v.clientHeight,dpr=devicePixelRatio||1,row=this.rowHeight(),sy=v.scrollTop,scroll=v.scrollLeft;
 if(this.fitMode)this.zoom=this.fitZoom();this.surface.style.width=Math.max(w,this.padding+c.raster.width*this.zoom+25)+'px';this.surface.style.height=Math.max(height,152*row)+'px';
 const canvas=this.canvas;if(canvas.width!==Math.ceil(w*dpr))canvas.width=Math.ceil(w*dpr);if(canvas.height!==Math.ceil(height*dpr))canvas.height=Math.ceil(height*dpr);canvas.style.width=w+'px';canvas.style.height=height+'px';const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);const night=!!this.viewport.closest?.('body.wide.night');ctx.fillStyle=night?'#191c20':this.theme?.rollBackground||c.presentation?.background||'#f8f7f3';ctx.fillRect(0,0,w,height);ctx.font='9px Helvetica,Arial,sans-serif';ctx.save();ctx.beginPath();ctx.rect(this.padding,0,w-this.padding,height);ctx.clip();
 for(let p=139;p>=-12;p--){const y=(139-p)*row-sy;if(y+row<0||y>height)continue;if(black(p)){ctx.fillStyle='rgba(105,115,110,.08)';ctx.fillRect(this.padding,y,w,row);}ctx.strokeStyle=night?(p%12===0?'#555c64':'#30353b'):p%12===0?'#a9b1a7':'#dee1d9';ctx.beginPath();ctx.moveTo(this.padding,y+row);ctx.lineTo(w,y+row);ctx.stroke();}
 const beatWidth=c.meter.bar/c.unit*this.zoom,startBeat=Math.floor(Math.max(0,scroll-this.padding)/beatWidth);
 for(let beat=startBeat;beat*beatWidth+this.padding-scroll<w;beat++){const x=this.padding+beat*beatWidth-scroll;ctx.strokeStyle=night?'#41474e':'#b2b9ad';ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke();}
 ctx.fillStyle=night&&(!c.presentation?.ink||c.presentation.ink==='#000000')?'#a5df83':this.viewport.closest?.('#desk')&&c.presentation?.ink==='#000000'?'#73ad56':c.presentation?.ink||'#40658a';const compactOutline=c.mode==='outline'&&v.closest?.('#desk');
 for(const n of c.notes){const x=this.padding+n.start/c.unit*this.zoom-scroll,nw=n.duration/c.unit*this.zoom,y=(139-n.pitch-this.pitchOffset)*row-sy;if(x+nw<this.padding||x>w||y+row<0||y>height)continue;
 if(compactOutline){
  // Adjacent pitches meet at the same device pixel. Keep the exact horizontal gate.
  const top=Math.round(y*dpr),bottom=Math.round((y+row)*dpr);
  ctx.fillRect(x,top/dpr,nw,Math.max(1,bottom-top)/dpr);
 }else ctx.fillRect(x,y+.3,nw,Math.max(.05,Math.min(row*.85,row-.6>0?row-.6:row*.85)));}ctx.restore();
 this.keyboard(ctx,height);if(this.background.width!==canvas.width)this.background.width=canvas.width;if(this.background.height!==canvas.height)this.background.height=canvas.height;this.background.getContext('2d').drawImage(canvas,0,0);this.cursor(this.tick,false);}
}
