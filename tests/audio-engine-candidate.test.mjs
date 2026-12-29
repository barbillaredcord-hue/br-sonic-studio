import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createSession} from '../project/session.mjs';
import {createCandidateBridge,mapCandidateCatalog,prepareCandidateRequest,verifyCandidateWav} from '../lab/audio-engine-candidate.mjs';
const caps=()=>({namespace:'virtual-instruments/v1',contractVersion:1,runtime:'node',offlineRender:true,referenceSdkValidated:true,remoteFallback:false,ppq:960,sampleRates:[44100,48000],channels:[1,2],formats:['wav-pcm16'],backendVersion:'fixture',sdkReady:false});
const items=()=>({contractVersion:1,instruments:[
 {id:'fixture.keys',displayName:'Keys',availability:'available',parameters:{level:{min:0,max:1,defaultValue:.5,integer:false}},presets:[{id:'fixture.keys.basic',instrumentId:'fixture.keys',availability:'available',revision:1,parameters:{level:.4,resonance:0}}]},
 {id:'fixture.drums',displayName:'Drums',availability:'available',parameters:{},presets:[],drumNotes:{36:'kick'}}
]});
const session=()=>{const s=createSession({id:'test',bpm:120});s.tracks=['midi','drum'].map((type,i)=>({id:'t'+i,type,name:type,gainDb:0,pan:0,mute:false,solo:false,busId:'master',fx:[],clips:[{id:'c'+i,trackId:'t'+i,startTick:0,durationTicks:3840,notes:[{id:'test',pitch:i?36:60,startTick:240,durationTicks:240,velocity:90}]}]}));return s};
const selections=()=>[{trackId:'t0',binding:{instrumentId:'fixture.keys',presetId:'fixture.keys.basic',presetRevision:1}},{trackId:'t1',binding:{instrumentId:'fixture.drums',presetId:null,presetRevision:null}}];
function response(req){
 const frames=Math.ceil(req.durationTicks*60*48000/(req.tempoBpm*req.ppq)),audio=Buffer.alloc(44+frames*4);
 audio.write('RIFF');audio.writeUInt32LE(audio.length-8,4);audio.write('WAVEfmt ',8);audio.writeUInt32LE(16,16);audio.writeUInt16LE(1,20);audio.writeUInt16LE(2,22);audio.writeUInt32LE(48000,24);audio.writeUInt32LE(192000,28);audio.writeUInt16LE(4,32);audio.writeUInt16LE(16,34);audio.write('data',36);audio.writeUInt32LE(audio.length-44,40);
 return {contractVersion:1,namespace:req.namespace,requestId:req.requestId,state:'succeeded',result:{audio,frames,sampleRate:48000,channels:2,format:'wav-pcm16',sha256:createHash('sha256').update(audio).digest('hex')}};
}
const client=()=>({capabilities:async()=>caps(),instruments:async()=>items(),render:async req=>response(req),cancel:async()=>({cancelled:true})});
test('disabled bridge cannot call the provider',async()=>{let calls=0;const c=client();c.capabilities=()=>{calls++;return caps()};await assert.rejects(createCandidateBridge({client:c}).describe(),{code:'BACKEND_UNAVAILABLE'});assert.equal(calls,0)});
test('catalog maps candidate metadata while rejecting incompatible capabilities and unsupported non-neutral fields',()=>{
 const raw=items(),c=mapCandidateCatalog(caps(),raw);assert.equal(c.instruments[0].presets[0].parameters.level,.4);assert.deepEqual(c.instruments[1].presets,[]);
 assert.throws(()=>mapCandidateCatalog({...caps(),remoteFallback:true},raw),{code:'INCOMPATIBLE_ENGINE'});
 raw.instruments[0].presets[0].parameters.resonance=.5;assert.throws(()=>mapCandidateCatalog(caps(),raw),{code:'INVALID_CATALOG'});
});
test('request translates notes and omits nonexistent drum preset; no project metadata sent',()=>{
 const s=session(),before=JSON.stringify(s),r=prepareCandidateRequest(s,selections(),mapCandidateCatalog(caps(),items()),{requestId:'test'});
 assert.equal(r.tracks[0].events[0].id,'n0');assert.equal(r.tracks[1].events[0].channel,10);assert.equal(r.tracks[1].preset,undefined);assert.equal(r.output.sampleRate,48000);assert.equal(r.projectId,undefined);assert.equal(JSON.stringify(s),before);
 assert.throws(()=>prepareCandidateRequest(s,[selections()[0],selections()[0]],mapCandidateCatalog(caps(),items())),{code:'INVALID_CONFIG'});
});
test('explicit candidate renders validated WAV but cannot claim session compatibility',async()=>{
 const bridge=createCandidateBridge({enabled:true,client:client()});
 const result=await bridge.render(session(),selections(),{requestId:'test'});assert.equal(result.frames,96000);assert.equal(result.sessionCompatible,false);assert.equal(await bridge.cancel('test'),false);
});
test('corrupt bytes, bad responses, hashes and foreign IDs fail closed',()=>{
 const req=prepareCandidateRequest(session(),selections(),mapCandidateCatalog(caps(),items()),{requestId:'test'});
 for(const modify of [r=>r.result.audio[44]^=1,r=>r.requestId='wrong',r=>r.result.frames++,r=>r.result.audio[24]=0,r=>r.state='failed']){const r=response(req);modify(r);assert.throws(()=>verifyCandidateWav(req,r),{code:'INVALID_AUDIO'})}
});
test('abort and error mapping never expose provider details',async()=>{
 const c=client(),bridge=createCandidateBridge({enabled:true,client:c});const signal=AbortSignal.abort();await assert.rejects(bridge.render(session(),selections(),{signal}),{code:'CANCELLED'});
 c.render=async()=>{throw new Error('secret fixture')};await assert.rejects(bridge.render(session(),selections()),e=>e.message==='ENGINE_REQUEST_FAILED');
 c.cancel=async()=>{throw Object.assign(new Error('not active'),{status:404})};assert.equal(await bridge.cancel('test'),false);
});

test('cancellation is scoped to active local jobs and discards late success',async()=>{
 const c=client();let started,complete,cancelCalls=0;
 const ready=new Promise(r=>started=r);
 c.cancel=async()=>{cancelCalls++;return {cancelled:true}};
 c.render=(req,{signal})=>new Promise(resolve=>{complete=()=>resolve(response(req));started(signal)});
 const bridge=createCandidateBridge({enabled:true,client:c});
 const pending=bridge.render(session(),selections(),{requestId:'own'});const signal=await ready;
 await assert.rejects(bridge.render(session(),selections(),{requestId:'own'}),{code:'INVALID_CONFIG'});
 assert.equal(await bridge.cancel('foreign'),false);
 const rejected=assert.rejects(pending,{code:'CANCELLED'});assert.equal(await bridge.cancel('own'),true);await rejected;
 assert.equal(signal.aborted,true);assert.equal(cancelCalls,0);complete();
 assert.equal(await bridge.cancel('own'),false);
});
test('two job limit and caller abort release local slots',async()=>{
 const c=client();let entered=0;const ready=new Promise(resolve=>{c.render=()=>{if(++entered===2)resolve();return new Promise(()=>{})}});
 const bridge=createCandidateBridge({enabled:true,client:c}),controller=new AbortController();
 const a=bridge.render(session(),selections(),{requestId:'a',signal:controller.signal}),b=bridge.render(session(),selections(),{requestId:'b'});
 await ready;await assert.rejects(bridge.render(session(),selections(),{requestId:'c'}),{code:'LIMIT_EXCEEDED'});
 const ra=assert.rejects(a,{code:'CANCELLED'}),rb=assert.rejects(b,{code:'CANCELLED'});controller.abort();await bridge.cancel('b');await Promise.all([ra,rb]);
 c.render=async req=>response(req);assert.equal((await bridge.render(session(),selections(),{requestId:'a'})).frames,96000);
});
test('timeouts bound discovery and rendering even when a fixture does not settle',async()=>{
 const c=client(),bridge=createCandidateBridge({enabled:true,client:c,timeoutMs:20});
 c.capabilities=()=>new Promise(()=>{});await assert.rejects(bridge.describe(),{code:'TIMEOUT'});
 c.capabilities=async()=>caps();c.render=()=>new Promise(()=>{});
 await assert.rejects(bridge.render(session(),selections(),{requestId:'slow'}),{code:'TIMEOUT'});assert.equal(await bridge.cancel('slow'),false);
});
