import {PPQ} from '../project/session.mjs';
import {DRUM_LANES,DRUM_BAR,DRUM_STEP} from '../project/drum-contract.mjs';
const $=id=>document.getElementById(id);
const hitsLabel=count=>count+(count===1?' golpe':' golpes');
export function createDrumUI({onEdit,getPosition}){
  let history=null,busy=false,clipId=null,selectedBar=0,lastPlaying=-1;
  const track=()=>history?.current.tracks.find(t=>t.type==='drum');
  const selected=()=>track()?.clips.find(c=>c.id===clipId);
  function render(){
    $('drumPanel').hidden=!history;if(!history)return;
    const t=track(),clips=t?.clips??[];
    if(!busy&&!clips.some(c=>c.id===clipId))clipId=clips[0]?.id??null;
    const c=selected(),bars=c?c.durationTicks/DRUM_BAR:1;
    $('drumPattern').replaceChildren(...clips.map((c,i)=>new Option('Patrón '+(i+1)+' · pulso '+Number((c.startTick/PPQ).toFixed(3)),c.id)));$('drumPattern').value=clipId??'';
    $('drumEditor').hidden=!c;$('drumNew').disabled=busy;$('drumPattern').disabled=busy||!c;
    for(const id of ['drumBars','drumBar','drumVelocity','drumMode','drumResize','drumDuplicate','drumClear','drumZoom'])$(id).disabled=busy||!c;
    if(!c){$('drumSummary').textContent='Sin patrones';$('drumPlayingStep').textContent='En espera';return}
    selectedBar=Math.min(selectedBar,bars-1);
    $('drumBars').value=String(bars);$('drumBar').replaceChildren(...Array.from({length:bars},(_,i)=>new Option('Compás '+(i+1),i)));$('drumBar').value=String(selectedBar);
    $('drumSummary').textContent=hitsLabel(c.notes.length)+' · '+bars+(bars===1?' compás':' compases');
    const overview=$('drumBarOverview');
    const counts=Array.from({length:bars},()=>0);
    for(const note of c.notes)counts[Math.floor(note.startTick/DRUM_BAR)]++;
    overview.replaceChildren(...counts.map((count,index)=>{
      const b=document.createElement('button');b.type='button';b.className='drum-bar-card';b.dataset.bar=String(index);b.disabled=busy;
      b.setAttribute('aria-pressed',String(index===selectedBar));
      const label=document.createElement('span'),detail=document.createElement('span');
      label.textContent='Compás '+(index+1);detail.textContent=hitsLabel(count);b.append(label,detail);
      b.onclick=()=>{selectedBar=index;render();$('drumScroll').scrollLeft=0};return b;
    }));
    $('drumBarSummary').textContent=hitsLabel(counts[selectedBar])+' · compás '+(selectedBar+1);
    const grid=$('drumGrid');grid.replaceChildren();lastPlaying=-2;$('drumPlayingStep').textContent='En espera';
    const header=document.createElement('div');header.className='drum-row drum-ruler';
    const label=document.createElement('span');label.textContent='Percusión';label.className='drum-corner';header.append(label);
    for(let i=0;i<16;i++){const h=document.createElement('span');h.textContent=String(i+1);h.dataset.step=String(selectedBar*16+i);h.className=i%4===0?'drum-beat-label':'drum-step-label';header.append(h)}grid.append(header);
    const hits=new Map(c.notes.map(n=>[n.pitch+':'+n.startTick,n]));
    for(const lane of DRUM_LANES){
      const row=document.createElement('div');row.className='drum-row';row.dataset.pitch=String(lane.pitch);
      const name=document.createElement('span');name.className='drum-lane-name';name.dataset.pitch=String(lane.pitch);
      const title=document.createElement('span'),count=document.createElement('span');title.className='drum-lane-title';title.textContent=lane.name;
      count.className='drum-lane-count';count.textContent=hitsLabel(c.notes.filter(n=>n.pitch===lane.pitch&&Math.floor(n.startTick/DRUM_BAR)===selectedBar).length);name.append(title,count);row.append(name);
      for(let i=0;i<16;i++){
        const step=selectedBar*16+i,n=hits.get(lane.pitch+':'+step*DRUM_STEP),b=document.createElement('button');b.type='button';b.className='drum-cell'+(n?' active':'')+(i%4===0?' beat':'');
        b.dataset.step=String(step);b.dataset.pitch=String(lane.pitch);b.dataset.velocity=String(n?.velocity??0);b.style.setProperty('--hit-level',((n?.velocity??0)/127*100)+'%');b.textContent=n?String(n.velocity):'';b.setAttribute('aria-label',lane.name+' · paso '+(step+1));b.setAttribute('aria-pressed',String(!!n));b.title=n?'Intensidad '+n.velocity:'Añadir golpe';b.disabled=busy;
        b.onclick=()=>{const velocity=n&&$('drumMode').value==='toggle'?0:Number($('drumVelocity').value);onEdit({type:'setDrumStep',clipId,pitch:lane.pitch,step,velocity})};row.append(b);
      }grid.append(row)
    }
  }
  $('drumNew').onclick=()=>{if(!history||busy)return;const clips=track()?.clips??[],bpm=history.current.tempoMap[0].bpm;const startTick=clips.length?Math.max(...clips.map(c=>c.startTick+c.durationTicks)):Math.round(getPosition()*bpm*PPQ/60);clipId=crypto.randomUUID();selectedBar=0;onEdit({type:'addDrumPattern',clipId,startTick,bars:1})};
  $('drumPattern').onchange=()=>{clipId=$('drumPattern').value;selectedBar=0;render()};
  $('drumBar').onchange=()=>{selectedBar=Number($('drumBar').value);render();$('drumScroll').scrollLeft=0};
  $('drumResize').onclick=()=>onEdit({type:'resizeDrumPattern',clipId,bars:Number($('drumBars').value)});
  $('drumDuplicate').onclick=()=>{const c=selected();if(!c)return;const id=crypto.randomUUID();clipId=id;selectedBar=0;onEdit({type:'copyClip',clipId:c.id,id,startTick:c.startTick+c.durationTicks})};
  $('drumClear').onclick=()=>onEdit({type:'clearDrumPattern',clipId});
  $('drumVelocity').oninput=()=>{$('drumVelocityValue').textContent=$('drumVelocity').value};
  const zoom=()=>{const width=$('drumZoom').value;$('drumGrid').style.setProperty('--drum-cell-width',width+'px');$('drumZoomValue').textContent=width+' px'};
  $('drumZoom').oninput=zoom;zoom();
  function playhead(seconds,playing){const c=selected();if(!c)return;const tick=seconds*history.current.tempoMap[0].bpm*PPQ/60-c.startTick,step=playing&&tick>=0&&tick<c.durationTicks?Math.floor(tick/DRUM_STEP):-1;if(step===lastPlaying)return;lastPlaying=step;$('drumPlayingStep').textContent=step<0?'En espera':'Compás '+(Math.floor(step/16)+1)+' · paso '+(step%16+1);
    for(const b of $('drumGrid').querySelectorAll('[data-step]'))b.classList.toggle('playing',Number(b.dataset.step)===step)}
  return {playhead,setHistory(h){history=h;clipId=null;selectedBar=0;render()},setBusy(v){busy=v;render()},render};
}
