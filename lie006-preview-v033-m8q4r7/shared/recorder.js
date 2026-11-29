import {MAX_RECORD_SECONDS} from './recording-format.js?v=recording-30';
const clock=s=>`${String(Math.floor(s/60)).padStart(2,'0')}:${String(Math.floor(s%60)).padStart(2,'0')}`;
export class Recorder{
 constructor(player){
  this.player=player;this.state='loading';this.sequence=0;this.requests=new Map();this.take=null;this.file=null;this.seconds=0;
  const $=id=>document.getElementById(id);this.button=$('record');this.status=$('recordStatus');this.actions=$('recordActions');this.format=$('recordFormat');this.download=$('recordDownload');this.discard=$('recordDiscard');this.cancel=$('recordCancelExport');
  this.button.onclick=()=>{if(this.state==='recording')void this.stop();else if(this.state==='ready')void this.start();};
  this.download.onclick=()=>void this.save();this.format.onchange=()=>void this.prepareExport();this.cancel.onclick=()=>this.worker.postMessage({op:'cancelExport'});
  this.discard.onclick=async()=>{if(!this.confirmDiscard){this.confirmDiscard=true;this.discard.textContent='DISCARD?';this.message('Tap DISCARD again to delete this recording.');this.discardTimer=setTimeout(()=>{this.resetDiscard();this.message('Recording kept. Choose a download format.');},5000);return;}this.resetDiscard();try{await this.rpc('discard');this.revoke();this.take=null;this.file=null;this.seconds=0;this.state='ready';this.message('Recording discarded.');this.render();}catch(e){this.message(e.message);}};
  this.onHidden=()=>{if(document.hidden&&this.state==='recording')void this.stop('hidden');};document.addEventListener('visibilitychange',this.onHidden);
  this.onPageHide=()=>{if(['recording','stopping'].includes(this.state)){this.node?.port.postMessage({type:'stop',reason:'interrupted'});void this.rpc('finish',{reason:'interrupted'}).catch(()=>{});}};addEventListener('pagehide',this.onPageHide);
  this.render();this.ready=this.init().catch(e=>{this.state='unavailable';this.message(e.message);this.render();});
 }
 message(text){if(this.status.textContent!==text)this.status.textContent=text;this.status.hidden=!text;}
 resetDiscard(){clearTimeout(this.discardTimer);this.confirmDiscard=false;this.discard.textContent='DISCARD';}
 render(){this.status.setAttribute('aria-live',this.state==='recording'?'off':'polite');const running=this.state==='recording';this.button.disabled=!['ready','recording'].includes(this.state);this.button.setAttribute('aria-pressed',String(running));this.button.setAttribute('aria-label',running?'Stop and save recording':'Start recording');this.actions.hidden=!this.take;this.download.disabled=!this.take||this.state==='exporting';this.download.textContent=!this.file&&this.state==='done'?'RETRY DOWNLOAD':'DOWNLOAD RECORDING';this.format.disabled=this.state==='exporting';this.discard.disabled=this.state==='exporting';this.cancel.hidden=this.state!=='exporting';}
 async init(){
  if(navigator.locks){await new Promise((resolve,reject)=>{this.lockTask=navigator.locks.request('midium-pro-recorder-v1',{ifAvailable:true},async lock=>{if(!lock){reject(Error('Recording is open in another MIDIum tab. Close it and reload this page.'));return;}resolve();await new Promise(r=>this.releaseLock=r);});this.lockTask.catch(reject);});}
  this.openWorker();const result=await this.rpc('init');this.state='ready';this.applyFormats(result.formats);if(result.take)await this.finished(result);else this.render();
 }
 openWorker(){this.worker=new Worker(new URL('./recording-worker.js?v=recording-30',import.meta.url),{type:'module'});this.worker.onmessage=({data})=>{if(data.id){const pending=this.requests.get(data.id);if(!pending)return;this.requests.delete(data.id);data.error?pending.reject(Error(data.error)):pending.resolve(data.result);return;}if(data.type==='progress'){this.seconds=data.seconds;if(this.state==='recording')this.message(`● ${clock(this.seconds)} / 30:00 · keep this page open`);}if(data.type==='finished')void this.finished(data);if(data.type==='exportProgress')this.message(`Preparing AAC ${data.percent}% · original saved`);};this.worker.onerror=()=>{for(const p of this.requests.values())p.reject(Error('Recording storage was interrupted. Reload to recover saved audio.'));this.requests.clear();this.detach();this.worker.terminate();this.state='unavailable';this.message('Recording interrupted. Reload to recover the audio already saved.');this.render();};}
 rpc(op,data={}){return new Promise((resolve,reject)=>{const id=++this.sequence;this.requests.set(id,{resolve,reject});this.worker.postMessage({op,id,...data});});}
 applyFormats(support){for(const option of this.format.options){option.disabled=!support[option.value];option.title=option.disabled?'This browser cannot encode this format.':'';}if(this.format.selectedOptions[0].disabled)this.format.value='wav';this.aacAvailable=support.aac128&&support.aac256;}
 async start(){
  if(this.state!=='ready'||this.take)return;this.state='starting';this.message('Starting recording…');this.render();
  try{
   // Must run synchronously inside RECORD's tap to unlock iPhone Web Audio.
   const input=await this.player.recordingInput();this.ctx=this.player.ctx;
   if(!this.ctx.audioWorklet)throw Error('Recording needs AudioWorklet support.');
   if(this.loadedContext!==this.ctx){await this.ctx.audioWorklet.addModule(new URL('./recording-worklet.js?v=recording-30',import.meta.url));this.loadedContext=this.ctx;}
   await this.rpc('prepare',{rate:this.ctx.sampleRate});
   this.node=new AudioWorkletNode(this.ctx,'midium-pro-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit'});
   const channel=new MessageChannel();this.worker.postMessage({op:'capturePort',port:channel.port1},[channel.port1]);this.node.port.postMessage({type:'start',port:channel.port2,maxFrames:Math.round(this.ctx.sampleRate*MAX_RECORD_SECONDS)},[channel.port2]);
   this.input=input;input.connect(this.node);this.node.connect(this.ctx.destination);this.node.onprocessorerror=()=>void this.stop('interrupted');
   this.onContextState=()=>{if(this.ctx.state!=='running'&&this.state==='recording')void this.stop('interrupted');};this.ctx.addEventListener('statechange',this.onContextState);
   this.seconds=0;this.state='recording';this.message('● 00:00 / 30:00 · keep this page open');this.render();
   navigator.storage?.persist?.().catch(()=>{});
   navigator.wakeLock?.request('screen').then(lock=>{if(this.state==='recording')this.wakeLock=lock;else void lock.release();}).catch(()=>{});
  }catch(e){this.detach();await this.rpc('finish',{reason:'interrupted'}).catch(()=>{});if(!this.take)this.state='ready';this.message(e.message);this.render();}
 }
 async stop(reason='user'){
  if(this.state!=='recording')return;this.state='stopping';this.message('Saving recording…');this.render();
  this.node?.port.postMessage({type:'stop',reason});
  // Worklet messages may stop during an OS audio interruption; the worker can
  // still close the already committed file. At most one 250 ms chunk is pending.
  this.stopTimer=setTimeout(()=>{void this.rpc('finish',{reason:reason==='user'?'interrupted':reason}).catch(e=>this.message(e.message));},800);
 }
 detach(){clearTimeout(this.stopTimer);if(this.node){try{this.input?.disconnect(this.node);}catch{}this.node.disconnect();this.node.port.close();this.node=null;}if(this.onContextState)this.ctx?.removeEventListener('statechange',this.onContextState);void this.wakeLock?.release().catch(()=>{});this.wakeLock=null;}
 async finished(result){this.detach();this.take=result.take;this.seconds=this.take?.seconds||0;this.applyFormats(result.formats);this.state=this.take?'done':'ready';if(!this.take){this.message('No audio was captured.');this.render();return;}const messages={limit:'30:00 limit reached',hidden:'Stopped when the page left the foreground',interrupted:'Audio interrupted; saved so far',recovered:'Recovered after interruption',storage:'Storage full; saved so far','storage-slow':'Storage could not keep up; saved so far'};this.savedMessage=messages[this.take.reason]||'Recorded';await this.prepareExport();}
 async prepareExport(){if(!this.take||this.state==='exporting')return;this.resetDiscard();this.file=null;this.revoke();this.state='exporting';this.message('Preparing download…');this.render();try{const result=await this.rpc('export',{format:this.format.value});this.file=result.file;this.state='done';this.message(`${this.savedMessage} ${clock(this.seconds)} · saved; DISCARD to record again${this.aacAvailable?'':' · AAC unavailable here'}`);}catch(e){this.state='done';this.message(e.message+' Choose WAV or retry.');}this.render();}
 revoke(){if(this.url)URL.revokeObjectURL(this.url);this.url=null;}
 async save(){if(!this.file){await this.prepareExport();return;}this.resetDiscard();try{if(!this.shareFailed&&navigator.canShare?.({files:[this.file]})&&matchMedia('(pointer:coarse)').matches){await navigator.share({files:[this.file],title:'MIDIum recording'});this.message('Shared · recording kept here until discarded');}else{this.url??=URL.createObjectURL(this.file);const a=document.createElement('a');a.href=this.url;a.download=this.file.name;document.body.append(a);a.click();a.remove();this.message('Download started · recording kept here until discarded');}}catch(e){if(e.name==='AbortError')this.message('Sharing cancelled · recording retained');else{this.shareFailed=true;this.message('Sharing unavailable. Tap DOWNLOAD RECORDING to save instead.');}}}
 dispose(){this.resetDiscard();this.detach();this.revoke();this.worker?.terminate();this.releaseLock?.();document.removeEventListener('visibilitychange',this.onHidden);removeEventListener('pagehide',this.onPageHide);}
}
