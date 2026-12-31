// Node-only, opt-in laboratory. No browser imports, session writes or live playback.
import {createHash} from 'node:crypto';
import {validateSession,inspectWav,SAMPLE_RATE} from '../project/session.mjs';
import {ticksToFrames,timelineDuration,MAX_SECONDS,MAX_CLIPS} from '../daw/timeline.mjs';
import {normalizeInstrumentCatalog,prepareInstrumentTrack} from '../daw/instrument-gateway.mjs';
import {restoreInstrumentDraft} from '../daw/instrument-draft.mjs';
import {convertCandidateToSession} from './candidate-wav-conversion.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>hash(JSON.stringify(x));
const fail=code=>{throw Object.assign(new Error(code),{code})};
const check=(ok,code)=>{if(!ok)fail(code)};
const stop=signal=>{if(signal?.aborted)fail('CANCELLED')};
const MAX_BATCH_FRAMES=120*SAMPLE_RATE;

export function planInstrumentRender(session,catalog,draft,{seed=1}={}){
 const s=validateSession(session),c=normalizeInstrumentCatalog(catalog);
 check(Number.isSafeInteger(seed)&&seed>=0&&seed<=4294967295,'INVALID_SEED');
 const duration=timelineDuration(s),bpm=s.tempoMap[0].bpm;
 const clips=s.tracks.flatMap(t=>t.clips);
 check(duration>0&&duration<=MAX_SECONDS&&clips.length<=MAX_CLIPS&&
  clips.reduce((sum,clip)=>sum+ticksToFrames(clip.durationTicks,bpm),0)<=360*SAMPLE_RATE,'INVALID_TIMELINE');
 const d=restoreInstrumentDraft(s,c,draft);
 check(d.bindings.length>0,'INVALID_TIMELINE');
 const tracks=s.tracks.filter(t=>d.bindings.some(b=>b.trackId===t.id)).map(t=>{
  const selection=d.bindings.find(b=>b.trackId===t.id),p=prepareInstrumentTrack(s,t.id,c,selection.binding);
  return {trackId:t.id,kind:t.type,selection,notes:p.notes.length,startTick:0,durationTicks:p.durationTicks,
   frames:ticksToFrames(p.durationTicks,bpm),mix:{gainDb:t.gainDb,pan:t.pan,mute:t.mute,solo:t.solo,busId:t.busId}};
 });
 check(tracks.every(t=>t.frames>0)&&tracks.reduce((sum,t)=>sum+t.frames,0)<=MAX_BATCH_FRAMES,'BATCH_LIMIT');
 return {version:1,projectId:s.id,projectRevision:s.revision,sessionSha256:digest(s),catalogSha256:digest(c),
  draftSha256:digest(d),providerVersion:c.providerVersion,seed,bpm,ppq:s.ppq,sampleRate:SAMPLE_RATE,channels:2,
  timelineFrames:Math.round(duration*SAMPLE_RATE),masterGainDb:s.masterBus.gainDb,anySolo:s.tracks.some(t=>t.solo),
  mode:'dry',tracks};
}

async function alignedStem(converted,expected){
 // Converter floors 3:2; timeline rounds to nearest frame. Correct only the
 // permitted one-frame boundary difference, never shift or stretch MIDI events.
 const info=await inspectWav(converted.blob);
 check(info.checksum===converted.sha256&&Math.abs(info.frames-expected)<=1,'FRAME_MISMATCH');
 let blob=converted.blob;
 if(info.frames!==expected){
  const old=new Uint8Array(await blob.arrayBuffer()),next=new Uint8Array(44+expected*4);
  next.set(old.subarray(0,next.length));
  const view=new DataView(next.buffer);view.setUint32(4,next.length-8,true);view.setUint32(40,next.length-44,true);
  blob=new Blob([next],{type:'audio/wav'});
 }
 return {blob,info:await inspectWav(blob),frameCorrection:expected-info.frames};
}

export async function prepareInstrumentRenderBatch(session,catalog,draft,{enabled=false,bridge,signal,seed=1}={}){
 check(enabled===true&&typeof bridge?.describe==='function'&&typeof bridge?.render==='function','RENDER_DISABLED');
 stop(signal);
 const snapshot=structuredClone(session),localCatalog=normalizeInstrumentCatalog(catalog);
 const plan=planInstrumentRender(snapshot,localCatalog,draft,{seed});
 const verifyCatalog=async()=>{
  stop(signal);
  check(digest(normalizeInstrumentCatalog(await bridge.describe()))===plan.catalogSha256,'CATALOG_CHANGED');
  stop(signal);
 };
 await verifyCatalog();
 const stems=[];
 for(const track of plan.tracks){
  stop(signal);
  // One isolated request per selected track; no master gain, pan or fader is baked in.
  const result=await bridge.render(structuredClone(snapshot),[structuredClone(track.selection)],{seed,signal,expectedCatalogSha256:plan.catalogSha256});
  stop(signal);
  check(result?.frames===Math.ceil(track.durationTicks*60*48000/(plan.ppq*plan.bpm)),'FRAME_MISMATCH');
  const converted=await convertCandidateToSession(result);
  stop(signal);
  const aligned=await alignedStem(converted,track.frames);
  stems.push({trackId:track.trackId,blob:aligned.blob,frames:aligned.info.frames,byteLength:aligned.info.byteLength,
   sha256:aligned.info.checksum,sourceSha256:converted.sourceSha256,conversionClippedSamples:converted.clippedSamples,
   frameCorrection:aligned.frameCorrection,startTick:0,durationTicks:track.durationTicks,mix:track.mix});
 }
 await verifyCatalog();
 check(digest(session)===plan.sessionSha256&&digest(normalizeInstrumentCatalog(catalog))===plan.catalogSha256&&
  digest(restoreInstrumentDraft(session,catalog,draft))===plan.draftSha256,'STALE_RENDER');
 stop(signal);
 return {manifest:{...plan,attached:false,masterGainApplied:false,
  stems:stems.map(({blob,...metadata})=>metadata)},stems};
}

