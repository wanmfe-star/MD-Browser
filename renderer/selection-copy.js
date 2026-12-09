(() => {
  const button=document.createElement('div');button.className='selection-copy selection-actions';button.setAttribute('role','toolbar');button.setAttribute('aria-label','选中文字操作');button.hidden=true;
  const copy=document.createElement('button');copy.textContent='复制';const dictionary=document.createElement('button');dictionary.textContent='查字典';dictionary.hidden=true;const ai=document.createElement('button');ai.textContent='AI';ai.onclick=()=>{const value=text;button.hidden=true;window.aiSelection?.(value);};button.append(copy,dictionary,ai);document.body.append(button);
  let text='',point=null;
  let annotate=null,htmlFrame=null;
  const markButtons=['高亮','下划线','取消标记'].map((label,index)=>{
    const action=document.createElement('button');action.type='button';action.textContent=label;action.hidden=true;
    action.dataset.htmlMark=['highlight','underline','clear'][index];
    action.onclick=()=>{const apply=annotate;button.hidden=true;apply?.(action.dataset.htmlMark);};
    button.insertBefore(action,dictionary);return action;
  });
  const aiInput=()=>document.activeElement?.matches('.ai-compose textarea')?document.activeElement:null;
  const inAI=()=>!!aiInput()||!!getSelection()?.anchorNode?.parentElement?.closest('.ai-messages');
  function selected(){
    if(inAI()&&document.getElementById('aiWindow')?.hidden)return '';
    const input=aiInput();if(input)return input.value.slice(input.selectionStart,input.selectionEnd);
    if(document.activeElement===editorEl)return editorEl.value.slice(editorEl.selectionStart,editorEl.selectionEnd);
    const selection=getSelection();if(!selection.rangeCount||selection.isCollapsed)return '';
    const range=selection.getRangeAt(0),root=range.commonAncestorContainer.parentElement;
    if(!root?.closest('#preview,#wordPage,.textLayer,.ai-messages'))return '';
    if(inAI()&&!root.closest('.ai-messages'))return '';
    return selection.toString();
  }
  function update(){
    // Parent selectionchange may arrive after the iframe selection event.
    // Keep the HTML toolbar while focus and the selection remain in that frame.
    if(htmlFrame?.isConnected&&document.activeElement===htmlFrame&&htmlFrame.contentDocument?.getSelection()?.toString())return;
    annotate=null;markButtons.forEach(action=>action.hidden=true);
    text=selected();const aiSelection=inAI();if(!text||(!aiSelection&&(window.browserPane?.inspect().showing||window.dictionaryLookup?.isOpen()))){button.hidden=true;return;}
    if(document.activeElement!==editorEl&&getSelection().anchorNode?.parentElement?.closest('.textLayer')){button.hidden=true;return;}
    const input=aiInput()||(document.activeElement===editorEl?editorEl:null);
    let rect=input?input.getBoundingClientRect():getSelection().getRangeAt(0).getBoundingClientRect();
    const x=input&&point?point.x:rect.left+rect.width/2,y=input&&point?point.y:rect.top;
    button.classList.toggle('ai-selection-copy',aiSelection);ai.hidden=aiSelection;
    dictionary.hidden=aiSelection||!window.dictionaryLookup?.canLookup(text);button.hidden=false;button.style.left=Math.max(8,Math.min(innerWidth-button.offsetWidth-8,x))+'px';button.style.top=Math.max(8,Math.min(innerHeight-button.offsetHeight-8,y-button.offsetHeight-8))+'px';
  }
  window.htmlSelectionActions = (frame, value, rect, mark) => {
    if (!frame.isConnected) return;
    htmlFrame=value?frame:null;
    annotate=mark;markButtons.forEach(action=>action.hidden=!mark);
    text = value;
    button.hidden = !text;
    if (!text) return;
    ai.hidden = false;
    dictionary.hidden = !window.dictionaryLookup?.canLookup(text);
    button.classList.remove('ai-selection-copy');
    button.style.left = Math.max(8, Math.min(innerWidth-button.offsetWidth-8, rect.left+rect.width/2))+'px';
    button.style.top = Math.max(8, rect.top-button.offsetHeight-8)+'px';
  };
  button.addEventListener('mousedown',event=>event.preventDefault());
  copy.onclick=async()=>{const result=await window.mdAPI.copyText(text);if(result.ok){button.hidden=true;setStatus('已复制所选文字');}else setStatus('复制失败：'+result.error,'error');};
  dictionary.onclick=()=>{const rect=button.getBoundingClientRect();button.hidden=true;window.dictionaryLookup.show(text,rect);};
  document.addEventListener('pointerdown',event=>{if(!button.contains(event.target)){button.hidden=true;htmlFrame=null;}});
  document.addEventListener('pointerup',event=>{if(button.contains(event.target))return;point={x:event.clientX,y:event.clientY};requestAnimationFrame(update);});
  document.addEventListener('selectionchange',()=>requestAnimationFrame(update));
  document.addEventListener('scroll',()=>button.hidden=true,true);
  window.addEventListener('resize',()=>button.hidden=true);
  // The assistant is created after this script; watch visibility changes via its parent.
  new MutationObserver(records=>{if(records.some(r=>r.target.id==='aiWindow'&&r.target.hidden)&&button.classList.contains('ai-selection-copy'))button.hidden=true;}).observe(document.body,{subtree:true,attributes:true,attributeFilter:['hidden']});
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape')button.hidden=true;
    if((event.ctrlKey||event.metaKey)&&!event.altKey&&event.key.toLowerCase()==='c'){
      const value=selected();if(value){event.preventDefault();window.mdAPI.copyText(value).then(result=>{if(!result.ok)setStatus('复制失败：'+result.error,'error');});}
    }
  });
})();
