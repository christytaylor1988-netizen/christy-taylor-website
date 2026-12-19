export function installOffline(){
 if(new URLSearchParams(location.search).get('development')==='1')return;
 const message=document.createElement('p');message.className='v02-offline';message.setAttribute('role','status');document.getElementById('help').append(message);
 if(!('serviceWorker'in navigator)||!window.isSecureContext){message.textContent='Offline app storage is unavailable here. Use HTTPS or the included localhost preview.';return;}
 message.textContent='Preparing offline app… Instrument downloads are separate.';
 navigator.serviceWorker.register(new URL('../sw.js',import.meta.url),{scope:new URL('../',import.meta.url).pathname,updateViaCache:'none'}).then(reg=>{
  const update=()=>{message.textContent=reg.waiting?'Applying update…':reg.active?'App saved for offline use. Installed instruments work offline; browser storage may be cleared by the device.':'Preparing offline app… Keep this tab open until ready.';};update();
  const watch=worker=>worker?.addEventListener('statechange',()=>{
   if(worker.state==='redundant'&&!reg.active)message.textContent='Offline preparation failed. Reopen while connected to retry.';
   else update();
  });
  watch(reg.installing||reg.waiting);
  reg.addEventListener('updatefound',()=>watch(reg.installing));
  navigator.serviceWorker.addEventListener('controllerchange',update);
 }).catch(()=>{message.textContent='Offline preparation failed. Keep the preview folder intact and reopen to retry.';});
}
