const root=document.getElementById('result'),nav=document.getElementById('studioNav');
const dock=document.getElementById('studioDock'),project=document.getElementById('projectPanel');
const homeAnchor=document.createComment('project-panel-home');
project.before(homeAnchor);
// Keep the same project DOM and its state, including existing listener bindings.
function placeProject(){
 if(root.style.display==='block'){
  if(project.parentElement!==root)root.append(project);
 }else if(project.parentElement===root)homeAnchor.after(project);
}
new MutationObserver(placeProject).observe(root,{attributes:true,attributeFilter:['style']});
placeProject();
if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{
 root.style.setProperty('--studio-dock-height',dock.offsetHeight+12+'px');
}).observe(dock);
nav.addEventListener('click',event=>{
 const button=event.target.closest('button[data-view]');
 if(!button||!nav.contains(button))return;
 const view=button.dataset.view;
 root.dataset.workspace=view;
 for(const item of nav.querySelectorAll('button[data-view]'))item.setAttribute('aria-pressed',String(item===button));
 if(view==='project')project.scrollIntoView({block:'start'});
 else root.scrollIntoView({block:'start'});
});
