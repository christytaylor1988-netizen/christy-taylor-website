'use strict'
const Shelf=(()=>{
 const S=typeof module==='undefined'?Spot:require('./spotted.js')
 const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
 function bounds(box){
  const [x,y,w,h]=box||[0,0,1,1]
  return [clamp(x),clamp(y),clamp(w,.001,1-clamp(x)),clamp(h,.001,1-clamp(y))]
 }
 function source(entry,id,kind){
  const box=entry.box||(kind==='cover'?[.06,.04,.88,.92]:null)
  return {id,box:box?bounds(box):null,r:entry.r||0,raw:entry.raw||'',kind}
 }
 function attach(scan,id){
  return scan.entries.map(e=>({...e,origins:[source(e,id,scan.kind)]}))
 }
 function quality(a){return (a.edited?32:0)+(a.author?8:0)+(a.known?3:0)+(a.inferred?0:2)+(a.uncertain?0:1)}
 function equal(a,b){
  const x=S.work(a.title),y=S.work(b.title)
  if(!x||!y)return false
  const names=a.author&&b.author
  if(names&&!(S.sameAuthor(a.author,b.author)||S.sameAuthor(b.author,a.author)))return false
  if(x===y)return true
  return names&&!a.edited&&!b.edited&&(a.uncertain||b.uncertain)&&Math.min(x.length,y.length)>=9&&S.close(x,y)
 }
 function merge(all){
  const unique=[]
  for(const e of all){
   const matches=unique.filter(a=>equal(a,e))
   if(matches.length!==1){unique.push({...e,origins:[...(e.origins||[])]});continue}
   const a=matches[0],origins=[...a.origins]
   for(const o of e.origins||[]){
    const i=origins.findIndex(v=>v.id===o.id&&(!v.box||!o.box||overlap(v.box,o.box)>.45))
    if(i<0)origins.push(o)
    else if(e.edited||!origins[i].box)origins[i]=o
   }
   Object.assign(a,quality(e)>quality(a)?e:a,{origins})
  }
  return unique
 }
 function overlap(a,b){
  const [x,y,w,h]=a,[u,v,p,q]=b
  return Math.max(0,Math.min(x+w,u+p)-Math.max(x,u))*Math.max(0,Math.min(y+h,v+q)-Math.max(y,v))/Math.max(1e-8,Math.min(w*h,p*q))
 }
 function selected(entries,id,x,y){
  const hits=[]
  entries.forEach((e,i)=>{for(const o of e.origins||[])if(o.id===id&&o.box){
   const [u,v,w,h]=o.box
   if(x>=u-.007&&x<=u+w+.007&&y>=v-.007&&y<=v+h+.007)hits.push({i,o,size:w*h})
  }})
  return hits.sort((a,b)=>a.size-b.size)[0]
 }
 function crop(x,y,vertical,thickness,length=1){
  const w=vertical?thickness:length,h=vertical?length:thickness
  return [clamp(x-w/2,0,1-w),clamp(y-h/2,0,1-h),w,h]
 }
 function bandAt(photo,x,y,prefer,hit){
  const dims=photo.dims||[1,1]
  const options=[false,true].map(vertical=>{
   const axis=vertical?x:y
   const cuts=photo.cuts?.[vertical?1:0]||[]
   const inside=[0,...cuts,1]
   const k=inside.findIndex(t=>t>axis)
   const a=inside[k-1]??0,b=inside[k]??1,d=b-a
   const relevant=(photo.axes||[]).filter(r=>vertical===!!(r%2)).length
   const score=(cuts.length>=2&&d<.36?4:0)+Math.min(4,relevant*1.2)+(vertical&&dims[0]>dims[1]?1:0)
   return {vertical,a,b,d,score}
  })
  let vertical=prefer??(hit&&hit.o.kind!=='cover'?!!(hit.o.r%2):options[1].score>=options[0].score)
  const band=options[vertical?1:0]
  const snap=band.d<.38&&band.d>.022
  const t=snap?band.d*.8:hit&&hit.o.kind!=='cover'?clamp(hit.o.box[vertical?2:3]*1.9,.05,.32):.125
  const center=snap?(band.a+band.b)/2:vertical?x:y
  return {vertical,t,length:1,x:vertical?center:x,y:vertical?y:center}
 }
 function disambiguate(book,index){
  const options=index.meta.lookup.get(S.work(book.title).replaceAll(' ',''))||[]
  if(!options.length||book.edited&&book.author)return book
  const names=[...new Set(options.map(b=>S.norm(b.author)))]
  const ambiguous=names.some(n=>!S.sameAuthor(n,names[0]))
  if(!ambiguous)return book
  const raw=S.norm(book.raw||'')
  const confirmed=options.filter(b=>S.has(raw,S.norm(b.author)))
  if(confirmed.length===1&&(!book.author||book.inferred))return {...book,author:confirmed[0].author,inferred:false}
  if(!book.author||book.inferred&&!S.has(raw,S.surname(book.author))||book.author&&!book.edited&&options.filter(b=>S.sameAuthor(book.author,b.author)).some((b,i,arr)=>!S.sameAuthor(b.author,arr[0].author))){
    return {...book,author:'',ambiguous:true,uncertain:true,inferred:false}
  }
  return book
 }
 function pasted(text,index){
  const layout=typeof module==='undefined'?Layout:require('./layout.js')
  const lines=text.normalize('NFC').replace(/\r\n?/g,'\n').split(/\n|;\s+(?![Oo]r,)(?=[A-Z])/).map(s=>s.trim()
    .replace(/^(?:[•●▪◦*+–—-]|\[.\]|\(?\d{1,3}[.)])\s*/,'')
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g,'$1').replace(/https?:\/\/\S+/g,'')
    .replace(/\s*\(\d{4}\)\.?$/,'').replace(/[*_“”"]/g,'').trim())
    .filter(t=>t&&!/[\w.+-]+@[\w.-]+\.[A-Za-z]+/.test(t)&&!/^(?:dear |hi |from:|sent:|subject:|to:|best wishes|regards|thanks|week \d+\b|(?:required |further |suggested |summer |recommended |course )?(?:reading|books?|reading list|book list|bibliography|syllabus|references|title\s+author)\s*:?$)/i.test(t))
  const out=[]
  let pending=''
  for(let i=0;i<lines.length;i++){
    const line=lines[i],next=lines[i+1]||''
    if(!pending&&line.length>170&&!/\bby\b/i.test(line))continue
    const original=(pending+' '+line).trim();pending=''
    if(next&&(/[:—–-]$/.test(line)||/^(?:other (?:short )?(?:stories|tales)|[–—])/i.test(next)||/^(the|and|of|a|an|or|by|&)$/i.test(line)||/\b(?:the|and|of|by|with|for)\s*$/i.test(line)||/^(?:and|by|of|or|&)\b/i.test(next))){pending=original;continue}
    const raw=original.replace(/\s+/g,' ')
    let title='',author=''
    const choices=index.meta.lookup.get(S.work(raw).replaceAll(' ',''))||[]
    if(next&& !/[—–|]|\sby\s/i.test(next)&&choices.some(b=>S.sameAuthor(next,b.author)&&S.norm(next).split(' ').length>=2)){
      out.push({title:raw,author:next,raw:raw+' / '+next});i++;continue
    }
    const cite=raw.match(/^([^,]{2,30}),\s*([\p{L} .-]{1,36}?)\s*(?:\(\d{4}\)\.?|\.(?= [A-Z])|,\s+\d{4}\.?)\s+(.{2,120})$/u)
    const reverse=raw.match(/^([^,]{2,35}),\s*([^,]{1,35}),\s*(.{2,110})$/)
    let pair=original.split(/\t+|\s+[—–|\-]\s+|\s+by\s+|\s*[—–]\s*/i)
    if(pair.length>2)pair=[pair.slice(0,-1).join(' — '),pair.at(-1)]
    const firstLast=raw.match(/^([^,]{2,40}),\s*(.{2,60}?)\.\s+([\p{Lu}][^,]+)$/u)
    if(firstLast&&index.meta.names.has(S.norm(firstLast[1]))&&[...index.meta.names.get(S.norm(firstLast[1]))].some(a=>S.norm(a)===S.norm(firstLast[2]+' '+firstLast[1]))){
     title=firstLast[3];author=firstLast[2]+' '+firstLast[1]
    }
    else if(cite&&!reverse&&(!/^[A-Z]$/i.test(cite[2])||index.meta.names.has(S.norm(cite[1]))||/\(\d{4}\)/.test(original))&& !/\bby\b|[–—]/i.test(original)){title=cite[3].replace(/\.$/,'');author=cite[2]+' '+cite[1]}
    else if(reverse&&index.meta.names.has(S.norm(reverse[1]))){title=reverse[3];author=reverse[2]+' '+reverse[1]}
    else if(pair.length>=2){title=pair[0];author=pair.slice(1).join(' ')}
    else{
     const b=layout.reference(raw,index)
     if(b&&next&&S.norm(next)===S.norm(b.author)){out.push({...b,raw:raw+' / '+next,inferred:false,uncertain:false});i++;continue}
     if(b&&S.work(raw)===S.work(b.title)){out.push({...b,title:raw,raw});continue}
     if(b&&S.has(S.norm(raw),S.norm(b.author))&&!raw.includes(',')){out.push({...b,raw});continue}
     if(next&&!next.includes(',')&&!/[—–|]|\sby\s/i.test(next)&&S.has(S.norm(next),S.norm(b?.author||''))){title=raw;author=next;i++}
     else if(raw.includes(',')){const sep=raw.lastIndexOf(',');title=raw.slice(0,sep);author=raw.slice(sep+1)}
     else title=raw
    }
    title=title.trim().replace(/\.$/,'');author=author.trim().replace(/\.$/,'')
    if(author&&((index.meta.names.has(S.surname(title))&&index.meta.first.has(S.norm(title).split(' ')[0])&&!index.meta.names.has(S.surname(author)))||[...(index.meta.names.get(S.surname(title))||[])].some(n=>S.norm(n)===S.norm(title))))[title,author]=[author,title]
    if(author.includes(',')&&author.split(',').length===2&&!author.includes(' and '))author=author.split(',').reverse().map(a=>a.trim()).join(' ')
    if(title)out.push({title,author,raw,uncertain:!author||raw.length>150||pair.length>2})
  }
  return merge(out.map(e=>disambiguate(e,index)))
 }
 function closer(raw,index){
  const L=typeof module==='undefined'?Layout:require('./layout.js')
  const exact=L.reference(raw,index)||L.fragment(raw,index)
  if(exact)return exact
  if(raw.length>140||raw.replace(/[^a-z]/ig,'').length<raw.length*.58)return
  // Recognise a change in typography between a name and a capitalised title.
  const m=raw.match(/(?:^|\s)([A-Z][a-z]{2,} [A-Z][a-z]{2,})[\s\W]+((?:[A-Z][a-z]{1,7} )?(?:[A-Z]{1,}\s+){1,8}[A-Z]{3,})\b/)
  if(m&&!/^The |^And /.test(m[1])){
   return {title:m[2],author:m[1],styled:true,uncertain:true}
  }
  const confident=L.authorAtEdge(raw,index)||S.best(raw,index)
  if(confident)return confident
  const pair=L.parseSeparated(raw,index)
  if(pair&&/^[\p{L} .'-]{3,45}$/u.test(pair.author)&&pair.title.length>=3)return pair
 }
 function method(row){
  const [source,,,url,,meta]=row
  if(source==='Free-eBooks.net')return meta?.access==='account'&&/^https:\/\/www\.free-ebooks\.net\/[a-z0-9-]+\/[\w%+.-]+$/.test(url)?'account':null
  if(source==='FreeBooks')return meta?.access==='app'&&/^https:\/\/links\.freebooksapp\.org\/book-internal\/[a-f0-9-]{36}$/i.test(url)?'app':null
  return url?.startsWith('https://')?'direct':null
 }
 function bestCopy(entry,rows){
  let best,score=Infinity
  for(const b of rows){
   const how=method(b),kind=S.relation(entry,b)
   if(!how||!kind||!entry.author&&(how!=='direct'||b[0]==='Open Library'))continue
   const s=(kind==='story'?100:0)+(how==='direct'?0:10)+({exact:0,main:1,alternate:2,story:3}[kind])-(b[4]?.includes('ISBN match')?1:0)
   if(s<score){score=s;best=b}
  }
  return best
 }
 function summary(entries,rows,instant=false){
  const recognised=merge(entries.filter(e=>S.work(e.title)))
  const unique=new Set(),available=[],missing=[]
  for(const entry of [...recognised].sort((a,b)=>Number(!!S.collection(a.title))-Number(!!S.collection(b.title)))){
   const row=bestCopy(entry,rows)
   if(!row){missing.push(entry);continue}
   if(unique.has(row[3]))continue
   unique.add(row[3]);available.push({entry,row,access:method(row),kind:S.relation(entry,row)})
  }
  available.sort((a,b)=>Number(a.access!=='direct')-Number(b.access!=='direct'))
  const visible=available.filter(v=>!instant||v.access==='direct')
  const storyCount=available.filter(v=>v.kind==='story').length
  return {total:recognised.length,count:available.length,bookCount:available.length-storyCount,storyCount,available,visible,missing,hidden:available.length-visible.length}
 }
 function edition(row){
  let u;try{u=new URL(row[3])}catch{return ''}
  const m=u.pathname.match(/^\/ebooks\/(\d+)\.html\.images$/)||u.pathname.match(/^\/cache\/epub\/(\d+)\/pg\1-images\.html$/)
  if(row[0]==='Project Gutenberg'&&u.hostname==='www.gutenberg.org'&&m)return 'https://www.gutenberg.org/cache/epub/'+m[1]+'/pg'+m[1]+'.cover.medium.jpg'
  const access=method(row)
  if(access==='account'||access==='app'){
   const src=row[5]?.cover||''
   const base=access==='app'?'https://firebasestorage.googleapis.com/v0/b/freebooks-ios.appspot.com/':'https://www.free-ebooks.net/2d_covers/'
   return src.startsWith(base)?src:''
  }
  if(row[0]==='Open Library'){
   const {cover,edition,item}=row[5]||{}
   if(!/^OL[0-9]+M$/.test(edition)||!/^[-a-z0-9_.]+$/i.test(item)||u.href!=='https://archive.org/download/'+item+'/'+item+'.pdf')return ''
   if(Number.isSafeInteger(cover)&&cover>0)return 'https://covers.openlibrary.org/b/id/'+cover+'-M.jpg?default=false'
   return 'https://covers.openlibrary.org/b/olid/'+edition+'-M.jpg?default=false'
  }
  if(row[0]==='Google Books Full View'&&row[5]){
   let img;try{img=new URL(row[5])}catch{return ''}
   if(img.hostname==='books.google.com'&&img.searchParams.get('id')&&img.searchParams.get('id')===u.searchParams.get('id')){img.protocol='https:';return img.href}
  }
  return ''
 }
 return {disambiguate,method,bestCopy,summary,bounds,source,attach,merge,equal,selected,bandAt,crop,overlap,pasted,edition,closer,clamp}
})()
if(typeof module!=='undefined')module.exports=Shelf
