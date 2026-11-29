/* A classic script intentionally runs even when a file:// module would fail. */
(() => {
  const fail = message => {
    const box = document.createElement('div');
    box.setAttribute('role', 'alert');
    box.style.cssText = 'position:relative;z-index:1000;padding:16px;background:#fff5de;color:#592b2b;font:16px/1.5 system-ui;border:2px solid #a65d3e';
    box.textContent = message;
    document.body.prepend(box);
  };
  if (location.protocol === 'file:') {
    fail('To open MIDIum, double-click START.command in the preview folder. The piano roll and audio need the included local server; opening index.html directly cannot start them reliably.');
    return;
  }
  import('./shared/app.js?v=v033').then(() => {
    document.documentElement.dataset.midiumReady = 'true';
  }).catch(error => {
    console.error('MIDIum startup failed', error);
    fail('MIDIum could not start: ' + error.message + '. Keep this preview folder intact and open START.command again.');
  });
})();
