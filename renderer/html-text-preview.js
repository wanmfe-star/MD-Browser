// Patch source text and our own annotation spans; never serialize the page DOM.
function htmlAnnotationSource(source,decode){
  const tokens=[],removed=[],spans=[];
  const re=/<!--[\s\S]*?-->|<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>|<(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</gi;
  for(const match of source.matchAll(re)){
    const raw=match[0],start=match.index,end=start+raw.length;
    if(/^<span\b/i.test(raw)){
      const attributes=[...raw.matchAll(/\s+([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)];
      const attribute=attributes.find(item=>item[1].toLowerCase()==='data-md-browser-mark');
      const owned=attribute&&(attribute[2]??attribute[3]??attribute[4]);
      const flags=['highlight','underline','highlight underline'].includes(owned)?(owned.includes('highlight')?1:0)|(owned.includes('underline')?2:0):0;
      spans.push(flags);if(flags)removed.push({start,end,value:''});
    }else if(/^<\/span\s*>/i.test(raw)){
      if(spans.pop())removed.push({start,end,value:''});
    }else if(!raw.startsWith('<')){
      const flags=spans.reduce((value,flag)=>value|flag,0),text=decode(raw);
      tokens.push({start,end,text,flags,parts:[{text,flags}],dirty:false});
    }
  }
  const escape=text=>text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  function renderPart({text,flags}){
    if(!text)return '';
    if(!flags)return escape(text);
    const kinds=[flags&1?'highlight':'',flags&2?'underline':''].filter(Boolean).join(' ');
    const style=(flags&1?'background-color:#ffe58f!important;color:#27231a!important;':'')+(flags&2?'text-decoration-line:underline!important;text-decoration-color:#d48806!important;text-decoration-thickness:2px!important;text-underline-offset:3px!important;':'');
    return '<span data-md-browser-mark="'+kinds+'" style="'+style+'">'+escape(text)+'</span>';
  }
  return {tokens,save(token,value){token.text=value;token.parts=[{text:value,flags:token.flags}];token.dirty=true;},
    mark(token,start,end,kind){
      const flags=kind==='clear'?0:token.flags|(kind==='highlight'?1:2);
      token.parts=[{text:token.text.slice(0,start),flags:token.flags},{text:token.text.slice(start,end),flags},{text:token.text.slice(end),flags:token.flags}];token.dirty=true;
    },render(){
      const patches=[...removed,...tokens.filter(t=>t.flags||t.dirty).map(t=>({start:t.start,end:t.end,value:t.parts.map(renderPart).join('')}))];
      let result=source;for(const patch of patches.sort((a,b)=>b.start-a.start))result=result.slice(0,patch.start)+patch.value+result.slice(patch.end);
      return result;
    }
  };
}
window.htmlTextPreview = (host, source, changed, position) => {
  const frame=document.createElement('iframe');frame.title='HTML 预览 · 双击文字编辑';frame.setAttribute('sandbox','allow-same-origin');frame.referrerPolicy='no-referrer';
  const policy="default-src 'none'; style-src 'unsafe-inline'; img-src data: https: http:; font-src data:; form-action 'none'; base-uri 'none'";
  frame.srcdoc='<!doctype html><meta http-equiv="Content-Security-Policy" content="'+policy+'">'+source;
  const toggle=document.createElement('button');toggle.className='html-theme-mode';toggle.type='button';
  const zoomControls=document.createElement('div');zoomControls.className='html-zoom-controls';zoomControls.setAttribute('role','group');zoomControls.setAttribute('aria-label','HTML 页面缩放');
  const zoomOut=document.createElement('button'),zoomReset=document.createElement('button'),zoomIn=document.createElement('button');
  for(const button of [zoomOut,zoomReset,zoomIn])button.type='button';
  zoomOut.textContent='−';zoomOut.title='缩小页面';zoomOut.setAttribute('aria-label','缩小页面');
  zoomIn.textContent='＋';zoomIn.title='放大页面';zoomIn.setAttribute('aria-label','放大页面');
  zoomReset.title='恢复 100%';zoomReset.setAttribute('aria-label','恢复页面缩放为 100%');
  zoomControls.append(zoomOut,zoomReset,zoomIn);
  const zoomKey='md-browser.html-zoom';
  let storedZoom;try{storedZoom=Number(localStorage.getItem(zoomKey));}catch{}
  let zoom=Number.isFinite(storedZoom)&&storedZoom>0?Math.max(.25,Math.min(3,storedZoom)):1;
  let updateSelection=()=>{};
  function applyZoom(value,x,y){
    const next=Math.round(Math.max(.25,Math.min(3,value))*100)/100;
    const doc=frame.contentDocument,scroll=doc?.scrollingElement;
    const anchorX=x??frame.clientWidth/2,anchorY=y??frame.clientHeight/2;
    const left=scroll?.scrollLeft||0,top=scroll?.scrollTop||0,ratio=next/zoom;
    if(next!==zoom){const editor=host.querySelector('.html-inline-editor');editor?.blur();editor?.remove();}
    zoom=next;
    if(doc?.documentElement)doc.documentElement.style.setProperty('zoom',String(zoom),'important');
    if(scroll){scroll.scrollLeft=(left+anchorX)*ratio-anchorX;scroll.scrollTop=(top+anchorY)*ratio-anchorY;}
    zoomReset.textContent=Math.round(zoom*100)+'%';zoomOut.disabled=zoom<=.25;zoomIn.disabled=zoom>=3;
    try{localStorage.setItem(zoomKey,String(zoom));}catch{}
    updateSelection();
  }
  zoomOut.onclick=()=>applyZoom(zoom-.1);zoomIn.onclick=()=>applyZoom(zoom+.1);zoomReset.onclick=()=>applyZoom(1);
  function zoomWheel(event){
    if(!event.ctrlKey)return;
    event.preventDefault();event.stopPropagation();
    const inFrame=event.currentTarget===frame.contentDocument;
    applyZoom(zoom+window.viewZoom.delta(event,frame),inFrame?event.clientX:undefined,inFrame?event.clientY:undefined);
  }
  zoomControls.addEventListener('wheel',zoomWheel,{passive:false});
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
    doc.addEventListener('wheel',zoomWheel,{passive:false,capture:true});applyZoom(zoom);
    themeStyle=doc.createElement('style');doc.head.append(themeStyle);applyTheme();
    const decode=raw=>{const e=document.createElement('textarea');e.innerHTML=raw;return e.value;};
    const annotations=htmlAnnotationSource(source,decode),tokens=annotations.tokens;
    const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT),map=new WeakMap();let node,index=0;
    while(node=walker.nextNode()){
      if(!node.textContent.trim()||node.parentElement.closest('script,style,textarea,title,select,svg'))continue;
      const found=tokens.findIndex((t,i)=>i>=index&&t.text===node.textContent);if(found<0)continue;
      map.set(node,tokens[found]);index=found+1;
    }
    function save(token,value){annotations.save(token,value);changed(annotations.render());}
    function selectedParts(range){
      const parts=[],selected=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT);let text;
      while(text=selected.nextNode()){
        const token=map.get(text);if(!token||!range.intersectsNode(text))continue;
        const part=doc.createRange();part.selectNodeContents(text);
        if(range.compareBoundaryPoints(Range.START_TO_START,part)>0)part.setStart(range.startContainer,range.startOffset);
        if(range.compareBoundaryPoints(Range.END_TO_END,part)<0)part.setEnd(range.endContainer,range.endOffset);
        if(!part.toString())continue;
        parts.push({token,start:part.startContainer===text?part.startOffset:0,end:part.endContainer===text?part.endOffset:text.length});
      }
      return parts;
    }
    function markSelection(range,kind){
      if(!frame.isConnected||!['highlight','underline','clear'].includes(kind))return;
      const parts=selectedParts(range);if(!parts.length)return;
      for(const {token,start,end}of parts)annotations.mark(token,start,end,kind);
      const result=annotations.render(),scroll=doc.scrollingElement;
      changed(result);
      window.htmlSelectionActions?.(frame,'',null);
      window.htmlTextPreview(host,result,changed,{left:scroll.scrollLeft,top:scroll.scrollTop});
    }
    doc.addEventListener('click',e=>{if(e.target.closest('a,button,input'))e.preventDefault();},true);
    doc.addEventListener('submit',e=>e.preventDefault(),true);
    const selectionMenu = () => {
      const selection = doc.getSelection();
      if (!selection?.rangeCount || selection.isCollapsed) {
        window.htmlSelectionActions?.(frame, '', null);
        return;
      }
      const range=selection.getRangeAt(0).cloneRange(),parts=selectedParts(range);
      const rect = range.getBoundingClientRect();
      const bounds = frame.getBoundingClientRect();
      window.htmlSelectionActions?.(frame, selection.toString(), {
        left: bounds.left + rect.left, top: bounds.top + rect.top, width: rect.width
      },parts.length?kind=>markSelection(range,kind):null);
    };
    doc.addEventListener('selectionchange', selectionMenu);
    doc.addEventListener('scroll', selectionMenu, true);
    updateSelection=selectionMenu;
    if(position){doc.scrollingElement.scrollLeft=position.left;doc.scrollingElement.scrollTop=position.top;}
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
      field.addEventListener('wheel',zoomWheel,{passive:false});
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
  host.replaceChildren(frame,toggle,zoomControls);applyTheme();
};

window.addEventListener("md-theme-change",()=>window.htmlPreviewThemeUpdate?.());
