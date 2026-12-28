import {renderNative,validateRenderConfig} from './project/native-engine.mjs';
import {createSession,attachNativeMix} from './project/session.mjs';
import {openProjectStore} from './project/store.mjs';

const $=id=>document.getElementById(id);
let lastUrl,session=null,blobs={},store=null,busy=false,dirty=false;
const bpm=$('bpm'), status=$('status'), projectStatus=$('projectStatus');
bpm.oninput=()=>{$('bpmLabel').textContent=bpm.value};
function controls(){
  for(const id of ['go','prompt','style','duration','bpm','projectTitle','newProject','savedProjects'])$(id).disabled=busy;
  $('saveProject').disabled=busy||!store||!session||!session.assets.length;
  $('openProject').disabled=busy||!store||!$('savedProjects').value;
}
function setBusy(value){busy=value;controls()}
function showAudio(blob){
  if(lastUrl)URL.revokeObjectURL(lastUrl);
  lastUrl=URL.createObjectURL(blob);$('player').src=lastUrl;$('save').href=lastUrl;$('result').style.display='block';
}
function clearAudio(){
  if(lastUrl)URL.revokeObjectURL(lastUrl);lastUrl=undefined;
  $('player').removeAttribute('src');$('player').load();$('save').removeAttribute('href');$('result').style.display='none';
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
  setBusy(true);status.textContent='Mezclando batería, bajo, acordes y melodías…';
  try{
    const input=config();await new Promise(r=>setTimeout(r,40));const blob=await renderNative(input);
    showAudio(blob);status.textContent='Mezcla lista en WAV estéreo. Sin servicios externos.';
    // A failed local persistence setup must not take away a successfully generated WAV.
    try{
      const base=session??createSession({title:$('projectTitle').value.trim()||'Nuevo proyecto',bpm:input.bpm});
      session=await attachNativeMix({...base,title:$('projectTitle').value.trim()||'Nuevo proyecto'},input,blob);
      blobs={[session.assets[0].id]:blob};dirty=true;projectStatus.textContent='Mezcla lista para guardar localmente.';
    }catch(error){session=null;blobs={};dirty=false;projectStatus.textContent='Audio descargable; no fue posible preparar el proyecto: '+error.message}
  }catch(error){status.textContent='Error al generar: '+error.message}finally{setBusy(false)}
};
$('saveProject').onclick=async()=>{
  if(!store||!session)return;setBusy(true);
  try{
    session=await store.save({...session,title:$('projectTitle').value.trim()||'Nuevo proyecto'},blobs);
    dirty=false;projectStatus.textContent='Guardado en este navegador · revisión '+session.revision;
    await refreshProjects(session.id);
  }catch(error){projectStatus.textContent='No se guardó: '+error.message}finally{setBusy(false)}
};
$('openProject').onclick=async()=>{
  if(!store||!$('savedProjects').value||!discard())return;setBusy(true);
  try{
    const opened=await store.load($('savedProjects').value),mix=opened.session.assets[0],generator=opened.session.metadata.generator;
    if(!mix||!generator)throw new Error('Proyecto sin mezcla reproducible');
    session=opened.session;blobs=opened.blobs;dirty=false;$('projectTitle').value=session.title;
    const input=generator.config;$('prompt').value=input.prompt;$('style').value=input.style;$('duration').value=String(input.seconds);bpm.value=String(input.bpm);bpm.oninput();
    showAudio(blobs[mix.id]);status.textContent='Mezcla recuperada desde este navegador.';
    projectStatus.textContent='Proyecto abierto · revisión '+session.revision;
  }catch(error){projectStatus.textContent='No se abrió: '+error.message}finally{setBusy(false)}
};
$('newProject').onclick=()=>{
  if(!discard())return;dirty=false;session=null;blobs={};$('projectTitle').value='Nuevo proyecto';$('savedProjects').value='';clearAudio();
  status.textContent='Genera una nueva mezcla local.';projectStatus.textContent='Nuevo proyecto sin guardar.';controls();
};
controls();
(async()=>{
  try{store=await openProjectStore();await refreshProjects();projectStatus.textContent='Los proyectos se guardan únicamente en este navegador.'}
  catch(error){dirty=false;projectStatus.textContent='Guardado local no disponible: '+error.message}
  finally{controls()}
})();
