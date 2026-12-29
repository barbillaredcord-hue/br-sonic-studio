import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession,validateSession} from '../project/session.mjs';
import {createInstrumentGateway,normalizeInstrumentCatalog,prepareInstrumentTrack} from '../daw/instrument-gateway.mjs';

// Synthetic interface fixture only; not an actual instrument provider.
const catalog=()=>({interfaceVersion:1,providerVersion:'test-fixture',instruments:[
 {id:'fixture.keys',label:'Test keys',kind:'midi',available:true,parameters:[{id:'level',label:'Level',type:'number',min:0,max:1,default:0.5},{id:'voices',label:'Voices',type:'integer',min:1,max:8,default:4}],presets:[{id:'basic',label:'Basic',revision:2,parameters:{level:0.3}}]},
 {id:'fixture.drums',label:'Test drums',kind:'drum',available:true,parameters:[],presets:[{id:'basic',label:'Basic',revision:1}]}
]});
const binding=()=>({instrumentId:'fixture.keys',presetId:'basic',presetRevision:2});
const track=(id,type='midi')=>({id,type,name:id,clips:[],gainDb:0,pan:0,mute:false,solo:false,busId:'master',fx:[]});
const clip=(id,trackId,startTick,pitch=60)=>({id,trackId,startTick,durationTicks:3840,notes:[{id:'note',pitch,startTick:240,durationTicks:240,velocity:90}]});
const session=()=>{
 const s=createSession({id:'fixture',bpm:120});
 const t=track('keys');t.clips=[clip('b','keys',3840),clip('a','keys',0)];
 s.tracks=[t];return validateSession(s);
};
const expectCode=(fn,code)=>assert.throws(fn,error=>error.code===code);

test('gateway with no adapter is unavailable, not a synthetic provider',async()=>{
 assert.deepEqual(await createInstrumentGateway().catalog(),{status:'unavailable',reason:'NO_ADAPTER',catalog:null});
 assert.equal((await createInstrumentGateway({}).catalog()).reason,'INVALID_ADAPTER');
 assert.equal((await createInstrumentGateway({describe(){throw Error('offline')}}).catalog()).reason,'ADAPTER_ERROR');
});
test('catalog is normalized without claiming render availability',async()=>{
 const raw=catalog(),gateway=createInstrumentGateway({describe:async()=>raw});
 const result=await gateway.catalog();
 assert.equal(result.status,'catalog-only');
 assert.equal(result.catalog.instruments[0].presets[0].parameters.voices,4);
 result.catalog.instruments[0].label='Changed';
 assert.equal(raw.instruments[0].label,'Test keys');
});
test('catalog rejects version mismatch and malformed descriptor',()=>{
 const raw=catalog();raw.interfaceVersion=2;expectCode(()=>normalizeInstrumentCatalog(raw),'INCOMPATIBLE_INTERFACE');
 const bad=catalog();bad.instruments[0].parameters[0].default=Infinity;expectCode(()=>normalizeInstrumentCatalog(bad),'INVALID_CATALOG');
 const dup=catalog();dup.instruments.push(dup.instruments[0]);expectCode(()=>normalizeInstrumentCatalog(dup),'INVALID_CATALOG');
 const preset=catalog();preset.instruments[0].presets[0].parameters={voices:1.2};expectCode(()=>normalizeInstrumentCatalog(preset),'INVALID_PARAMETERS');
});
test('plan retains project units and converts clip-local to absolute note ticks',()=>{
 const s=session(),before=JSON.stringify(s),plan=prepareInstrumentTrack(s,'keys',catalog(),{...binding(),parameters:{voices:6}});
 assert.equal(plan.ppq,960);assert.equal(plan.sessionSampleRate,32000);assert.equal(plan.tempoBpm,120);
 assert.equal(plan.durationTicks,7680);
 assert.deepEqual(plan.notes.map(n=>[n.id,n.startTick,n.durationTicks,n.channel]),[['a:note',240,240,1],['b:note',4080,240,1]]);
 assert.deepEqual(plan.parameters,{level:0.3,voices:6});
 assert.equal(plan.projectRevision,0);assert.equal(JSON.stringify(s),before);
});
test('unavailable instruments, stale presets, wrong types and invalid parameters fail closed',()=>{
 const s=session(),raw=catalog();raw.instruments[0].available=false;
 expectCode(()=>prepareInstrumentTrack(s,'keys',raw,binding()),'INSTRUMENT_UNAVAILABLE');
 expectCode(()=>prepareInstrumentTrack(s,'keys',catalog(),{...binding(),presetRevision:1}),'PRESET_UNAVAILABLE');
 expectCode(()=>prepareInstrumentTrack(s,'keys',catalog(),{instrumentId:'fixture.drums',presetId:'basic',presetRevision:1}),'INVALID_BINDING');
 for(const parameters of [{unknown:1},{level:NaN},{level:2},{voices:2.3},[]])expectCode(()=>prepareInstrumentTrack(s,'keys',catalog(),{...binding(),parameters}),'INVALID_PARAMETERS');
 expectCode(()=>prepareInstrumentTrack(s,'missing',catalog(),binding()),'INVALID_TRACK');
});
test('MIDI channel ten is reserved for percussion',()=>{
 const s=session();s.tracks=Array.from({length:9},(_,i)=>track('empty'+i)).concat(s.tracks);
 assert.equal(prepareInstrumentTrack(s,'keys',catalog(),binding()).notes[0].channel,11);
 const drums=track('drums','drum');drums.clips=[clip('drum-clip','drums',0,36)];s.tracks.push(drums);
 const plan=prepareInstrumentTrack(s,'drums',catalog(),{instrumentId:'fixture.drums',presetId:'basic',presetRevision:1});
 assert.equal(plan.notes[0].channel,10);
});
test('empty tracks and out-of-range duration are rejected without rendering',()=>{
 const s=session();s.tracks[0].clips[0].notes=[];s.tracks[0].clips[1].notes=[];
 expectCode(()=>prepareInstrumentTrack(s,'keys',catalog(),binding()),'EMPTY_TRACK');
 const long=session();long.tracks[0].clips[0].startTick=120000;
 expectCode(()=>prepareInstrumentTrack(long,'keys',catalog(),binding()),'INVALID_DURATION');
});
