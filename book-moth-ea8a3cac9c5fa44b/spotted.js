'use strict'
const Spot=(()=>{
 const norm=s=>String(s||'').toLowerCase().replace(/ß/g,'ss').normalize('NFKD').replace(/[\u0300-\u036f'’]/g,'').replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim()
 const key=s=>norm(s).replace(/^(a|an|the) /,'')
 const has=(s,part)=>!!part&&(' '+s+' ').includes(' '+part+' ')
 const tidy=s=>s.replace(/^[^\p{L}\d&]+|[^\p{L}\d&]+$/gu,'').replace(/\s+/g,' ').trim()
 const short=/^(a|an|the|in|of|and|to|by|or|for|on|at|it|as|is|my|we|us|no|i|all|war|sea|red|one|two)$/
 const ignore=/^(penguin( modern| popular)?( classics| books)?|vintage( classics)?|wordsworth( classics)?|oxford world ?s classics|classics|a novel|paperback|hardback|bestseller|new york times bestseller|with an introduction by.*|[a-z]+ edition|unabridged)$/
 const aliases={'alice in wonderland':'alices adventures in wonderland','wizard of oz':'wonderful wizard of oz','portrait of dorian gray':'picture of dorian gray'}
 function isbn(text){
  const groups=text.match(/(?:97[89][\s-]*)?(?:\d[\s-]*){9}[\dxX]/g)||[]
  for(let group of groups){
   const s=group.replace(/[\s-]/g,'').toUpperCase()
   if(!/^(97[89]\d{10}|\d{9}[\dX])$/.test(s)||/^(.)\1+$/.test(s))continue
   const sum=[...s].reduce((n,c,i)=>n+(c==='X'?10:Number(c))*(s.length===10?10-i:i%2?3:1),0)
   if(sum%(s.length===10?11:10)===0)return s
  }
  return ''
 }
 function baseTitle(s){
  return tidy(s.replace(/\bISBN(?:-1[03])?.*$/i,'').replace(/[(\[]?(?:(?:penguin|vintage|wordsworth|puffin|oxford world.?s|modern|signet) (?:modern )?classics|(?:revised|illustrated|annotated|deluxe|new|critical|special|\d+(?:st|nd|rd|th)) edition|unabridged)[)\]]?/gi,' ').split(/[:;]|\s[–—-]\s|,\s+or,?\s+/i)[0])
 }
 const work=s=>aliases[key(baseTitle(s))]||key(baseTitle(s))
 function close(a,b){
  if(a===b)return true
  if(Math.min(a.length,b.length)<4||Math.abs(a.length-b.length)>1)return false
  if(a.length<b.length)return close(b,a)
  let edits=0
  for(let i=0,j=0;i<a.length;i++,j++)if(a[i]!==b[j]){
   if(++edits>1)return false
   if(a.length!==b.length)j--
  }
  return true
 }
 const surname=s=>norm(s.split(/,| and | & /)[0]).split(' ').pop()
 // Generate the same title/author requests for scans, pasted lists and corrections.
 const alternateNames=[
  ['Franz Kafka','The Metamorphosis','Metamorphosis','Die Verwandlung','The Transformation'],
  ['Franz Kafka','The Trial','Der Prozess','Der Prozeß'],
  ['Lewis Carroll','Alice’s Adventures in Wonderland','Alice in Wonderland'],
  ['L. Frank Baum','The Wonderful Wizard of Oz','The Wizard of Oz'],
  ['Oscar Wilde','The Picture of Dorian Gray','The Portrait of Dorian Gray'],
  ['Herman Melville','Moby Dick','Moby-Dick','Moby Dick, or, The Whale'],
  ['Mary Shelley','Frankenstein','Frankenstein, or, The Modern Prometheus'],
  ['Robert Louis Stevenson','The Strange Case of Dr Jekyll and Mr Hyde','Dr Jekyll and Mr Hyde'],
  ['Fyodor Dostoyevsky','Crime and Punishment','Prestuplenie i nakazanie']
 ]
 function person(s){
  const words=norm(s).split(' ')
  // H.G., H G and HG before a surname are common on spines.
  if(words.length===2&&/^[A-Z]{2,3}\s/.test((s||'').trim())&&!/[aeiou]/.test(words[0]))return [...words[0],words[1]]
  return words
 }
 function sameAuthor(a,b){
  if(!norm(a))return true
  const first=person(a),last=first.pop()
  return String(b||'').split(/,| and | & /).some(author=>{
   const words=person(author)
   if(last!==words.pop())return false
   return first.every((word,i)=>!words[i]||word===words[i]||Math.min(word.length,words[i].length)===1&&word[0]===words[i][0])
  })
 }
 const compact=s=>String(s||'').normalize('NFC').replace(/\s+/g,' ').trim()
 function collection(s){
  const match=compact(s).match(/^(.+?)\s*[,;:–—-]?\s+(?:and|&)\s+(?:other|selected)\s+(?:short\s+)?(?:stories|tales|novellas)(?=$|\s*[:;(\[–—])/i)
  return match?tidy(match[1]):''
 }
 function variants(e){
  const full=compact(e.title)
  let author=compact(e.author)
  if(person(author).length>norm(author).split(' ').length)author=author.replace(/^[A-Z]{2,3}(?= )/,v=>[...v].join('. ')+'.')
  const out=[]
  if(!full||e.ambiguous&&!author)return out
  function push(title,kind){
   title=compact(title)
   if(!norm(title)||out.some(v=>norm(v.title)===norm(title)))return
   out.push({title,author,kind})
  }
  function expand(title,story){
   const main=baseTitle(title)
   push(title,story?'story':'exact')
   if(!collection(title)||collection(main))push(main,story?'story':'main')
   if(!author||collection(title))return
   for(const [name,...titles] of alternateNames){
    if(!sameAuthor(author,name)||!titles.some(t=>key(t)===key(main)))continue
    for(const t of titles)push(t,story?'story':'alternate')
   }
  }
  expand(full,false)
  const shortTitle=collection(full)
  if(shortTitle&&author)expand(shortTitle,true)
  return out
 }
 function relation(entry,row){
  if(!sameAuthor(entry.author,row[2])||/\b(?:sample|preview|excerpts?|abridged|study guide|summary|workbook)\b/i.test(row[1]))return ''
  const title=compact(row[1]),main=baseTitle(title)
  for(const choice of variants(entry)){
   const wanted=choice.title
   if(!!collection(wanted)!==!!collection(title))continue
   if(norm(wanted)===norm(title)||key(wanted)===key(title))return choice.kind
   if(norm(title)!==norm(main)&&key(wanted)===key(main)&&entry.author)return choice.kind==='story'?'story':'main'
  }
  return ''
 }
 function same(entry,b){return !!relation(entry,b)}
 function plan(entries){
  const seen=new Set(),out=[]
  for(const e of entries){
   for(const v of variants(e)){
    const k=norm(v.title)+'|'+norm(v.author)
    if(seen.has(k))continue
    seen.add(k);out.push({...v,isbn:v.kind==='exact'?e.isbn:''})
   }
  }
  return out
 }
 function prepare(pairs){
  const index=new Map()
  for(let [title,author] of pairs){
   const k=work(title),last=surname(author)
   if(!last||!k)continue
   const tokens=k.split(' ').filter(w=>!short.test(w))
   if(!tokens.length)continue
   const record={title:baseTitle(title),author,k,last,tokens}
   for(let w of new Set([...tokens.filter(w=>w.length>=4),last])){
    if(!index.has(w))index.set(w,[])
    index.get(w).push(record)
   }
  }
  return index
 }
 function best(text,index){
  const s=norm(text),words=s.split(' '),pool=new Set()
  for(let w of words)for(let rec of index.get(w)||[])pool.add(rec)
  let best,top=0
  for(let rec of pool){
   const {title,author,k,last,tokens}=rec,by=has(s,last),exact=has(s,k)
   if(!by&&!exact&&tokens.length<2)continue
   if(tokens.length===1&&!by&&(!exact||k.length<6||s!==k))continue
   if(!by&&exact&&tokens.length<2&&words.length>2)continue
   const wanted=tokens.join(' '),strong=has(words.filter(w=>!short.test(w)).join(' '),wanted)
   let pos=-1,typos=0,ok=true
   for(let token of tokens){
    let j=words.findIndex((v,i)=>i>pos&&close(token,v))
    if(j<0){ok=false;break}
    if(words[j]!==token)typos++
    pos=j
   }
   if(!ok||typos>1||(!by&&!exact&&!strong)||(!by&&typos))continue
   if(!by&&s!==k&&words.length>k.split(' ').length+3)continue
      if(!by&&tokens.length===1&&words.length>1)continue
   if(!by&&s!==k&&tokens.length===2&&!strong)continue
   const score=(by?20:0)+(exact?8:0)+tokens.length*2+(strong?3:0)-typos
   if(score>top){
    top=score
    best={title,author:by?author:'',suggested:by?'':author,adjusted:!exact,known:true}
   }
  }
  return best
 }
 function parseLine(s){
  const parts=s.split(/\s+by\s+|\s+[—–-]\s+|,\s*(?=[^,]+$)/i)
  const author=parts.length>1?parts.pop():''
  return {title:parts.join(' ').trim(),author:author.trim(),isbn:isbn(s)}
 }
 function guess(lines,index,side){
  const text=lines.map(a=>a.text).join(' '),known=best(text,index)
  if(known)return {...known,raw:text}
  if(!lines.some(a=>a.conf>=48&&/[a-z]{3,}/.test(norm(a.text))&&!short.test(norm(a.text))))return
  const parts=lines.map(a=>a.text)
  let author=''
  const person=/^(?:\p{Lu}[\p{Ll}’'\-]+|\p{Lu}\.) (?:\p{Lu}\. )?\p{Lu}[\p{Ll}’'\-]+$/u
  if(parts.length>1){
   const i=parts.findIndex(v=>/^by\s+/i.test(v))
   if(i>=0)author=parts.splice(i,1)[0].replace(/^by\s+/i,'')
   else if(person.test(parts.at(-1)))author=parts.pop()
   else if(person.test(parts[0]))author=parts.shift()
  }
  let title=parts.join(' ')
  if(!author&&/\s+by\s+/i.test(title))({title,author}=parseLine(title))
  if(side&&!author){
   const words=title.split(' ')
   if(words.length>=4&&person.test(words.slice(-2).join(' '))&&!/^(of|the|and|in|to)$/i.test(words.at(-2))){
    author=words.splice(-2).join(' ');title=words.join(' ')
   }
  }
  if(title&&norm(title).length>=3)return {title,author,uncertain:true,lowConfidence:lines.every(l=>l.conf<65),raw:text}
 }
 function identify(rows,index){
  const raw=[],groups=[],side=[],spotted=[]
  let number=''
  for(const a of rows){
   const text=tidy(a.text),k=norm(text)
   if(!text||a.conf<20)continue
   number=number||isbn(text)
   if(!raw.includes(text)&&raw.length<70&&(a.isolated||a.conf>=37)&&/[a-z]{2}/.test(k))raw.push(text)
   if(a.isolated)continue
   if(a.conf<35&&!short.test(k)||!k||ignore.test(k)||k.length>150||/^isbn/.test(k)||(!/[a-z]{3,}/.test(k)&&!short.test(k)))continue
   if(a.r&&(a.conf<44||!/[a-z]{3}/i.test(text))||k.split(' ').filter(w=>w.length===1).length>2)continue
   const arr=a.r?side:groups
   const prev=arr.find(v=>v.r===a.r&&norm(v.text)===k&&Math.abs(a.y-v.y)<.09)
   if(prev){if(prev.conf<a.conf)Object.assign(prev,a,{text});continue}
   arr.push({...a,text})
  }
  const add=b=>{
   if(!b||!b.title||!/[a-z]{3}/i.test(b.title.replace(/&/g,'')))return
   const prev=spotted.find(v=>work(v.title)===work(b.title)&&(!b.author||!v.author||sameAuthor(v.author,b.author)))
   if(prev){if(!prev.author&&b.author)Object.assign(prev,b);return}
   if(spotted.length<35)spotted.push(b)
  }
  const shelf=[]
  for(let a of side.sort((a,b)=>a.y-b.y)){
   let row=shelf.find(v=>v[0].r===a.r&&Math.abs(v[0].y-a.y)<.55*Math.min(v[0].h,a.h))
   if(!row)shelf.push(row=[])
   if(!row.some(v=>has(norm(a.text),norm(v.text))||has(norm(v.text),norm(a.text))))row.push(a)
   else if(a.conf>row[0].conf)row[0]=a
  }
  for(const row of shelf){
   const b=guess(row.sort((a,b)=>a.x-b.x),index,true)
   if(b&&(b.known||row.some(v=>v.conf>=65&&norm(v.text).length>=5)))add(b)
  }
  const front=groups.filter(a=>a.conf>=42||short.test(norm(a.text))).sort((a,b)=>a.y-b.y||a.x-b.x)
  const cleanRows=rows.filter(a=>a.isolated&&a.conf>=12&&/[a-z]{3}/.test(norm(a.text)))
  const passes=[...new Set(cleanRows.map(a=>a.pass))]
  const picks=passes.map(pass=>{
   const pieces=cleanRows.filter(a=>a.pass===pass).map(a=>tidy(a.text))
   const raw=pieces.join(' ')
   const hit=best(raw,index)
   if(hit)return {...hit,raw:pieces.filter(s=>norm(s).split(' ').some(w=>w.length>=3&&has(norm(hit.title+' '+hit.author),w))).join(' / ')}
  }).filter(Boolean)
  const plain=guess(front,index,false)
  if(plain)picks.push(plain)
  const rank=b=>(b.known?5:0)+(b.author?4:0)+(b.adjusted?0:2)
  const frontBook=picks.sort((a,b)=>Number(!!collection(b.title))-Number(!!collection(a.title))||rank(b)-rank(a))[0]
  if(frontBook?.known||(!spotted.some(b=>b.known)&&front.some(a=>a.conf>=65&&norm(a.text).length>=4))){
   if(frontBook?.known&&spotted.every(b=>!b.known))spotted.length=0
   add(frontBook)
  }
  if(spotted.length===1&&number)spotted[0].isbn=number
  return {entries:spotted,raw}
 }
 function queries(entries){
  const q=[]
  for(let b of entries){
   const t=baseTitle(b.title),a=b.author.trim()
   if(!t)continue
   if(a)q.push(t+' '+a)
   q.push(t)
   if(norm(b.title)!==norm(t))q.push(b.title)
  }
  return [...new Set(q)].slice(0,90)
 }
 function outcome(entries,books,status){
  const outages=Object.entries(status).filter(([,s])=>/unavailable|quota|check your|partial|starter|omitted|updating|starting|timed out/i.test(s)).map(([name])=>name.replace(' Full View',''))
  const note=outages.length?'Limited access to '+outages.join(' and ')+'.':''
  if(!entries.length)return ['Couldn’t read the cover.','Enter the title below or try a closer photo.']
  if(books.length)return [books.length===1?'1 free book':books.length+' free books',note]
  if(Object.values(status).some(s=>/omitted unverified/i.test(s)))return ['Couldn’t verify a full copy.','A match turned up, but its reader couldn’t be verified. Try again.']
  if(status['Edition catalogue']||Object.values(status).every(s=>/unavailable|quota|check your/i.test(s)))return ['Couldn’t reach the catalogue.','Check your internet connection, then search again. Your corrections are still here.']
  if(entries.every(e=>e.uncertain&&!e.author&&e.lowConfidence))return ['Check the cover text.','Book Moth couldn’t confidently identify a title. '+note]
  return ['No free copies found.',note?'No match in the sources checked. '+note:'Check the title and author below.']
 }
 return {norm,key,variants,relation,collection,plan,compact,prepare,identify,parseLine,baseTitle,isbn,work,same,queries,outcome,close,surname,tidy,has,short,ignore,best,sameAuthor}
})()
if(typeof module!=='undefined')module.exports=Spot
