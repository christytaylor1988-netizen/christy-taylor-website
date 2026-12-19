// Read-only stereo analysis. Display modes never change the audio signal.
export class Oscilloscope {
 constructor(canvas,toggle,source){
  this.canvas=canvas;this.toggle=toggle;this.source=source;this.enabled=true;this.mode='stereo';this.history=Array.from({length:24},()=>({samples:new Float32Array(256),time:0}));this.historyHead=0;this.historyCount=0;this.historyTime=-Infinity;this.autoScale=true;this.zoom=1;this.spread=0;this.spreadSamples=new Float32Array(512);this.scales={};this.frame=0;this.last=0;this.buffers=[new Float32Array(2048),new Float32Array(2048)];this.draws=0;
  this.panel=canvas.closest('.oscilloscope');
  this.plot=canvas.closest('.scope-plot');
  this.label=this.plot.querySelector('#scopeLabel');
  const modes=['stereo','mono','mirror','lissajous','persistence','waterfall'];
  try{
   const saved=JSON.parse(localStorage.getItem('midium.pro.scope')||'null');
   if(modes.includes(saved?.mode))this.mode=saved.mode;
   if(saved?.mode==='geometric')this.mode='lissajous';
  }catch{}
  // Open the last waveform view on each visit. The toggle applies to this session.
  toggle.onclick=()=>{
   this.enabled=!this.enabled;
   this.updateUI();
   if(this.enabled){this.draw(false);this.wake();}
   else this.sleep();
  };
  this.plot.onclick=()=>{
   if(!this.enabled)return;
   this.mode=modes[(modes.indexOf(this.mode)+1)%modes.length];
   this.clearHistory();this.updateUI();this.save();
   this.draw(!!this.analysers);this.wake();
  };
  this.autoButton=this.panel?.querySelector('#scopeAuto');this.zoomInput=this.panel?.querySelector('#scopeZoom');if(this.autoButton)this.autoButton.onclick=()=>{this.autoScale=!this.autoScale;this.updateUI();this.save();this.wake();};if(this.zoomInput)this.zoomInput.oninput=()=>{this.zoom=Number(this.zoomInput.value);this.updateUI();this.save();this.wake();};
  this.spreadInput=this.panel?.querySelector('#scopeSpread');if(this.spreadInput)this.spreadInput.oninput=()=>{this.spread=Number(this.spreadInput.value);this.updateUI();this.save();this.wake();};
  this.visible=true;if(typeof IntersectionObserver!=='undefined')new IntersectionObserver(entries=>{this.visible=entries[0].isIntersecting;if(this.visible)this.wake();else{cancelAnimationFrame(this.frame);this.frame=0;}}).observe(canvas);
  this.panel?.classList.add('scope-initial');this.updateUI();requestAnimationFrame(()=>requestAnimationFrame(()=>this.panel?.classList.remove('scope-initial')));this.resize=new ResizeObserver(()=>{
   this.channelFont=canvas.closest('#desk')&&matchMedia('(min-width: 980px)').matches?'7px Helvetica':'8px Helvetica';
   if(this.enabled)this.draw(false);
  });this.resize.observe(canvas);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)this.sleep();else this.wake();});if(this.enabled)this.draw(false);
 }
 setTheme(theme){this.traceColour=theme.scope;this.draw(!!this.analysers);}
 save(){try{localStorage.setItem('midium.pro.scope',JSON.stringify({mode:this.mode,autoScale:this.autoScale,zoom:this.zoom,spread:this.spread}));}catch{}}
 updateUI(){const spreadRow=this.panel?.querySelector('.scope-spread');if(spreadRow)spreadRow.hidden=!this.enabled||this.mode!=='lissajous';if(this.spreadInput){this.spreadInput.value=this.spread;this.panel.querySelector('#scopeSpreadValue').value=this.spread+'%';}const scaled=this.mode==='mirror'||this.mode==='lissajous';const controls=this.panel?.querySelector('.scope-scale');if(controls)controls.hidden=!this.enabled||!scaled;if(this.autoButton){this.autoButton.textContent='AUTO SCALE '+(this.autoScale?'ON':'OFF');this.autoButton.setAttribute('aria-pressed',String(this.autoScale));}if(this.zoomInput){this.zoomInput.value=this.zoom;this.panel.querySelector('#scopeZoomValue').value=this.zoom.toFixed(2)+'×';}
  const name=this.mode[0].toUpperCase()+this.mode.slice(1);
  this.toggle.title=this.enabled?'Hide oscilloscope':'Show oscilloscope';
  this.toggle.setAttribute('aria-label',this.toggle.title);
  this.toggle.setAttribute('aria-expanded',String(this.enabled));
  this.panel.classList.toggle('is-off',!this.enabled);
  this.plot.hidden=!this.enabled;
  this.label.textContent=name;
  this.plot.setAttribute('aria-label',name+' waveform. Switch to next view');
 }
 attach(ctx,tap){if(this.tap===tap)return;this.detach();this.tap=tap;this.sampleRate=ctx.sampleRate;this.split=ctx.createChannelSplitter(2);this.analysers=[ctx.createAnalyser(),ctx.createAnalyser()];tap.connect(this.split);for(let i=0;i<2;i++){this.analysers[i].fftSize=2048;this.split.connect(this.analysers[i],i);}}
 detach(){if(this.tap&&this.split)this.tap.disconnect(this.split);this.split?.disconnect();this.analysers?.forEach(a=>a.disconnect());this.tap=null;this.split=null;this.analysers=null;}
 sleep(){this.clearHistory();cancelAnimationFrame(this.frame);this.frame=0;this.detach();if(this.enabled)this.draw(false);}
 wake(){if(!this.enabled||document.hidden||this.frame||this.visible===false)return;this.frame=requestAnimationFrame(t=>this.tick(t));}
 tick(t){this.frame=0;if(!this.enabled||document.hidden)return;const {ctx,tap,active}=this.source();if(!active||!ctx||ctx.state!=='running'||!tap){this.detach();this.draw(false);return;}this.attach(ctx,tap);if(t-this.last>=1000/30){this.last=t;this.draw(true);}this.wake();}
 clearHistory(){this.historyCount=0;this.historyHead=0;this.historyTime=-Infinity;}
 // A bounded sample history, not a canvas feedback effect: the grid is freshly
 // painted every frame and the audio samples are never modified or fed back.
 drawHistory(g,w,h,left,right,start,live,gain){
  const now=performance.now(),waterfall=this.mode==='waterfall',interval=waterfall?66:32;
  if(!live)this.clearHistory();
  if(live&&now-this.historyTime>=interval){
   const frame=this.history[this.historyHead];frame.time=now;
   for(let i=0;i<256;i++)frame.samples[i]=(left[start+i*4]+right[start+i*4])*.5;
   this.historyHead=(this.historyHead+1)%this.history.length;this.historyCount=Math.min(this.history.length,this.historyCount+1);this.historyTime=now;
  }
  const lifetime=waterfall?1500:800;
  for(let age=this.historyCount-1;age>=0;age--){
   const frame=this.history[(this.historyHead-1-age+this.history.length)%this.history.length],elapsed=now-frame.time;
   if(elapsed>=lifetime)continue;
   g.globalAlpha=waterfall?.8*(1-elapsed/lifetime):.7*Math.exp(-elapsed/210);
   g.shadowBlur=0;g.beginPath();
   for(let i=0;i<256;i++){
    const value=Math.max(-1,Math.min(1,frame.samples[i]*gain)),x=i*w/255;
    const y=waterfall?8+elapsed/lifetime*(h+8)-value*h*.13:h/2-value*h*.45;
    if(i)g.lineTo(x,y);else g.moveTo(x,y);
   }
   g.stroke();
  }
  if(!this.historyCount){g.beginPath();g.moveTo(0,h/2);g.lineTo(w,h/2);g.stroke();}
  g.globalAlpha=1;g.shadowBlur=0;
 }
 draw(live){
  if(!this.enabled)return;const c=this.canvas,g=c.getContext('2d'),w=c.clientWidth,h=c.clientHeight,d=Math.min(2,devicePixelRatio||1);if(!w||!h)return;
  if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d);}g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);g.fillStyle='#050807';g.fillRect(0,0,w,h);g.strokeStyle='#405447';g.lineWidth=.75;g.beginPath();for(let x=0;x<w;x+=w/8){g.moveTo(x,0);g.lineTo(x,h);}for(let y=0;y<=h;y+=h/4){g.moveTo(0,y);g.lineTo(w,y);}g.stroke();
  for(let ch=0;ch<2;ch++){if(live&&this.analysers)this.analysers[ch].getFloatTimeDomainData(this.buffers[ch]);else this.buffers[ch].fill(0);}
  const [left,right]=this.buffers,mono=i=>(left[i]+right[i])*.5,clip=v=>Math.max(-1,Math.min(1,v*visualGain));let start=0;while(start<512&&!(mono(start)<=0&&mono(start+1)>0))start++;
  // Display-only fractional time offset; at zero use the original R samples.
  // High spread adds signal-driven offset variation, never an animation oscillator.
  if(this.mode==='lissajous'){
   const amount=this.spread/100,delay=amount*Math.min(280,(this.sampleRate||48000)*.004);
   let peak=0;for(let i=0;i<512;i++)peak=Math.max(peak,Math.abs(left[start+i*2]));
   for(let i=0;i<512;i++){
    const n=start+i*2,offset=delay*(1+.35*amount*left[n]/Math.max(.001,peak)),position=n+offset,k=Math.floor(position),fraction=position-k;
    this.spreadSamples[i]=amount===0?right[n]:right[k]+(right[k+1]-right[k])*fraction;
   }
  }
  let visualGain=4;
  {
   let peak=0;for(let i=0;i<512;i++){const n=start+i*2;peak=Math.max(peak,['mirror','mono','persistence','waterfall'].includes(this.mode)?Math.abs(mono(n)):Math.max(Math.abs(left[n]),Math.abs(this.mode==='lissajous'?this.spreadSamples[i]:right[n])));}
   const now=performance.now(),previous=this.scales[this.mode],target=(this.autoScale ? Math.min(32,.76/Math.max(.001,peak)) : 4)*this.zoom;
   // Smooth only the display gain, never samples. A common safety bound keeps
   // every point inside a 3% margin without flattening/untangling the trace.
   let gain=previous?previous.gain:target;
   if(peak>1e-5||!this.autoScale)gain+=(target-gain)*(1-Math.exp(-Math.min(.1,previous?(now-previous.time)/1000:0)/.22));
   gain=Math.min(gain,.94/Math.max(peak,1e-8));this.scales[this.mode]={gain,time:now};visualGain=gain;
   this.visualScale={peak,gain,extent:peak*gain};
  }
  const trace=(kind,ch=0,sign=1)=>{g.strokeStyle=this.traceColour||(kind==='stereo'&&ch?'#adff94':'#64ff83');g.lineWidth=1.25;g.shadowColor='#64ff8370';g.shadowBlur=0;g.beginPath();for(let i=0;i<512;i++){const n=start+i*2;let x=i*w/511,y;if(kind==='stereo'){x=14+i*(w-14)/511;y=h*(ch?.75:.25)-clip(this.buffers[ch][n])*h*.23;}else if(kind==='mono')y=h/2-clip(mono(n))*h*.45;else if(kind==='mirror')y=h/2+sign*Math.abs(mono(n)*visualGain)*h*.5;else{x=w/2+left[n]*visualGain*w*.5;y=h/2-this.spreadSamples[i]*visualGain*h*.5;}if(i)g.lineTo(x,y);else g.moveTo(x,y);}g.stroke();g.shadowBlur=0;};
  if(this.mode==='persistence'||this.mode==='waterfall'){g.strokeStyle=this.traceColour||'#64ff83';g.lineWidth=1.15;g.shadowColor='#64ff8370';this.drawHistory(g,w,h,left,right,start,live,visualGain);}
  else if(this.mode==='stereo'){for(let ch=0;ch<2;ch++){trace('stereo',ch);g.fillStyle='#a1bea8';g.font=this.channelFont||'8px Helvetica';g.fillText(ch?'R':'L',2,h*(ch?.75:.25)-3);}}
  else if(this.mode==='mirror'){trace('mirror',0,-1);trace('mirror',0,1);}else trace(this.mode);
  this.draws++;
 }
}
