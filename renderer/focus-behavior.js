window.openQuietDialog = dialog => {
  dialog.setAttribute('tabindex', '-1');
  dialog.showModal();
  dialog.focus({preventScroll:true});
};
if (!window.isPaneChild && /Mac/.test(navigator.platform)) {
  document.documentElement.classList.add('mac-window');
  addEventListener('DOMContentLoaded',()=>{
    if (!document.querySelector('.layout')) return;
    const bar=document.createElement('div');bar.className='window-drag-strip';bar.setAttribute('aria-hidden','true');document.body.prepend(bar);
  });
}
