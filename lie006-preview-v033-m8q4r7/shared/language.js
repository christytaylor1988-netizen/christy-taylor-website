// The editor owns the original string. The roll consumes only a completed
// result for the current (input, language) pair.
export const languages={typed:'As typed',zh:'Simplified Chinese',ru:'Russian',ar:'Arabic',
 ja:'Japanese',ko:'Korean',el:'Greek',hi:'Hindi'};
const scripts={el:/\p{sc=Greek}/u,ar:/\p{sc=Arabic}/u,ru:/\p{sc=Cyrillic}/u,
 hi:/\p{sc=Devanagari}/u,ko:/\p{sc=Hangul}/u,ja:/[\p{sc=Hiragana}\p{sc=Katakana}]/u,
 zh:/\p{sc=Han}/u,en:/\p{sc=Latin}/u};
export function detectLanguage(text,preferred=''){
 const counts=new Map();
 for(const c of text){
  if(!/\p{Letter}/u.test(c))continue;
  for(const [id,re] of Object.entries(scripts)){
   if(re.test(c)){counts.set(id,(counts.get(id)||0)+1);break;}
  }
 }
 // Count kanji with kana, or hanja with Hangul. Han without kana can
 // belong to either Japanese or Chinese. Prefer a matching target there.
 if(counts.has('zh')){
  let id=counts.has('ja')?'ja':counts.has('ko')?'ko':
    preferred==='ja'&&!/[，吗们这说个汉语简门车书见爱欢]/u.test(text)?'ja':'zh';
  if(id!=='zh'){counts.set(id,(counts.get(id)||0)+counts.get('zh'));counts.delete('zh');}
 }
 return [...counts].sort((a,b)=>b[1]-a[1])[0]?.[0]||'';
}
export function outputPlan(text,target,knownSource=''){
 const source=knownSource||detectLanguage(text,target);
 return {text,target,source,direct:target==='typed'||!source||target===source};
}
// Cache only completed translations. A plan always refers to the editable
// input, never to the result of an earlier section.
export function createTranslator(request){
 // Reuse completed versions only while editing the same active phrase.
 // Replacing it discards all previous translations. Never persist a phrase.
 const cache=new Map();
 let activeText=null;
 let active;
 function cancel(){
  active?.abort();
  active=null;
 }
 async function resolveAll(plans){
  cancel();
  const phrase=plans.find(p=>!p.direct)?.text??null;
  if(phrase!==activeText){cache.clear();activeText=phrase;}
  const controller=active=new AbortController(),signal=controller.signal;
  const results=[];
  try{
   // The local engine serialises inference. Queue requests here too, so
   // deleting a character can cancel the rest of an obsolete sequence.
   for(const plan of plans){
    if(plan.direct){results.push(plan.text);continue;}
    const key=plan.source+'/'+plan.target;
    if(!cache.has(key)){
     const value=await request(plan,signal);
     if(signal.aborted)return null;
     if(typeof value!=='string'||!value.trim())throw Error('No translation');
     if(cache.size>=48)cache.delete(cache.keys().next().value);
     cache.set(key,value);
    }
    results.push(cache.get(key));
   }
   return results;
  }catch(e){
   if(signal.aborted)return null;
   throw e;
  }finally{if(active===controller)active=null;}
 }
 return {resolveAll,cancel,clear(){cancel();cache.clear();activeText=null;}};
}

async function request(plan,signal){
 if(plan.direct||plan.target==='typed'||plan.source===plan.target)return plan.text;
 // Static builds use the isolated translation service. The Mac preview
 // retains its local Python engine. Never send a phrase in the URL.
 const hosted=['christytaylor.co.uk','www.christytaylor.co.uk'].includes(location.hostname);
 const endpoint=new URL('/d/translate',hosted?'https://midium-language-16b9d13.onrender.com':location.origin);
 // Coalesce a burst of sequence edits before asking the local
 // translator to load a model. Other tabs may be using it as well.
 await Promise.resolve();
 const options={method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({text:plan.text,source:plan.source,target:plan.target}),
  cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal};
 for(let attempt=0;attempt<3;attempt++){
  if(signal.aborted)return;
  const response=await fetch(endpoint,options);
  if(response.ok&&response.headers.get('content-type')?.includes('application/json'))return (await response.json()).text;
  if(response.status!==429&&response.status!==503)break;
  if(attempt<2)await new Promise(resolve=>setTimeout(resolve,200*(attempt+1)));
 }
 throw Error('Translation unavailable');
}

function populate(menu){
 for(const [id,name] of Object.entries(languages))menu.add(new Option(name,id));
}

export function installLanguage(panel,aa,onChange){
 const field=document.createElement('div');
 field.id='languageField';
 field.innerHTML=`<label for="language">Language</label><select id="language"></select>
  <button type="button" id="sequenceToggle" aria-label="Edit language sequence" aria-haspopup="dialog" aria-controls="sequencePanel" aria-expanded="false" title="Add or reorder languages">+</button>
  <section id="sequencePanel" role="dialog" aria-label="Language sequence" hidden>
   <div class="sequenceHead"><strong>Language sequence</strong><button type="button" id="sequenceDone">Done</button></div>
   <ol id="sequenceList"></ol>
   <select id="addLanguage" aria-label="Add language"><option value="" disabled selected>Add language…</option></select>
  </section>`;
 panel.prepend(field);
 const get=id=>field.querySelector('#'+id);
 const menu=get('language'),toggle=get('sequenceToggle'),popup=get('sequencePanel'),
       list=get('sequenceList'),add=get('addLanguage');
 populate(menu);populate(add);
 const notice=document.createElement('div');
 notice.id='languageNotice';notice.hidden=true;
 notice.innerHTML='<span role="status" aria-live="polite"></span><button type="button" id="retryLanguage" hidden>Retry</button>';
 const [message,retry]=notice.children;
 panel.after(notice);
 const translator=createTranslator(request);
 let sequence=['typed'],current=null,identified=null,timeout;
 function invalidate(){
  clearTimeout(timeout);translator.cancel();current=null;
  notice.hidden=true;
 }
 function close(focus=false){
  popup.hidden=true;toggle.setAttribute('aria-expanded','false');
  if(focus)toggle.focus({preventScroll:true});
 }
 function position(){
  if(popup.hidden)return;
  popup.classList.remove('opens-up');
  const bounds=toggle.getBoundingClientRect(),below=innerHeight-bounds.bottom-12,above=bounds.top-12;
  const upwards=below<Math.min(260,popup.scrollHeight)&&above>below;
  popup.classList.toggle('opens-up',upwards);
  popup.style.maxHeight=Math.max(135,upwards?above:below)+'px';
 }
 function paint(){
  menu.value=sequence[0];
  menu.title=sequence.map(id=>languages[id]).join(' → ');
  toggle.title=sequence.length===1?'Add or reorder languages':menu.title;
  toggle.setAttribute('aria-label','Edit language sequence, '+sequence.length+' '+(sequence.length===1?'section':'sections'));
  list.replaceChildren();
  sequence.forEach((id,index)=>{
   const li=document.createElement('li');
   const name=languages[id];
   const label=document.createElement('span');
   label.textContent=name;li.append(label);
   for(const [action,icon,description,disabled] of [
    ['up','↑','Move up',index===0],['down','↓','Move down',index===sequence.length-1],
    ['remove','×','Remove',sequence.length===1]
   ]){
    const button=document.createElement('button');
    button.type='button';button.dataset.action=action;button.textContent=icon;
    button.title=description+' · '+name;
    button.setAttribute('aria-label',description+' '+name+', section '+(index+1));
    button.disabled=disabled;
    button.onclick=()=>{
     const next=index+(action==='up'?-1:action==='down'?1:0);
     if(action==='remove')sequence.splice(index,1);
     else [sequence[index],sequence[next]]=[sequence[next],sequence[index]];
     changed();
     const row=list.children[Math.min(next,sequence.length-1)];
     const focus=row.querySelector('[data-action="'+action+'"]:enabled')||row.querySelector('button:enabled')||add;
     focus.focus({preventScroll:true});
    };
    li.append(button);
   }
   list.append(li);
  });
  position();
 }
 function changed(){invalidate();paint();onChange();}
 menu.onchange=()=>{sequence[0]=menu.value;close();changed();};
 add.onchange=()=>{
  if(!add.value)return;
  sequence.push(add.value);add.value='';changed();
  list.scrollTop=list.scrollHeight;
 };
 toggle.onclick=()=>{
  if(!popup.hidden)return close();
  popup.hidden=false;toggle.setAttribute('aria-expanded','true');position();
 };
 get('sequenceDone').onclick=()=>close(true);
 popup.onkeydown=toggle.onkeydown=e=>{
  if(e.key==='Escape'&&!popup.hidden){e.stopPropagation();e.preventDefault();close(true);}
 };
 const outside=e=>{if(!popup.hidden&&!popup.contains(e.target)&&!toggle.contains(e.target))close();};
 document.addEventListener('pointerdown',outside,true);
 document.addEventListener('focusin',outside);
 window.addEventListener('resize',position);
 retry.onclick=()=>{invalidate();onChange();};
 function feedback(state,value=''){
  field.dataset.state=state;
  notice.hidden=!value;
  message.textContent=value;
  retry.hidden=state!=='error';
 }
 function set(text,complete,busy=()=>false){
  if(current?.original===text)return current;
  const source=identified?.text===text?identified.source:detectLanguage(text,sequence[0]);
  identified=sequence.length===1&&sequence[0]==='typed'?null:{text,source};
  const plans=sequence.map(target=>outputPlan(text,target,source));
  const state=current={original:text,targets:[...sequence],text:'',sections:[],pending:false,failed:false};
  const finish=values=>{
   // Keep single-language input verbatim. At a join, give exactly
   // one space to the boundary, regardless of pasted padding.
   state.sections=values.map((value,i)=>{
    if(i>0)value=value.trimStart();
    if(i<values.length-1)value=value.trimEnd();
    return {id:plans[i].target,label:languages[plans[i].target],text:value};
   });
   state.text=text?state.sections.map(s=>s.text).join(' '):'';
   state.pending=false;
   feedback(text?'ready':'empty');
  };
  if(plans.every(p=>p.direct)){
   translator.clear();finish(plans.map(p=>p.text));
  }else{
   // Generate a real, playable original immediately. Keep one copy of it
   // until every requested version is ready for the same editor revision.
   state.text=text;
   state.sections=[{id:'typed',label:languages.typed,text}];
   state.pending=true;
   feedback('loading','Translating… Play and export use the original text.');
   const fail=reason=>{
    if(current!==state)return;
    clearTimeout(timeout);translator.cancel();
    state.pending=false;state.failed=true;
    feedback('error',reason+' Using original text.');
   };
   if(Array.from(text).length>2000){
    queueMicrotask(()=>fail('Use 2,000 characters or fewer.'));
   }else{
    timeout=setTimeout(()=>fail('Translation timed out.'),95000+12000*(plans.length-1));
    translator.resolveAll(plans).then(values=>{
     if(current!==state||values===null)return;
     clearTimeout(timeout);
     if(Array.from(values.join(' ')).length>2000)return fail('Translation too long.');
     const apply=()=>{
      if(current!==state)return;
      // A response must not interrupt a take, the playhead or a stroke.
      if(busy()){
       if(field.dataset.state!=='waiting')feedback('waiting','Translation ready. Finish playing or drawing to apply.');
       timeout=setTimeout(apply,140);return;
      }
      finish(values);complete();
     };
     apply();
    },()=>fail('Translation unavailable.'));
   }
  }
  return state;
 }
 paint();
 return {
  set,invalidate,close,
  get sequence(){return [...sequence];},
  get translating(){return sequence.some(id=>id!=='typed');},
  get current(){return current;},
  restore(saved){
   invalidate();translator.clear();identified=null;close();
   sequence=(Array.isArray(saved)?saved:[saved]).filter(id=>Object.hasOwn(languages,id));
   if(!sequence.length)sequence=['typed'];
   paint();
  },
  dispose(){
   invalidate();translator.clear();document.removeEventListener('pointerdown',outside,true);
   document.removeEventListener('focusin',outside);
   window.removeEventListener('resize',position);field.remove();notice.remove();
  }
 };
}
