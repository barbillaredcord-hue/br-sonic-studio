import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createSession} from '../project/session.mjs';
import {createInstrumentDraft} from '../daw/instrument-draft.mjs';
import {assertAccessDenied,measureDiagnosticWav,validatePhysicalRender} from '../lab/physical-validation.mjs';

const reject=status=>async()=>{throw Object.assign(new Error('not retained'),{status})};
const catalog={interfaceVersion:1,providerVersion:'fixture',instruments:[{id:'keys',label:'Keys',kind:'midi',available:true,parameters:[],presets:[]}]};
function fixture({amplitude=5000,variation=false}={}){
 const s=createSession({id:'physical-fixture',bpm:120});
 s.tracks=[{id:'t',type:'midi',name:'Test',gainDb:0,pan:0,mute:false,solo:false,busId:'master',fx:[],clips:[{id:'c',trackId:'t',startTick:0,durationTicks:480,notes:[{id:'n',pitch:60,startTick:0,durationTicks:240,velocity:80}]}]}];
 const d=createInstrumentDraft(s,catalog,[{trackId:'t',binding:{instrumentId:'keys',presetId:null,presetRevision:null}}]);
 let renders=0;
 const bridge={describe:async()=>catalog,render:async()=>{
  renders++;const frames=12000,audio=Buffer.alloc(44+frames*4);
  audio.write('RIFF');audio.writeUInt32LE(audio.length-8,4);audio.write('WAVEfmt ',8);audio.writeUInt32LE(16,16);audio.writeUInt16LE(1,20);audio.writeUInt16LE(2,22);audio.writeUInt32LE(48000,24);audio.writeUInt32LE(192000,28);audio.writeUInt16LE(4,32);audio.writeUInt16LE(16,34);audio.write('data',36);audio.writeUInt32LE(audio.length-44,40);
  for(let i=0;i<frames;i++)audio.writeInt16LE(amplitude+(variation?renders:0),44+i*4);
  return {audio,frames,sampleRate:48000,channels:2,sha256:createHash('sha256').update(audio).digest('hex')};
 }};
 return {enabled:true,session:s,catalog,draft:d,bridge,unauthorizedRead:reject(401),unauthorizedRender:reject(403),renders:()=>renders};
}
test('physical checks disabled by default before bridge access',async()=>{let calls=0;await assert.rejects(validatePhysicalRender({bridge:{describe(){calls++}}}),{code:'PHYSICAL_VALIDATION_DISABLED'});assert.equal(calls,0)});
test('authorization requires explicit denial, not a generic or network error',async()=>{
 assert.deepEqual(await assertAccessDenied(reject(401)),{denied:true,status:401});
 await assert.rejects(assertAccessDenied(async()=>true),{code:'AUTH_ACCESS_UNEXPECTED'});
 await assert.rejects(assertAccessDenied(reject(500)),{code:'AUTH_DENIAL_UNCONFIRMED'});
 await assert.rejects(assertAccessDenied(async()=>{throw Error('network')}),{code:'AUTH_DENIAL_UNCONFIRMED'});
 await assert.rejects(assertAccessDenied(()=>new Promise(()=>{}),{timeoutMs:10}),{code:'AUTH_DENIAL_UNCONFIRMED'});
});
test('local acceptance records real metrics for deterministic fixture and pending manual gates',async()=>{
 const x=fixture(),before=JSON.stringify(x.session),{report,stems}=await validatePhysicalRender(x);
 assert.equal(x.renders(),2);assert.equal(JSON.stringify(x.session),before);assert.equal(report.automatedChecksPassed,true);
 assert.equal(report.authorization.render.status,403);assert.equal(report.metrics[0].frames,8000);
 assert.equal(report.metrics[0].sha256,(await measureDiagnosticWav(stems[0].blob)).checksum);
 assert.ok(report.metrics[0].peak>0&&report.metrics[0].rms>0);assert.ok(report.pending.includes('Mac and iPhone acceptance'));
});
test('silent, saturated or nondeterministic WAV cannot pass acceptance',async()=>{
 await assert.rejects(validatePhysicalRender(fixture({amplitude:0})),{code:'SILENT_STEM'});
 await assert.rejects(validatePhysicalRender(fixture({amplitude:32767})),{code:'SATURATED_STEM'});
 await assert.rejects(validatePhysicalRender(fixture({variation:true})),{code:'NONDETERMINISTIC_RENDER'});
});
test('unexpected successful unauthorized render prevents any diagnostic rendering',async()=>{
 const x=fixture();x.unauthorizedRender=async()=>true;await assert.rejects(validatePhysicalRender(x),{code:'AUTH_ACCESS_UNEXPECTED'});assert.equal(x.renders(),0);
});

test('manual runner fails closed with missing checkout or unrecognized option',()=>{
 const path=fileURLToPath(new URL('../lab/verify-audio-engine-candidate.mjs',import.meta.url));
 for(const [args,reason] of [[[],'CHECKOUT_REQUIRED'],[['unused','--unknown'],'INVALID_ARGUMENT']]){
  const r=spawnSync(process.execPath,[path,...args],{encoding:'utf8',timeout:5000});
  assert.equal(r.status,1);assert.equal(r.stdout,'');assert.deepEqual(JSON.parse(r.stderr),{passed:false,reason});
 }
});
