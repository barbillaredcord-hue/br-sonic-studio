import {normalizeInstrumentCatalog,prepareInstrumentTrack} from './instrument-gateway.mjs';
const fail=message=>{throw new Error(message)};
const check=(value,message)=>{if(!value)fail(message)};
const MAX_JSON=1024*1024;
export async function readInstrumentJson(file){
 check(file instanceof Blob&&file.size>0&&file.size<=MAX_JSON,'Archivo JSON vacío o demasiado grande');
 return JSON.parse(await file.text());
}
export function createInstrumentDraft(session,catalog,bindings){
 check(session&&catalog&&Array.isArray(bindings)&&bindings.length<=32,'Borrador inválido');
 const c=normalizeInstrumentCatalog(catalog);
 const seen=new Set(),normalized=[];
 for(const entry of bindings){
  check(entry&&!seen.has(entry.trackId),'Pista duplicada');seen.add(entry.trackId);
  const plan=prepareInstrumentTrack(session,entry.trackId,c,entry.binding);
  normalized.push({trackId:plan.trackId,binding:{instrumentId:plan.instrumentId,presetId:plan.presetId,presetRevision:plan.presetRevision,parameters:plan.parameters}});
 }
 return {version:1,projectId:session.id,providerVersion:c.providerVersion,bindings:normalized};
}
export function restoreInstrumentDraft(session,catalog,document){
 check(document&&document.version===1&&document.projectId===session?.id&&document.providerVersion===catalog?.providerVersion,'Borrador incompatible con proyecto o catálogo');
 return createInstrumentDraft(session,catalog,document.bindings);
}
