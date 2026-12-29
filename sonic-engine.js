import {createInstrumentUI} from './daw/instrument-ui.mjs';
import {createTrackZip} from './daw/track-export.mjs';
import {renderNative,validateRenderConfig} from './project/native-engine.mjs';
import {createSession,attachNativeMix,PPQ} from './project/session.mjs';
import {openProjectStore} from './project/store.mjs';
import {WebAudioTransport} from './daw/web-audio-transport.mjs';
import {TimelineHistory} from './daw/timeline.mjs';
import {renderArrangement} from './daw/timeline-preview.mjs';
import {createDrumUI} from './daw/drum-ui.mjs';
import {createMixerUI} from './daw/mixer-ui.mjs';
import {createMidiUI} from './daw/midi-ui.mjs';
import {createTimelineUI} from './daw/timeline-ui.mjs';
import {prepareAcquiredAudio,LocalRecorder,retainAudio} from './daw/audio-acquisition.mjs';

const $=id=>document.getElementById(id);
let trackZipUrl;
let lastUrl,session=null,blobs={},store=null,busy=false,dirty=false;
const bpm=$('bpm'), status=$('status'), projectStatus=$('projectStatus');
bpm.oninput=()=>{$('bpmLabel').textContent=bpm.value};
let seeking=false,history=null,mode="home",recordParams=null;
const timeline=createTimelineUI({onEdit:command=>editTimeline(()=>history.apply(command)),onUndo:()=>editTimeline(()=>history.undo()),onRedo:()=>editTimeline(()=>history.redo()),onSeek:seconds=>transportAction(()=>transport.seek(seconds)),getPosition:()=>transport.snapshot().position});
const midi=createMidiUI({onEdit:command=>editTimeline(()=>history.apply(command)),getPosition:()=>transport.snapshot().position});
const drum=createDrumUI({onEdit:command=>editTimeline(()=>history.apply(command)),getPosition:()=>transport.snapshot().position});
const instrumentUI=createInstrumentUI();
const mixer=createMixerUI({onEdit:command=>editTimeline(()=>history.apply(command))});
function switchMode(next){
  mode=next;$('generatorPanel').hidden=mode==='daw';$('result').style.display=mode==='daw'?'block':'none';
  $('homeTab').setAttribute('aria-pressed',String(mode==='home'));$('dawTab').setAttribute('aria-pressed',String(mode==='daw'));
}
function ensureSession(){if(!session){session=createSession({title:$('projectTitle').value.trim()||'Nuevo proyecto',bpm:Number(bpm.value)});blobs={};startTimeline(session)}}
$('homeTab').onclick=()=>{transport.pause();switchMode('home')};
$('dawTab').onclick=()=>{ensureSession();switchMode('daw');controls()};
function startTimeline(s){$('drumStatus').textContent='Crea un patrón y activa los pasos.';$('midiStatus').textContent='Las notas se guardan en el proyecto; no requieren IA externa.';history=new TimelineHistory(s);timeline.setHistory(history);midi.setHistory(history);drum.setHistory(history);mixer.setHistory(history);$('timelineStatus').textContent='Edita la mezcla sin modificar su archivo original.'}
async function editTimeline(change){
  if(busy||!history)return;
  const old={current:history.current,past:[...history.past],future:[...history.future]};
  setBusy(true);
  try{
    const next=change(),result=await renderArrangement(next,blobs),retained=retainAudio(history,blobs);
    session=next;blobs=retained;dirty=true;
    showAudio(result.blob,{seconds:result.duration,bpm:next.tempoMap[0].bpm});mixer.setMeters(result);
    $('timelineStatus').textContent=result.clipped?'Mezcla actualizada. Aviso: '+result.clipped+' muestras saturadas en la exportación.':'Mezcla actualizada. Guarda el proyecto para conservar los cambios.';
    projectStatus.textContent='Cambios de línea de tiempo sin guardar.';$('drumStatus').textContent='Patrón actualizado. Guarda el proyecto.';$('midiStatus').textContent='Proyecto actualizado. Guarda los cambios.';
  }catch(error){Object.assign(history,old);$('timelineStatus').textContent=error.message;$('midiStatus').textContent=error.message;$('drumStatus').textContent=error.message}
  finally{timeline.render();midi.render();drum.render();setBusy(false)}
}
const transport=new WebAudioTransport({onChange:renderTransport,onError:message=>{$('transportError').textContent=message}});
function timeLabel(seconds){const cs=Math.floor(Math.max(0,seconds)*100+1e-7);return String(Math.floor(cs/6000)).padStart(2,'0')+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0')}
function renderTransport(s=transport.snapshot()){
  const ready=s.duration>0,active=ready&&!busy&&!s.pending;
  $('transportState').textContent=s.pending?'Preparando audio':({playing:'Reproduciendo',paused:'En pausa',stopped:'Detenido'})[s.state];
  $('transportTime').textContent=timeLabel(seeking?Number($('transportSeek').value):s.position)+' / '+timeLabel(s.duration);
  $('musicalPosition').textContent='Compás '+s.bar+' · Pulso '+s.beat+' · '+(ready?s.bpm:session?.tempoMap[0].bpm??s.bpm)+' BPM · 4/4';
  $('transportSeek').max=String(s.duration);if(!seeking)$('transportSeek').value=String(s.position);
  $('transportPlay').disabled=!active||s.state==='playing';$('transportPause').disabled=!active||s.state!=='playing';
  $('transportStop').disabled=busy||!ready||(!s.pending&&s.state==='stopped'&&s.position===0);
  for(const id of ['transportSeek','metronome','loopEnabled','loopStart','loopEnd','loopApply'])$(id).disabled=!active;
  $('metronome').checked=s.metronome;timeline.playhead(s.position);drum.playhead(s.position,s.state==='playing');
}
function refreshLoop(s=transport.snapshot()){$('loopStart').value=String(s.loop.start);$('loopEnd').value=String(s.loop.end);$('loopEnd').max=String(s.duration);$('loopStart').max=String(Math.max(0,s.duration-.25));$('loopEnabled').checked=s.loop.enabled}
const transportAction=action=>{try{$('transportError').textContent='';action()}catch(e){$('transportError').textContent=e.message;refreshLoop()}};
$('transportPlay').onclick=()=>{$('transportError').textContent='';transport.play().catch(()=>{})};
$('transportPause').onclick=()=>transport.pause();
$('transportStop').onclick=()=>transport.stop();
$('transportSeek').oninput=()=>{seeking=true;renderTransport()};
$('transportSeek').onchange=()=>{seeking=false;transportAction(()=>transport.seek(Number($('transportSeek').value)))};
$('transportSeek').onblur=()=>{seeking=false;renderTransport()};
$('metronome').onchange=()=>transport.setMetronome($('metronome').checked);
const applyLoop=()=>transportAction(()=>{if(!$('loopStart').value||!$('loopEnd').value)throw new Error('Introduce inicio y fin del loop');transport.setLoop({enabled:$('loopEnabled').checked,start:Number($('loopStart').value),end:Number($('loopEnd').value)});refreshLoop()});
$('loopEnabled').onchange=applyLoop;$('loopApply').onclick=applyLoop;
function paint(){if(transport.model.state==='playing')renderTransport();requestAnimationFrame(paint)}
requestAnimationFrame(paint);
window.addEventListener('pagehide',()=>transport.pause());
const acquisitionStatus=$('acquisitionStatus');
function acquisitionControls(){
  const idle=recorder.state==='idle',authorized=$('audioRights').checked;
  for(const id of ['audioRights','audioPosition','usePlayhead','homeTab','dawTab'])$(id).disabled=busy;
  $('audioFile').disabled=busy||!idle||!authorized;
  $('recordAudio').disabled=busy||!idle||!authorized;
  $('stopRecord').disabled=recorder.state!=='recording';$('cancelRecord').disabled=idle;
}
const recorder=new LocalRecorder({onState:state=>{
  if(state==='requesting')acquisitionStatus.textContent='Solicitando permiso de micrófono…';
  if(state==='recording')acquisitionStatus.textContent='Grabando… máximo 60 s. Pulsa Terminar.';
  if(state==='stopping')acquisitionStatus.textContent='Finalizando grabación…';
  setBusy(state!=='idle');
},onError:message=>{acquisitionStatus.textContent=message},onResult:blob=>{
  const params=recordParams;recordParams=null;if(params)acquireAudio(blob,params)
}});
$('audioRights').onchange=acquisitionControls;
$('usePlayhead').onclick=()=>{$('audioPosition').value=String(Math.min(59.9,transport.snapshot().position).toFixed(2))};
function acquireParams(type,name){
  const seconds=$('audioPosition').value.trim()===''?NaN:Number($('audioPosition').value);
  if(!Number.isFinite(seconds)||seconds<0||seconds>=60)throw new Error('Posición válida: 0 a menos de 60 s');
  if(!$('audioRights').checked)throw new Error('Confirma derechos y consentimiento');
  return {type,name,authorized:true,seconds};
}
async function acquireAudio(raw,params){
  if(busy)return;ensureSession();
  const old={current:history.current,past:[...history.past],future:[...history.future]},previousBlobs=blobs;
  setBusy(true);acquisitionStatus.textContent='Preparando audio local…';
  try{
    const {asset,blob}=await prepareAcquiredAudio(raw,params),startTick=Math.round(params.seconds*session.tempoMap[0].bpm*PPQ/60);
    const next=history.apply({type:'addAsset',asset,startTick,name:asset.provenance.name});
    const nextBlobs=retainAudio(history,{...blobs,[asset.id]:blob}),result=await renderArrangement(next,nextBlobs);
    blobs=nextBlobs;session=next;dirty=true;
    showAudio(result.blob,{seconds:result.duration,bpm:next.tempoMap[0].bpm});mixer.setMeters(result);
    acquisitionStatus.textContent='Audio añadido a una pista nueva. Guarda el proyecto.';
    $('timelineStatus').textContent=result.clipped?'Aviso: '+result.clipped+' muestras saturadas en la mezcla.':'Audio listo para recortar o dividir.';
    projectStatus.textContent='Cambios de audio sin guardar.';
  }catch(error){Object.assign(history,old);blobs=previousBlobs;acquisitionStatus.textContent=error.message}
  finally{$('audioRights').checked=false;timeline.render();setBusy(false)}
}
$('audioFile').onchange=()=>{
  const file=$('audioFile').files?.[0];$('audioFile').value='';if(!file)return;
  try{const name=file.name.replace(/\.[^.]+$/,'').slice(0,120)||'Audio importado';acquireAudio(file,acquireParams('imported',name))}
  catch(error){acquisitionStatus.textContent=error.message}
};
$('recordAudio').onclick=()=>{
  try{recordParams=acquireParams('recorded','Grabación '+new Date().toLocaleTimeString());recorder.maxMs=Math.min(59500,Math.floor((60-recordParams.seconds)*1000)-100);if(recorder.maxMs<100)throw new Error('No queda espacio para grabar');transport.pause();recorder.start({authorized:true})}
  catch(error){acquisitionStatus.textContent=error.message}
};
$('stopRecord').onclick=()=>recorder.stop();
$('cancelRecord').onclick=()=>{recordParams=null;recorder.cancel();acquisitionStatus.textContent='Grabación cancelada.'};
window.addEventListener('pagehide',()=>{if(recorder.state!=='idle'){recordParams=null;recorder.cancel()}});
function controls(){
  for(const id of ['go','prompt','style','duration','bpm','projectTitle','newProject','savedProjects'])$(id).disabled=busy;
  $('saveProject').disabled=busy||!store||!session;
  $('openProject').disabled=busy||!store||!$('savedProjects').value;
  $('exportTracks').disabled=busy||!session?.tracks.some(t=>t.clips.length);
  $('trackExportMode').disabled=busy;
  instrumentUI.setContext(session,busy);renderTransport();acquisitionControls();
}
function setBusy(value){if(value)transport.pause();busy=value;timeline.setBusy(value);midi.setBusy(value);drum.setBusy(value);mixer.setBusy(value);controls()}
function invalidateTrackZip(){
  if(trackZipUrl)URL.revokeObjectURL(trackZipUrl);
  trackZipUrl=undefined;$('trackZipDownload').hidden=true;$('trackZipDownload').removeAttribute('href');$('trackExportStatus').textContent='';
}
$('trackExportMode').onchange=invalidateTrackZip;
function showAudio(blob,input){
  invalidateTrackZip();
  if(lastUrl)URL.revokeObjectURL(lastUrl);
  lastUrl=blob?URL.createObjectURL(blob):undefined;
  if(blob)$('save').href=lastUrl;else $('save').removeAttribute('href');
  $('save').hidden=!blob;switchMode('daw');
  seeking=false;if(blob)transport.load(blob,{duration:input.seconds,bpm:input.bpm});else transport.clear();refreshLoop();$('transportError').textContent='';
}
function clearAudio(){
  invalidateTrackZip();
  if(lastUrl)URL.revokeObjectURL(lastUrl);lastUrl=undefined;
  transport.clear();seeking=false;refreshLoop();history=null;timeline.setHistory(null);midi.setHistory(null);drum.setHistory(null);mixer.setHistory(null);$('save').removeAttribute('href');$('save').hidden=true;
}
function config(){return validateRenderConfig({style:$('style').value,seconds:Number($('duration').value),bpm:Number(bpm.value),prompt:$('prompt').value})}
async function refreshProjects(selected=''){
  if(!store)return;
  const list=await store.list(),select=$('savedProjects');
  select.replaceChildren(new Option('Selecciona un proyecto',''));
  for(const item of list)select.add(new Option(item.title+' · r'+item.revision,item.id));
  select.value=selected;controls();
}
$('savedProjects').onchange=controls;
$('projectTitle').oninput=()=>{if(session)dirty=true};
const discard=()=>!dirty||window.confirm('Hay cambios sin guardar. ¿Continuar?');
$('go').onclick=async()=>{
  if(session?.tracks.length&&!window.confirm('La nueva generación sustituirá la línea de tiempo actual. ¿Continuar?'))return;
  setBusy(true);status.textContent='Mezclando batería, bajo, acordes y melodías…';
  try{
    const input=config();await new Promise(r=>setTimeout(r,40));const blob=await renderNative(input);
    showAudio(blob,input);status.textContent='Mezcla lista en WAV estéreo. Sin servicios externos.';
    // A failed local persistence setup must not take away a successfully generated WAV.
    try{
      const base=session??createSession({title:$('projectTitle').value.trim()||'Nuevo proyecto',bpm:input.bpm});
      session=await attachNativeMix({...base,title:$('projectTitle').value.trim()||'Nuevo proyecto'},input,blob);
      blobs={[session.assets[0].id]:blob};startTimeline(session);dirty=true;
      try{mixer.setMeters(await renderArrangement(session,blobs))}catch(error){console.warn('Medicion inicial no disponible:',error.message)};projectStatus.textContent='Mezcla lista para guardar localmente.';
    }catch(error){session=null;blobs={};history=null;timeline.setHistory(null);midi.setHistory(null);drum.setHistory(null);mixer.setHistory(null);dirty=false;projectStatus.textContent='Audio descargable; no fue posible preparar el proyecto: '+error.message}
  }catch(error){status.textContent='Error al generar: '+error.message}finally{setBusy(false)}
};
$('saveProject').onclick=async()=>{
  if(!store||!session)return;setBusy(true);
  try{
    session=await store.save({...session,title:$('projectTitle').value.trim()||'Nuevo proyecto'},Object.fromEntries(session.assets.map(a=>[a.id,blobs[a.id]])));
    if(history)history.rebase(session);
    dirty=false;projectStatus.textContent='Guardado en este navegador · revisión '+session.revision;
    await refreshProjects(session.id);
  }catch(error){projectStatus.textContent='No se guardó: '+error.message}finally{setBusy(false)}
};
$('openProject').onclick=async()=>{
  if(!store||!$('savedProjects').value||!discard())return;setBusy(true);
  try{
    const opened=await store.load($('savedProjects').value),generator=opened.session.metadata.generator;
    const arrangement=await renderArrangement(opened.session,opened.blobs);
    session=opened.session;blobs=opened.blobs;$('audioRights').checked=false;dirty=false;$('projectTitle').value=session.title;
    if(generator){const input=generator.config;$('prompt').value=input.prompt;$('style').value=input.style;$('duration').value=String(input.seconds)}else{$('prompt').value=''}bpm.value=String(session.tempoMap[0].bpm);bpm.oninput();
    startTimeline(session);showAudio(arrangement.blob,{seconds:arrangement.duration,bpm:session.tempoMap[0].bpm});mixer.setMeters(arrangement);status.textContent='Línea de tiempo recuperada desde este navegador.';
    projectStatus.textContent='Proyecto abierto · revisión '+session.revision;
  }catch(error){projectStatus.textContent='No se abrió: '+error.message}finally{setBusy(false)}
};
$('newProject').onclick=()=>{
  if(!discard())return;$('audioRights').checked=false;dirty=false;session=null;blobs={};$('projectTitle').value='Nuevo proyecto';$('savedProjects').value='';clearAudio();
  if(mode==='daw')ensureSession();status.textContent='Genera una nueva mezcla local.';projectStatus.textContent='Nuevo proyecto sin guardar.';controls();
};
$('exportTracks').onclick=async()=>{
 if(busy||!session)return;
 const link=$('trackZipDownload'),message=$('trackExportStatus');
 if(trackZipUrl)URL.revokeObjectURL(trackZipUrl);
 trackZipUrl=undefined;link.hidden=true;link.removeAttribute('href');
 setBusy(true);message.textContent='Preparando pistas WAV…';
 try{
  const result=await createTrackZip(session,blobs,{mode:$('trackExportMode').value});
  trackZipUrl=URL.createObjectURL(result.blob);
  link.href=trackZipUrl;link.download='br-sonic-tracks.zip';link.hidden=false;
  message.textContent=result.manifest.tracks.length+' pistas listas para descargar. '+(result.manifest.tracks.some(t=>t.clippedSamples)?'Aviso: hay pistas saturadas.':'');
 }catch(error){message.textContent=error.message}
 finally{setBusy(false)}
};
controls();
(async()=>{
  try{store=await openProjectStore();await refreshProjects();projectStatus.textContent='Los proyectos se guardan únicamente en este navegador.'}
  catch(error){dirty=false;projectStatus.textContent='Guardado local no disponible: '+error.message}
  finally{controls()}
})();
