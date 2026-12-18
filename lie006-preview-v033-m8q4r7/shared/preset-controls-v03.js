import {PresetStore,exportPresets} from './sound-presets-v03.js';
import {download} from './midi.js?v=aligned-v15';
export function installUserPresets({capture,restore}){
 const section=document.createElement('details');section.className='v03-collapse user-presets';section.innerHTML='<summary>Development Mode Presets</summary><label>Preset name<input id="soundPresetName" type="text" maxlength="64" placeholder="Name your sound"></label><button id="saveSound">SAVE NEW</button><label>Saved sounds<select id="soundPresetChoice"></select></label><div class="preset-actions"></div><p role="status" id="soundPresetStatus"></p>';
 [...document.querySelectorAll('main>.effect')].at(-1).after(section);const $=id=>document.getElementById(id),select=$('soundPresetChoice'),name=$('soundPresetName'),status=$('soundPresetStatus');let store,busy=false,confirm=null;
 try{store=new PresetStore();}catch(e){status.textContent='Saved sounds unavailable: '+e.message;return;}
 const message=text=>status.textContent=text;
 const paint=(key=select.value)=>{select.replaceChildren(new Option('Choose a saved sound',''));for(const p of store.items)select.add(new Option(p.name,p.id));select.value=key;};paint();
 const act=fn=>async()=>{if(busy)return;busy=true;section.setAttribute('aria-busy','true');try{await fn();}catch(e){message(e.message);}finally{busy=false;section.removeAttribute('aria-busy');}};
 const disarm=()=>{if(confirm){confirm.button.textContent=confirm.label;confirm=null;}};
 const button=(label,fn,destructive=false)=>{const b=document.createElement('button');b.textContent=label;b.type='button';b.onclick=act(async()=>{const key=select.value;if(destructive){store.find(key);if(!confirm||confirm.button!==b||confirm.key!==key){disarm();confirm={button:b,label,key};b.textContent='CONFIRM '+label;message('Press again to '+label.toLowerCase()+' “'+store.find(key).name+'”.');return;}}disarm();await fn();});section.querySelector('.preset-actions').append(b);return b;};
 select.onchange=()=>{disarm();if(select.value)name.value=store.find(select.value).name;};name.oninput=disarm;
 $('saveSound').onclick=act(()=>{disarm();const p=store.add(name.value,capture());paint(p.id);message('Saved “'+p.name+'”.');});
 button('LOAD',async()=>{const p=store.find(select.value);message('Loading…');await restore(p.sound);name.value=p.name;message('Loaded “'+p.name+'”.');});
 button('RENAME',()=>{store.rename(select.value,name.value);paint();message('Preset renamed.');});
 button('DUPLICATE',()=>{const p=store.find(select.value),copy=store.add(store.unique(p.name+' copy'),p.sound);paint(copy.id);name.value=copy.name;message('Duplicated.');});
 button('OVERWRITE',()=>{store.overwrite(select.value,capture());message('Saved sound updated.');},true);
 button('DELETE',()=>{store.remove(select.value);paint('');message('Preset deleted.');},true);
 const save=items=>download(exportPresets(items),'MIDIum-sound-presets.json','application/json');
 button('EXPORT SELECTED',()=>save([store.find(select.value)]));button('EXPORT ALL',()=>{if(!store.items.length)throw Error('Save a preset first.');save(store.items);});
 const file=document.createElement('input');file.type='file';file.accept='.json,application/json';file.hidden=true;file.id='soundPresetImport';section.append(file);
 button('IMPORT',()=>file.click());file.onchange=act(async()=>{const selected=file.files?.[0];file.value='';if(!selected)return;if(selected.size>2_000_000)throw Error('Preset file is too large.');const count=store.import(await selected.text());paint();message('Imported '+count+' preset(s). Existing sounds were kept.');});
 section.addEventListener('toggle',()=>{if(!section.open)disarm();});
 return {get items(){return store.items;},save(text){
  disarm();const p=store.add(text,capture());paint(p.id);name.value=p.name;return p;
 }};
}
