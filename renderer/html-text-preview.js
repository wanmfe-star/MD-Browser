// Save only edited text ranges; never serialize the document or its styles.
window.htmlTextPreview = (host, source, changed) => {
  const frame=document.createElement('iframe');frame.title='HTML 预览 · 双击文字编辑';frame.setAttribute('sandbox','allow-same-origin');frame.referrerPolicy='no-referrer';
  const policy="default-src 'none'; style-src 'unsafe-inline'; img-src data: https: http:; font-src data:; form-action 'none'; base-uri 'none'";
  frame.srcdoc='<!doctype html><meta http-equiv="Content-Security-Policy" content="'+policy+'">'+source;
  const toggle=document.createElement('button');toggle.className='html-theme-mode';toggle.type='button';
  let follow=localStorage.getItem('md-browser.html-theme')!=='original';
  let themeStyle;
  function applyTheme(){
    if(!frame.isConnected)return;
    toggle.textContent=follow?'跟随主题':'原始配色';toggle.title='切换 HTML 预览配色（不修改文件）';toggle.setAttribute('aria-pressed',String(follow));
    if(!themeStyle)return;
    const dark=document.documentElement.dataset.theme==='dark',bg=dark?'#1F1E1C':'#F8F7F4',fg=dark?'#ECEBE8':'#1F1E1C',line=dark?'#535250':'#D9D7D4',soft=dark?'#292826':'#ECEBE8';
    themeStyle.textContent=follow?`
      :root{color-scheme:${dark?'dark':'light'}!important}
      html,body{background-color:${bg}!important;color:${fg}!important}
      body *:not(img):not(video):not(canvas):not(svg):not(svg *){color:${fg}!important;background-color:transparent!important;border-color:${line}!important;text-shadow:none!important;box-shadow:none!important}
      body :is(pre,code,th,blockquote){background-color:${soft}!important}
      body a{color:${dark?'#ADC9F5':'#31578A'}!important;text-decoration:underline}
      ::selection{background:${dark?'#535250':'#D9D7D4'};color:${fg}}
    `:'';
  }
  toggle.onclick=()=>{follow=!follow;localStorage.setItem('md-browser.html-theme',follow?'follow':'original');applyTheme();};
  window.htmlPreviewThemeUpdate=applyTheme;
  frame.onload=()=>{
    const doc=frame.contentDocument;if(!doc)return;
    themeStyle=doc.createElement('style');doc.head.append(themeStyle);applyTheme();
    const decode=raw=>{const e=document.createElement('textarea');e.innerHTML=raw;return e.value;};
    const tokens=[];
    const re=/<!--[\s\S]*?-->|<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>|<(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</gi;
    for(const m of source.matchAll(re)){if(!m[0].startsWith('<'))tokens.push({start:m.index,end:m.index+m[0].length,text:decode(m[0])});}
    const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT),map=new WeakMap();let node,index=0;
    while(node=walker.nextNode()){
      if(!node.textContent.trim()||node.parentElement.closest('script,style,textarea,title,select,svg'))continue;
      const found=tokens.findIndex((t,i)=>i>=index&&t.text===node.textContent);if(found<0)continue;
      map.set(node,tokens[found]);index=found+1;
    }
    const edits=new Map();
    function save(token,value){edits.set(token,value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'));let result=source;for(const [t,v]of [...edits].sort((a,b)=>b[0].start-a[0].start))result=result.slice(0,t.start)+v+result.slice(t.end);changed(result);}
    doc.addEventListener('click',e=>{if(e.target.closest('a,button,input'))e.preventDefault();},true);
    doc.addEventListener('submit',e=>e.preventDefault(),true);
    const selectionMenu = () => {
      const selection = doc.getSelection();
      if (!selection?.rangeCount || selection.isCollapsed) {
        window.htmlSelectionActions?.(frame, '', null);
        return;
      }
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      const bounds = frame.getBoundingClientRect();
      window.htmlSelectionActions?.(frame, selection.toString(), {
        left: bounds.left + rect.left, top: bounds.top + rect.top, width: rect.width
      });
    };
    doc.addEventListener('selectionchange', selectionMenu);
    doc.addEventListener('scroll', selectionMenu, true);
    doc.addEventListener('dblclick', event => {
      const range = doc.caretRangeFromPoint(event.clientX, event.clientY);
      const text = range?.startContainer;
      const token = map.get(text);
      if (!token) return;
      event.preventDefault();
      doc.getSelection().removeAllRanges();
      const anchor = doc.createRange();
      anchor.selectNodeContents(text);
      const rect = anchor.getBoundingClientRect();
      const bounds = frame.getBoundingClientRect();
      const field = document.createElement('textarea');
      field.className = 'html-inline-editor';
      field.setAttribute('aria-label', '编辑 HTML 文字');
      field.value = text.textContent;
      const width = Math.min(innerWidth - 16, Math.max(200, rect.width + 24));
      field.style.width = width + 'px';
      field.style.left = Math.max(8, Math.min(innerWidth - width - 8, bounds.left + rect.left)) + 'px';
      field.style.top = Math.max(8, Math.min(innerHeight - 80, bounds.top + rect.top)) + 'px';
      host.append(field);
      field.focus();
      field.select();
      field.oninput = () => {
        text.textContent = field.value;
        save(token, field.value);
      };
      field.onblur = () => field.remove();
      field.onkeydown = key => {
        if (key.key === 'Enter' && !key.isComposing && !key.shiftKey) {
          key.preventDefault();
          field.blur();
        }
      };
    });
  };
  host.replaceChildren(frame,toggle);applyTheme();
};

window.addEventListener("md-theme-change",()=>window.htmlPreviewThemeUpdate?.());
