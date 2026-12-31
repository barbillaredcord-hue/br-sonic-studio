import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createSession,inspectWav} from '../project/session.mjs';
import {createInstrumentDraft,restoreInstrumentDraft} from '../daw/instrument-draft.mjs';
import {createCandidateBridge} from '../lab/audio-engine-candidate.mjs';
import {prepareInstrumentRenderBatch} from '../lab/instrument-render-preparation.mjs';
import {renderArrangement} from '../daw/timeline-preview.mjs';

const capabilities=()=>({namespace:'virtual-instruments/v1',contractVersion:1,runtime:'node',offlineRender:true,referenceSdkValidated:true,remoteFallback:false,ppq:960,sampleRates:[48000],channels:[2],formats:['wav-pcm16'],backendVersion:'integration-fixture'});
const instruments=()=>({contractVersion:1,instruments:[
 {id:'keys',displayName:'Keys',availability:'available',parameters:{level:{min:0,max:1,defaultValue:.5}},presets:[{id:'basic',instrumentId:'keys',availability:'available',revision:1,parameters:{level:.4}}]},
 {id:'drums',displayName:'Drums',availability:'available',parameters:{},presets:[],drumNotes:{36:'kick'}}
]});
function session(){
 const s=createSession({id:'local-project',title:'Local-only metadata',bpm:137});
 s.masterBus.gainDb=-3;
 s.tracks=['midi','drum'].map((type,i)=>({id:'track'+i,type,name:type,gainDb:-6+i,pan:.5*i,mute:i===1,solo:i===0,busId:'master',fx:[],clips:[{id:'c'+i,trackId:'track'+i,startTick:i*480,durationTicks:3840,notes:[{id:'note',pitch:i?36:60,startTick:240,durationTicks:240,velocity:90}]}]}));
 return s;
}
// Deterministic non-musical measurement pulse in one channel at the first event.
function response(req){
 const frames=Math.ceil(req.durationTicks*60*48000/(req.tempoBpm*req.ppq)),audio=Buffer.alloc(44+frames*4);
 audio.write('RIFF');audio.writeUInt32LE(audio.length-8,4);audio.write('WAVEfmt ',8);audio.writeUInt32LE(16,16);audio.writeUInt16LE(1,20);audio.writeUInt16LE(2,22);audio.writeUInt32LE(48000,24);audio.writeUInt32LE(192000,28);audio.writeUInt16LE(4,32);audio.writeUInt16LE(16,34);audio.write('data',36);audio.writeUInt32LE(audio.length-44,40);
 const pos=Math.round(req.tracks[0].events[0].startTick*60*48000/(req.tempoBpm*req.ppq));
 for(let i=pos;i<Math.min(pos+96,frames);i++)audio.writeInt16LE(12000,44+i*4);
 return {contractVersion:1,namespace:req.namespace,requestId:req.requestId,state:'succeeded',result:{audio,frames,sampleRate:48000,channels:2,format:'wav-pcm16',sha256:createHash('sha256').update(audio).digest('hex')}};
}
function fixture(){
 const requests=[],client={capabilities:async()=>capabilities(),instruments:async()=>instruments(),render:async req=>{requests.push(req);return response(req)},cancel:async()=>({cancelled:true})};
 return {client,requests,bridge:createCandidateBridge({enabled:true,client,timeoutMs:2000})};
}
async function context(f=fixture()){
 const s=session(),c=await f.bridge.describe();
 const d=restoreInstrumentDraft(s,c,JSON.parse(JSON.stringify(createInstrumentDraft(s,c,[
  {trackId:'track0',binding:{instrumentId:'keys',presetId:'basic',presetRevision:1,parameters:{level:.6}}},
  {trackId:'track1',binding:{instrumentId:'drums',presetId:null,presetRevision:null}}
 ]))));
 return {...f,s,c,d};
}
const render=(x,options={})=>prepareInstrumentRenderBatch(x.s,x.c,x.d,{enabled:true,bridge:x.bridge,seed:7,...options});

test('full consumer flow: imported draft, actual adapter, aligned stereo, unchanged existing DAW preview and deterministic repeat',async()=>{
 const x=await context(),before=JSON.stringify(x.s),preview=await renderArrangement(x.s,{});
 const initial=await inspectWav(preview.blob),a=await render(x),b=await render(x);
 assert.equal(JSON.stringify(x.s),before);
 assert.equal((await inspectWav((await renderArrangement(x.s,{})).blob)).checksum,initial.checksum);
 assert.deepEqual(a.manifest,b.manifest);assert.equal(a.manifest.attached,false);assert.equal(x.requests.length,4);
 for(const [i,stem] of a.stems.entries()){
  const req=x.requests[i],event=req.tracks[0].events[0],info=await inspectWav(stem.blob);
  assert.equal(req.tracks.length,1);assert.equal(req.seed,7);assert.equal(event.channel,i?10:1);assert.equal(event.startTick,i?720:240);
  assert.equal(req.expectedCatalogSha256,undefined);assert.equal(req.projectId,undefined);assert.equal(req.title,undefined);
  assert.equal(info.checksum,stem.sha256);assert.equal(info.frames,a.manifest.tracks[i].frames);
  const view=new DataView(await stem.blob.arrayBuffer()),expected=Math.round(event.startTick*60*32000/(137*960));let first=-1;
  for(let frame=0;frame<info.frames;frame++){assert.equal(view.getInt16(46+frame*4,true),0);if(first<0&&Math.abs(view.getInt16(44+frame*4,true))>300)first=frame}
  assert.ok(first>=expected-25&&first<=expected+25,'pulse starts near timeline event');
 }
 assert.equal(a.manifest.stems[1].mix.mute,true);assert.equal(a.manifest.masterGainApplied,false);
});

test('per-request catalog pin blocks temporary drift before rendering',async()=>{
 const x=await context();let reads=0;
 x.client.instruments=async()=>{const value=instruments();if(++reads===2)value.instruments[0].presets[0].parameters.level=.8;return value};
 await assert.rejects(render(x),{code:'CATALOG_CHANGED'});assert.equal(x.requests.length,0);
});

test('catalog change after a stem rejects the whole batch, retry is safe',async()=>{
 const x=await context();let reads=0;
 x.client.instruments=async()=>{const value=instruments();if(++reads===4)value.instruments[0].displayName='Changed';return value};
 await assert.rejects(render(x),{code:'CATALOG_CHANGED'});assert.equal(x.requests.length,2);
 x.client.instruments=async()=>instruments();assert.equal((await render(x)).stems.length,2);
});

test('provider failure on second track is sanitized and no partial batch is returned',async()=>{
 const x=await context(),before=JSON.stringify(x.s);
 x.client.render=async req=>{x.requests.push(req);if(x.requests.length===2)throw Error('fixture-private-error');return response(req)};
 await assert.rejects(render(x),e=>e.message==='ENGINE_REQUEST_FAILED');
 assert.equal(JSON.stringify(x.s),before);assert.equal(x.requests.length,2);
 assert.equal((await render(x)).stems.length,2);
});

test('caller abort cancels only the in-flight request and stops subsequent stems',async()=>{
 const x=await context(),abort=new AbortController();let signal;
 x.client.render=(req,opts)=>{signal=opts.signal;x.requests.push(req);abort.abort();return Promise.resolve(response(req))};
 await assert.rejects(render(x,{signal:abort.signal}),{code:'CANCELLED'});assert.equal(signal.aborted,true);assert.equal(x.requests.length,1);
});
