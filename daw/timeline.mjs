import {validateSession,upgradeSession,PPQ,SAMPLE_RATE} from '../project/session.mjs';
export const MAX_SECONDS=60, HISTORY_LIMIT=40, MAX_CLIPS=128;
const fail=message=>{throw new Error(message)};
const check=(ok,msg)=>{if(!ok)fail(msg)};
const uid=()=>crypto.randomUUID();
const clone=x=>structuredClone(x);
export const ticksToFrames=(ticks,bpm)=>Math.round(ticks*60*SAMPLE_RATE/(PPQ*bpm));
export const framesToTicks=(frames,bpm)=>Math.round(frames*PPQ*bpm/(60*SAMPLE_RATE));
export function timelineDuration(s){return Math.max(0,...s.tracks.flatMap(t=>t.clips.map(c=>ticksToFrames(c.startTick+c.durationTicks,s.tempoMap[0].bpm))))/SAMPLE_RATE}
export function snapTick(value,grid=0){check(Number.isFinite(value)&&Number.isSafeInteger(grid)&&grid>=0,'Posición o snap inválido');return Math.max(0,Math.round(grid?Math.round(value/grid)*grid:value))}
function normalize(s){
  const used=new Set(s.tracks.flatMap(t=>t.clips.map(c=>c.assetId)));
  s.assets=s.assets.filter(a=>used.has(a.id));
  validateSession(s);
  check(s.tracks.flatMap(t=>t.clips).length<=MAX_CLIPS,'Máximo 128 clips');
  check(timelineDuration(s)<=MAX_SECONDS,'El proyecto no puede superar 60 segundos en esta beta');
  // Bound total PCM work even for overlapping repetitions.
  const work=s.tracks.flatMap(t=>t.clips).reduce((n,c)=>n+c.durationTicks,0);
  check(ticksToFrames(work,s.tempoMap[0].bpm)<=SAMPLE_RATE*360,'Demasiados clips superpuestos para esta beta');
  return s;
}
const track=(s,id)=>{const t=s.tracks.find(t=>t.id===id);if(!t)fail('Pista no encontrada');return t};
function locate(s,id){for(const t of s.tracks){const c=t.clips.find(c=>c.id===id);if(c)return {t,c}}fail('Clip no encontrado')}
function audioTrack(s,id){const t=track(s,id);check(t.type==='audio','Solo pistas de audio en DAW-02');return t}
function unique(s,id){check(typeof id==='string'&&!s.tracks.some(t=>t.id===id||t.clips.some(c=>c.id===id)),'Identificador repetido')}
export function applyEdit(session,command){
  validateSession(session);const s=clone(upgradeSession(session));const bpm=s.tempoMap[0].bpm;
  switch(command.type){
    case 'addAsset':{
      const a=clone(command.asset),id=command.trackId??uid(),clipId=command.clipId??uid();
      check(!s.assets.some(x=>x.id===a.id),'Asset repetido');unique(s,id);unique(s,clipId);check(id!==clipId,'Identificador repetido');
      check(s.tracks.length<32&&s.assets.length<32,'Máximo 32 pistas y assets');
      const startTick=snapTick(command.startTick??0,0),durationTicks=Math.floor(a.frames*PPQ*bpm/(60*SAMPLE_RATE));
      check(durationTicks>0,'Audio demasiado corto');s.assets.push(a);
      s.tracks.push({id,type:'audio',name:command.name||'Audio',clips:[{id:clipId,trackId:id,assetId:a.id,startTick,durationTicks,sourceOffsetFrames:0,gainDb:0}],gainDb:0,pan:0,mute:false,solo:false,busId:'master',fx:[]});break
    }
    case 'addTrack':{const id=command.id??uid();unique(s,id);check(s.tracks.length<32,'Máximo 32 pistas');s.tracks.push({id,type:'audio',name:command.name||'Pista '+(s.tracks.length+1),clips:[],gainDb:0,pan:0,mute:false,solo:false,busId:'master',fx:[]});break}
    case 'renameTrack':track(s,command.trackId).name=command.name;break;
    case 'moveTrack':{const i=s.tracks.findIndex(t=>t.id===command.trackId);check(i>=0&&[-1,1].includes(command.direction),'Orden inválido');const j=i+command.direction;if(j>=0&&j<s.tracks.length)[s.tracks[i],s.tracks[j]]=[s.tracks[j],s.tracks[i]];break}
    case 'removeTrack':{track(s,command.trackId);s.tracks=s.tracks.filter(t=>t.id!==command.trackId);break}
    case 'moveClip':{
      const {t,c}=locate(s,command.clipId),dest=audioTrack(s,command.trackId??t.id);
      const startTick=snapTick(command.startTick,command.grid??0);
      t.clips=t.clips.filter(x=>x.id!==c.id);dest.clips.push({...c,trackId:dest.id,startTick});break
    }
    case 'copyClip':{
      const {t,c}=locate(s,command.clipId),dest=audioTrack(s,command.trackId??t.id),id=command.id??uid();unique(s,id);
      const startTick=snapTick(command.startTick??c.startTick,command.grid??0);
      dest.clips.push({...c,id,trackId:dest.id,startTick});break
    }
    case 'trimClip':{
      const {c}=locate(s,command.clipId),a=s.assets.find(a=>a.id===c.assetId);
      const offset=command.sourceOffsetFrames??c.sourceOffsetFrames,duration=command.durationTicks??c.durationTicks;
      check(Number.isSafeInteger(offset)&&offset>=0&&offset<a.frames&&Number.isSafeInteger(duration)&&duration>0,'Recorte inválido');
      check(offset+ticksToFrames(duration,bpm)<=a.frames+1,'Recorte excede el audio original');
      c.sourceOffsetFrames=offset;c.durationTicks=duration;break
    }
    case 'splitClip':{
      const {t,c}=locate(s,command.clipId),id=command.id??uid();unique(s,id);
      const split=snapTick(command.atTick,command.grid??0),left=split-c.startTick;
      check(left>0&&left<c.durationTicks,'El cursor debe estar dentro del clip');
      const right={...c,id,startTick:split,durationTicks:c.durationTicks-left,sourceOffsetFrames:c.sourceOffsetFrames+ticksToFrames(left,bpm)};
      c.durationTicks=left;t.clips.push(right);break
    }
    case 'removeClip':{const {t,c}=locate(s,command.clipId);t.clips=t.clips.filter(x=>x.id!==c.id);break}
    case 'editClip':{
      const {t,c}=locate(s,command.clipId),dest=audioTrack(s,command.trackId??t.id),a=s.assets.find(a=>a.id===c.assetId);
      const startTick=snapTick(command.startTick,command.grid??0),offset=command.sourceOffsetFrames??c.sourceOffsetFrames,duration=command.durationTicks??c.durationTicks;
      check(Number.isSafeInteger(offset)&&offset>=0&&offset<a.frames&&Number.isSafeInteger(duration)&&duration>0&&offset+ticksToFrames(duration,bpm)<=a.frames+1,'Recorte inválido o excede el audio original');
      t.clips=t.clips.filter(x=>x.id!==c.id);dest.clips.push({...c,trackId:dest.id,startTick,sourceOffsetFrames:offset,durationTicks:duration});break
    }
    default:fail('Operación no compatible');
  }
  return normalize(s);
}
export class TimelineHistory {
  constructor(session){this.reset(session)}
  reset(session){this.current=clone(upgradeSession(session));this.past=[];this.future=[];return this.current}
  apply(command){const next=applyEdit(this.current,command);if(JSON.stringify(next)===JSON.stringify(this.current))return this.current;this.past.push(this.current);if(this.past.length>HISTORY_LIMIT)this.past.shift();this.current=next;this.future=[];return next}
  undo(){if(!this.past.length)return this.current;this.future.push(this.current);this.current=this.past.pop();return this.current}
  redo(){if(!this.future.length)return this.current;this.past.push(this.current);this.current=this.future.pop();return this.current}
  // Saving advances the project revision; undo keeps edits, but must never write stale revisions.
  rebase(saved){validateSession(saved);check(saved.id===this.current.id,'Proyecto incorrecto');const base=s=>({...s,title:saved.title,revision:saved.revision,metadata:{...s.metadata,updatedAt:saved.metadata.updatedAt}});this.past=this.past.map(base);this.future=this.future.map(base);this.current=clone(saved)}
}
