'use strict'
const Layout=(()=>{
 const S=typeof module!=='undefined'?require('./spotted.js'):Spot
 const {norm,work,baseTitle,tidy,has,surname,close}=S
 const header=/^(?:(?:my|our|your|the|summer|winter|autumn|spring|recommended|required|suggested|class|school|university|book club|20\d\d) )*(?:books|books to read|to read|reading list|reading log|book list|reading recommendations|recommended reading|bibliography|title author|author title)(?: 20\d\d)?$/
 const validLetters=s=>/[a-z]{3}/i.test(s)||/^(the|an?|of|and|it|to|in|or|by|on|as|&|\d{4})$/i.test(s)
 const clear=s=>tidy(s.replace(/^\s*(?:[•●◦*–—-]|\(?\d{1,3}[.)]|[eo]\s+(?=[A-Z]))\s*/,'').replace(/[™©®_]+/g,' ').replace(/\s+/g,' '))
 const words=s=>norm(s).split(' ').filter(Boolean)
 const acceptable=s=>s&&!header.test(norm(s))&&!S.ignore.test(norm(s))&&validLetters(s)&&!/^(?:knopf|press|publisher|doubleday|company|hardcover|harper|bookseller|morrow|macmillan|copyright|price|amazon|penguin books)$/i.test(s)
 const plain=s=>s.replace(/[^a-zA-ZÀ-ž]/g,'')
 const mixed=s=>/[a-z][A-Z]{2}|[a-z][A-Z][a-z][A-Z]/.test(s)
 function prepare(records){
  const ix=S.prepare(records),names=new Map(),first=new Set(),lookup=new Map()
  for(const [t,a] of records){
   const k=work(t),n=words(a),last=n.at(-1)
   if(!k||!last)continue
   if(last.length>2&&n.length>=2&&n.length<=5&&!/[\d,[(]/.test(a)){
    if(!names.has(last))names.set(last,new Set())
    names.get(last).add(a)
    if(n[0].length>2)first.add(n[0])
   }
   const compact=k.replaceAll(' ','')
   if(!lookup.has(compact))lookup.set(compact,[])
   if(!lookup.get(compact).some(v=>v.author===a))lookup.get(compact).push({title:baseTitle(t),author:a,k})
  }
  ix.meta={names,first,lookup}
  return ix
 }
 function reference(text,index){
  const s=norm(text),tokens=words(s),compact=tokens.join('')
  if(!s||tokens.length>30)return
  const pool=new Set()
  for(const w of tokens)for(const b of index.get(w)||[])pool.add(b)
  for(let i=0;i<tokens.length;i++){
   let t=''
   for(let j=i;j<tokens.length&&j<i+9;j++){
    t+=tokens[j]
    if(t.length>=5)for(const b of index.meta.lookup.get(t)||[])pool.add(b)
   }
  }
  let result,score=0
  for(const b of pool){
   const {title,author,k}=b,name=surname(author),key=k.replaceAll(' ','')
   if(k===work(author)||!key||!name||key.length<2||!k.match(/[a-z0-9]/))continue
   const full=has(s,norm(author)),by=has(s,name)&&!has(k,name)
   const exact=has(s,k),joined=!exact&&key.length>=7&&compact.includes(key)
   if(!exact&&!joined)continue
   const significant=words(k).filter(w=>!S.short.test(w))
   const titleOnly=work(text)===k
   if(!by&&!full){
    if(!titleOnly&&(significant.length<2&&!(k.split(' ').length>=3&&key.length>6)))continue
    if(key.length<6||(!titleOnly&&tokens.length>words(k).length+4))continue
    if(!significant.length||!titleOnly&&joined&&tokens.length>words(k).length+2)continue
   }
   if(shortNoise(k)&&!full)continue
   const rank=(full?95:by?73:0)+(titleOnly?28:0)+(exact?18:8)+Math.min(36,key.length*1.5)+Math.min(10,significant.length*2)
   if(rank>score){
    score=rank
    result={title,author,known:true,inferred:!full,adjusted:joined,raw:text,score:rank,uncertain:!full||joined}
   }
  }
  return result
 }
 const shortNoise=s=>/^(and|you|this|that|the|one|two|three|green|blue|red|white|black|what|yes|collection|stories|books|others|life|works|novel|press|author|poems|poetry|complete works|iii|ii|iv)$/.test(s)
 function groups(rows,r){
  const out=[]
  for(const a of rows.filter(a=>a.r===r&&!a.isolated&&a.mode!=='clean'&&a.conf>=26&&a.text.trim().length<170).sort((a,b)=>a.y-b.y)){
   const text=clear(a.text)
   if(!text||(!validLetters(text)&&!/^\w\.?\s?\w?\.?$/.test(text)))continue
   const g=out.find(b=>Math.abs(b.y-a.y)<Math.max(.005,Math.min(.024,.55*Math.max(a.h,b.h)))&&!b.parts.some(v=>v.mode===a.mode&&a.mode!=='sparse'))
   const part={...a,text}
   if(!g)out.push({r,y:a.y,h:a.h,parts:[part]})
   else {g.parts.push(part);g.h=Math.max(g.h,a.h)}
  }
  for(const row of out){
   let sparse=row.parts.filter(a=>a.mode==='sparse').sort((a,b)=>a.x-b.x)
   const bands=row.parts.filter(a=>a.mode!=='sparse')
   const text=sparse.map(a=>a.text).join(' ')
   row.conf=sparse.length?sparse.reduce((n,a)=>n+a.conf*a.text.length,0)/Math.max(1,sparse.reduce((n,a)=>n+a.text.length,0)):bands[0].conf
   row.text=text||bands[0].text
   row.sparse=sparse
   row.variants=[...new Set([text,...bands.map(a=>a.text)].filter(Boolean))]
   row.x=Math.min(...(sparse.length?sparse:bands).map(a=>a.x))
   row.end=Math.max(...(sparse.length?sparse:bands).map(a=>a.x+a.w))
  }
  return out
 }
 function parseSeparated(text,index){
  const m=text.match(/^(.{1,130}?)\s*(?:\s+by\s+|\s*[-–—|·•]\s+|,\s+|\s+[-–—|·•]\s*)(.{3,70})$/i)
  if(!m)return
  let title=tidy(m[1]),author=tidy(m[2])
  if(!title||!author||/^\d+$/.test(author))return
  const a=words(title),b=words(author)
  if(index.meta.names.has(a.at(-1))&&!index.meta.names.has(b.at(-1))&&index.meta.first.has(a[0]))[title,author]=[author,title]
  if(words(author).length>6)return
  return {title,author,raw:text}
 }
 function listMode(rows,index,r){
  const lines=rows.filter(v=>v.r===r&&v.mode==='sparse'&&v.conf>=48).sort((a,b)=>a.y-b.y||a.x-b.x)
  const merged=[]
  for(const a of lines){
   let t=clear(a.text)
   if(!t||!validLetters(t)||/^\d{1,3}$/.test(t))continue
   const prev=merged.at(-1)
   if(prev&&Math.abs(a.y-prev.y)<.46*Math.max(prev.h,a.h)&&Math.abs(a.x-prev.x)>.03){
    const gap=a.x>prev.x?a.x-prev.end:prev.x-a.x-a.w
    const sep=gap>.065?' — ':' '
    prev.text=a.x>prev.x?prev.text+sep+t:t+sep+prev.text
    prev.x=Math.min(prev.x,a.x);prev.end=Math.max(prev.end,a.x+a.w)
   }else merged.push({...a,text:t,end:a.x+a.w})
  }
  const tagged=merged.some(a=>header.test(norm(a.text)))
  const items=merged.filter(a=>!header.test(norm(a.text)))

  const bullet=lines.filter(a=>/^(?:[•●◦*]|\(?\d{1,2}[.)])\s*/.test(a.text)).length
  if(!tagged&&r!==0&&lines.filter(x=>/ by |—|–/i.test(x.text)).length<2)return
  if(!tagged&&bullet<2&&lines.filter(x=>/[—–]| by |, | - /i.test(x.text)).length<2)return
  if(!tagged&&(items.length<2||items.filter(v=>Math.abs(v.x-items[0].x)<.09).length<.58*items.length))return
  const result=[]
  let pending=[]
  function emit(part){
   const raw=part.map(a=>a.text).join(' '),fields=parseSeparated(raw,index)
   let b=reference(raw,index)
   if(b&&fields&&(!S.sameAuthor(fields.author,b.author)||work(fields.title)!==work(b.title)))b=undefined
   if(b&&fields&&work(fields.title)===work(b.title)&&norm(fields.title)!==norm(b.title))b={...b,title:fields.title}
   if(!b&&fields)b={...fields,uncertain:part.some(v=>v.conf<76)}
   if(!b&&part.length>1)b=S.best(raw,index)
   if(!b&&part.length===2&&words(part[1].text).length>=2)b={title:part[0].text,author:part[1].text,uncertain:true}
   if(!b)b={title:raw,author:'',uncertain:true}
   const x=Math.min(...part.map(a=>a.x)),y=Math.min(...part.map(a=>a.y-a.h/2))
   const box=Orient.rect(r,x,y,Math.max(...part.map(a=>a.end))-x,Math.max(...part.map(a=>a.y+a.h/2))-y)
   if(b.title)result.push({...b,raw,box,layout:'list',r,y:part[0].y,score:100})
  }
  for(const item of items){
   const prev=pending.at(-1)
   if(prev){
    const link=/^(and|or|the|a|an|of|to|by|in|&)$/i.test(prev.text)||/^(and|or|of|by|in|&)\b/i.test(item.text)||/\b(and|of|in|the)$/i.test(prev.text)
    const gap=(item.y-prev.y)/Math.max(.001,prev.h,item.h)
    if(!link&&(gap>2.45||reference(prev.text,index)?.author&&reference(item.text,index)?.author)) {emit(pending);pending=[]}
   }
   pending.push(item)
   if(parseSeparated(item.text,index)||pending.length>=5){emit(pending);pending=[]}
  }
  if(pending.length)emit(pending)
  if(result.length&&result.some(b=>b.author||b.title.length>=4))return result
 }
 // Look for authors at either end, independently of whether a free copy exists.
 function authorAtEdge(t,index){
  const cleanText=clear(t).replace(/\s*\|\s*/g,' ').trim(),tokens=cleanText.split(/\s+/),ws=words(cleanText)
  if(ws.length<3||tokens.length!==ws.length)return
  for(const i of [ws.length-1,1,2,3]){
   if(i>=ws.length)continue
   for(const name of index.meta.names.get(ws[i])||[]){
    const n=words(name),start=i-n.length+1
    if(start<0||start>0&&i!==ws.length-1||n.length>=ws.length)continue
    if(!n.every((v,j)=>v===ws[start+j]||v.length>=5&&close(v,ws[start+j])))continue
    const title=tidy((start===0?tokens.slice(i+1):tokens.slice(0,start)).join(' '))
    if(!acceptable(title))continue
    return {title,author:name,uncertain:true,raw:t,score:73}
   }
  }
 }
 function credible(t){
  const letters=plain(t),ns=words(t)
  return acceptable(t)&&!mixed(t)&&!shortNoise(norm(t))&&letters.length>=4&&letters.length/t.length>.62&&ns.length<=14&&ns.filter(w=>w.length===1).length<3&&/[aeiouy]/i.test(t)
 }
 function generic(g,index){
  const sparse=g.sparse.filter(a=>a.conf>=47&&acceptable(a.text))
  for(const variant of g.variants){
   const trimmed=variant.replace(/^[a-zA-Z] +(?=[A-Z][a-z]+ )/,'')
   if(trimmed!==variant&&authorAtEdge(trimmed,index))return authorAtEdge(trimmed,index)
   const author=authorAtEdge(variant,index)
   if(author&&credible(author.title)&&!mixed(author.title)&&g.conf>=47){
    const titleWords=words(author.title)
    if(titleWords.length===2&&titleWords[0].length===3){
     const article=g.variants.find(t=>has(norm(t),'the '+titleWords[1]))
     if(article){author.title='The '+author.title.split(' ').at(-1);author.raw+=' / '+article}
    }
    return author
   }
  }
  if(!sparse.length)return
  const t=sparse.map(a=>a.text).join(' ')
  if(!credible(t)||sparse.every(a=>a.w<.14)&&sparse.some(a=>a.w<.075))return
  if(g.sparse.length>=2&&sparse[0].conf>80&&sparse[0].text.length>4){
   const second=g.variants.map(v=>v.match(/(?:^|[|·— -])([A-Z]{3,} [A-Z]{3,})$/)).find(Boolean)
   if(second&&norm(second[1]).split(' ')[0]===norm(g.sparse[1].text).split(' ')[0])
    return {title:sparse[0].text,author:second[1],score:78,uncertain:true,raw:sparse[0].text+' / '+second[1]}
  }
  const edge=authorAtEdge(t,index)
  if(edge)return edge
  const fields=parseSeparated(t,index)
  if(fields&&g.conf>=66&&credible(fields.title)&&credible(fields.author))return {...fields,score:68,uncertain:g.conf<83}
  if(g.conf<68)return
  // A short block in small type next to a longer line often contains a name.
  if(sparse.length>=2&&sparse.length<=4){
   const parts=sparse.slice().sort((a,b)=>a.x-b.x)
   const first=parts[0],last=parts.at(-1)
   const nameLike=s=>index.meta.first.has(words(s)[0])||index.meta.names.has(words(s).at(-1))
   let left=parts.slice(0,-1).map(a=>a.text).join(' '),right=last.text
   if(nameLike(first.text))return {title:right,author:left,uncertain:true,score:58,raw:t}
   if(nameLike(right))return {title:left,author:right,uncertain:true,score:58,raw:t}
  }
  const parts=t.split(/\s+/)
  if(parts.length>=3&&index.meta.first.has(norm(parts.at(-2)))&&credible(parts.slice(0,-2).join(' ')))return {title:parts.slice(0,-2).join(' '),author:parts.slice(-2).join(' '),score:53,raw:t,uncertain:true}
  if(g.conf>=77&&credible(t)&&plain(t).length>=7&&g.end-g.x>=.14&&!/\b(and|of|to|the|in|by|for)$/i.test(t))return {title:t,author:'',score:33,raw:t,uncertain:true}
 }
 function place(b,g){
  const box=Orient.rect(g.r,g.x,g.y-g.h/2,g.end-g.x,g.h)
  return {...b,box,r:g.r,y:g.y}
 }
 // Suggest a completion only when the visible name and lettering narrow it to one work.
 function fragment(raw,index){
  const ws=words(raw)
  if(ws.length>16)return
  const possible=new Map()
  for(const last of ws.filter(w=>w.length>=4))for(const b of index.get(last)||[]){
   if(b.last!==last||b.tokens.includes(last))continue
   const bits=ws.filter(w=>w.length>=4&&!has(norm(b.author),w))
   const hits=b.tokens.filter(w=>bits.some(v=>w===v||v.length>=5&&(w.startsWith(v)||w.endsWith(v)||close(w,v))))
   if(!hits.length||hits.length<b.tokens.length/2||!hits.some(w=>w.length>=5)||hits.length<bits.length*.6)continue
   possible.set(b.k,{title:b.title,author:b.author,raw,adjusted:true,uncertain:true,inferred:!has(norm(raw),norm(b.author)),score:66})
  }
  if(possible.size===1)return [...possible.values()][0]
 }
 function choose(g,index){
  const options=[]
  const strings=[...g.variants,...g.sparse.filter(a=>a.conf>52).map(a=>a.text)]
  if(g.variants.length>1)strings.push(g.variants.join(' '))
  for(const t of strings){
   const b=reference(t,index)
   if(!b)continue
   if(b.inferred&&words(b.title).length===1&&!has(norm(t),surname(b.author))&&(!g.sparse.some(v=>norm(v.text)===norm(b.title)&&v.conf>=83&&v.w>=.14)||g.end-g.x<.14))continue
   if(b.inferred&&!b.adjusted&&g.conf<43&&b.title.split(' ').length<2)continue
   if(b.inferred&&!has(norm(t),surname(b.author))&&words(b.title).length===1&&words(t).length>1)continue
   options.push(b)
  }
  const best=options.sort((a,b)=>b.score-a.score)[0]
  if(best){
   const evidence=g.variants.find(t=>has(norm(t),norm(best.author)))
   if(evidence&&best.inferred){best.inferred=false;best.uncertain=best.adjusted;best.raw+=' / '+evidence}
   return best
  }
  if(g.conf>=35)for(const s of g.variants){const b=fragment(s,index);if(b)return b}
  const guessed=generic(g,index)
  if(guessed&&guessed.author&&words(guessed.author).at(-1)===words(guessed.title).at(-1))return
  return guessed
 }
 function columns(rows,index){
  const result=[]
  // Small stacked text above and below the same upright spine.
  for(const r of [0,2]){
   const parts=rows.filter(v=>v.r===r&&(v.mode==='sparse'||v.mode==='channel')&&v.w<.21&&v.conf>=38&&/[a-z]{3}/i.test(v.text))
   for(const a of parts){
    const cluster=parts.filter(b=>Math.abs(a.x+a.w/2-b.x-b.w/2)<Math.min(.052,.65*(a.w+b.w))).sort((a,b)=>a.y-b.y)
    const group=cluster.filter(b=>!cluster.some(c=>c.conf>b.conf&&Math.abs(c.y-b.y)<.012)).filter((v,i,all)=>!i||norm(v.text)!==norm(all[i-1].text))
    if(group[0]!==a||group.length<2)continue
    const allText=group.map(v=>clear(v.text)).join(' '),allWords=words(allText)
    for(const word of allWords.filter(w=>w.length>=5)){
     const picks=(index.get(word)||[]).filter(b=>b.tokens.length===2&&b.tokens.includes(word)&&word!==b.last&&b.last.length>=5&&allWords.includes(b.last))
     const uniqueTitles=new Set(picks.map(b=>b.k))
     if(uniqueTitles.size===1&&group.at(-1).y-group[0].y>.18){
      const {title,author}=picks[0]
      result.push({title,author,raw:allText,inferred:!has(norm(allText),norm(author)),known:true,adjusted:true,uncertain:true,score:95,box:a.box,r:1,y:1-a.x-a.w/2})
     }
    }
    for(let i=0;i<group.length-1;i++){
     const chunk=group.slice(i,i+2)
     if(chunk[1].y-chunk[0].y>.095)continue
     const title=chunk.map(v=>clear(v.text)).join(' '),b=reference(title,index)
     if(!b||work(b.title)!==work(title))continue
     const raw=group.map(v=>clear(v.text)).join(' ')
     const ok=has(norm(raw),norm(b.author))
     result.push({...b,raw,score:ok?151:b.score,inferred:!ok,uncertain:!ok,box:a.box,r:1,y:1-a.x-a.w/2})
    }
   }
  }
  return result
 }
 function collide(a,b){
  if(work(a.title)===work(b.title)&&(!a.author||!b.author||S.sameAuthor(a.author,b.author)))return true
  if(!a.box||!b.box||a.r%2!==b.r%2)return false
  const r=a.r%2,x=r?1:0,y=1-x
  const overlap=Math.min(a.box[x]+a.box[x+2],b.box[x]+b.box[x+2])-Math.max(a.box[x],b.box[x])
  const aligned=Math.abs((a.box[y]+a.box[y+2]/2)-(b.box[y]+b.box[y+2]/2))
  return overlap>0&&aligned<Math.min(.03,.55*Math.max(a.box[y+2],b.box[y+2]))
 }
 function physical(rows,index,r){
  const strips=new Map()
  for(const v of rows.filter(v=>v.mode==='region'&&v.r===r)){
   if(!strips.has(v.region))strips.set(v.region,{...v,lines:[]})
   strips.get(v.region).lines.push(v)
  }
  if(strips.size<5)return []
  const results=[]
  for(const b of strips.values()){
   const inBand=rows.filter(a=>a.mode==='sparse'&&a.r===r&&Math.abs(a.y-b.y)<b.h*.47&&a.conf>=44&&a.w>.055&&acceptable(clear(a.text)))
   const across=rows.filter(a=>a.mode==='sparse'&&a.r%2!==r%2&&a.conf>57&&a.w<.17&&Math.abs(a.box[1-r]+a.box[3-r]/2-(r?1-b.y:b.y))<b.h*.60&&acceptable(clear(a.text))).sort((a,b)=>a.y-b.y)
   const perpendicular=across.map(v=>clear(v.text)).join(' ')
   const cropLines=b.lines.filter(v=>v.conf>30).map(v=>clear(v.text).replace(/^(?:[0-9]{1,2}[ |:/]+|[A-Za-z]{1,2} )+/,'').replace(/ [a-z]{1,2}$/,''))
   const ordered=inBand.sort((a,b)=>a.x-b.x)
   const clean=v=>clear(v.text).replace(/^\d+[\/| ]*/,'').replace(/[[\]]/g,'').replace(/\s+°F\s+/g,' OF ')
   const large=ordered.filter(a=>a.w>.19&&a.conf>=59).map(clean)
   let pair
   if(cropLines.length===2&&b.lines.every(v=>v.conf>=55)&&words(cropLines[1]).length>=2&&credible(cropLines[0])){
    pair={title:cropLines[0],author:cropLines[1]}
   }
   if(!pair&&large.length===1&&credible(large[0])&&perpendicular&&words(perpendicular).length>=2&&words(perpendicular).length<=5&&credible(perpendicular)){
    const a=perpendicular.replace(/^and /i,'')
    if(!has(norm(large[0]),norm(a))&&a.length<34)pair={title:large[0],author:a}
   }
   if(!pair&&ordered.length===2&&ordered.every(a=>a.conf>60)&&words(clean(ordered[0])).length>=2&&words(clean(ordered[1])).length>=2){
    const [a,c]=ordered.map(clean)
    if(index.meta.first.has(words(a)[0])&&credible(c))pair={title:c,author:a}
    else if(credible(a)&&credible(c)&&(/&/.test(c)||index.meta.first.has(words(c)[0])))pair={title:a,author:c}
   }
   if(!pair&&cropLines.length&&b.lines[0].conf>=34){
    const parts=cropLines[0].match(/^([A-Z][a-z]+(?: [A-Z][a-z]+){0,4}) ([A-Z]{3,} [A-Z]{3,})\b/)
    if(parts)pair={title:parts[1],author:parts[2]}
   }
   if(!pair&&perpendicular&&cropLines.length===1&&words(perpendicular).length===2){
    const title=words(cropLines[0]).filter(w=>w.length>=8)
    if(title.length===1&&index.meta.first.has(words(perpendicular)[0]))pair={title:title[0],author:perpendicular}
   }
   if(pair&&credible(pair.title)&&credible(pair.author)&&norm(pair.title)!==norm(pair.author)){
    results.push({...pair,box:b.box,y:b.y,r,score:79,uncertain:true,raw:[...ordered.map(a=>a.text),perpendicular,...cropLines].filter(Boolean).join(' / ').slice(0,155)})
   }
  }
  return results
 }
 function identify(rows,index){
  const raw=[...new Set(rows.filter(a=>a.conf>=37&&/[a-z]{3}/i.test(a.text)).sort((a,b)=>b.conf-a.conf).map(a=>a.text.trim()))].slice(0,100)
  for(let r of [0,1,2,3]){
   const list=listMode(rows,index,r)
   if(list&&list.length>=2)return {entries:list,raw,kind:'list'}
  }
  const candidates=columns(rows,index)
  const sparse=rows.filter(v=>v.mode==='sparse'),extra=rows.filter(v=>v.mode==='channel')
  for(const x of extra){
   const a=sparse.find(v=>v.r===x.r&&Math.abs(x.y-v.y)<.015&&Math.abs(x.x-v.x)<.09&&Math.abs(v.w-x.w)<.15)
   if(!a&&x.conf>72)sparse.push({...x,mode:'sparse'})
   else if(a&&x.conf>a.conf+7)sparse[sparse.indexOf(a)]={...x,mode:'sparse'}
  }
  const combined=[...sparse,...rows.filter(a=>a.mode==='bands')]
  for(let r=0;r<4;r++){
   const lines=groups(combined,r)
   for(const g of lines){
    const chosen=choose(g,index)
    if(chosen)candidates.push(place(chosen,g))
   }
  }
  const unique=[]
  for(const b of candidates.sort((a,b)=>b.score-a.score)){
   if(!unique.some(a=>collide(a,b)))unique.push(b)
  }
  for(const r of [0,1]){
   const segments=physical(rows,index,r)
   for(const b of segments){
    const matches=unique.filter(a=>a.r===r&&Math.abs(a.y-b.y)<b.box[3-r]*.55)
    if(matches.some(a=>a.known||a.author&&a.score>=70))continue
    for(const a of matches)unique.splice(unique.indexOf(a),1)
    unique.push(b)
   }
  }
  const single=S.identify(rows.filter(a=>a.isolated||a.r===0&&a.mode==='sparse'),index)
  for(const a of unique.filter(b=>b.known)){
   const j=a.r%2?0:1,cy=a.box[j]+a.box[j+2]/2
   for(const b of unique.slice()){
    if(b===a||b.known||b.author||a.r!==b.r)continue
    if(Math.abs(b.y-a.y)<.046&&Math.min(a.box[1-j]+a.box[3-j],b.box[1-j]+b.box[3-j])-Math.max(a.box[1-j],b.box[1-j])>.10&&b.box[3-j]>.15){
      a.raw=(b.y<a.y?b.raw+' / '+a.raw:a.raw+' / '+b.raw)
      unique.splice(unique.indexOf(b),1)
    }
   }
   if(a.inferred){
    const across=rows.filter(v=>v.mode==='sparse'&&v.r%2!==a.r%2&&v.conf>=43&&v.w<.19&&Math.abs(v.box[j]+v.box[j+2]/2-cy)<.042)
    const extra=across.map(v=>clear(v.text)).join(' ')
    if(has(norm(extra),norm(a.author))){a.inferred=false;a.uncertain=!!a.adjusted;a.raw+=' / '+extra}
   }
  }
  // Retain a legible author even if the title was illegible. Never search by author alone.
  if(unique.length>=2){
   for(const a of rows.filter(v=>v.mode==='sparse'&&v.conf>=78&&v.w>.09)){
    const parts=words(a.text)
    if(parts.length<2||parts.length>4)continue
    const name=[...(index.meta.names.get(parts.at(-1))||[])].find(n=>norm(n)===norm(a.text))
    if(!name||unique.some(b=>norm(b.author)===norm(name)||b.r===a.r&&Math.abs(a.y-b.y)<.035))continue
    unique.push({...a,title:'',author:name,uncertain:true,partial:true,score:54,raw:a.text})
   }
  }
  const strong=unique.filter(b=>b.known||b.author)
  const first=single.entries[0]
  // A line with the title story inside a longer cover is not a second book.
  const titleStory=S.collection(first?.title)
  if(titleStory&&first.author&&single.entries.length===1&&
     strong.every(b=>b.r===0&&(!b.author||S.sameAuthor(b.author,first.author))&&
       (!b.title||[work(titleStory),work(first.title),work(first.author)].includes(work(b.title)))))return {...single,kind:'cover'}
  if(first?.known&&first.author&&single.entries.length===1&&
    !strong.some(b=>work(b.title)!==work(first.title)&&(b.known||b.r!==0||b.score>70)))return {...single,kind:'cover'}
  if(!strong.length&&unique.length<2&&single.entries.length)return {...single,kind:'cover'}
  for(const b of unique){
   if(b.known||b.layout==='list')continue
   b.title=b.title.replace(/[[\]]/g,'').replace(/\s+/g,' ').trim()
   if(/^the /i.test(b.author)&&!/^the /i.test(b.title)){
    b.title='The '+b.title;b.author=b.author.slice(4);b.uncertain=true
   }
   if(/(?:&|\band)$/i.test(b.author)||/[@{}=]/.test(b.author)){b.author='';b.uncertain=true}
   if(/[@{}=]/.test(b.title)){b.title=tidy(b.title.split(/[@{}=]/)[0]);b.uncertain=true}
  }
  const entries=unique.filter(a=>a.known||a.score>=50||(!strong.length||strong.some(b=>b.r===a.r))&&a.score>=32).sort((a,b)=>a.r%2!==b.r%2?b.r%2-a.r%2:a.r%2?a.box[0]-b.box[0]:a.box[1]-b.box[1])
  return {entries,kind:'spines',raw}
 }
 return {prepare,identify,groups,reference,listMode,choose,fragment,authorAtEdge,parseSeparated}
})()
if(typeof module!=='undefined')module.exports=Layout
