import {validateSession,PPQ,SAMPLE_RATE} from '../project/session.mjs';

// Sonic-owned consumer boundary, not a provider SDK or an audio renderer.
// A future verified adapter may translate a provider's catalog to this shape.
export const INSTRUMENT_INTERFACE_VERSION=1;
const fail=(code,message)=>{throw Object.assign(new Error(message),{code})};
const check=(condition,code,message)=>{if(!condition)fail(code,message)};
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const text=(x,max=100)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const safeId=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/.test(x)&&!Object.hasOwn(Object.prototype,x)&&x!=='prototype';
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const unique=(items,key)=>new Set(items.map(x=>x[key])).size===items.length;
const copy=x=>structuredClone(x);

function normalizeParameter(p){
 check(record(p)&&safeId(p.id)&&text(p.label)&&['number','integer'].includes(p.type),'INVALID_CATALOG','Descriptor de parámetro inválido');
 check(finite(p.min)&&finite(p.max)&&finite(p.default)&&p.min<=p.default&&p.default<=p.max,'INVALID_CATALOG','Rango de parámetro inválido');
 if(p.type==='integer')check([p.min,p.max,p.default].every(Number.isSafeInteger),'INVALID_CATALOG','Parámetro entero inválido');
 return {id:p.id,label:p.label,type:p.type,min:p.min,max:p.max,default:p.default};
}
function applyParameters(descriptors,values={}){
 check(record(values),'INVALID_PARAMETERS','Parámetros inválidos');
 const allowed=new Map(descriptors.map(p=>[p.id,p]));
 for(const [id,value] of Object.entries(values)){
  const p=allowed.get(id);
  check(p&&finite(value)&&value>=p.min&&value<=p.max&&(p.type!=='integer'||Number.isSafeInteger(value)),'INVALID_PARAMETERS','Parámetro desconocido o fuera de rango: '+id);
 }
 return Object.fromEntries(descriptors.map(p=>[p.id,Object.hasOwn(values,p.id)?values[p.id]:p.default]));
}
export function normalizeInstrumentCatalog(raw){
 check(record(raw)&&raw.interfaceVersion===INSTRUMENT_INTERFACE_VERSION,'INCOMPATIBLE_INTERFACE','Interfaz de instrumentos no compatible');
 check(text(raw.providerVersion,80)&&Array.isArray(raw.instruments)&&raw.instruments.length<=128,'INVALID_CATALOG','Catálogo inválido');
 const instruments=raw.instruments.map(item=>{
  check(record(item)&&safeId(item.id)&&text(item.label)&&['midi','drum'].includes(item.kind)&&typeof item.available==='boolean','INVALID_CATALOG','Instrumento inválido');
  check(Array.isArray(item.parameters)&&item.parameters.length<=64&&Array.isArray(item.presets)&&item.presets.length<=128,'INVALID_CATALOG','Parámetros o presets inválidos');
  const parameters=item.parameters.map(normalizeParameter);
  check(unique(parameters,'id'),'INVALID_CATALOG','Parámetros duplicados');
  const presets=item.presets.map(p=>{
   check(record(p)&&safeId(p.id)&&text(p.label)&&Number.isSafeInteger(p.revision)&&p.revision>=1,'INVALID_CATALOG','Preset inválido');
   return {id:p.id,label:p.label,revision:p.revision,parameters:applyParameters(parameters,p.parameters??{})};
  });
  check(unique(presets,'id'),'INVALID_CATALOG','Presets duplicados');
  return {id:item.id,label:item.label,kind:item.kind,available:item.available,parameters,presets};
 });
 check(unique(instruments,'id'),'INVALID_CATALOG','Instrumentos duplicados');
 return {interfaceVersion:INSTRUMENT_INTERFACE_VERSION,providerVersion:raw.providerVersion,instruments};
}

// No network, no implicit discovery, no fallback synth. The caller must supply a
// vetted adapter explicitly; a catalog is informational, not render readiness.
export function createInstrumentGateway(adapter=null){
 return Object.freeze({
  async catalog(){
   if(adapter===null)return {status:'unavailable',reason:'NO_ADAPTER',catalog:null};
   if(typeof adapter?.describe!=='function')return {status:'unavailable',reason:'INVALID_ADAPTER',catalog:null};
   try{return {status:'catalog-only',reason:null,catalog:normalizeInstrumentCatalog(await adapter.describe())}}
   catch(error){return {status:'unavailable',reason:error?.code??'ADAPTER_ERROR',catalog:null}}
  }
 });
}

export function prepareInstrumentTrack(session,trackId,rawCatalog,binding){
 const s=validateSession(session),catalog=normalizeInstrumentCatalog(rawCatalog);
 const track=s.tracks.find(t=>t.id===trackId);
 check(track&&['midi','drum'].includes(track.type),'INVALID_TRACK','Selecciona una pista MIDI o de batería');
 check(record(binding)&&safeId(binding.instrumentId)&&((safeId(binding.presetId)&&Number.isSafeInteger(binding.presetRevision))||(binding.presetId===null&&binding.presetRevision===null)),'INVALID_BINDING','Vinculación inválida');
 const instrument=catalog.instruments.find(i=>i.id===binding.instrumentId);
 check(instrument&&instrument.available,'INSTRUMENT_UNAVAILABLE','Instrumento no disponible');
 check(instrument.kind===track.type,'INVALID_BINDING','Tipo de instrumento incompatible con la pista');
 const preset=instrument.presets.find(p=>p.id===binding.presetId&&p.revision===binding.presetRevision);
 check(preset||(instrument.presets.length===0&&binding.presetId===null&&binding.presetRevision===null),'PRESET_UNAVAILABLE','Revisión de preset no disponible');
 check(binding.parameters===undefined||record(binding.parameters),'INVALID_PARAMETERS','Parámetros inválidos');
 const parameters=applyParameters(instrument.parameters,{...preset?.parameters,...binding.parameters});
 const bpm=s.tempoMap[0].bpm;
 const durationTicks=Math.max(0,...track.clips.map(c=>c.startTick+c.durationTicks));
 check(durationTicks>0&&durationTicks*60/(PPQ*bpm)<=60,'INVALID_DURATION','Duración de instrumento fuera de los límites de Sonic Studio');
 const index=s.tracks.filter(t=>t.type==='midi').findIndex(t=>t.id===track.id);
 const channel=track.type==='drum'?10:index>=9?index+2:index+1;
 const notes=track.clips.flatMap(c=>c.notes.map(n=>({id:c.id+':'+n.id,pitch:n.pitch,startTick:c.startTick+n.startTick,durationTicks:n.durationTicks,velocity:n.velocity,channel})))
  .sort((a,b)=>a.startTick-b.startTick||(a.id<b.id?-1:a.id>b.id?1:0));
 check(notes.length>0,'EMPTY_TRACK','La pista no contiene notas');
 return copy({interfaceVersion:INSTRUMENT_INTERFACE_VERSION,providerVersion:catalog.providerVersion,projectId:s.id,projectRevision:s.revision,trackId:track.id,kind:track.type,tempoBpm:bpm,ppq:PPQ,sessionSampleRate:SAMPLE_RATE,durationTicks,instrumentId:instrument.id,presetId:preset?.id??null,presetRevision:preset?.revision??null,parameters,notes});
}
