import {DRUM_PITCHES,DRUM_STEP,DRUM_BAR,DRUM_BARS} from './drum-contract.mjs';
import {validateRenderConfig,NATIVE_ENGINE_VERSION} from './native-engine.mjs';
export const SCHEMA_VERSION=4, PPQ=960, SAMPLE_RATE=32000;
const check=(condition,message)=>{if(!condition)throw new Error(message)};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const number=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
const text=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x)&&!Object.hasOwn(Object.prototype,x)&&x!=='prototype';
const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const keys=(x,allowed)=>obj(x)&&Object.keys(x).every(k=>allowed.includes(k));
const uuid=()=>globalThis.crypto.randomUUID();
export function validateSession(s){
  check(keys(s,['schemaVersion','id','revision','title','ppq','sampleRate','tempoMap','timeSignature','tracks','assets','masterBus','metadata']),'Sesión inválida');
  check([1,2,3,SCHEMA_VERSION].includes(s.schemaVersion),'Versión de sesión no compatible');
  check(id(s.id)&&int(s.revision,0,Number.MAX_SAFE_INTEGER)&&text(s.title,120),'Identidad/revisión inválida');
  check(s.ppq===PPQ&&s.sampleRate===SAMPLE_RATE,'Unidades inválidas');
  check(Array.isArray(s.tempoMap)&&s.tempoMap.length===1&&keys(s.tempoMap[0],['tick','bpm'])&&s.tempoMap[0].tick===0&&int(s.tempoMap[0].bpm,60,160),'Tempo inválido (solo tempo constante v1)');
  check(keys(s.timeSignature,['numerator','denominator'])&&s.timeSignature.numerator===4&&s.timeSignature.denominator===4,'Compás inválido (solo 4/4 v1)');
  check(keys(s.masterBus,['id','gainDb'])&&s.masterBus.id==='master'&&number(s.masterBus.gainDb,-60,6),'Bus inválido');
  check(keys(s.metadata,['createdAt','updatedAt','generator'])&&date(s.metadata.createdAt)&&date(s.metadata.updatedAt)&&s.metadata.updatedAt>=s.metadata.createdAt,'Metadatos inválidos');
  if(s.metadata.generator!==null){
    check(keys(s.metadata.generator,['engine','version','config'])&&s.metadata.generator.engine==='br-native'&&s.metadata.generator.version===NATIVE_ENGINE_VERSION,'Motor inválido');
    check(keys(s.metadata.generator.config,['prompt','style','seconds','bpm']),'Configuración inválida');validateRenderConfig(s.metadata.generator.config);
    check(s.metadata.generator.config.bpm===s.tempoMap[0].bpm,'Tempo incoherente');
  }
  check(Array.isArray(s.assets)&&s.assets.length<=32&&Array.isArray(s.tracks)&&s.tracks.length<=32,'Límites de sesión');
  const assets=new Map();
  for(const a of s.assets){
    check(keys(a,['id','mediaType','sampleRate','channels','frames','byteLength','checksum','storageRef','provenance','ownerId']),'Asset inválido');
    check(id(a.id)&&!assets.has(a.id)&&a.storageRef===a.id&&a.ownerId==='local','Identidad de asset inválida');
    check(a.mediaType==='audio/wav'&&a.sampleRate===SAMPLE_RATE&&a.channels===2&&int(a.frames,1,60*SAMPLE_RATE)&&a.byteLength===44+a.frames*4,'Formato inválido');
    check(typeof a.checksum==='string'&&/^[a-f0-9]{64}$/.test(a.checksum),'Checksum inválido');
    const native=keys(a.provenance,['type','engine','engineVersion'])&&a.provenance.type==='original'&&a.provenance.engine==='br-native'&&a.provenance.engineVersion===NATIVE_ENGINE_VERSION;
    const acquired=s.schemaVersion>=2&&keys(a.provenance,['type','name','sourceMime','authorized','acquiredAt'])&&['imported','recorded'].includes(a.provenance.type)&&text(a.provenance.name,120)&&typeof a.provenance.sourceMime==='string'&&a.provenance.sourceMime.length<=120&&a.provenance.authorized===true&&date(a.provenance.acquiredAt);
    check(native||acquired,'Procedencia no compatible');
    assets.set(a.id,a);
  }
  const trackIds=new Set(),clipIds=new Set(),used=new Set();let totalNotes=0,noteTicks=0,midiTracks=0,drumTracks=0;
  for(const t of s.tracks){
    check(keys(t,['id','type','name','clips','gainDb','pan','mute','solo','busId','fx']),'Pista inválida');
    check(id(t.id)&&!trackIds.has(t.id)&&(['audio','midi','instrument'].includes(t.type)||(s.schemaVersion>=4&&t.type==='drum'))&&text(t.name,120),'Identidad de pista inválida');trackIds.add(t.id);
    check(number(t.gainDb,-60,6)&&number(t.pan,-1,1)&&typeof t.mute==='boolean'&&typeof t.solo==='boolean'&&t.busId==='master'&&Array.isArray(t.fx)&&t.fx.length===0,'Mezcla inválida');
    check(Array.isArray(t.clips)&&t.clips.length<=256,'Límite de clips');
    if(t.type==='midi')check(++midiTracks<=15,'Máximo 15 pistas MIDI');
    if(t.type==='drum')check(++drumTracks<=1,'Una pista de percusión por sesión');
    for(const c of t.clips){
      if((t.type==='midi'&&s.schemaVersion>=3)||(t.type==='drum'&&s.schemaVersion>=4)){
        check(keys(c,['id','trackId','startTick','durationTicks','notes'])&&id(c.id)&&!clipIds.has(c.id)&&c.trackId===t.id,'Clip MIDI inválido');clipIds.add(c.id);
        check(int(c.startTick,0,PPQ*960)&&int(c.durationTicks,1,PPQ*960)&&Array.isArray(c.notes)&&c.notes.length<=512,'Duración MIDI inválida');
        if(t.type==='drum')check(DRUM_BARS.includes(c.durationTicks/DRUM_BAR),'Patrón de 1, 2 o 4 compases');
        const ids=new Set(),steps=new Set();for(const n of c.notes){
          check(keys(n,['id','pitch','startTick','durationTicks','velocity'])&&id(n.id)&&!ids.has(n.id)&&int(n.pitch,0,127)&&int(n.velocity,1,127)&&int(n.startTick,0,c.durationTicks-1)&&int(n.durationTicks,1,c.durationTicks-n.startTick),'Nota MIDI inválida');ids.add(n.id);if(t.type==='drum'){const step=n.pitch+':'+n.startTick;check(DRUM_PITCHES.includes(n.pitch)&&n.startTick%DRUM_STEP===0&&n.durationTicks===DRUM_STEP&&!steps.has(step),'Paso de percusión inválido o repetido');steps.add(step)}totalNotes++;noteTicks+=n.durationTicks;
        }continue;
      }
      check(keys(c,['id','trackId','assetId','startTick','durationTicks','sourceOffsetFrames','gainDb']),'Clip inválido');
      check(t.type==='audio'&&id(c.id)&&!clipIds.has(c.id)&&c.trackId===t.id&&assets.has(c.assetId),'Referencia de clip inválida');clipIds.add(c.id);used.add(c.assetId);
      const a=assets.get(c.assetId);
      check(int(c.startTick,0,PPQ*960)&&int(c.durationTicks,1,PPQ*960)&&int(c.sourceOffsetFrames,0,a.frames-1)&&number(c.gainDb,-60,6),'Posición de clip inválida');
      const frames=c.durationTicks*60*SAMPLE_RATE/(PPQ*s.tempoMap[0].bpm);
      check(c.sourceOffsetFrames+frames<=a.frames+SAMPLE_RATE*60/(PPQ*s.tempoMap[0].bpm),'Clip excede el audio');
    }
  }
  check(totalNotes<=2048&&noteTicks*60/(PPQ*s.tempoMap[0].bpm)<=360,'Límite de notas o polifonía MIDI');
  check(used.size===assets.size,'Asset sin clip');return s;
}
export function createSession({title='Nuevo proyecto',bpm=90,now=new Date().toISOString(),id:sessionId=uuid()}={}){
  return validateSession({schemaVersion:SCHEMA_VERSION,id:sessionId,revision:0,title,ppq:PPQ,sampleRate:SAMPLE_RATE,tempoMap:[{tick:0,bpm}],timeSignature:{numerator:4,denominator:4},tracks:[],assets:[],masterBus:{id:'master',gainDb:0},metadata:{createdAt:now,updatedAt:now,generator:null}});
}
export function upgradeSession(session){validateSession(session);return session.schemaVersion<SCHEMA_VERSION?validateSession({...structuredClone(session),schemaVersion:SCHEMA_VERSION}):session}
export function importSession(json){check(typeof json==='string'&&json.length<=2_000_000,'Documento inválido');return upgradeSession(JSON.parse(json))}
export function serializeSession(session){return JSON.stringify(validateSession(session))}
export async function inspectWav(blob){
  check(blob instanceof Blob&&blob.size>=48&&blob.size<=44+60*SAMPLE_RATE*4,'WAV inválido');
  const b=await blob.arrayBuffer(),v=new DataView(b),str=(p,n)=>String.fromCharCode(...new Uint8Array(b,p,n));
  const frames=(b.byteLength-44)/4;
  check(str(0,4)==='RIFF'&&v.getUint32(4,true)===b.byteLength-8&&str(8,8)==='WAVEfmt '&&v.getUint32(16,true)===16&&v.getUint16(20,true)===1&&v.getUint16(22,true)===2&&v.getUint32(24,true)===SAMPLE_RATE&&v.getUint32(28,true)===SAMPLE_RATE*4&&v.getUint16(32,true)===4&&v.getUint16(34,true)===16&&str(36,4)==='data'&&v.getUint32(40,true)===b.byteLength-44&&Number.isInteger(frames),'WAV PCM16 estéreo inválido');
  const checksum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
  return {frames,checksum,byteLength:b.byteLength};
}
export async function attachNativeMix(session,config,blob,{assetId=uuid(),trackId=uuid(),clipId=uuid(),now=new Date().toISOString()}={}){
  session=upgradeSession(session);config=validateRenderConfig(config);const info=await inspectWav(blob);
  check(info.frames===config.seconds*SAMPLE_RATE,'Duración WAV no coincide');
  const asset={id:assetId,mediaType:'audio/wav',sampleRate:SAMPLE_RATE,channels:2,...info,storageRef:assetId,provenance:{type:'original',engine:'br-native',engineVersion:NATIVE_ENGINE_VERSION},ownerId:'local'};
  const clip={id:clipId,trackId,assetId,startTick:0,durationTicks:Math.round(config.seconds*config.bpm*PPQ/60),sourceOffsetFrames:0,gainDb:0};
  // A stereo mix is one audio asset, never pretend to have separate stems.
  const next={...session,tempoMap:[{tick:0,bpm:config.bpm}],assets:[asset],tracks:[{id:trackId,type:'audio',name:'Mezcla estéreo',clips:[clip],gainDb:0,pan:0,mute:false,solo:false,busId:'master',fx:[]}],metadata:{...session.metadata,updatedAt:now,generator:{engine:'br-native',version:NATIVE_ENGINE_VERSION,config}}};
  return validateSession(next);
}
