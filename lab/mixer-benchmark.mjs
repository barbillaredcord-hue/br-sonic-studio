import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {createSession,PPQ} from '../project/session.mjs';
import {applyEdit} from '../daw/timeline.mjs';
import {wav} from '../project/native-engine.mjs';
import {prepareAcquiredAudio} from '../daw/audio-acquisition.mjs';
import {renderArrangement} from '../daw/timeline-preview.mjs';
for(const [name,tracks,seconds] of [['Light',4,15],['Standard',8,30],['Advanced',16,60],['Stress',32,60]]){
 let s=createSession({bpm:120});
 const blobs={};
 // Spread short clips across the timeline to respect the 360-second aggregate work limit.
 const clipSeconds=Math.min(seconds,Math.floor(360/tracks));
 const durationTicks=clipSeconds*PPQ*2;
 for(let i=0;i<tracks;i++){
  const id='t'+i,clipId='c'+i,startTick=Math.round((seconds-clipSeconds)*PPQ*2*i/(tracks-1));
  if(i>=15){
   const length=clipSeconds*32000,samples=Float32Array.from({length},(_,j)=>.2*Math.sin(2*Math.PI*(220+i)*j/32000));
   const raw=wav({numberOfChannels:2,length,sampleRate:32000,getChannelData:()=>samples});
   const {asset,blob}=await prepareAcquiredAudio(raw,{type:'imported',name:id,authorized:true,assetId:'a'+i});
   blobs[asset.id]=blob;
   s=applyEdit(s,{type:'addAsset',asset,trackId:id,clipId,startTick});
  }else{
  s=applyEdit(s,{type:'addMidiClip',trackId:id,clipId,startTick,durationTicks});
  for(let j=0;j<clipSeconds*2;j++)s=applyEdit(s,{type:'addNote',clipId,id:'n'+i+'-'+j,pitch:48+i%24,startTick:j*PPQ,durationTicks:Math.floor(PPQ/2),velocity:64});
  }
  s=applyEdit(s,{type:'setTrackMix',trackId:id,patch:{gainDb:-24}});
 }
 global.gc?.();
 const rssBefore=process.memoryUsage().rss;
 const cpu=process.cpuUsage(),start=performance.now();
 const a=await renderArrangement(s,blobs);
 const renderMs=performance.now()-start,usage=process.cpuUsage(cpu);
 const rssAfter=process.memoryUsage().rss;
 const hash=async r=>createHash('sha256').update(Buffer.from(await r.blob.arrayBuffer())).digest('hex');
 const sha256=await hash(a),b=await renderArrangement(s,blobs);
 assert.equal(await hash(b),sha256);
 assert.equal(a.duration,seconds);
 assert.equal(Object.keys(a.trackMeters).length,tracks);
 assert.ok(a.meters.peak>0&&Number.isFinite(a.meters.rms));
 assert.equal(a.clipped,0);
 console.log(JSON.stringify({name,tracks,midiTracks:Math.min(15,tracks),audioTracks:Math.max(0,tracks-15),seconds,aggregateClipSeconds:tracks*clipSeconds,renderMs,realtimeFactor:seconds*1000/renderMs,cpuMs:(usage.user+usage.system)/1000,rssBeforeMiB:rssBefore/1048576,rssAfterMiB:rssAfter/1048576,processPeakRssMiB:process.resourceUsage().maxRSS/1024,clipped:a.clipped,sha256,passed:true}));
}
