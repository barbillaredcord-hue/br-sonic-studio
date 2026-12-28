import {PPQ,SAMPLE_RATE} from '../project/session.mjs';
import {timelineDuration,snapTick} from './timeline.mjs';
const $=id=>document.getElementById(id);
const decimal=n=>String(Number(n.toFixed(5)));
export function createTimelineUI({onEdit,onUndo,onRedo,onSeek,getPosition=()=>0}){
  let history=null,trackId=null,clipId=null,busy=false,lastPosition=0,follow=false;
  const trackType={audio:'Audio',midi:'MIDI',drum:'Drums'};
  const arrangementBeats=()=>Math.max(4,Math.ceil(Math.max(0,...(history?.current.tracks.flatMap(t=>t.clips)??[]).map(c=>(c.startTick+c.durationTicks)/PPQ))/4)*4);
  const labelWidth=()=>parseFloat(getComputedStyle($('timelineScroll')).getPropertyValue('--timeline-label-width'))||112;
  function updatePlayhead(seconds,allowFollow=true){
    if(!history||!Number.isFinite(seconds))return;
    lastPosition=seconds;
    const x=seconds*history.current.tempoMap[0].bpm/60*px(),scroll=$('timelineScroll');
    for(const p of $('timelineGrid').querySelectorAll('.timeline-playhead'))p.style.left=x+'px';
    if(!allowFollow||!follow||!scroll.clientWidth)return;
    const visibleWidth=scroll.clientWidth-labelWidth();
    if(visibleWidth>0&&(x<scroll.scrollLeft||x>scroll.scrollLeft+visibleWidth*.85)){
      scroll.scrollLeft=Math.max(0,x-visibleWidth*.2);
    }
  }
  const clip=()=>history?.current.tracks.flatMap(t=>t.clips).find(c=>c.id===clipId);
  const grid=()=>Number($('snapGrid').value);
  const px=()=>Number($('timelineZoom').value);
  function option(id,name){const e=document.createElement('option');e.value=id;e.textContent=name;return e}
  function el(tag,cls,text){const e=document.createElement(tag);e.className=cls;if(text!==undefined)e.textContent=text;return e}
  function setHistory(h){history=h;lastPosition=0;trackId=h?.current.tracks[0]?.id??null;clipId=h?.current.tracks.flatMap(t=>t.clips)[0]?.id??null;render()}
  function chooseClip(id){clipId=id;const c=clip();if(c)trackId=c.trackId;render()}
  function render(){
    $('timelinePanel').hidden=!history;if(!history)return;
    const s=history.current,tracks=s.tracks,clips=tracks.flatMap(t=>t.clips);
    if(!tracks.some(t=>t.id===trackId))trackId=tracks[0]?.id??null;
    if(!clips.some(c=>c.id===clipId))clipId=clips[0]?.id??null;
    const t=tracks.find(t=>t.id===trackId),c=clip(),ct=tracks.find(t=>t.id===c?.trackId),zoom=px(),beats=arrangementBeats(),width=Math.max(1,(beats+1)*zoom,$('timelineScroll').clientWidth-labelWidth());
    $('timelineSummary').textContent=tracks.length+' pistas · '+clips.length+' clips · '+decimal(timelineDuration(s))+' s';
    $('selectedTrack').replaceChildren(...tracks.map(t=>option(t.id,t.name)));$('selectedTrack').value=trackId??'';
    $('selectedClip').replaceChildren(option('','Selecciona un clip'),...clips.map((c,i)=>option(c.id,'Clip '+(i+1)+' · '+tracks.find(t=>t.id===c.trackId).name)));$('selectedClip').value=clipId??'';
    $('clipTarget').replaceChildren(...tracks.filter(t=>t.type===ct?.type).map(t=>option(t.id,t.name)));$('clipTarget').value=c?.trackId??'';
    $('trackName').value=t?.name??'';$('clipPosition').value=c?decimal(c.startTick/PPQ):'';$('clipLength').value=c?decimal(c.durationTicks/PPQ):'';$('clipOffset').value=c&&ct?.type==='audio'?decimal(c.sourceOffsetFrames/SAMPLE_RATE):'';
    $('timelineZoomValue').textContent=zoom+' px/pulso';
    const g=$('timelineGrid');g.style.setProperty('--beat-px',zoom+'px');g.style.setProperty('--bar-px',4*zoom+'px');g.replaceChildren();
    const rulerRow=el('div','timeline-ruler-row'),corner=el('div','timeline-ruler-corner','Pistas');
    rulerRow.append(corner);
    const ruler=el('div','timeline-ruler');ruler.style.width=width+'px';ruler.title='Pulsa la regla para situar el cursor';
    const step=zoom<8?16:zoom<12?8:4;
    for(let i=0;i<=beats;i+=step){const mark=el('span','timeline-mark',String(i/4+1));mark.style.left=i*zoom+'px';ruler.append(mark)}
    ruler.append(el('div','timeline-playhead'));
    ruler.onclick=e=>{if(!busy){const pos=Math.max(0,(e.clientX-ruler.getBoundingClientRect().left)/zoom);onSeek(pos*60/s.tempoMap[0].bpm)}};
    rulerRow.append(ruler);g.append(rulerRow);
    if(!tracks.length)g.append(el('p','arrangement-empty','Sin pistas. Añade una pista de audio o crea un clip MIDI o un patrón Drums desde su módulo.'));
    tracks.forEach((track,i)=>{
      const row=el('div','timeline-track'+(track.id===trackId?' track-selected':'')),name=el('button','timeline-track-name');
      name.type='button';name.title=track.name;name.disabled=busy;name.dataset.trackType=track.type;
      name.setAttribute('aria-label',track.name+' · '+(trackType[track.type]??track.type));
      name.setAttribute('aria-pressed',String(track.id===trackId));
      name.append(el('span','timeline-track-kind',trackType[track.type]??track.type),el('span','timeline-track-title',track.name));
      name.onclick=()=>{trackId=track.id;render()};row.append(name);
      const lane=el('div','timeline-lane');lane.style.width=width+'px';
      for(const c of track.clips){
        const btn=el('button','timeline-clip'+(c.id===clipId?' selected':''),(track.type==='drum'?'Patrón ':track.type==='midi'?'MIDI ':'Clip ')+(clips.indexOf(c)+1));btn.type='button';btn.setAttribute('aria-label','Clip '+(clips.indexOf(c)+1)+' de '+track.name);btn.setAttribute('aria-pressed',String(c.id===clipId));if(track.type==='midi')btn.classList.add('midi-clip');if(track.type==='drum')btn.classList.add('drum-clip');btn.style.left=c.startTick/PPQ*zoom+'px';btn.style.width=Math.max(4,c.durationTicks/PPQ*zoom)+'px';
        btn.title=track.name+' · '+decimal(c.durationTicks/PPQ)+' pulsos';
        btn.dataset.clipType=track.type;
        btn.append(el('span','timeline-clip-duration',decimal(c.durationTicks/PPQ)+' pulsos'));btn.disabled=busy;btn.onclick=()=>chooseClip(c.id);
        let drag=null;
        btn.onpointerdown=e=>{if(e.pointerType==='mouse'&&e.button===0&&!busy){drag={x:e.clientX,start:c.startTick};btn.setPointerCapture(e.pointerId)}};
        btn.onpointerup=e=>{if(!drag)return;const dx=e.clientX-drag.x;drag=null;if(Math.abs(dx)>5){e.preventDefault();onEdit({type:'moveClip',clipId:c.id,trackId:track.id,startTick:c.startTick+dx/zoom*PPQ,grid:grid()})}};
        btn.onpointercancel=()=>{drag=null};lane.append(btn);
      }
      const cursor=el('div','timeline-playhead');lane.append(cursor);row.append(lane);g.append(row);
    });
    updatePlayhead(lastPosition,false);
    for(const id of ['addTrack','timelineZoom','snapGrid','selectedTrack','selectedClip','timelineFit'])$(id).disabled=busy;
    $('undoEdit').disabled=busy||!history.past.length;$('redoEdit').disabled=busy||!history.future.length;
    for(const id of ['trackName','renameTrack','removeTrack','trackUp','trackDown'])$(id).disabled=busy||!t;
    if(t){$('trackUp').disabled=busy||tracks.indexOf(t)===0;$('trackDown').disabled=busy||tracks.indexOf(t)===tracks.length-1}
    for(const id of ['clipPosition','clipLength','clipOffset','clipTarget','applyClip','copyClip','splitClip','removeClip'])$(id).disabled=busy||!c;
    $('clipOffset').disabled=busy||!c||ct?.type!=='audio';$('splitClip').disabled=busy||!c||ct?.type!=='audio';
  }
  $('timelineZoom').oninput=render;
  $('timelineFit').onclick=()=>{
    if(!history||busy)return;
    const slider=$('timelineZoom'),available=$('timelineScroll').clientWidth-labelWidth();
    slider.value=String(Math.max(Number(slider.min),Math.min(Number(slider.max),Math.floor(available/(arrangementBeats()+1)))));
    render();$('timelineScroll').scrollLeft=0;
  };
  $('timelineFollow').onclick=()=>{
    follow=!follow;$('timelineFollow').setAttribute('aria-pressed',String(follow));
    updatePlayhead(lastPosition);
  };$('selectedTrack').onchange=()=>{trackId=$('selectedTrack').value;render()};$('selectedClip').onchange=()=>chooseClip($('selectedClip').value);
  const act=c=>onEdit(c);
  $('addTrack').onclick=()=>act({type:'addTrack'});
  $('renameTrack').onclick=()=>act({type:'renameTrack',trackId,name:$('trackName').value.trim()});
  $('trackUp').onclick=()=>act({type:'moveTrack',trackId,direction:-1});$('trackDown').onclick=()=>act({type:'moveTrack',trackId,direction:1});
  $('removeTrack').onclick=()=>act({type:'removeTrack',trackId});
  $('removeClip').onclick=()=>act({type:'removeClip',clipId});
  $('splitClip').onclick=()=>{if(clip())act({type:'splitClip',clipId,atTick:getPosition()*history.current.tempoMap[0].bpm*PPQ/60,grid:grid()})};
  $('copyClip').onclick=()=>{const c=clip();if(c)act({type:'copyClip',clipId,trackId:$('clipTarget').value,startTick:c.startTick+c.durationTicks,grid:0})};
  $('applyClip').onclick=()=>{const c=clip();if(!c)return;
    const numeric=id=>$(id).value.trim()===''?NaN:Number($(id).value);
    const pos=numeric('clipPosition')*PPQ,len=numeric('clipLength')*PPQ,offset=Math.round(numeric('clipOffset')*SAMPLE_RATE);
    const unchanged=Math.abs(pos-c.startTick)<.01;
    act({type:'editClip',clipId,trackId:$('clipTarget').value,startTick:unchanged?c.startTick:pos,grid:unchanged?0:grid(),durationTicks:Math.round(len),sourceOffsetFrames:Math.round(offset)})
  };
  $('undoEdit').onclick=onUndo;$('redoEdit').onclick=onRedo;
  return {setHistory,render,setBusy(v){busy=v;render()},playhead:updatePlayhead};
}
