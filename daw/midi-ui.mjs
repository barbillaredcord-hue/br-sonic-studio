import {PPQ} from '../project/session.mjs';
import {MIDI_GRID,pitchName,exportMidi} from './midi.mjs';
const $=id=>document.getElementById(id);
const option=(value,label)=>new Option(label,value);
const value=id=>$(id).value.trim()===''?NaN:Number($(id).value);
export function createMidiUI({onEdit,getPosition}){
  let history=null,busy=false,clipId=null,noteId=null;
  const list=()=>history?.current.tracks.filter(t=>t.type==='midi').flatMap(t=>t.clips.map(c=>({t,c})))??[];
  const selected=()=>list().find(x=>x.c.id===clipId);
  function render(){
    $('midiPanel').hidden=!history;if(!history)return;
    const items=list();if(!busy&&!items.some(x=>x.c.id===clipId))clipId=items[0]?.c.id??null;
    const item=selected(),c=item?.c;
    $('midiClipSelect').replaceChildren(...items.map(({t,c},i)=>option(c.id,t.name+' · Clip '+(i+1))));$('midiClipSelect').value=clipId??'';
    $('midiEditor').hidden=!c;
    $('addMidiTrack').disabled=busy;$('addMidiClip').disabled=busy||!c;$('midiClipSelect').disabled=busy||!c;
    $('downloadMidi').disabled=busy||!history.current.tracks.some(t=>['midi','drum'].includes(t.type)&&t.clips.some(c=>c.notes.length));
    if(!c){$('midiSummary').textContent='Sin clips MIDI';return;}
    if(!busy&&!c.notes.some(n=>n.id===noteId))noteId=null;
    $('midiNoteSelect').replaceChildren(option('','Nueva nota'),...c.notes.map(n=>option(n.id,pitchName(n.pitch)+' · pulso '+Number((n.startTick/PPQ).toFixed(3)))));$('midiNoteSelect').value=noteId??'';
    const n=c.notes.find(n=>n.id===noteId);
    if(n){$('midiPitch').value=n.pitch;$('midiStart').value=n.startTick/PPQ;$('midiLength').value=n.durationTicks/PPQ;$('midiVelocity').value=n.velocity}
    $('midiApply').textContent=n?'Aplicar cambios':'Añadir nota';
    $('midiDelete').disabled=busy||!n;
    for(const id of ['midiNoteSelect','midiOctave','midiBar','midiPitch','midiStart','midiLength','midiVelocity','midiApply'])$(id).disabled=busy;
    const bars=Math.ceil(c.durationTicks/(PPQ*4)),bar=Math.min(bars-1,Math.max(0,Number($('midiBar').value)||0));
    $('midiBar').replaceChildren(...Array.from({length:bars},(_,i)=>option(i,'Compás '+(i+1))));$('midiBar').value=bar;
    $('pianoPrevBar').disabled=busy||bar===0;$('pianoNextBar').disabled=busy||bar>=bars-1;
    for(const id of ['pianoZoom','pianoDrawLength','pianoDrawVelocity'])$(id).disabled=busy;
    const base=Number($('midiOctave').value),offset=bar*4*PPQ,g=$('pianoGrid');g.replaceChildren();
    const header=document.createElement('div');header.className='piano-row piano-ruler';
    const empty=document.createElement('span');empty.textContent='Nota';empty.className='piano-corner';header.append(empty);
    for(let i=0;i<16;i++){const h=document.createElement('span');h.textContent=i%4===0?String(bar+1)+'.'+String(i/4+1):'·';h.className=i%4===0?'piano-beat-label':'piano-subdivision';header.append(h)}g.append(header);
    for(let pitch=Math.min(127,base+11);pitch>=base;pitch--){
      const row=document.createElement('div'),black=[1,3,6,8,10].includes(pitch%12);row.className='piano-row'+(black?' piano-black-row':' piano-white-row');
      const label=document.createElement('span');label.className='piano-key'+(black?' black-key':' white-key');label.textContent=pitchName(pitch);label.title='MIDI '+pitch;row.append(label);
      for(let i=0;i<16;i++){const tick=offset+i*MIDI_GRID,existing=c.notes.find(n=>n.pitch===pitch&&n.startTick<tick+MIDI_GRID&&n.startTick+n.durationTicks>tick);
        const b=document.createElement('button');b.type='button';b.className='piano-cell'+(existing?' active':'')+(existing?.id===noteId&&existing?' selected':'')+((i%4===0)?' beat':'');
        b.dataset.pitch=String(pitch);b.dataset.step=String(bar*16+i+1);
        b.setAttribute('aria-label',pitchName(pitch)+' · paso '+(bar*16+i+1)+(existing?' · seleccionar nota':''));
        b.setAttribute('aria-pressed',String(!!existing));b.disabled=busy||tick>=c.durationTicks;
        if(existing){
          b.dataset.noteId=existing.id;
          b.dataset.velocity=String(existing.velocity);
          b.style.setProperty('--note-lightness',String(29+Math.round(existing.velocity/127*27))+'%');
          if(existing.startTick>=tick)b.classList.add('note-start');
          if(existing.startTick+existing.durationTicks<=tick+MIDI_GRID)b.classList.add('note-end');
          b.title=pitchName(pitch)+' · '+(existing.durationTicks/PPQ)+' pulsos · intensidad '+existing.velocity;
        }
        b.onclick=()=>{if(existing){noteId=existing.id;render()}else{const nextStart=Math.min(c.durationTicks,...c.notes.filter(n=>n.pitch===pitch&&n.startTick>tick).map(n=>n.startTick));noteId=crypto.randomUUID();onEdit({type:'addNote',clipId,id:noteId,pitch,startTick:tick,durationTicks:Math.min(Math.round(Number($('pianoDrawLength').value)*PPQ),nextStart-tick),velocity:Number($('pianoDrawVelocity').value)})}};row.append(b);
      }g.append(row);
    }
    $('midiSummary').textContent=c.notes.length+' notas · '+(c.durationTicks/PPQ)+' pulsos';
  }
  function addClip(sameTrack){
    if(!history||busy)return;
    const s=history.current,start=Math.round(getPosition()*s.tempoMap[0].bpm*PPQ/60/MIDI_GRID)*MIDI_GRID;
    const current=selected();clipId=crypto.randomUUID();noteId=null;$('midiBar').value='0';onEdit({type:'addMidiClip',clipId,trackId:sameTrack?current?.t.id:crypto.randomUUID(),startTick:start});
  }
  $('addMidiTrack').onclick=()=>addClip(false);$('addMidiClip').onclick=()=>addClip(true);
  $('midiClipSelect').onchange=()=>{clipId=$('midiClipSelect').value;noteId=null;$('midiBar').value='0';render()};
  $('midiNoteSelect').onchange=()=>{noteId=$('midiNoteSelect').value||null;render()};
  $('midiOctave').onchange=render;$('midiBar').onchange=render;
  const zoom=()=>{const width=$('pianoZoom').value;$('pianoGrid').style.setProperty('--piano-cell-width',width+'px');$('pianoZoomValue').textContent=width+' px'};
  $('pianoZoom').oninput=zoom;zoom();
  $('pianoDrawVelocity').oninput=()=>{$('pianoVelocityValue').textContent=$('pianoDrawVelocity').value};
  for(const [id,direction] of [['pianoPrevBar',-1],['pianoNextBar',1]])$(id).onclick=()=>{
    if(busy)return;
    const bar=$('midiBar'),next=Number(bar.value)+direction;
    if(next>=0&&next<bar.options.length){bar.value=String(next);render();$('pianoScroll').scrollLeft=0}
  };
  $('midiApply').onclick=()=>{const data={clipId,pitch:value('midiPitch'),startTick:Math.round(value('midiStart')*PPQ),durationTicks:Math.round(value('midiLength')*PPQ),velocity:value('midiVelocity')};if(noteId)onEdit({type:'editNote',noteId,...data});else{noteId=crypto.randomUUID();onEdit({type:'addNote',id:noteId,...data})}};
  $('midiDelete').onclick=()=>{if(noteId)onEdit({type:'removeNote',clipId,noteId})};
  $('downloadMidi').onclick=()=>{try{const blob=exportMidi(history.current),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='br-sonic-session.mid';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);$('midiStatus').textContent='MIDI exportado.'}catch(e){$('midiStatus').textContent=e.message}};
  return {setHistory(h){history=h;clipId=null;noteId=null;render()},setBusy(v){busy=v;render()},render};
}
