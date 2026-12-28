import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createSession} from '../project/session.mjs';
import {applyEdit} from '../daw/timeline.mjs';
import {updateTrackMix,updateMasterGain} from '../daw/mixer.mjs';
import {renderTrackExports} from '../daw/timeline-preview.mjs';
import {createTrackZip} from '../daw/track-export.mjs';
function fixture(){
 let s=applyEdit(createSession({bpm:120}),{type:'addMidiClip',trackId:'midi',clipId:'m'});
 s=applyEdit(s,{type:'addNote',clipId:'m',id:'n',pitch:60,startTick:0,durationTicks:240,velocity:96});
 s=applyEdit(s,{type:'addDrumPattern',trackId:'drums',clipId:'d'});
 return applyEdit(s,{type:'setDrumStep',clipId:'d',id:'hit',pitch:36,step:0,velocity:96});
}
test('aligned stereo track WAVs and immutable session',async()=>{
 const s=fixture(),before=JSON.stringify(s),r=await renderTrackExports(s,{});
 assert.equal(r.files.length,2);
 assert.equal(JSON.stringify(s),before);
 for(const f of r.files){
  const v=new DataView(await f.blob.arrayBuffer());
  assert.equal(v.getUint32(0),0x52494646);
  assert.equal(v.getUint16(22,true),2);
  assert.equal(v.getUint32(24,true),32000);
  assert.equal(v.getUint16(34,true),16);
  assert.equal(f.blob.size,44+r.manifest.frames*4);
  assert.ok(f.meters.peak>0);
 }
});
test('mixed honors mute and dry restores signal; master excluded',async()=>{
 let s=updateTrackMix(fixture(),'midi',{mute:true,pan:-1,gainDb:-6});
 const a=await renderTrackExports(s,{});
 const b=await renderTrackExports(updateMasterGain(s,-12),{});
 const dry=await renderTrackExports(s,{},{mode:'dry'});
 assert.equal(a.files[0].meters.peak,0);
 assert.ok(dry.files[0].meters.peak>0);
 assert.deepEqual(await a.files[1].blob.arrayBuffer(),await b.files[1].blob.arrayBuffer());
 assert.equal(b.manifest.masterGainApplied,false);
});
test('ZIP independently decoded with CRC and matching WAV bytes',async()=>{
 const s=fixture(),r=await createTrackZip(s,{}),tracks=await renderTrackExports(s,{});
 const script="import sys,io,zipfile,json,hashlib\nz=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))\nassert z.testzip() is None\nprint(json.dumps({n:hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist()}))";
 const hashes=JSON.parse(execFileSync('python3',['-c',script],{input:Buffer.from(await r.blob.arrayBuffer())}));
 assert.equal(Object.keys(hashes).length,3);
 for(const f of tracks.files){
  const digest=Buffer.from(await crypto.subtle.digest('SHA-256',await f.blob.arrayBuffer())).toString('hex');
  assert.equal(hashes[f.name],digest);
 }
 assert.ok(hashes['manifest.json']);
});
test('invalid export mode and empty session rejected',async()=>{
 await assert.rejects(renderTrackExports(fixture(),{},{mode:'invalid'}));
 await assert.rejects(renderTrackExports(createSession({bpm:120}),{}));
});
