import {validateSession,inspectWav,upgradeSession} from './session.mjs';
export const HISTORY_LIMIT=5;
export const DB_NAME='br-sonic-projects';
function fail(message){throw new Error(message)}
export async function verifyIncoming(session,blobs){
  validateSession(session);
  const entries=Object.entries(blobs);
  for(const [id,blob] of entries){
    const a=session.assets.find(a=>a.id===id);
    if(!a)fail('Asset no pertenece a sesión');
    const info=await inspectWav(blob);
    if(info.checksum!==a.checksum||info.frames!==a.frames||info.byteLength!==a.byteLength)fail('Integridad WAV inválida');
  }
}
export function prepareSave(previous,candidate,incoming,now=new Date().toISOString()){
  validateSession(candidate);
  if((previous?.current.revision??0)!==candidate.revision)fail('Conflicto de revisión: vuelve a abrir el proyecto');
  if(previous&&previous.current.id!==candidate.id)fail('Proyecto incorrecto');
  const current=validateSession({...structuredClone(upgradeSession(candidate)),revision:candidate.revision+1,metadata:{...candidate.metadata,updatedAt:now}});
  const history=previous?[previous.current,...previous.history].slice(0,HISTORY_LIMIT):[];
  const blobs={...previous?.blobs,...incoming},descriptors=new Map();
  for(const s of [current,...history])for(const a of s.assets){
    const prior=descriptors.get(a.id);
    if(prior&&prior.checksum!==a.checksum)fail('Identidad de asset reutilizada');
    descriptors.set(a.id,a);
  }
  for(const [id,a] of descriptors){
    if(!(blobs[id] instanceof Blob)||blobs[id].size!==a.byteLength)fail('Audio requerido no disponible');
    const known=[previous?.current,...(previous?.history??[])].filter(Boolean).flatMap(s=>s.assets).find(x=>x.id===id);
    if(!Object.hasOwn(incoming,id)&&(!known||known.checksum!==a.checksum))fail('Asset nuevo sin audio verificado');
  }
  return {id:current.id,current,history,blobs:Object.fromEntries([...descriptors.keys()].map(id=>[id,blobs[id]]))};
}
export function snapshot(record,revision){
  if(!record)fail('Proyecto no encontrado');
  const session=revision===undefined?record.current:[record.current,...record.history].find(s=>s.revision===revision);
  if(!session)fail('Revisión no encontrada');
  validateSession(session);
  const blobs=Object.fromEntries(session.assets.map(a=>[a.id,record.blobs[a.id]]));
  return {session:structuredClone(upgradeSession(session)),blobs,latestRevision:record.current.revision};
}
export function openProjectStore(indexedDB=globalThis.indexedDB){
  if(!indexedDB)return Promise.reject(new Error('Persistencia local no disponible'));
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB_NAME,1);
    req.onupgradeneeded=()=>{req.result.createObjectStore('projects',{keyPath:'id'})};
    req.onerror=()=>reject(req.error);req.onblocked=()=>reject(new Error('Base local bloqueada'));
    req.onsuccess=()=>{
      const db=req.result;db.onversionchange=()=>db.close();
      const read=(operation)=>new Promise((resolve,reject)=>{
        const tx=db.transaction('projects','readonly');const r=operation(tx.objectStore('projects'));
        tx.oncomplete=()=>resolve(r.result);tx.onerror=tx.onabort=()=>reject(tx.error??new Error('Lectura fallida'));
      });
      resolve({
        async save(candidate,blobs={}){
          // Copy before async hashing to prevent mutations before transaction.
          candidate=structuredClone(candidate);blobs={...blobs};await verifyIncoming(candidate,blobs);
          return new Promise((resolve,reject)=>{
            const tx=db.transaction('projects','readwrite'),store=tx.objectStore('projects'),get=store.get(candidate.id);let saved,reason;
            get.onsuccess=()=>{try{saved=prepareSave(get.result,candidate,blobs);store.put(saved)}catch(e){reason=e;tx.abort()}};
            tx.oncomplete=()=>resolve(structuredClone(saved.current));tx.onabort=tx.onerror=()=>reject(reason??tx.error??new Error('Guardado fallido'));
          });
        },
        async load(id,revision){const data=snapshot(await read(s=>s.get(id)),revision);await verifyIncoming(data.session,data.blobs);return data},
        async list(){return (await read(s=>s.getAll())).map(r=>({id:r.id,title:r.current.title,revision:r.current.revision,updatedAt:r.current.metadata.updatedAt})).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))},
        async revisions(id){const r=await read(s=>s.get(id));if(!r)fail('Proyecto no encontrado');return [r.current,...r.history].map(s=>({revision:s.revision,updatedAt:s.metadata.updatedAt}))},
        close(){db.close()}
      });
    };
  });
}
