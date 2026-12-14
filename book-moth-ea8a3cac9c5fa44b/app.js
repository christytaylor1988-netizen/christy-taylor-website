'use strict'
const normalize=s=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’]/g,'').replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim()
function googleItem(item,lines){
 const access=item.accessInfo||{},v=item.volumeInfo||{},t=v.title,authors=v.authors
 if(access.country!=='GB'||access.viewability!=='ALL_PAGES'||access.accessViewStatus!=='FULL_PUBLIC_DOMAIN'||!access.publicDomain||!t||!authors?.length||v.printType!=='BOOK')return
 if(/sample|preview|\babridged|excerpt|study guide|workbook|summary|volume [0-9]/i.test(t+' '+(v.subtitle||'')))return
 const k=normalize(t.split(/[:;]/)[0]),name=normalize(authors[0]).split(' ').pop()
 if(!k||!lines.map(normalize).some(l=>l===k||((' '+l+' ').includes(' '+k+' ')&&l.split(' ').includes(name))))return
 let url
 try{url=new URL(access.webReaderLink)}catch{return}
 if(!['books.google.com','books.google.co.uk','play.google.com'].includes(url.hostname)||!/^https?:$/.test(url.protocol)||url.username||url.password||!url.searchParams.get('id'))return
 url.protocol='https:'
 return ['Google Books Full View',t,authors.slice(0,3).join(', '),url.href,(v.publishedDate?.slice(0,4)||'Google Books')+' edition',v.imageLinks?.thumbnail||v.imageLinks?.smallThumbnail||'']
}
const spot=typeof module!=='undefined'?require('./spotted.js'):Spot
function candidates(rows){
 const {entries}=spot.identify(rows,new Map())
 return {queries:spot.queries(entries)}
}
function searchTerms(entry){
 const t=normalize(entry.kind?entry.title:spot.baseTitle(entry.title)),a=normalize(entry.author)
 const byTitle='intitle:"'+t+'"'+(a?' inauthor:"'+a+'"':'')
 return [byTitle,entry.isbn?'isbn:'+entry.isbn:null].filter(Boolean)
}
if(typeof module!=='undefined')module.exports={googleItem,candidates,searchTerms}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id)
 let run=0,lookupRun=0,worker,abort,hints,photos=[],entries=[],results=[],status={},photoIndex=0,focus=null,busyBack,progressPrefix=""
 const openRequests=new Set()
 const jackets=fetch('jackets.json').then(r=>r.json()).catch(()=>({}))
 const editions=fetch('translations.json').then(r=>r.json()).catch(()=>({}))
 let translation={}
 editions.then(v=>translation=v)
 const getHints=()=>hints||(hints=Promise.all(['hints.json','reference.json'].map(path=>fetch(path).then(r=>r.json()).catch(()=>[]))).then(parts=>Layout.prepare(parts.flat())).catch(()=>{hints=null;return Layout.prepare([])}))
 const show=id=>{$('reset').hidden=id!=='results';$('myBooks').hidden=!['home','results'].includes(id);for(let page of ['home','tray','busy','results','inspect','libraryPage'])$(page).hidden=page!==id;scrollTo(0,0)}
 const stopReading=()=>{run++;worker?.terminate();worker=null}
 const stop=()=>{stopReading();lookupRun++;abort?.abort();for(const c of openRequests)c.abort();openRequests.clear()}
 const stage=(s,p)=>{$('stage').textContent=progressPrefix+s;$('meter').value=p}
 async function scan(photo,id){
  const file=photo.file
  const img=new Image(),src=URL.createObjectURL(file)
  try{img.src=src;await img.decode()}finally{URL.revokeObjectURL(src)}
  if(id!==run)return
  const base=new URL('ocr/',location.href).href
  let pass=0
  const catalogue=getHints()
  const engine=await Tesseract.createWorker('eng',1,{workerBlobURL:false,workerPath:base+'worker.min.js',corePath:base+'tesseract-core-lstm.js',langPath:base,gzip:false,cacheMethod:'none',
   logger:m=>{if(run===id&&m.status==='recognizing text')stage(pass>2?'Checking each direction…':'Reading the lettering…',4+6*(pass+m.progress))},
   errorHandler:()=>{}})
  if(id!==run){engine.terminate();return}
  worker=engine
  const rows=[],canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
  try{
   photo.dims=[img.naturalWidth,img.naturalHeight];photo.cuts=[[],[]]
   const long0=Math.max(img.naturalWidth,img.naturalHeight)
   const factor=Math.min(1,1500/long0)
   canvas.width=Math.round(img.naturalWidth*factor);canvas.height=Math.round(img.naturalHeight*factor)
   ctx.drawImage(img,0,0,canvas.width,canvas.height)
   const source=ctx.getImageData(0,0,canvas.width,canvas.height)
   for(const level of [142,194]){
    if(id!==run)return
    const bands=lettering(source.data,source.width,source.height,level)
    const page=sheet(bands)
    if(!page)continue
    canvas.width=page.width;canvas.height=page.height
    const pixels=ctx.createImageData(page.width,page.height)
    for(let j=0;j<page.data.length;j++){
     pixels.data[4*j]=pixels.data[4*j+1]=pixels.data[4*j+2]=page.data[j]
     pixels.data[4*j+3]=255
    }
    ctx.putImageData(pixels,0,0)
    await engine.setParameters({tessedit_pageseg_mode:'6',user_defined_dpi:'200'})
    const {data}=await engine.recognize(canvas,{}, {blocks:true})
    for(const block of data.blocks||[])for(const par of block.paragraphs)for(const line of par.lines){
     const band=bands[Math.floor((line.bbox.y0+line.bbox.y1)/200)]
     if(band)rows.push({isolated:true,pass:level,text:line.text,conf:line.confidence,r:0,x:band.x,y:band.y,h:band.h})
    }
    pass++
   }
   const index=await catalogue
   const maxSide=1880,scale=maxSide/long0
   canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale)
   ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
   ctx.imageSmoothingQuality='high'
   ctx.drawImage(img,0,0,canvas.width,canvas.height)
   const full=Orient.mono(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)
   async function read(im,psm){
    canvas.width=im.w;canvas.height=im.h
    const px=ctx.createImageData(im.w,im.h)
    for(let j=0;j<im.data.length;j++){
     px.data[j*4]=px.data[j*4+1]=px.data[j*4+2]=im.data[j]
     px.data[j*4+3]=255
    }
    ctx.putImageData(px,0,0)
    await engine.setParameters({tessedit_pageseg_mode:psm,user_defined_dpi:'200'})
    return (await engine.recognize(canvas,{}, {blocks:true})).data
   }
   for(const r of [0,1,3,2]){
    if(id!==run)return
    const view=Orient.turn(full,r)
    const data=await read(view,'11')
    rows.push(...Orient.decode(data,view,r,'sparse'))
    pass++
    if(r===0){
     const list=Layout.listMode(rows,index,0)
     if(list&&list.length>1&&rows.some(a=>/reading list|book list/i.test(a.text)))return Layout.identify(rows,index)
    }
    if(r<2){
     const cuts=edges(view)
     photo.cuts[r]=cuts.map(a=>r?1-a.y/view.h:a.y/view.h).sort((a,b)=>a-b)
     const strips=segments(view,cuts)
     if(strips.length>=5&&strips.length<=24){
      const page=isolate(view,strips)
      for(const a of Orient.decode(await read(page,'6'),page,r,'region')){
       const id=Math.floor(a.y*page.h/142),b=strips[id]
       if(b)rows.push({...a,region:id,h:b.h,y:b.y,x:0,w:1,box:Orient.rect(r,0,b.y-b.h/2,1,b.h)})
      }
     }
    }
    const bands=textBands(view)
    if(!bands.length)continue
    const page=mosaic(view,bands)
    for(const a of Orient.decode(await read(page,'6'),page,r,'bands')){
     const b=bands[Math.floor(a.y*page.h/86)]
     if(b)rows.push({...a,...b,box:Orient.rect(r,b.x,b.y-b.h/2,b.w,b.h)})
    }
    pass++
   }
   // An independent colour channel can recover type lost against patterned spines.
   const initial=Layout.identify(rows,index)
   if(initial.kind==='spines'&&initial.entries.some(v=>v.uncertain||!v.author)){
    const s=2050/long0
    canvas.width=Math.round(img.naturalWidth*s);canvas.height=Math.round(img.naturalHeight*s)
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    const rgb=ctx.getImageData(0,0,canvas.width,canvas.height)
    const red={w:canvas.width,h:canvas.height,data:new Uint8ClampedArray(canvas.width*canvas.height)}
    for(let j=0;j<red.data.length;j++)red.data[j]=rgb.data[j*4]*1.3-35
    rows.push(...Orient.decode(await read(red,'11'),red,0,'channel'))
    return Layout.identify(rows,index)
   }
   return initial
  }finally{canvas.width=canvas.height=1;img.src='';engine.terminate();if(worker===engine)worker=null}
 }
 async function google(entries,signal){
  let status='Live · UK full view'
  const key=$('key').value.trim(),books=[]
  let count=0
  outer: for(const entry of entries){
   if(!entry.title)continue
   for(const q of searchTerms(entry)){
    if(++count>15){status='Partial search';break outer}
    const params=new URLSearchParams({q,country:'GB',filter:'full',printType:'books',maxResults:20})
    if(key)params.set('key',key)
    try{
     const r=await fetch('https://www.googleapis.com/books/v1/volumes?'+params,{signal,credentials:'omit',referrerPolicy:'no-referrer'})
     if(!r.ok){status=r.status===429?'Daily quota reached. Try a personal Books API key.':[400,403].includes(r.status)?'Check your Books API key.':'Unavailable';break outer}
     const data=await r.json()
     if(data.kind!=='books#volumes')throw Error()
     for(const item of data.items||[]){
      const b=googleItem(item,spot.queries([entry]))
      if(!b||!spot.same(entry,b))continue
      if(q.startsWith('isbn:')&&!item.volumeInfo.industryIdentifiers?.some(v=>v.identifier===entry.isbn))continue
      if(q.startsWith('isbn:'))b[4]+=' · ISBN match'
      books.push(b)
      continue outer
     }
    }catch{status='Unavailable';break outer}
   }
  }
  return {books,status:{'Google Books Full View':status}}
 }
 const add=(node,tag,text,cls='')=>{const el=document.createElement(tag);el.textContent=text;el.className=cls;node.append(el);return el}
 const action=(node,text,fn,cls='link')=>{const el=add(node,'button',text,cls);el.type='button';el.onclick=fn;return el}
 const link=(node,text,b,cls)=>{const el=add(node,'a',text,cls);el.href=b[3];el.target='_blank';el.rel='noopener noreferrer';el.setAttribute('aria-label',(text.startsWith('Read story')?'Read story ':'Read ')+b[1]);return el}
 const match=e=>Shelf.bestCopy(e,results)
 const numbers=e=>[...new Set((e.origins||[]).map(o=>o.id+1))]
 function expand(open){
  $('spotted').setAttribute('aria-expanded',String(open));$('edit').hidden=!open;$('toggle').textContent=open?'−':'+'
  if(!open)for(const card of $('cards').children){
   if(card.manual&&card.entry()===card.book){card.manual=false;card.hidden=!!match(card.book)}
  }
  updateSearchButton()
 }
 $('spotted').onclick=()=>expand($('edit').hidden)
 function updateSearchButton(){
  $('recheck').hidden=![...$('cards').children].some(c=>!c.hidden)
 }
 function record(book={title:'',author:''},state='Enter a title'){
  const card=add($('cards'),'div','','record'),head=add(card,'div','','rowhead')
  const msg=add(head,'strong',state)
  action(head,'Remove',()=>{card.remove();if(![...$('cards').children].some(c=>!c.hidden))record();updateSearchButton()},'discard')
  const input=(name,cls,value,placeholder)=>{
   const label=add(card,'label',name),field=add(label,'input','')
   field.className=cls;field.maxLength=180;field.value=value||'';field.placeholder=placeholder
   field.autocomplete='off';field.oninput=()=>{msg.textContent='Edited · search again';updateSearchButton()}
   return field
  }
  const t=input('Title','title',book.title,'Book title'),a=input('Author','author',book.author,'Unknown · optional')
  if(book.ambiguous)add(card,'small','Several authors share this title. Add the author to choose the right book.')
  if(unclear(book)&&(book.title||book.author))add(card,'small','Needs checking','flag')
  if(book.suggested&&!book.author)add(card,'small','Possible author · '+book.suggested)
  for(const o of book.origins||[]){
   const line=add(card,'small','','origin')
   action(line,'Photo '+(o.id+1),()=>inspect(o.id,o))
   if(o.raw)line.append(' · '+o.raw.slice(0,170))
  }
  if(!book.origins?.length&&book.raw&&unclear(book))add(card,'small',book.raw)
  card.book=book
  card.entry=()=>t.value===book.title&&a.value===book.author?book:{title:t.value.trim(),author:a.value.trim(),raw:book.raw,origins:book.origins,edited:true}
  return t
 }
 function unclear(e){return !e.title||e.uncertain||e.inferred||e.adjusted||!e.author}
 const changes=()=>[...$('cards').children].map(c=>c.entry()).filter(b=>b.title||b.author)
 $('more').onclick=()=>{record().focus();updateSearchButton()}
 async function thumbnail(row,b){
  const tile=add(row,'span',b[1],'tile');tile.setAttribute('aria-hidden','true')
  const src=Shelf.edition(b)||(await jackets)[b[3]]
  if(!src)return
  const img=new Image();img.alt='';img.referrerPolicy='no-referrer';img.decoding='async'
  let hasFront=false
  img.onload=()=>{if(!hasFront&&img.naturalWidth>1&&img.naturalHeight>1)tile.replaceChildren(img)}
  img.src=src
 }
 let saved=[],beforeBooks='home',beforeScroll=0
 function loadSaved(){
  try{saved=SavedBooks.read(localStorage);return true}
  catch{return false}
 }
 function bookmarkState(){
  for(const button of document.querySelectorAll('.bookmark')){
   const on=saved.some(v=>v.url===button.dataset.url)
   button.setAttribute('aria-pressed',String(on))
   button.setAttribute('aria-label',(on?'Saved ':'Save ')+button.dataset.title)
   button.querySelector('span').textContent=on?'Saved':''
  }
 }
 function bookmark(node,b,label,story,tile){
  const button=action(node,'',()=>{
   try{
    let cover=tile.querySelector('img')?.src||Shelf.edition(b)
    if(cover?.startsWith(location.origin+'/')){
     // An Open Library thumbnail can expire with the local session.
     const image=tile.querySelector('img'),canvas=document.createElement('canvas')
     canvas.width=108;canvas.height=Math.round(108*image.naturalHeight/image.naturalWidth)
     canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
     cover=canvas.toDataURL('image/jpeg',.82)
    }
    saved=SavedBooks.save(localStorage,b,label,story,cover)
    $('saveError').hidden=true;bookmarkState()
    $('confirmation').textContent=b[1]+' saved to My Books'
   }catch{
    $('saveError').hidden=false
    $('saveError').textContent='Couldn’t save on this device. Check browser storage and try again.'
   }
  },'bookmark')
  button.dataset.url=b[3];button.dataset.title=b[1]+' by '+b[2]
  button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 21V4a1.5 1.5 0 0 1 1.5-1.5h10A1.5 1.5 0 0 1 18.5 4v17L12 16.8Z"/></svg><span></span>'
 }
 function editionLabel(e,b,kind){
  const number=b[3].match(/gutenberg[.]org\/ebooks\/(\d+)[.]html/)?.[1]||b[3].match(/gutenberg[.]org\/cache\/epub\/(\d+)\//)?.[1]
  const info=b[4]||translation[number]||(number?'Edition #'+number:'Online edition')
  const different=e.isbn||kind==='main'||kind==='alternate'||spot.norm(e.title)!==spot.norm(spot.baseTitle(e.title))
  if(kind==='story'||/ISBN match|translation/i.test(info)||!different)return info
  if(kind==='alternate'&&!e.isbn)return 'Alternate title · '+info
  if(kind==='main'&&!e.isbn&&/[:;]|\s[–—-]\s/.test(e.title))return 'Main title match · '+info
  return 'Alternative edition '+info.replace(/^Edition /,'')
 }
 function readLabel(story){return story?'Read story →':'Read →'}
 function savedView(){
  const ok=loadSaved()
  $('savedList').replaceChildren();$('savedEmpty').hidden=ok&&saved.length>0
  $('savedEmpty').textContent=ok?'Tap the bookmark beside Read to save a link here.':'Couldn’t open saved links. Check browser storage.'
  for(const v of saved){
   const row=add($('savedList'),'article','')
   const tile=add(row,'span',v.title,'tile');tile.setAttribute('aria-hidden','true')
   const image=new Image();image.alt='';image.referrerPolicy='no-referrer'
   image.onload=()=>{if(image.naturalWidth>1)tile.replaceChildren(image)}
   if(v.cover)image.src=v.cover
   else jackets.then(c=>{if(c[v.url])image.src=c[v.url]})
   const info=add(row,'div','')
   add(info,'h3',v.title);add(info,'p',v.author);add(info,'small',v.source)
   if(v.story)add(info,'small','Title story only','access')
   if(v.access!=='direct')add(info,'small',v.access==='account'?'Free account required':'Free in app','access')
   add(info,'small',v.label,'edition')
   const controls=add(row,'div','','savedActions')
   link(controls,readLabel(v.story),[v.source,v.title,v.author,v.url],'read')
   const remove=action(controls,'Remove',()=>{
    try{SavedBooks.remove(localStorage,v.url);savedView()}
    catch{$('savedEmpty').hidden=false;$('savedEmpty').textContent='Unable to remove this link. Check browser storage.'}
   },'discard link')
   remove.setAttribute('aria-label','Remove '+v.title+' by '+v.author)
  }
 }
 $('myBooks').onclick=()=>{
  beforeBooks=$('results').hidden?'home':'results';beforeScroll=scrollY
  savedView();show('libraryPage')
 }
 $('booksBack').onclick=()=>{show(beforeBooks);if(beforeBooks==='results')gallery();scrollTo(0,beforeScroll)}
 window.addEventListener('storage',()=>{if(!$('libraryPage').hidden)savedView();else{loadSaved();bookmarkState()}})
 loadSaved()
 function editMatch(entry){
  const card=[...$('cards').children].find(c=>c.book===entry)
  if(!card)return
  expand(true)
  card.hidden=false;card.manual=true
  $('recheck').hidden=false
  $('hint').textContent='Correct the title or author, then search again.'
  card.querySelector('.title').focus()
  card.scrollIntoView({block:'center'})
 }
 function render(open=false,refresh=false){
  const pending=Object.entries(status).filter(([,v])=>v==='Checking…').map(([k])=>k)
  const oldY=scrollY
  const list=$('matches'),report=$('report')
  const view=Shelf.summary(entries,results,$('instant').checked)
  list.replaceChildren();report.replaceChildren()
  if(!refresh)$('cards').replaceChildren()
  for(const e of entries){
    const b=match(e)
    const state=!e.title?'Title unclear':b?(spot.relation(e,b)==='story'?'Title story only':'Full book found'):pending.length?'Still searching…':status['Edition catalogue']?'Catalogue unavailable':'No verified copy'
    if(!refresh)record(e,state)
    const card=[...$('cards').children].find(c=>c.book===e)
    if(card&&card.entry()===e){
     card.querySelector('strong').textContent=state
     if(card.matches(':focus-within')&&b)card.manual=true
     card.hidden=!!b&&!card.manual
     const alt=results.find(v=>e.author&&v[0]==='Open Library'&&v!==b&&spot.same(e,v))
     if(alt&&spot.relation(e,alt)!=='story'&&!card.querySelector('.alternative')){
      const other=add(card,'small','','alternative')
      link(other,'Read →',alt,'link')
      other.append(' · Open Library · '+alt[4])
     }
    }
  }
  for(const {entry:e,row:b,access,kind} of view.visible){
    const story=kind==='story'
    const [source,title,author,url,edition]=b
    const original=entries.find(v=>Shelf.equal(v,e))||e
    const row=add(list,'article','',story?'story':'');thumbnail(row,b)
    const info=add(row,'div','')
    const titleButton=action(add(info,'h3',''),title,()=>editMatch(original),'')
    titleButton.title='Check this book'
    add(info,'p',author);add(info,'small',source)
    if(access!=='direct')add(info,'small',access==='account'?'Free account required':'Free in app','access')
    if(story)add(info,'small','Title story only','storyLabel')
    const label=editionLabel(e,b,kind),ns=numbers(e)
    add(info,'small',label+(photos.length>1&&ns.length?' · Photo'+(ns.length>1?'s ':' ')+ns.join(', '):''),'edition')
    if(unclear(e))action(info,'Needs checking',()=>editMatch(original),'flag')
    const controls=add(row,'div','','controlsRow')
    bookmark(controls,b,label,story,row.querySelector('.tile'))
    const read=link(controls,readLabel(story),b,'read')
    if(access!=='direct')read.setAttribute('aria-label',read.getAttribute('aria-label')+(access==='account'?' · Free account required':' · Free in app'))
  }
  bookmarkState()
  if(!entries.length&&!refresh)record()
  const books=view.available.map(v=>v.row)
  const [heading,explanation]=spot.outcome(entries,books,status)
  $('total').textContent=view.total
  const onlyStories=!view.bookCount&&!!view.storyCount
  $('count').textContent=(onlyStories?view.storyCount:view.bookCount)+' free'
  add($('count'),'span',onlyStories?(view.storyCount===1?' story':' stories'):(view.bookCount===1?' book':' books'),photos.length?'break':'')
  $('storyCount').hidden=!view.storyCount
  $('storyCount').textContent=onlyStories?(pending.length?'Checking for the full collection…':view.storyCount===1?'The full collection wasn’t found.':'The full collections weren’t found.'):view.storyCount===1?'Plus 1 title story.':'Plus '+view.storyCount+' title stories.'
  $('filterRow').hidden=!view.count
  $('filterInfo').hidden=!view.hidden
  $('filterInfo').textContent=view.hidden?view.visible.length+' shown · '+view.hidden+' hidden by the filter.':''
  const errors=photos.flatMap((p,i)=>p.error?['Photo '+(i+1)+' · '+p.error]:!p.scan?.entries.length&&!entries.some(e=>numbers(e).includes(i+1))?['Photo '+(i+1)+' · no clear lettering.']:[])
  let note=''
  if(pending.length&&!onlyStories)note='Still checking '+pending.join(', ')+ '…'
  else if(!view.total)note='Couldn’t identify a title. Enter it below or try a closer photo.'
  else if(!view.count)note=heading==='No free copies found.'?
    heading+(explanation.includes('Limited access')?' Some sources were unavailable.':''):heading+' '+explanation
  $('note').textContent=[...errors,note].filter(Boolean).join(' ')
  $('note').hidden=!$('note').textContent
  $('hint').textContent=!view.total?'Add a title and author below.':view.missing.length?
    (view.count&&!pending.length?'No free link for '+view.missing.length+(view.missing.length===1?' book. ':' books. '):'')+'Correct the title or author and search again.':
    view.storyCount?'The title story is available separately.':'All recognised books have a free link.'
  const raw=photos.map((p,i)=>p.scan?.raw?.length?'Photo '+(i+1)+'\n'+p.scan.raw.join('\n'):'').filter(Boolean)
  $('raw').hidden=!raw.length;if(!refresh)$('raw').open=false;$('rawText').textContent=raw.join('\n\n')
  $('report').parentElement.hidden=!Object.keys(status).length
  if(!refresh)$('report').parentElement.open=false
  if(books.length)add(report,'p','Free editions may differ from your copy.')
  for(let [src,s] of Object.entries(status))add(report,'p',src+' · '+s)
  updateSearchButton()
  if(refresh){
   if(!$('results').hidden){gallery();scrollTo(0,oldY)}
   return
  }
  expand((open&&view.missing.length>0)||!books.length)
  show('results');gallery();$('count').focus({preventScroll:true})
 }
 $('instant').onchange=()=>render(false,true)
 function cancel(){
  stop();progressPrefix=''
  show(busyBack||'home')
 }
 $('cancel').onclick=cancel
 async function remote(batch,source,lookup){
  const request=new AbortController()
  openRequests.add(request)
  const timeout=setTimeout(()=>request.abort(),source==='Open Library'?14500:8000)
  try{return await lookup(batch,request.signal)}
  catch{return {books:[],status:{[source]:'Unavailable'}}}
  finally{clearTimeout(timeout);openRequests.delete(request)}
 }
 async function search(data,open=false){
  stop()
  const id=lookupRun,index=await getHints()
  if(id!==lookupRun)return
  data=Shelf.merge(data.map(e=>Shelf.disambiguate({...e,title:spot.compact(e.title),author:spot.compact(e.author)},index)))
  const total=spot.plan(data)
  const all=[],report={},supplement=[]
  let baseReady=false,shown=false
  show('busy');progressPrefix=''
  const draw=()=>{
   if(id!==lookupRun||!baseReady)return
   const combined=[...all,...supplement]
   if(!shown&&!combined.length&&Object.values(report).includes('Checking…')){
    stage('Checking full access…',94);return
   }
   entries=data;results=combined;status={...report}
   render(open,shown);shown=true
  }
  async function extra(name,queries,lookup){
   if(!queries.length)return
   report[name]='Checking…'
   let label=''
   for(let i=0;i<queries.length;i+=12){
    const out=await remote(queries.slice(i,i+12),name,lookup)
    if(id!==lookupRun)return
    supplement.push(...out.books)
    label=out.status[name]
    if(/quota|unavailable|partial|check your/i.test(label))break
   }
   report[name]=label
   draw()
  }
  stage(data.length+' recognised · checking full copies…',82)
  const local=await Catalogue.search(total)
  if(id!==lookupRun)return
  all.push(...local.books)
  Object.assign(report,local.status)
  // A full direct edition needs no additional network queries. Still try
  // other catalogues for collections, ISBNs, missing and gated matches.
  const remaining=spot.plan(data.filter(entry=>{
   const b=Shelf.bestCopy(entry,all)
   return !b||entry.isbn||spot.relation(entry,b)==='story'||Shelf.method(b)!=='direct'
  }))
  const tasks=[extra('Open Library',remaining.filter(e=>e.author),Catalogue.openLibrary),
    extra('Google Books Full View',remaining,google)]
  baseReady=true;draw()
  await Promise.all(tasks)
 }
 $('retry').onsubmit=e=>{
  e.preventDefault()
  const next=Shelf.merge(changes())
  if(!next.some(b=>b.title))return $('cards').querySelector('.title')?.focus()
  busyBack='results';search(next)
 }
 $('titles').onsubmit=async e=>{
  e.preventDefault()
  const id=run,list=Shelf.pasted($('typed').value,await getHints())
  if(id!==run||!$('typing').open)return
  if(!list.length){$('typed').setCustomValidity('Add a book title.');$('typed').reportValidity();return}
  $('typing').close();busyBack='home';search(list)
 }
 $('typed').oninput=()=>$('typed').setCustomValidity('')
 function tray(){
  if(!photos.length)return show('home')
  show('tray')
  $('frames').replaceChildren()
  photos.forEach((p,i)=>{
   const frame=add($('frames'),'figure','')
   const img=add(frame,'img','');img.src=p.url;img.alt='Photo '+(i+1)
   const cap=add(frame,'figcaption','Photo '+(i+1))
   action(cap,'Remove',()=>{URL.revokeObjectURL(p.url);photos.splice(i,1);tray()},'discard')
  })
  $('frames').scrollLeft=$('frames').scrollWidth
 }
 for(const [button,input] of [['take','cameraInput'],['pick','libraryInput'],['another','moreInput']]){
  $(button).onclick=()=>$(input).click()
  $(input).onchange=()=>{
   const files=Array.from($(input).files)
   if(!files.length)return
   if(!$('results').hidden)reset()
   for(const file of files)photos.push({file,url:URL.createObjectURL(file)})
   $(input).value='';tray()
  }
 }
 $('done').onclick=async()=>{
  stop();busyBack='tray';show('busy')
  const id=run
  for(const [i,p] of photos.entries()){
   if(p.scan)continue
   progressPrefix='Photo '+(i+1)+' of '+photos.length+' · '
   stage('Preparing…',2)
   let timer
   try{
    p.error=''
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),120000)})
    const scanResult=await Promise.race([scan(p,id),timeout])
    if(run!==id)return
    p.scan=scanResult;p.axes=p.scan.entries.map(v=>v.r||0)
   }catch(e){
    if(run!==id)return
    worker?.terminate();worker=null
    p.error=e.message==='timeout'?'Scan timed out.':'Couldn’t scan this image. Try a JPEG.'
   }finally{clearTimeout(timer)}
  }
  search(Shelf.merge(photos.flatMap((p,i)=>p.scan?Shelf.attach(p.scan,i):[])))
 }
 function reset(){
  stop();focus=null;progressPrefix=''
  for(const p of photos)URL.revokeObjectURL(p.url)
  photos=[];entries=[];results=[];photoIndex=0;status={}
  for(const n of ['frames','matches','cards','mini','large','rawText','nav'])$(n).replaceChildren()
  $('typed').value='';$('zoom').width=1;$('saveError').hidden=true;show('home')
 }
 $('reset').onclick=()=>$('cameraInput').click()
 for(const id of ['brand','clear'])$(id).onclick=reset
 function picture(node,i,large){
  node.replaceChildren()
  const p=photos[i]
  const img=add(node,'img','');img.src=p.url;img.alt='Photo '+(i+1)
  img.onload=()=>node.style.setProperty('--width',Math.min(large?1000:152,(large?innerHeight*.48:148)*img.naturalWidth/img.naturalHeight)+'px')
  if(!large)img.onload=()=>node.style.setProperty('--width','min(57%, '+Math.max(85,155*img.naturalWidth/img.naturalHeight)+'px)')
  img.onclick=ev=>{
   const b=img.getBoundingClientRect()
   const x=(ev.clientX-b.left)/b.width,y=(ev.clientY-b.top)/b.height
   if(!large)inspect(i)
   aim(x,y)
  }
  entries.forEach((e,j)=>{
   const b=match(e)
   for(const o of e.origins||[]){
    if(o.id!==i||!o.box)continue
    const [x,y,w,h]=o.box
    if(!b||$('instant').checked&&Shelf.method(b)!=='direct')continue
    const mark=link(node,'',b,'mark')
    mark.title=spot.relation(e,b)==='story'?'Title story only · '+b[1]:e.title;mark.setAttribute('aria-label','Open '+mark.title+' in photo '+(i+1))
    Object.assign(mark.style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'})
    add(mark,'span','✓')
   }
  })
 }
 function gallery(){
  $('mini').hidden=$('nav').hidden=!photos.length
  if(!photos.length)return
  picture($('mini'),photoIndex,false)
  const nav=$('nav');nav.replaceChildren()
  if(photos.length>1){
   const step=d=>{photoIndex=(photoIndex+d+photos.length)%photos.length;gallery()}
   action(nav,'‹',()=>step(-1),'step').ariaLabel='Previous photo'
   add(nav,'span',(photoIndex+1)+' / '+photos.length)
   action(nav,'›',()=>step(1),'step').ariaLabel='Next photo'
  }
  action(nav,'Re-read a spine',()=>inspect(photoIndex))
 }
 function inspect(i,origin){
  photoIndex=i;focus=null
  show('inspect');$('detail').hidden=true;$('large').classList.remove('selecting')
  $('frameName').textContent='Photo '+(i+1)+' of '+photos.length
  picture($('large'),i,true)
  $('mode').checked=true;mode()
  if(origin?.box){
   const [x,y,w,h]=origin.box
   aim(x+w/2,y+h/2)
  }
 }
 function mode(){
  $('large').classList.toggle('selecting',$('mode').checked)
  $('tapHint').textContent=$('mode').checked?'Tap the lettering. Adjust the strip if it includes another book.':'Tap a tick to open the full book, or tap an unmarked spine to re-read it.'
 }
 $('mode').onchange=()=>{
  if(!$('mode').checked){stopReading();focus=null;$('detail').hidden=true;$('large').querySelector('.strip')?.remove()}
  mode()
 }
 function leave(){
  stopReading();focus=null;show('results');gallery()
 }
 $('back').onclick=leave
 function aim(x,y,prefer){
  stopReading();$('mode').checked=true;mode()
  const p=photos[photoIndex],hit=Shelf.selected(entries,photoIndex,x,y)
  const band=Shelf.bandAt(p,x,y,prefer,hit)
  if(hit?.o.kind==='cover'&&prefer===undefined)Object.assign(band,{x:.5,y:.5,vertical:false,t:1})
  focus={...band,px:x,py:y,hit}
  $('detail').hidden=false
  $('direction').value=band.vertical?'v':'h'
  $('thickness').value=band.t*100;$('length').value=100
  $('replace').hidden=!hit
  $('existing').checked=!!hit
  $('which').textContent=hit?'Update '+(entries[hit.i].title||entries[hit.i].author)+' in this photo':''
  $('large').querySelector('.strip')?.remove()
  focus.strip=add($('large'),'span','','strip')
  $('ftitle').value=$('fauthor').value=''
  adjust(true)
 }
 $('direction').onchange=()=>aim(focus.px,focus.py,$('direction').value==='v')
 $('thickness').oninput=$('length').oninput=()=>adjust(false)
 $('again').onclick=()=>adjust(true)
 function adjust(readNow){
  stopReading()
  const f=focus,id=run
  f.box=Shelf.crop(f.x,f.y,f.vertical,$('thickness').value/100,$('length').value/100)
  const [x,y,w,h]=f.box
  Object.assign(f.strip.style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'})
  const img=$('large').querySelector('img')
  const zoom=$('zoom'),ctx=zoom.getContext('2d',{willReadFrequently:true})
  $('focusText').textContent=readNow?'Reading the selected area…':'Tap Re-read to check the new selection.'
  f.raw='';$('apply').disabled=readNow;$('ftitle').value=$('fauthor').value='';$('ftitle').readOnly=$('fauthor').readOnly=readNow
  async function draw(){
   await img.decode()
   if(id!==run)return
   const W=img.naturalWidth,H=img.naturalHeight
   const scale=Math.min(2800/Math.max(w*W,h*H),Math.max(1,2020/(f.vertical?h*H:w*W)))
   const a=Math.max(1,Math.round(w*W*scale)),b=Math.max(1,Math.round(h*H*scale))
   zoom.width=f.vertical?b:a;zoom.height=f.vertical?a:b
   ctx.save()
   if(f.vertical){ctx.translate(0,a);ctx.rotate(-Math.PI/2)}
   ctx.imageSmoothingQuality='high'
   ctx.drawImage(img,x*W,y*H,w*W,h*H,0,0,a,b)
   ctx.restore()
   if(!readNow)return
   const pixels=Orient.mono(ctx.getImageData(0,0,zoom.width,zoom.height).data,zoom.width,zoom.height)
   const index=await getHints()
   if(id!==run)return
   const base=new URL('ocr/',location.href).href
   const engine=await Tesseract.createWorker('eng',1,{workerBlobURL:false,workerPath:base+'worker.min.js',corePath:base+'tesseract-core-lstm.js',langPath:base,gzip:false,cacheMethod:'none',errorHandler:()=>{}})
   if(id!==run){engine.terminate();return}
   worker=engine
   const canvas=document.createElement('canvas'),c=canvas.getContext('2d'),picks=[]
   try{
    for(const angle of [0,2]){
     const image=Orient.turn(pixels,angle)
     // Try the interior without the top and bottom edges of adjacent books.
     for(const pass of (image.w>3*image.h?[0,2,3,1]:[0,1])){
      if(id!==run)return
      const margin=pass>=2?Math.round(image.h*(pass===2?.10:.075)):0
      const {data,w,h}=margin?{data:image.data.subarray(margin*image.w,(image.h-margin)*image.w),w:image.w,h:image.h-2*margin}:pass?Orient.clean(image,1.65):image
      canvas.width=w;canvas.height=h
      const rgba=c.createImageData(w,h)
      let light=0
      for(let j=0;j<data.length;j+=17)light+=data[j]
      const invert=light*17/data.length<117
      for(let j=0;j<data.length;j++){
       rgba.data[4*j]=rgba.data[4*j+1]=rgba.data[4*j+2]=invert?255-data[j]:data[j]
       rgba.data[4*j+3]=255
      }
      c.putImageData(rgba,0,0)
      await engine.setParameters({tessedit_pageseg_mode:pass===2?'6':pass?(w>3*h?'7':'6'):'11',user_defined_dpi:'220'})
      const result=(await engine.recognize(canvas,{},{blocks:true})).data
      const lines=Orient.decode(result,{w,h},0,'sparse').filter(a=>a.conf>22&&/[a-z0-9]/i.test(a.text))
      const ordered=w>3*h?lines.slice().sort((a,b)=>a.x-b.x):lines
      for(const text of new Set([ordered.map(a=>a.text).join(' '),result.text.trim(),...lines.map(a=>a.text)])){
       const raw=text.replace(/\s+/g,' ').trim()
       if(!raw||!/[a-z]{2}/i.test(raw))continue
       const b=Shelf.closer(raw,index)
       if(!b&&(result.confidence<36||raw.replace(/[^a-z]/ig,'').length<raw.length*.65))continue
       const score=(b?.known?130:0)+(b?.author?60:0)+(b&&!b.inferred&&!b.adjusted?25:0)+(b?.styled?45:0)+Math.min(b?.title?.length||raw.length,40)+result.confidence/3
       picks.push({raw,score,b,angle})
      }
      if(picks.some(p=>p.b?.known&&p.b.author&&!p.b.inferred&&!p.b.adjusted))break
     }
     if(picks.some(p=>p.b?.known&&p.b.author&&!p.b.inferred&&!p.b.adjusted))break
    }
    if(id!==run)return
    const found=picks.sort((a,b)=>b.score-a.score)[0]
    f.raw=found?.raw||''
    f.r=(f.vertical?1:0)+(found?.angle||0)
    const book=found?.b
    $('focusText').textContent=f.raw?(book?.adjusted||book?.inferred||book?.uncertain||!book?.author?'Please check · ':'Read · ')+f.raw.slice(0,180):'No clear text. Adjust the strip or enter the book below.'
    $('ftitle').value=book?.title||f.raw.slice(0,135)
    $('fauthor').value=book?.author||''
    if(found?.angle){ctx.save();ctx.translate(zoom.width,zoom.height);ctx.rotate(Math.PI);ctx.drawImage(zoom,0,0);ctx.restore()}
   }finally{engine.terminate();if(worker===engine)worker=null;canvas.width=canvas.height=1}
  }
  draw().catch(()=>{if(run===id)$('focusText').textContent='Couldn’t read this area. Adjust the strip or type the title.'}).finally(()=>{if(run===id)$('ftitle').readOnly=$('fauthor').readOnly=$('apply').disabled=false})
 }
 $('focusForm').onsubmit=ev=>{
  ev.preventDefault()
  const title=$('ftitle').value.trim(),author=$('fauthor').value.trim()
  if(!title)return $('ftitle').focus()
  const {box,r,raw,hit}=focus
  const book={title,author,raw,box,r:r??(focus.vertical?1:0),edited:true}
  book.origins=[Shelf.source(book,photoIndex,'spines')]
  const retained=[]
  for(const card of $('cards').children){
   const b=card.entry()
   if(!b.title&&!b.author)continue
   if(hit&&$('existing').checked&&card.book===entries[hit.i]){
    const origins=b.origins.filter(o=>o!==hit.o)
    if(origins.length)retained.push({...b,origins})
   }else retained.push(b)
  }
  busyBack='inspect';search(Shelf.merge([...retained,book]),true)
 }
 for(const [button,dialog] of [['about','info'],['manual','typing']])$(button).onclick=()=>$(dialog).showModal()
 for(const el of document.querySelectorAll('.close'))el.onclick=()=>el.closest('dialog').close()
}
if(typeof document!=='undefined'){
 const os=matchMedia('(prefers-color-scheme: dark)')
 let choice
 try{choice=localStorage.getItem('bookmoth-theme')}catch{}
 function paint(){
  const active=choice||(os.matches?'night':'day')
  document.documentElement.dataset.theme=active
  for(const id of ['day','night'])document.getElementById(id).setAttribute('aria-pressed',String(active===id))
 }
 for(const id of ['day','night'])document.getElementById(id).onclick=()=>{
  choice=id;paint();try{localStorage.setItem('bookmoth-theme',id)}catch{}
 }
 os.addEventListener('change',paint);paint()
}
