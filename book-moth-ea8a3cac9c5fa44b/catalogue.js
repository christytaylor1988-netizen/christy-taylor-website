'use strict'
// Public preview. Only title/author and ISBN queries leave the browser.
const Catalogue=(()=>{
 const pg='Project Gutenberg'
 let data
 async function json(url,signal){
  const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'})
  if(!response.ok)throw Error('Catalogue unavailable')
  return response.json()
 }
 async function load(){
  const [featured,readers]=await Promise.all([json('checked.json'),json('readers.json')])
  const index=new Map()
  function add(row){
   const k=Spot.work(row[1])
   if(!index.has(k))index.set(k,[])
   index.get(k).push(row)
  }
  for(const row of featured)add(row)
  // Each entry has a non-abridged English text record and a published HTML
  // reader format in Gutenberg's RDF feed. No book files are redistributed.
  const checked=new Set(featured.filter(b=>b[0]===pg).map(b=>Number(b[3].split('/').at(-2))))
  for(const [id,title,author] of readers){
   if(!checked.has(id))add([pg,title,author,'https://www.gutenberg.org/ebooks/'+id+'.html.images',''])
  }
  const status={[pg]:readers.length.toLocaleString('en-GB')+' English catalogue records · HTML readers'}
  for(const s of ['OAPEN','Getty Publications','MetPublications','Free-eBooks.net','FreeBooks']){
   const count=featured.filter(b=>b[0]===s).length
   status[s]=count===0?'Unavailable':count===1?'1 selected edition':count+' selected editions'
  }
  return {index,status}
 }
 async function search(batch){
  try{
   const {index,status}=await (data??=load())
   const books=new Map()
   for(const entry of batch){
    const candidates=(index.get(Spot.work(entry.title))||[]).filter(v=>Spot.same(entry,v)&&
      (entry.author||Shelf.method(v)==='direct'&&Spot.key(entry.title)===Spot.key(v[1])))
    if(!entry.author&&new Set(candidates.map(v=>Spot.surname(v[2]))).size>1)continue
    for(const b of candidates)books.set(b[3],b)
   }
   return {books:[...books.values()],status}
  }catch{
   data=null
   return {books:[],status:{'Edition catalogue':'Unavailable'}}
  }
 }
 const array=v=>v==null?[]:Array.isArray(v)?v:[v]
 const unsuitable=/\b(preview|sample|excerpts?|extracts?|abridged|selections?|summary|workbook|study guide|vol(?:ume)?\.? [0-9ivx]+|part [0-9ivx]+|chapters? [0-9]+)\b/i
 function restricted(obj){
  return Object.entries(obj).some(([k,v])=>/^(access-restricted-item|private|is-dark|is-restricted|restricted|block-countries|country-blocks|geoblocked|unavailable)$/i.test(k.replaceAll('_','-'))&&v&&!/^(false|0|no)$/i.test(String(v)))||
    array(obj.collection).some(c=>['inlibrary','printdisabled','lendinglibrary','loggedin'].includes(c))
 }
 async function part(url,start,end,signal){
  const r=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',headers:{Range:'bytes='+start+'-'+end}})
  const u=new URL(r.url)
  if(r.status!==206||u.protocol!=='https:'||!/(^|\.)archive\.org$/.test(u.hostname)||
     !u.pathname.endsWith('/'+url.split('/download/')[1])||!r.headers.get('content-type')?.startsWith('application/pdf')){
   await r.body?.cancel()
   return false
  }
  const buf=await r.arrayBuffer()
  if(buf.byteLength!==end-start+1)return false
  const text=new TextDecoder().decode(buf)
  return start===0?text.startsWith('%PDF-'):/startxref\s+\d+\s+%%EOF\s*$/.test(text)
 }
 async function verify(ed,item,author,signal){
  const edition=ed.key.slice(7),title=ed.title
  const info=await json('https://archive.org/metadata/'+item,signal),m=info.metadata
  if(!m||restricted(info)||restricted(m)||m.identifier!==item||m.mediatype!=='texts'||
    !array(m.openlibrary_edition).includes(edition)||Spot.work(m.title||'')!==Spot.work(title)||unsuitable.test(m.title)||!(Number(m.imagecount)>=8))return
  const file=info.files?.find(f=>f.name===item+'.pdf'&&['Text PDF','Image Container PDF','PDF'].includes(f.format))
  if(!file||file.pdf_degraded||file.viruscheck==='failed'||restricted(file))return
  const size=Number(file.size),url='https://archive.org/download/'+item+'/'+item+'.pdf'
  if(!Number.isSafeInteger(size)||size<8193||!await part(url,0,1023,signal)||!await part(url,size-2048,size-1,signal))return
  const year=array(ed.publish_year).find(v=>/^[12]\d{3}$/.test(v))
  return ['Open Library',title,author,url,(year?year+' edition':edition)+' · Full access · PDF',{edition,item,cover:ed.cover_i}]
 }
 async function openLibrary(batch,signal){
  const fields='key,editions,editions.key,editions.title,editions.subtitle,editions.author_name,editions.ebook_access,editions.ia,editions.language,editions.cover_i,editions.publish_year'
  const clauses=batch.map(e=>'(title:"'+Spot.key(e.title)+'" AND author:"'+Spot.surname(e.author)+'")')
  const q='('+clauses.join(' OR ')+') AND ebook_access:public AND language:eng AND ia:*'
  const {docs,numFound}=await json('https://openlibrary.org/search.json?'+new URLSearchParams({q,fields,limit:Math.min(60,Math.max(10,batch.length*6))}),signal)
  const books=[],seen=new Set()
  let partial=numFound>docs.length
  for(const entry of batch){
   let attempts=0
   next:for(const work of docs)for(const ed of work.editions?.docs||[]){
    if(!/^\/books\/OL\d+M$/.test(ed.key)||ed.ebook_access!=='public'||!array(ed.language).includes('eng')||
       !ed.title||unsuitable.test(ed.title+' '+(ed.subtitle||''))||Spot.key(ed.title)!==Spot.key(entry.title))continue
    const author=array(ed.author_name).find(a=>Spot.sameAuthor(entry.author,a))
    if(!author)continue
    for(const id of array(ed.ia)){
     if(!/^[\w][\w.-]{1,150}$/.test(id)||seen.has(id))continue
     if(signal.aborted||attempts++>=2){partial=true;break next}
     seen.add(id)
     try{
      const b=await verify(ed,id,author,signal)
      if(b&&Spot.same(entry,b)){books.push(b);break next}
     }catch{}
     partial=true
    }
   }
  }
  return {books,status:{'Open Library':books.length+' verified'+(partial?' · Partial search':'')}}
 }
 return {search,openLibrary}
})()
