import {paragraphDirection} from './glyphs.js?v=aligned-v15';
import {PPQ,INSTRUMENTS,CATALOGUE,PUBLISHER,titleOf} from './events.js?v=aligned-v15';
export const xmlEscape=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const durations=[[1920,'whole'],[960,'half'],[480,'quarter'],[240,'eighth'],[120,'16th'],[60,'32nd'],[30,'64th'],[15,'128th']];
const bands=[{lo:0,hi:35,sign:'F',line:4,octave:-1},{lo:36,hi:59,sign:'F',line:4,octave:0},{lo:60,hi:83,sign:'G',line:2,octave:0},{lo:84,hi:107,sign:'G',line:2,octave:1},{lo:108,hi:127,sign:'G',line:2,octave:2}];
function notePitch(p){const names=['C','C','D','D','E','F','F','G','G','A','A','B'],sharp=[1,3,6,8,10].includes(p%12);return `<pitch><step>${names[p%12]}</step>${sharp?'<alter>1</alter>':''}<octave>${Math.floor(p/12)-1}</octave></pitch>`;}
// Notation is a derived view: preserve the original events and quantise a copy
// to the existing 15-tick (128th-note) grid. Generated typography is already on it.
export function notationPlan(c){
  const grid=15,bar=c.meter.bar,parts=[];let heads=0,quantized=0;
  if(!Number.isInteger(bar)||bar<=0||bar%grid)throw Error('Unsupported score bar duration.');
  const notes=c.notes.map((n,id)=>{
    if(!Number.isInteger(n.pitch)||n.pitch<0||n.pitch>127||!Number.isFinite(n.start)||n.start<0||!Number.isFinite(n.duration)||n.duration<=0)throw Error('Invalid source note event.');
    const start=Math.round(n.start/grid)*grid,end=Math.max(start+grid,Math.round((n.start+n.duration)/grid)*grid);
    if(start!==n.start||end!==n.start+n.duration)quantized++;
    return {...n,id,start,duration:end-start};
  }).sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
  const count=Math.max(1,Math.ceil(notes.reduce((end,n)=>Math.max(end,n.start+n.duration),c.end)/bar));
  for(const band of bands){
    const ns=notes.filter(n=>n.pitch>=band.lo&&n.pitch<=band.hi);if(!ns.length)continue;
    // A simultaneous reattack of the same pitch needs a separate MusicXML voice.
    // Different pitches still form chords; an older note-off cannot delete a newer note.
    const layers=[];
    for(const n of ns){let layer=layers.find(l=>(l.ends.get(n.pitch)??0)<=n.start);if(!layer){layer={notes:[],ends:new Map()};layers.push(layer);}layer.notes.push(n);layer.ends.set(n.pitch,n.start+n.duration);}
    const measures=Array.from({length:count},()=>[]);
    layers.forEach((layer,voiceIndex)=>{
      const edges=[];for(const n of layer.notes)edges.push({t:n.start,n,on:true},{t:n.start+n.duration,n,on:false});edges.sort((a,b)=>a.t-b.t||Number(a.on)-Number(b.on));
      let idx=0,t=0;const active=new Map();
      for(let m=0;m<count;m++){
        const tokens=measures[m],end=(m+1)*bar;
        while(t<end){
          while(idx<edges.length&&edges[idx].t<=t){const e=edges[idx++];if(e.on)active.set(e.n.id,e.n);else active.delete(e.n.id);}
          const next=Math.min(end,idx<edges.length?edges[idx].t:end);let left=next-t;
          if(left<=0)throw Error('Invalid notation boundary.');
          while(left>0){
            const [duration,type]=durations.find(([d])=>d<=left&&(t%bar)%d===0)||[15,'128th'];
            const sounding=[...active.values()].sort((a,b)=>a.pitch-b.pitch).map(n=>({pitch:n.pitch,tieStop:n.start<t,tieStart:n.start+n.duration>t+duration}));
            tokens.push({start:t,duration,type,notes:sounding,voice:voiceIndex+1});heads+=Math.max(1,sounding.length);
            if(heads>400000)throw Error('This score exceeds 400,000 notation symbols. MIDI retains every note; shorten the text or time scale for notation.');t+=duration;left-=duration;
          }
        }
      }
    });
    parts.push({...band,measures});
  }
  return {parts,count,heads,grid,quantized};
}
export function exportMusicXML(c,plan=notationPlan(c),hideTempo=false){
  if(!c.notes.length)throw Error('Write some supported text to create notes first.');
  const colours={ink:'#000000',background:'#ffffff'};
  const title=xmlEscape(titleOf(c)),description=`${c.raster.font}${Object.entries(c.raster.style||{}).filter(([,on])=>on).map(([k])=>' '+k).join('')} / size ${c.size}${hideTempo?'':' / '+c.tempo+' BPM'} / ${INSTRUMENTS[c.instrument].name}`;
  const parts=plan.parts.map((p,i)=>`<score-part id="P${i+1}"><part-name>${xmlEscape(INSTRUMENTS[c.instrument].name)} ${i+1}</part-name><part-abbreviation>${i+1}</part-abbreviation><score-instrument id="I${i+1}"><instrument-name>${xmlEscape(INSTRUMENTS[c.instrument].name)}</instrument-name></score-instrument><midi-instrument id="I${i+1}"><midi-channel>${i+1}</midi-channel><midi-program>${INSTRUMENTS[c.instrument].program+1}</midi-program></midi-instrument></score-part>`).join('');
  const music=plan.parts.map((p,i)=>`<part id="P${i+1}">`+p.measures.map((tokens,m)=>{
    let s=`<measure number="${m+1}">`;
    if(m===0){s+=`<attributes><divisions>${PPQ}</divisions><key><fifths>0</fifths></key><time><beats>${c.meter.beats}</beats><beat-type>${c.meter.beatType}</beat-type></time><clef><sign>${p.sign}</sign><line>${p.line}</line>${p.octave?`<clef-octave-change>${p.octave}</clef-octave-change>`:''}</clef></attributes>`;if(i===0&&!hideTempo)s+=`<direction placement="above"><direction-type><words>${xmlEscape(description)}</words></direction-type></direction>${hideTempo?'':`<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${c.tempo}</per-minute></metronome></direction-type><sound tempo="${c.tempo}"/></direction>`}`;}
    let voice=1;for(const tok of tokens){
      if(tok.voice!==voice){s+=`<backup><duration>${c.meter.bar}</duration></backup>`;voice=tok.voice;}
      if(!tok.notes.length){s+=`<note><rest/><duration>${tok.duration}</duration><voice>${tok.voice}</voice><type>${tok.type}</type></note>`;continue;}
      tok.notes.forEach((n,j)=>{
        const ties=(n.tieStop?'<tie type="stop"/>':'')+(n.tieStart?'<tie type="start"/>':'');
        const notation=(n.tieStop?'<tied type="stop"/>':'')+(n.tieStart?'<tied type="start"/>':'');
        s+=`<note color="#000000">${j?'<chord/>':''}${notePitch(n.pitch)}<duration>${tok.duration}</duration>${ties}<voice>${tok.voice}</voice><type>${tok.type}</type>${notation?`<notations>${notation}</notations>`:''}</note>`;
      });
    }
    if(m===plan.count-1)s+='<barline location="right"><bar-style>light-heavy</bar-style></barline>';return s+'</measure>';
  }).join('')+'</part>').join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0"><work><work-title>${title}</work-title></work><identification><creator type="composer">${CATALOGUE} / ${PUBLISHER}</creator><encoding><software>MIDIum</software></encoding><miscellaneous><miscellaneous-field name="original-text">${xmlEscape(c.raster.text)}</miscellaneous-field><miscellaneous-field name="settings">${xmlEscape(description+' / '+c.mode+' / time scale '+c.scale+' / transpose '+c.effectiveTranspose)}</miscellaneous-field><miscellaneous-field name="notation-grid-ticks">${plan.grid}</miscellaneous-field><miscellaneous-field name="quantized-event-count">${plan.quantized}</miscellaneous-field><miscellaneous-field name="original-note-events">${xmlEscape(JSON.stringify(c.notes))}</miscellaneous-field></miscellaneous></identification><defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling></defaults><part-list>${parts}</part-list>${music}</score-partwise>`;
}
export const scoreCredit='MIDIum | Lorem Ipsum Editions | LIE006';
export const creditGap=14;

// Draw at print resolution, independent of the on-screen zoom.
async function drawCredit(doc,baseline){
 const font='8px "Fake Receipt", monospace';
 try{await document.fonts?.load(font,scoreCredit);}catch{/* Use the credit's monospace fallback. */}
 const canvas=document.createElement('canvas');
 canvas.width=1500;canvas.height=60;
 const ctx=canvas.getContext('2d');
 ctx.scale(5,5);ctx.font=font;ctx.textAlign='center';
 ctx.fillText(scoreCredit,150,9);
 doc.addImage(canvas.toDataURL('image/png'),'PNG',147.64,baseline-9,300,12,undefined,'FAST');
}

// Break long words at grapheme boundaries, never between a consonant
// and a mark. Older browsers can shrink an entire word instead.
export function titleLines(text,measure,width){
 const lines=[];
 const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
 for(const paragraph of text.split(/\r\n?|\n/)){
  const direction=paragraphDirection(paragraph);
  let line='';
  const flush=()=>{lines.push({text:line,direction});line='';};
  for(const word of paragraph.split(/(\s+)/u)){
   if(!word)continue;
   if(line&&measure(line+word,direction)>width)flush();
   if(!segmenter||measure(word,direction)<=width)line+=word;
   else for(const {segment} of segmenter.segment(word)){
    if(line&&measure(line+segment,direction)>width)flush();
    line+=segment;
   }
  }
  flush();
 }
 return lines;
}

// Rasterise only the heading, using the same loaded local face as the editor.
// The score underneath remains vector notation. No system font file is copied.
async function drawHeading(doc,heading){
 const {text,family,bold,italic,underline,colour}=heading;
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 canvas.lang=heading.lang||'en';
 const stack=heading.fontStack||'"'+family+'", sans-serif';
 const font=size=>(italic?'italic ':'')+(bold?'bold ':'')+size+'px '+stack;
 try{await document.fonts?.load(font(18),text);}catch{/* Canvas uses the same fallback as the roll. */}
 const width=535;
 let size=32,lines;
 do{
  ctx.font=font(size);
  lines=titleLines(text,(value,direction)=>{
   ctx.direction=direction;
   return ctx.measureText(value).width;
  },width);
  if(lines.length*size*1.45<=300||size<=8)break;
  size--;
 }while(true);
 const step=size*1.45,perPage=Math.floor(680/step);
 for(let i=0;i<lines.length;i+=perPage){
  const block=lines.slice(i,i+perPage),height=Math.ceil(block.length*step+8);
  if(i)doc.addPage();
  canvas.width=555*5;canvas.height=height*5;ctx.scale(5,5);
  ctx.fillStyle='white';ctx.fillRect(0,0,555,height);
  ctx.font=font(size);ctx.fillStyle=colour;ctx.textAlign='center';
  block.forEach(({text:line,direction},j)=>{
   ctx.direction=direction;
   const y=4+size+j*step;
   ctx.fillText(line,277.5,y,width);
   if(underline){const w=Math.min(width,ctx.measureText(line).width);ctx.fillRect((555-w)/2,y+2,w,1);}
  });
  doc.addImage(canvas.toDataURL('image/png'),'PNG',20.14,20,555,height,undefined,'FAST');
  if(i+perPage>=lines.length){
   if(height>380){doc.addPage();return 30;}
   return 28+height;
  }
 }
}
export class Score {
  constructor(element){this.element=element;this.xml=null;}
  async render(c,desktop=false){const task=(this.pending||Promise.resolve()).then(()=>this.renderScore(c,desktop));this.pending=task.catch(()=>{});return task;}
  async renderScore(c,desktop){
    const plan=notationPlan(c);if(plan.count>96||plan.heads>40000)throw Error(`This is a dense score (${plan.count} bars / ${plan.heads.toLocaleString()} symbols). Score/PDF preview is limited to 96 bars and 40,000 symbols; export MIDI or MusicXML for the complete composition, or shorten the text/time scale.`);
    const xml=exportMusicXML(c,plan,desktop);
    if(this.xml===xml&&this.element.querySelector('svg'))return this.element.querySelectorAll('svg').length;
    // A hidden sheet-music panel has zero layout width. Measure notation in a
    // fixed-width offscreen host so PDF works before the first view switch too.
    if(!this.renderHost){this.renderHost=document.createElement('div');this.renderHost.setAttribute('aria-hidden','true');Object.assign(this.renderHost.style,{position:'absolute',left:'-10000px',top:'0',width:'700px',visibility:'hidden',pointerEvents:'none'});}
    document.body.append(this.renderHost);
    try{
      this.osmd??=new opensheetmusicdisplay.OpenSheetMusicDisplay(this.renderHost,{autoResize:false,backend:'svg',pageFormat:'A4_P',drawTitle:false,drawComposer:false,drawPartNames:true,drawMeasureNumbers:true});
      this.osmd.setLogLevel('error');this.osmd.Zoom=.7;await this.osmd.load(xml);this.osmd.render();
      if(desktop){
        // Trim only empty paper above the first system, before adding the paper rectangle.
        const first=this.renderHost.querySelector('svg');
        if(first){
          const box=first.viewBox.baseVal;
          const inset=Math.floor(first.getBBox().y-box.y-12);
          if(inset>0&&box.height>inset){
            const ratio=1-inset/box.height;
            first.setAttribute('viewBox',[box.x,box.y+inset,box.width,box.height-inset].join(' '));
            first.setAttribute('height',Number(first.getAttribute('height'))*ratio);
          }
        }
      }
      this.element.replaceChildren(...[...this.renderHost.querySelectorAll('svg')].map(svg=>svg.cloneNode(true)));this.xml=xml;this.plan=plan;this.setColours(c);return this.element.querySelectorAll('svg').length;
    }finally{this.renderHost.remove();}
  }
  setColours(c){
    const ink='#000000',background='#ffffff';
    for(const svg of this.element.querySelectorAll('svg')){
      svg.style.background=background;
      for(const el of svg.querySelectorAll('path,text,line,polyline,polygon,ellipse,rect')){
        if(el.classList.contains('score-paper'))continue;
        const fill=el.getAttribute('fill'),stroke=el.getAttribute('stroke');
        if(fill!=='none'&&fill!=='transparent')el.setAttribute('fill',ink);
        if(stroke&&stroke!=='none')el.setAttribute('stroke',ink);
      }
      let paper=svg.querySelector('.score-paper');if(!paper){paper=document.createElementNS('http://www.w3.org/2000/svg','rect');paper.classList.add('score-paper');paper.setAttribute('width','100%');paper.setAttribute('height','100%');svg.insertBefore(paper,svg.firstChild);}paper.setAttribute('fill',background);
    }
  }
  async pdf(c,heading=null){
    await this.render(c,!!heading);const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'pt',format:'a4',compress:true});
    doc.setProperties({title:heading?.text||titleOf(c),author:`${CATALOGUE} / ${PUBLISHER}`,subject:heading?c.raster.font:`${c.raster.font} / ${c.size} / ${c.tempo} BPM / ${INSTRUMENTS[c.instrument].name}`,creator:'MIDIum'});
    // Convert the notation renderer's vector paths, never a canvas/screen capture.
    const svgs=[...this.element.querySelectorAll('svg')];
    for(let i=0;i<svgs.length;i++){
      if(i)doc.addPage();let top=24;
      if(i===0&&heading){
        top=await drawHeading(doc,heading);
        await drawCredit(doc,top);
        top+=creditGap;
      }else if(i===0){doc.setFont('helvetica','bold');doc.setFontSize(18);const title=doc.splitTextToSize(titleOf(c),535);doc.text(title,297.64,34,{align:'center'});top=42+title.length*21;doc.setFont('helvetica','normal');doc.setFontSize(8);doc.text('MIDIum / Lorem Ipsum Editions / LIE006',297.64,top,{align:'center'});top+=14;}
      const svg=svgs[i],w=Number(svg.getAttribute('width')),h=Number(svg.getAttribute('height')),scale=Math.min(555/w,(805-top)/h);
      const copy=svg.cloneNode(true);copy.removeAttribute('style');copy.setAttribute('xmlns','http://www.w3.org/2000/svg');for(const text of copy.querySelectorAll('text')){const size=text.getAttribute('font-size');if(size?.endsWith('pt'))text.setAttribute('font-size',parseFloat(size)*4/3+'px');}
      await doc.svg(copy,{x:(595.28-w*scale)/2,y:top,width:w*scale,height:h*scale});
      doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor('#000000');doc.text(`${CATALOGUE} / ${PUBLISHER}`,22,825);doc.text(`${i+1} / ${svgs.length}`,573,825,{align:'right'});
    }
    return doc.output('arraybuffer');
  }
}
