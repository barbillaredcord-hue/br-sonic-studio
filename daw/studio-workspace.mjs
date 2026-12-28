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
const navButtons=()=>Array.from(nav.querySelectorAll('button[data-view]'));
function revealNavButton(button){
 const bounds=nav.getBoundingClientRect(),item=button.getBoundingClientRect();
 if(item.left<bounds.left)nav.scrollLeft-=bounds.left-item.left+4;
 else if(item.right>bounds.right)nav.scrollLeft+=item.right-bounds.right+4;
}
nav.addEventListener('keydown',event=>{
 const button=event.target.closest('button[data-view]');
 if(!button||!nav.contains(button)||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
 const items=navButtons(),index=items.indexOf(button);
 const next=event.key==='Home'?0:event.key==='End'?items.length-1:
  (index+(event.key==='ArrowRight'?1:-1)+items.length)%items.length;
 event.preventDefault();items[next].focus({preventScroll:true});revealNavButton(items[next]);
});
nav.addEventListener('click',event=>{
 const button=event.target.closest('button[data-view]');
 if(!button||!nav.contains(button))return;
 const view=button.dataset.view;
 root.dataset.workspace=view;
 for(const item of navButtons())item.setAttribute('aria-pressed',String(item===button));
 revealNavButton(button);
 if(view==='project')project.scrollIntoView({block:'start'});
 else root.scrollIntoView({block:'start'});
});

/* Keep native buttons and support spatial movement within the two note grids. */
for(const id of ['pianoGrid','drumGrid']){
 const grid=document.getElementById(id);
 grid.addEventListener('keydown',event=>{
  const cell=event.target.closest('button[data-step][data-pitch]');
  if(!cell||!grid.contains(cell)||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
  const row=cell.parentElement,rows=Array.from(grid.querySelectorAll('.'+(id==='pianoGrid'?'piano-row':'drum-row'))).filter(r=>r.querySelector('button[data-step]'));
  const cells=Array.from(row.querySelectorAll('button[data-step]')),column=cells.indexOf(cell),rowIndex=rows.indexOf(row);
  let next;
  if(event.key==='ArrowLeft')next=cells[column-1];
  if(event.key==='ArrowRight')next=cells[column+1];
  if(event.key==='Home')next=cells.find(c=>!c.disabled);
  if(event.key==='End')next=cells.filter(c=>!c.disabled).at(-1);
  if(event.key==='ArrowUp'||event.key==='ArrowDown'){
   const target=rows[rowIndex+(event.key==='ArrowUp'?-1:1)];
   next=target?.querySelectorAll('button[data-step]')[column];
  }
  event.preventDefault();
  if(next&&!next.disabled){next.focus({preventScroll:true});next.scrollIntoView({block:'nearest',inline:'nearest'})}
 });
}
