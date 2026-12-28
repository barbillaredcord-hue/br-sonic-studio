import {validateSession,SAMPLE_RATE,inspectWav} from '../project/session.mjs';
import {renderDrumTrack} from './drum-preview.mjs';
import {renderMidiTrack} from './midi.mjs';
import {wav} from '../project/native-engine.mjs';
import {ticksToFrames,timelineDuration,MAX_SECONDS,MAX_CLIPS} from './timeline.mjs';
// Local preview/export of user-owned, already-rendered audio; no composition or external engine.
export async function renderArrangement(session,blobs){
  validateSession(session);
  const bpm=session.tempoMap[0].bpm,duration=timelineDuration(session),length=Math.round(duration*SAMPLE_RATE);
  if(!length)return {blob:null,duration:0,clipped:0};
  const clips=session.tracks.flatMap(t=>t.clips.map(c=>({t,c})));
  if(duration>MAX_SECONDS||clips.length>MAX_CLIPS||clips.reduce((n,{c})=>n+ticksToFrames(c.durationTicks,bpm),0)>SAMPLE_RATE*360)throw new Error('Límites de previsualización superados');
  const data=new Map();
  for(const asset of session.assets){
    const blob=blobs[asset.id];const info=await inspectWav(blob);
    if(info.checksum!==asset.checksum||info.frames!==asset.frames)throw new Error('Integridad del audio inválida');
    data.set(asset.id,new DataView(await blob.arrayBuffer()));
  }
  // Preserve the original WAV byte-for-byte when the arrangement is untouched.
  if(clips.length===1&&clips[0].t.type==='audio'){const {t,c}=clips[0],a=session.assets.find(a=>a.id===c.assetId);
    if(c.startTick===0&&c.sourceOffsetFrames===0&&length===a.frames&&t.gainDb===0&&t.pan===0&&!t.mute&&c.gainDb===0&&session.masterBus.gainDb===0&&!session.tracks.some(x=>x.solo&&!t.solo))return {blob:blobs[a.id],duration,clipped:0};
  }
  const left=new Float32Array(length),right=new Float32Array(length),solo=session.tracks.some(t=>t.solo);
  for(const {t,c} of clips){
    if(t.type!=='audio'||t.mute||(solo&&!t.solo))continue;
    const a=session.assets.find(a=>a.id===c.assetId),view=data.get(c.assetId),start=ticksToFrames(c.startTick,bpm);
    const count=Math.min(ticksToFrames(c.durationTicks,bpm),a.frames-c.sourceOffsetFrames,length-start);
    const gain=10**((t.gainDb+c.gainDb+session.masterBus.gainDb)/20),gl=gain*Math.min(1,1-t.pan),gr=gain*Math.min(1,1+t.pan);
    for(let i=0;i<count;i++){const offset=44+(c.sourceOffsetFrames+i)*4;left[start+i]+=view.getInt16(offset,true)/32768*gl;right[start+i]+=view.getInt16(offset+2,true)/32768*gr}
  }
  for(const t of session.tracks)if(t.type==='midi'&&!t.mute&&(!solo||t.solo))renderMidiTrack(t,left,right,bpm,session.masterBus.gainDb);
  for(const t of session.tracks)if(t.type==='drum'&&!t.mute&&(!solo||t.solo))renderDrumTrack(t,left,right,bpm,session.masterBus.gainDb);
  let clipped=0;for(let i=0;i<length;i++){if(Math.abs(left[i])>1)clipped++;if(Math.abs(right[i])>1)clipped++}
  return {blob:wav({numberOfChannels:2,length,sampleRate:SAMPLE_RATE,getChannelData:i=>i?right:left}),duration,clipped};
}
