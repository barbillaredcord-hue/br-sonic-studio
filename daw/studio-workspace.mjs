const root=document.getElementById('result'),nav=document.getElementById('studioNav');
nav.addEventListener('click',event=>{
 const button=event.target.closest('button[data-view]');
 if(!button||!nav.contains(button))return;
 const view=button.dataset.view;
 root.dataset.workspace=view;
 for(const item of nav.querySelectorAll('button[data-view]'))item.setAttribute('aria-pressed',String(item===button));
 if(view==='project')document.getElementById('projectPanel').scrollIntoView({block:'start'});
 else nav.scrollIntoView({block:'start'});
});
