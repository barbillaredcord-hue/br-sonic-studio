import {normalizeInstrumentCatalog} from './instrument-gateway.mjs';
import {readInstrumentJson,createInstrumentDraft,restoreInstrumentDraft} from './instrument-draft.mjs';

export function createInstrumentUI(doc=document){
 const $=id=>doc.getElementById(id),track=$('viTrack'),instrument=$('viInstrument'),preset=$('viPreset'),fields=$('viParameters'),status=$('viStatus');
 let session=null,busy=false,catalog=null,bindings=[],epoch=0,selected='',inputs=new Map();
 const say=text=>{status.textContent=text};
 const option=(value,label)=>new Option(label,value);
 const fill=(select,items,value)=>{select.replaceChildren(option('','Selecciona…'),...items.map(i=>option(i.id,i.label)));select.value=value??''};
 const trackObj=()=>session?.tracks.find(t=>t.id===track.value);
 const instrumentObj=()=>catalog?.instruments.find(i=>i.id===instrument.value);
 const presetObj=()=>instrumentObj()?.presets.find(p=>p.id===preset.value);
 function updateFields(values={}){
  fields.replaceChildren();inputs=new Map();
  for(const p of instrumentObj()?.parameters??[]){
   const row=doc.createElement('div'),label=doc.createElement('label'),input=doc.createElement('input');
   input.id='viParam-'+p.id;label.htmlFor=input.id;label.textContent=p.label;
   input.type='number';input.min=String(p.min);input.max=String(p.max);input.step=p.type==='integer'?'1':'any';input.value=String(values[p.id]??presetObj()?.parameters[p.id]??p.default);
   input.disabled=busy;row.append(label,input);fields.append(row);inputs.set(p.id,input);
  }
  const inst=instrumentObj(),ready=Boolean(trackObj()&&inst&&(inst.presets.length===0||presetObj()))&&!busy;
  $('viApply').disabled=!ready;
 }
 function refreshPresets(binding){
  const inst=instrumentObj(),ps=inst?.presets??[];
  fill(preset,ps.map(p=>({id:p.id,label:p.label+' · r'+p.revision})),binding?.presetId??(ps.length===1?ps[0].id:''));
  if(inst&&ps.length===0){preset.replaceChildren(option('','Sin preset'));preset.value=''}
  preset.disabled=busy||!inst||ps.length===0;
  updateFields(binding?.parameters);
 }
 function refreshInstruments(){
  const t=trackObj(),binding=bindings.find(b=>b.trackId===t?.id)?.binding;
  fill(instrument,(catalog?.instruments??[]).filter(i=>i.available&&i.kind===t?.type),binding?.instrumentId);
  instrument.disabled=busy||!catalog||!t;refreshPresets(binding);
 }
 function refresh(){
  const tracks=(session?.tracks??[]).filter(t=>['midi','drum'].includes(t.type));
  fill(track,tracks.map(t=>({id:t.id,label:t.name+' · '+(t.type==='drum'?'Batería':'MIDI')})),selected);
  selected=track.value;
  track.disabled=busy||!tracks.length;
  $('viCatalogFile').disabled=busy;
  $('viDraftFile').disabled=busy||!session||!catalog;
  $('viExport').disabled=busy||!bindings.length;
  $('viClear').disabled=busy||!bindings.length;
  $('viCount').textContent=bindings.length+' asignaciones de borrador';
  $('viCatalogStatus').textContent=catalog?catalog.instruments.length+' instrumentos · '+catalog.providerVersion:'Sin catálogo local';
  refreshInstruments();
 }
 async function readFile(input,apply){
  const file=input.files?.[0];input.value='';if(!file||busy)return;
  const ticket=++epoch;
  try{const data=await readInstrumentJson(file);if(ticket!==epoch||busy)return;apply(data)}catch{if(ticket===epoch)say('Archivo no válido o incompatible. No se aplicaron cambios.')}
 }
 $('viCatalogFile').onchange=()=>readFile($('viCatalogFile'),data=>{
  const next=normalizeInstrumentCatalog(data);catalog=next;bindings=[];refresh();say('Catálogo local cargado. No habilita reproducción.');
 });
 $('viDraftFile').onchange=()=>readFile($('viDraftFile'),data=>{
  const next=restoreInstrumentDraft(session,catalog,data);bindings=next.bindings;refresh();say('Borrador recuperado; no modifica el proyecto ni su sonido.');
 });
 track.onchange=()=>{selected=track.value;refreshInstruments()};
 instrument.onchange=()=>refreshPresets();
 preset.onchange=()=>updateFields();
 $('viApply').onclick=()=>{
  try{
   const i=instrumentObj(),p=presetObj(),parameters=Object.fromEntries([...inputs].map(([key,input])=>[key,input.value.trim()===''?NaN:Number(input.value)]));
   const candidate={trackId:track.value,binding:{instrumentId:i.id,presetId:p?.id??null,presetRevision:p?.revision??null,parameters}};
   const next=createInstrumentDraft(session,catalog,[...bindings.filter(b=>b.trackId!==candidate.trackId),candidate]);
   bindings=next.bindings;refresh();say('Asignación de borrador guardada. La pista sigue usando el motor actual.');
  }catch(error){say(error.message||'Asignación inválida')}
 };
 $('viClear').onclick=()=>{bindings=[];refresh();say('Borrador eliminado.')};
 $('viExport').onclick=()=>{
  try{
   const data=createInstrumentDraft(session,catalog,bindings),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=doc.createElement('a');
   a.href=url;a.download='sonic-instrument-draft.json';doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   say('Borrador exportado, separado del proyecto.');
  }catch(error){say(error.message||'No se pudo exportar')}
 };
 refresh();
 return Object.freeze({setContext(next,nextBusy){
  if(next===session&&nextBusy===busy)return;
  epoch++;const changed=next?.id!==session?.id;session=next;busy=nextBusy;
  if(changed){bindings=[];selected='';say('Selecciona una pista con notas para preparar una asignación.')}
  else if(catalog&&session&&bindings.length){
   const valid=bindings.filter(b=>{try{createInstrumentDraft(session,catalog,[b]);return true}catch{return false}});
   if(valid.length!==bindings.length)say('Se retiraron asignaciones incompatibles con la edición de pistas.');
   bindings=valid;
  }
  refresh();
 }});
}
