import {NEW_INSTRUMENTS} from './instruments-v02.js';
export const PPQ=480;
export const CATALOGUE='LIE006';
export const PUBLISHER='Lorem Ipsum Editions';
export const INSTRUMENTS=[
  {name:'Piano',program:0,partials:[1,.42,.22,.10,.05],attack:.003,decay:1.2,sustain:.18,release:.09},
  {name:'Electric Piano',program:4,partials:[1,.12,.3,.02,.06],attack:.004,decay:1.6,sustain:.22,release:.12,fm:2,depth:1.1},
  {name:'Organ',program:16,partials:[1,.55,.45,.22,.2,.12],attack:.008,decay:.08,sustain:.85,release:.04},
  {name:'Flute',program:73,partials:[1,.07,.015],attack:.045,decay:.2,sustain:.8,release:.10,vibrato:5.1},
  {name:'Violin',program:40,partials:[1,.55,.32,.23,.17,.12,.09,.06],attack:.055,decay:.15,sustain:.65,release:.10,vibrato:6.2},
  {name:'Toy Box',program:10,partials:[1,.02,.55,.02,.18],attack:.001,decay:.18,sustain:.04,release:.035,glide:1.018},
  {name:'Music Box',program:10,partials:[1,.03,.12,.01],attack:.002,decay:.65,sustain:.06,release:.13,fm:2.76,depth:.7},
  {name:'Synth',program:80,partials:[1,0,.33,0,.2,0,.14],attack:.006,decay:.15,sustain:.6,release:.065},
  {name:'Marimba',program:12,partials:[1,.015,.06,.17],attack:.002,decay:.22,sustain:.025,release:.05},
  {name:'Xylophone',program:13,partials:[1,.06,.16,.31,.03,.1],attack:.001,decay:.10,sustain:.015,release:.025},
  {name:'Timpani',program:47,partials:[1,.32,.42,.11,.06],attack:.004,decay:.4,sustain:.045,release:.08,glide:1.25},
  {name:'French Horn',program:60,partials:[1,.52,.22,.08,.025],attack:.045,decay:.18,sustain:.6,release:.12},
  ...NEW_INSTRUMENTS
];
export function makeComposition(raster,{scale=1,transpose=0,tempo=120,instrument=0,size=24,mode='filled'}={}){
  const unit=Math.round(scale*60),desired=60-Math.floor(raster.height/2)+transpose,base=Math.max(0,Math.min(128-raster.height,desired));
  const notes=raster.runs.map((r,i)=>({id:i,pitch:base+raster.height-1-r.y,start:r.x*unit,duration:r.width*unit,velocity:80})).sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
  const meter=meterFor(unit);
  const end=raster.width*unit;let low=127,high=0;for(const n of notes){low=Math.min(low,n.pitch);high=Math.max(high,n.pitch);}
  if(!notes.length){low=48;high=72;}
  return {notes,end,unit,meter,tempo,instrument,size,mode,scale,transpose,effectiveTranspose:transpose+base-desired,low,high,raster,duration:end/PPQ*60/tempo};
}
function meterFor(unit){
  const capacity=unit*16,bar=capacity>=1920?1920:capacity>=960?960:capacity>=480?480:240;
  return {bar,beats:bar>=480?bar/480:1,beatType:bar>=480?4:8};
}
// Timing edits preserve column addresses, gate identities, the current
// scramble and both layers of the eraser index. No glyph sampling needed.
export function scaleComposition(c,scale){
  if(scale===c.scale)return c;
  const unit=Math.round(scale*60),end=Math.round((c.columns??c.end/c.unit)*unit);
  const map=notes=>notes.map(n=>({...n,start:n.start/c.unit*unit,duration:n.duration/c.unit*unit}));
  const next={...c,notes:map(c.notes),scale,unit,meter:meterFor(unit),end,duration:end/PPQ*60/c.tempo};
  if(c.typedNotes)next.typedNotes=map(c.typedNotes);
  return next;
}
export const pitchName=p=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][p%12]+(Math.floor(p/12)-1);
export function maxPolyphony(notes){const events=[];for(const n of notes){events.push([n.start,1],[n.start+n.duration,-1]);}events.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);let x=0,max=0;for(const [,d] of events){x+=d;max=Math.max(x,max);}return max;}
export const titleOf=c=>c.raster.text.trim()?c.raster.text:'Untitled drawing';
export const filenameOf=c=>'MIDIum-'+(Array.from(titleOf(c).replace(/[^\p{L}\p{M}\p{N} -]/gu,'').trim()).slice(0,45).join('')||'composition').replace(/\s+/g,'-');

// A stroke lives in musical grid coordinates, independent of font metrics,
// screen pixels and the current display-only pitch shift. Row spans use
// inclusive column ends. Keeping the strokes separate makes undo lossless.
export function extendStroke(stroke,from,to,rows){
 const dx=to.x-from.x,dy=to.pitch-from.pitch,steps=Math.max(Math.abs(dx),Math.abs(dy),1);
 function stamp(x,pitch){
  for(let d=-(rows>>1);d<=(rows>>1);d++){
   const y=pitch+d;
   if(y<0||y>127)continue;
   let spans=stroke.get(y);
   if(!spans){spans=[];stroke.set(y,spans);}
   const a=x,b=x,tail=spans.at(-1);
   if(tail&&a<=tail[1]+1&&b>=tail[0]-1){
    tail[0]=Math.min(a,tail[0]);tail[1]=Math.max(b,tail[1]);
   }else spans.push([a,b]);
  }
 }
 let last=from;
 stamp(from.x,from.pitch);
 for(let i=1;i<=steps;i++){
  const x=Math.round(from.x+dx*i/steps),pitch=Math.round(from.pitch+dy*i/steps);
  // Bridge diagonals at the earlier column, regardless of drag direction.
  if(last.pitch!==pitch&&last.x!==x)stamp(Math.min(last.x,x),x>last.x?pitch:last.pitch);
  stamp(x,pitch);
  last={x,pitch};
 }
}

// Shapes live on the same inclusive time spans as ink. A column and a
// pitch row can have quite different screen sizes at the current zoom.
// Constrain the drag box in screen space, then sample just its perimeter.
export function shapeRows(tool,anchor,end,thickness,zoom,row){
 const rows=new Map(),half=thickness>>1;
 if(tool==='line'){
  extendStroke(rows,anchor,end,thickness);
  return rows;
 }
 const dx=end.x-anchor.x,dy=end.pitch-anchor.pitch;
 if(!dx&&!dy){
  extendStroke(rows,anchor,anchor,thickness);
  return rows;
 }
 const right=dx>=0,up=dy>=0;
 const span=Math.max(1,Math.min(
  Math.round(Math.max(Math.abs(dx)*zoom,Math.abs(dy)*row)/row),
  up?127-half-anchor.pitch:anchor.pitch-half,
  right?Infinity:Math.floor(anchor.x*zoom/row)
 ));
 const cols=Math.max(1,Math.round(span*row/zoom));
 const x0=right?anchor.x:Math.max(0,anchor.x-cols),x1=right?anchor.x+cols:anchor.x;
 const y0=up?anchor.pitch:anchor.pitch-span;
 const cx=(x0+x1)/2,cy=y0+span/2;
 // Keep long horizontal edges as single notes. Only the two sides of
 // the outline occupy the intermediate rows, even at very high zoom.
 const add=(pitch,a,b)=>{
  if(pitch<0||pitch>127||b<0)return;
  const start=Math.max(0,Math.round(a)),last=Math.max(start,Math.round(b));
  let line=rows.get(pitch);if(!line){line=[];rows.set(pitch,line);}
  const prev=line.at(-1);
  if(prev&&start<=prev[1]+1)prev[1]=Math.max(prev[1],last);
  else line.push([start,last]);
 };
 const radius=span/2,xRadius=(x1-x0)/2;
 const edge=dist=>{
  if(tool==='square')return xRadius;
  return xRadius*Math.sqrt(Math.max(0,1-(dist/radius)**2));
 };
 const extra=half?Math.max(1,Math.round(half*row/zoom)):0;
 for(let pitch=y0-half;pitch<=y0+span+half;pitch++){
  const dist=Math.abs(pitch-cy);
  const outer=edge(Math.max(0,dist-half-.5))+extra;
  const inner=dist+half+.5>=radius?0:Math.max(0,edge(dist+half+.5)-extra);
  add(pitch,cx-outer,cx-inner);
  add(pitch,cx+inner,cx+outer);
 }
 return rows;
}

// Index source spans before overlaps are merged for playback. Preserve
// the identity of each drawn span or typed run for gesture-level undo.
export function inkRows(strokes,transpose,typed=[],unit=1){
 const index=new Map();
 for(const stroke of strokes)for(const [key,row] of stroke.rows){
  const pitch=Math.max(0,Math.min(127,key+transpose));
  if(!index.has(pitch))index.set(pitch,[]);
  for(const span of row)index.get(pitch).push(span);
 }
 for(const note of typed){
  if(!index.has(note.pitch))index.set(note.pitch,[]);
  const span=[note.start/unit,(note.start+note.duration)/unit-1];
  span.typed=note;
  index.get(note.pitch).push(span);
 }
 return index;
}

// Fractional time and vertical row coordinates. Intersect the line with
// each crossed row before testing its time interval. No extra pencil bridge
// on the eraser, which would also delete the neighbour at diagonal corners.
export function eraseSegment(index,hits,a,b){
 if(a.y>b.y)[a,b]=[b,a];
 const dy=b.y-a.y,dx=b.x-a.x;
 for(let y=Math.floor(a.y);y<=Math.floor(b.y);y++){
  const row=index.get(139-y);
  if(!row)continue;
  const x0=dy?a.x+dx*Math.max(0,(y-a.y)/dy):a.x;
  const x1=dy?a.x+dx*Math.min(1,(y+1-a.y)/dy):b.x;
  const lo=Math.min(x0,x1),hi=Math.max(x0,x1);
  for(const span of row){
   if(span[0]<=hi&&span[1]+1>lo)hits.add(span);
  }
 }
}

export function eraseInk(strokes,hits){
 if(!hits.size)return strokes;
 const result=[];
 for(const stroke of strokes){
  let rows;
  for(const [pitch,row] of stroke.rows){
   if(!row.some(span=>hits.has(span)))continue;
   rows??=new Map(stroke.rows);
   const kept=row.filter(span=>!hits.has(span));
   if(kept.length)rows.set(pitch,kept);else rows.delete(pitch);
  }
  if(!rows)result.push(stroke);
  else if(rows.size)result.push({...stroke,rows});
 }
 return result;
}

// Run IDs refer to the original glyph raster. Editing a gate never mutates
// the text or the original raster. Colour, tempo and transpose can change
// without regenerating an erased gate.
export function glyphKey(raster){
 return JSON.stringify([raster.text,raster.font,raster.style,raster.height,raster.width,raster.scramble]);
}
// The end of a held note belongs to the preceding bar if it falls
// exactly on the boundary. Empty pieces still need one editable bar.
export function barLimits(c){
 let last=0;
 for(const n of c.notes)last=Math.max(last,n.start+n.duration);
 const floor=Math.max(1,Math.ceil(last/c.meter.bar));
 return {floor,count:Math.max(floor,Math.ceil(c.end/c.meter.bar))};
}

export function withDrawing(base,strokes,{erased,minimum=0}={}){
 const empty=!base.notes.length;
 if(!strokes.length&&!empty&&!erased?.size&&!minimum)return base;
 const typedNotes=erased?.size?base.notes.filter(n=>!erased.has(n.id)):base.notes;
 const {unit,tempo,transpose}=base;
 // A textless raster is just three columns wide. Supply a four-second
 // workspace and retain the drawn time span when replacing long text.
 // Once there is ink, retain its original grid even when the last letter
 // disappears. Otherwise a short word suddenly zooms out on Clear text.
 const blank=empty&&!strokes.length;
 let columns=blank?64:empty?1:base.raster.width;
 let bottom=blank?48+transpose:empty?127:base.low;
 let top=blank?72+transpose:empty?0:base.high;
 // Once the user sets the length, blank canvas padding and the grid
 // remembered by old strokes must not force empty bars back into the loop.
 let gridColumns=minimum||columns;
 const spans=typedNotes.map(n=>({...n}));
 if(minimum){
  columns=minimum;
  for(const n of typedNotes)columns=Math.max(columns,(n.start+n.duration)/unit);
 }
 for(const stroke of strokes){
  if(!minimum)gridColumns=Math.max(gridColumns,stroke.columns);
  bottom=Math.min(bottom,stroke.bottom+transpose);
  top=Math.max(top,stroke.top+transpose);
  for(const [key,row]of stroke.rows){
   const pitch=Math.max(0,Math.min(127,key+transpose));
   for(const [a,b] of row){
    columns=Math.max(columns,b+1);
    spans.push({pitch,start:a*unit,duration:(b-a+1)*unit,velocity:80,ink:true});
   }
  }
 }
 // Merge only genuine overlaps between layers, preserving reattacks at
 // touching boundaries. One key has one gate in playback, notation and MIDI.
 spans.sort((a,b)=>a.pitch-b.pitch||a.start-b.start);
 const notes=[];
 for(const n of spans){
  const prev=notes.at(-1);
  if(prev&&prev.pitch===n.pitch&&prev.start+prev.duration>n.start){
   prev.duration=Math.max(prev.duration,n.start+n.duration-prev.start);
   prev.ink=true;
  }else notes.push(n);
 }
 if(notes.length>60000)throw Error('The combined drawing and text exceed 60,000 notes. Undo a stroke or shorten the text.');
 notes.sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
 let low=127,high=0;
 notes.forEach((n,id)=>{n.id=id;low=Math.min(low,n.pitch);high=Math.max(high,n.pitch);});
 columns=Math.max(columns,gridColumns);
 // A bar can contain a fractional number of cells at non-integer Stretch.
 const end=Math.round(columns*unit);
 return {...base,notes,typedNotes,gridColumns,columns,end,duration:end/PPQ*60/tempo,
  low:notes.length?low:bottom,high:notes.length?high:top,
  viewLow:Math.max(0,Math.min(bottom,low+2)),viewHigh:Math.min(127,Math.max(top,high-2))};
}
