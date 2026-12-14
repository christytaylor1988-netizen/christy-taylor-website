'use strict'
// One local record per reader URL. Scans, cookies and catalogue keys are never saved.
const SavedBooks=(()=>{
 const key='bookmoth.mybooks.v1'
 const shelf=typeof module==='undefined'?Shelf:require('./session.js')
 function safeLink(url){
  try{
   const u=new URL(url)
   return u.protocol==='https:'&&!u.username&&!u.password&&/^(?:www\.gutenberg\.org|(?:books|play)\.google\.(?:com|co\.uk)|archive\.org|library\.oapen\.org|(?:media|www)\.getty\.edu|resources\.metmuseum\.org|www\.free-ebooks\.net|links\.freebooksapp\.org)$/.test(u.hostname)
  }catch{return false}
 }
 function read(storage){
  const records=JSON.parse(storage.getItem(key)||'[]')
  if(!Array.isArray(records))throw Error('Invalid saved list')
  return records.filter(v=>v&&safeLink(v.url)&&v.title&&v.source)
 }
 function save(storage,row,label,story,cover){
  const [source,title,author,url]=row
  if(!safeLink(url))throw Error('Unknown reader')
  const records=read(storage)
  if(records.some(v=>v.url===url))return records
  const item={source,title,author,url,label,story,access:shelf.method(row),cover:cover||shelf.edition(row)}
  records.unshift(item)
  storage.setItem(key,JSON.stringify(records))
  return records
 }
 function remove(storage,url){
  const next=read(storage).filter(v=>v.url!==url)
  storage.setItem(key,JSON.stringify(next))
  return next
 }
 return {save,read,remove}
})()
if(typeof module!=='undefined')module.exports=SavedBooks
