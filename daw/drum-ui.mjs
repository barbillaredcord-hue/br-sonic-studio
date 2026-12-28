import {PPQ} from '../project/session.mjs';
import {DRUM_LANES,DRUM_BAR,DRUM_STEP} from '../project/drum-contract.mjs';
const $=id=>document.getElementById(id);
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
    for(const id of ['drumBars','drumBar','drumVelocity','drumMode','drumResize','drumDuplicate','drumClear'])$(id).disabled=busy||!c;
    if(!c){$('drumSummary').textContent='';return}
    selectedBar=Math.min(selectedBar,bars-1);
    $('drumBars').value=String(bars);$('drumBar').replaceChildren(...Array.from({length:bars},(_,i)=>new Option('Compás '+(i+1),i)));$('drumBar').value=String(selectedBar);
    $('drumSummary').textContent=c.notes.length+' golpes · '+bars+(bars===1?' compás':' compases');
    const grid=$('drumGrid');grid.replaceChildren();lastPlaying=-1;
    const header=document.createElement('div');header.className='drum-row';
    const label=document.createElement('span');label.textContent='Percusión';header.append(label);
    for(let i=0;i<16;i++){const h=document.createElement('span');h.textContent=String(i+1);header.append(h)}grid.append(header);
    const hits=new Map(c.notes.map(n=>[n.pitch+':'+n.startTick,n]));
    for(const lane of DRUM_LANES){
      const row=document.createElement('div');row.className='drum-row';const name=document.createElement('span');name.textContent=lane.name;row.append(name);
      for(let i=0;i<16;i++){
        const step=selectedBar*16+i,n=hits.get(lane.pitch+':'+step*DRUM_STEP),b=document.createElement('button');b.type='button';b.className='drum-cell'+(n?' active':'')+(i%4===0?' beat':'');
        b.dataset.step=String(step);b.textContent=n?String(n.velocity):'';b.setAttribute('aria-label',lane.name+' · paso '+(step+1));b.setAttribute('aria-pressed',String(!!n));b.title=n?'Intensidad '+n.velocity:'Añadir golpe';b.disabled=busy;
        b.onclick=()=>{const velocity=n&&$('drumMode').value==='toggle'?0:Number($('drumVelocity').value);onEdit({type:'setDrumStep',clipId,pitch:lane.pitch,step,velocity})};row.append(b);
      }grid.append(row)
    }
  }
  $('drumNew').onclick=()=>{if(!history||busy)return;const clips=track()?.clips??[],bpm=history.current.tempoMap[0].bpm;const startTick=clips.length?Math.max(...clips.map(c=>c.startTick+c.durationTicks)):Math.round(getPosition()*bpm*PPQ/60);clipId=crypto.randomUUID();selectedBar=0;onEdit({type:'addDrumPattern',clipId,startTick,bars:1})};
  $('drumPattern').onchange=()=>{clipId=$('drumPattern').value;selectedBar=0;render()};
  $('drumBar').onchange=()=>{selectedBar=Number($('drumBar').value);render()};
  $('drumResize').onclick=()=>onEdit({type:'resizeDrumPattern',clipId,bars:Number($('drumBars').value)});
  $('drumDuplicate').onclick=()=>{const c=selected();if(!c)return;const id=crypto.randomUUID();clipId=id;selectedBar=0;onEdit({type:'copyClip',clipId:c.id,id,startTick:c.startTick+c.durationTicks})};
  $('drumClear').onclick=()=>onEdit({type:'clearDrumPattern',clipId});
  $('drumVelocity').oninput=()=>{$('drumVelocityValue').textContent=$('drumVelocity').value};
  function playhead(seconds,playing){const c=selected();if(!c)return;const tick=seconds*history.current.tempoMap[0].bpm*PPQ/60-c.startTick,step=playing&&tick>=0&&tick<c.durationTicks?Math.floor(tick/DRUM_STEP):-1;if(step===lastPlaying)return;lastPlaying=step;for(const b of $('drumGrid').querySelectorAll('button'))b.classList.toggle('playing',Number(b.dataset.step)===step)}
  return {playhead,setHistory(h){history=h;clipId=null;selectedBar=0;render()},setBusy(v){busy=v;render()},render};
}
