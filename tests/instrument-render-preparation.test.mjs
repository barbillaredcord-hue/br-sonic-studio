import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createSession,inspectWav} from '../project/session.mjs';
import {createInstrumentDraft} from '../daw/instrument-draft.mjs';
import {planInstrumentRender,prepareInstrumentRenderBatch} from '../lab/instrument-render-preparation.mjs';

const catalog={interfaceVersion:1,providerVersion:'fixture',instruments:[{id:'keys',label:'Keys',kind:'midi',available:true,parameters:[],presets:[]}]};
function setup(){
 const s=createSession({id:'project',bpm:137});
 s.masterBus.gainDb=-4;
 s.tracks=['a','b'].map((id,i)=>({id,type:'midi',name:id,gainDb:-6+i,pan:i*.5,mute:i===1,solo:i===0,busId:'master',fx:[],clips:[{id:'clip'+id,trackId:id,startTick:480+i*120,durationTicks:481,notes:[{id:'n',pitch:60,startTick:27,durationTicks:120,velocity:80}]}]}));
 const d=createInstrumentDraft(s,catalog,s.tracks.map(t=>({trackId:t.id,binding:{instrumentId:'keys',presetId:null,presetRevision:null}})));
 return {s,d,c:structuredClone(catalog)};
}
function wav(frames){
 const audio=Buffer.alloc(44+frames*4);audio.write('RIFF');audio.writeUInt32LE(audio.length-8,4);audio.write('WAVEfmt ',8);audio.writeUInt32LE(16,16);audio.writeUInt16LE(1,20);audio.writeUInt16LE(2,22);audio.writeUInt32LE(48000,24);audio.writeUInt32LE(192000,28);audio.writeUInt16LE(4,32);audio.writeUInt16LE(16,34);audio.write('data',36);audio.writeUInt32LE(audio.length-44,40);
 return {audio,frames,sampleRate:48000,channels:2,sha256:createHash('sha256').update(audio).digest('hex')};
}
function fake(c,hook=()=>{}){
 const calls=[];
 return {calls,describe:async()=>structuredClone(c),async render(s,selections,options){
  calls.push({selections,options});
  const t=s.tracks.find(t=>t.id===selections[0].trackId);const ticks=Math.max(...t.clips.map(c=>c.startTick+c.durationTicks));
  const result=wav(Math.ceil(ticks*60*48000/(960*s.tempoMap[0].bpm)));return hook(result,calls.length)??result;
 }};
}
test('plan follows session track order, absolute ticks and mixer metadata',()=>{
 const {s,c,d}=setup(),p=planInstrumentRender(s,c,{...d,bindings:d.bindings.slice().reverse()});
 assert.deepEqual(p.tracks.map(t=>t.trackId),['a','b']);assert.deepEqual(p.tracks.map(t=>t.durationTicks),[961,1081]);
 assert.equal(p.tracks[0].startTick,0);assert.equal(p.tracks[1].mix.mute,true);assert.equal(p.masterGainDb,-4);assert.equal(p.anySolo,true);
 assert.equal(p.timelineFrames,p.tracks[1].frames);
});
test('default disabled, no discovery or render',async()=>{
 const {s,c,d}=setup();let called=0;
 await assert.rejects(prepareInstrumentRenderBatch(s,c,d,{bridge:{describe(){called++},render(){called++}}}),{code:'RENDER_DISABLED'});
 assert.equal(called,0);
});
test('isolated sequential dry stems align to timeline and preserve project bytes',async()=>{
 const {s,c,d}=setup(),before=JSON.stringify(s),bridge=fake(c);
 const result=await prepareInstrumentRenderBatch(s,c,d,{enabled:true,bridge,seed:7});
 assert.equal(JSON.stringify(s),before);assert.equal(result.manifest.attached,false);assert.equal(result.manifest.masterGainApplied,false);
 assert.equal(bridge.calls.length,2);assert.deepEqual(bridge.calls.map(x=>x.selections.map(y=>y.trackId)),[['a'],['b']]);
 assert.ok(bridge.calls.every(x=>x.options.seed===7));
 for(const [i,stem] of result.stems.entries()){
  const info=await inspectWav(stem.blob);assert.equal(info.checksum,stem.sha256);assert.equal(info.frames,result.manifest.tracks[i].frames);
  assert.equal(stem.startTick,0);assert.equal(result.manifest.stems[i].blob,undefined);assert.ok(Math.abs(stem.frameCorrection)<=1);
 }
});
test('reject changed catalog, wrong frame count and corrupt payload',async()=>{
 const {s,c,d}=setup();
 await assert.rejects(prepareInstrumentRenderBatch(s,c,d,{enabled:true,bridge:fake({...c,providerVersion:'other'})}),{code:'CATALOG_CHANGED'});
 await assert.rejects(prepareInstrumentRenderBatch(s,c,d,{enabled:true,bridge:fake(c,r=>wav(r.frames+2))}),{code:'FRAME_MISMATCH'});
 await assert.rejects(prepareInstrumentRenderBatch(s,c,d,{enabled:true,bridge:fake(c,r=>({...r,sha256:'0'.repeat(64)}))}),{code:'INVALID_AUDIO'});
});
test('project mutation or cancellation during render returns no batch',async()=>{
 const {s,c,d}=setup();
 await assert.rejects(prepareInstrumentRenderBatch(s,c,d,{enabled:true,bridge:fake(c,()=>{s.tracks[0].pan=.7})}),{code:'STALE_RENDER'});
 const ac=new AbortController(),bridge=fake(c,()=>{ac.abort()});
 await assert.rejects(prepareInstrumentRenderBatch(s,c,d,{enabled:true,bridge,signal:ac.signal}),{code:'CANCELLED'});assert.equal(bridge.calls.length,1);
});
test('guard rejects empty draft, excessive timeline and invalid seed',()=>{
 const {s,c,d}=setup();assert.throws(()=>planInstrumentRender(s,c,{...d,bindings:[]}),{code:'INVALID_TIMELINE'});
 assert.throws(()=>planInstrumentRender(s,c,d,{seed:-1}),{code:'INVALID_SEED'});
 s.tracks[0].clips[0].startTick=200000;assert.throws(()=>planInstrumentRender(s,c,d),{code:'INVALID_TIMELINE'});
});
test('aggregate render budget is checked before provider calls',async()=>{
 const {s,c}=setup();
 s.tracks=Array.from({length:3},(_,i)=>{const t=structuredClone(s.tracks[0]);t.id='t'+i;t.clips[0].id='c'+i;t.clips[0].trackId=t.id;t.clips[0].startTick=120000;return t});
 const d=createInstrumentDraft(s,c,s.tracks.map(t=>({trackId:t.id,binding:{instrumentId:'keys',presetId:null,presetRevision:null}})));
 const bridge=fake(c);await assert.rejects(prepareInstrumentRenderBatch(s,c,d,{enabled:true,bridge}),{code:'BATCH_LIMIT'});assert.equal(bridge.calls.length,0);
});
