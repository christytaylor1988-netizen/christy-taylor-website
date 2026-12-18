import {instrumentPacks} from './instrument-packs.js';
import {INSTRUMENTS} from './events.js?v=aligned-v15';
import {ECHO_INSTRUMENTS} from './echo-instruments.js?v=stereo-echo';
export function installPackControls(player,status,selection={}){
 const main=document.getElementById('instrument'),echo=document.getElementById('echoInstrument');
 for(const [key,p]of Object.entries(ECHO_INSTRUMENTS))if(![...echo.options].some(o=>o.value===key))echo.add(new Option(p.name,key));
 for(const option of main.options)option.disabled=!!INSTRUMENTS[+option.value]?.unavailable;
 const section=document.createElement('section');section.className='pack-settings';
 section.innerHTML='<h3>INSTRUMENT PACKS</h3><p>Install once for offline playing. Browser storage can be cleared by iOS; reinstall if a pack disappears.</p><div class="pack-list"></div><p>Tape Strings uses original synthesis. Grand Piano is a partial sample pack.</p><a href="ASSET_LICENSES.md" target="_blank" rel="noopener">Sample sources and licences</a>';
 if(instrumentPacks.sessionOnly)section.querySelector('p').textContent='On local Wi-Fi, samples load for this tab. Select the voice again after a reload to fetch its samples.';
 document.getElementById('help').append(section);
 const list=section.querySelector('.pack-list');
 const refresh=async()=>{
  const catalogue=await instrumentPacks.catalogue();list.replaceChildren();
  for(const p of catalogue){
   const row=document.createElement('div'),name=document.createElement('strong'),state=document.createElement('p'),install=document.createElement('button'),remove=document.createElement('button'),progress=document.createElement('progress');
   row.className='pack-row';row.dataset.pack=p.id;name.textContent=p.name+' · '+(p.bytes/1e6).toFixed(1)+' MB';state.className='pack-state';state.setAttribute('role','status');
   state.textContent=(await instrumentPacks.installed(p))?(instrumentPacks.sessionOnly?'Loaded for this tab':'Installed · '+p.version):'Not installed';
   install.textContent=instrumentPacks.sessionOnly?'LOAD':'INSTALL / REINSTALL';remove.textContent='REMOVE';progress.hidden=true;progress.max=p.bytes;
   let controller=null;
   install.onclick=async()=>{
    if(controller){controller.abort();return;}
    controller=new AbortController();install.textContent='CANCEL';remove.disabled=true;progress.hidden=false;state.textContent='Installing…';
    try{await instrumentPacks.install(p,{signal:controller.signal,onProgress:bytes=>{progress.value=bytes;state.textContent=Math.round(bytes/p.bytes*100)+'%';}});state.textContent=(instrumentPacks.sessionOnly?'Loaded for this tab':'Installed · '+p.version);}
    catch(e){state.textContent=e.name==='AbortError'?'Cancelled. Previous installation kept.':e.message;}
    finally{controller=null;install.textContent=instrumentPacks.sessionOnly?'LOAD':'INSTALL / REINSTALL';remove.disabled=false;progress.hidden=true;}
   };
   remove.onclick=async()=>{
    if([INSTRUMENTS[+main.value]?.pack,INSTRUMENTS[ECHO_INSTRUMENTS[echo.value]?.source]?.pack].includes(p.id)){state.textContent='Select another main and echo instrument before removing this pack.';return;}
    try{await instrumentPacks.remove(p);state.textContent='Not installed';}catch(e){state.textContent=e.message;}
   };
   row.append(name,state,progress,install,remove);list.append(row);
  }
 };
 for(const [select,descriptor]of [[main,v=>INSTRUMENTS[+v]],[echo,v=>INSTRUMENTS[ECHO_INSTRUMENTS[v]?.source]]]){
  const original=select.onchange;let accepted=select.value,request=0;
  select.onchange=async()=>{
   const wanted=select.value,ticket=++request,p=descriptor(wanted),before=selection[select===main?'main':'echo']?.()??accepted;
   try{
    if(p?.pack){const pack=(await instrumentPacks.catalogue()).find(x=>x.id===p.pack);if(!pack||!await instrumentPacks.installed(pack))throw Error('Install '+p.name+' in HELP & SETTINGS → Instrument packs.');if(player.ctx)await instrumentPacks.load(p.pack,player.ctx);}
    if(ticket!==request)return;accepted=wanted;await original?.();
   }catch(e){if(ticket===request){select.value=before;status(e.message,true);}}
  };
 }
 const help=document.getElementById('help');new MutationObserver(async()=>{if(!help.open)return;try{const catalogue=await instrumentPacks.catalogue();for(const row of list.children){if(!row.querySelector('progress').hidden)continue;const p=catalogue.find(p=>p.id===row.dataset.pack);if(p)row.querySelector('.pack-state').textContent=await instrumentPacks.installed(p)?(instrumentPacks.sessionOnly?'Loaded for this tab':'Installed · '+p.version):'Not installed';}}catch{}}).observe(help,{attributes:true,attributeFilter:['open']});
 refresh().catch(e=>{list.textContent=e.message+' Core instruments still work.';});
}
