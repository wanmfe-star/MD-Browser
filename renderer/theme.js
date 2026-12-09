(() => {
  const key='md-browser.theme';
  const media=matchMedia('(prefers-color-scheme: dark)');
  function apply(){let value;try{value=localStorage.getItem(key)}catch{}document.documentElement.dataset.theme=value|| (media.matches?'dark':'light');const b=document.querySelector('.theme-toggle');if(b){const dark=document.documentElement.dataset.theme==='dark';b.textContent=dark?'☀':'☾';b.title=b.ariaLabel=dark?'切换浅色主题':'切换深色主题';}dispatchEvent(new Event('md-theme-change'));}
  apply();addEventListener('storage',apply);media.addEventListener('change',apply);
  addEventListener('DOMContentLoaded',()=>{const host=document.querySelector('.sidebar-utilities');if(host){const b=document.createElement('button');b.className='theme-toggle';b.type='button';b.onclick=()=>{localStorage.setItem(key,document.documentElement.dataset.theme==='dark'?'light':'dark');apply()};host.append(b)}apply()});
})();
