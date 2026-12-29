import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {convertCandidateToSession} from '../lab/candidate-wav-conversion.mjs';
import {inspectWav} from '../project/session.mjs';
const rate=48000;
function fixture(frames,signal){
 const audio=Buffer.alloc(44+frames*4);audio.write('RIFF');audio.writeUInt32LE(audio.length-8,4);audio.write('WAVEfmt ',8);audio.writeUInt32LE(16,16);audio.writeUInt16LE(1,20);audio.writeUInt16LE(2,22);audio.writeUInt32LE(rate,24);audio.writeUInt32LE(rate*4,28);audio.writeUInt16LE(4,32);audio.writeUInt16LE(16,34);audio.write('data',36);audio.writeUInt32LE(audio.length-44,40);
 for(let i=0;i<frames;i++)for(let ch=0;ch<2;ch++)audio.writeInt16LE(Math.round(signal(i,ch)),44+i*4+ch*2);
 return {audio,frames,channels:2,sampleRate:rate,sha256:createHash('sha256').update(audio).digest('hex')};
}
const samples=async result=>Buffer.from(await result.blob.arrayBuffer());
test('canonical session WAV preserves duration, channels, checksum and input independence',async()=>{
 const s=fixture(4801,(i,ch)=>ch?0:12000*Math.sin(i*2*Math.PI*1000/rate)),original=Buffer.from(s.audio);
 const a=await convertCandidateToSession(s),b=await convertCandidateToSession(s),wav=await samples(a);
 assert.equal(a.frames,3200);assert.equal(a.sampleRate,32000);assert.equal(a.attached,false);assert.equal(a.clippedSamples,0);assert.equal(a.sha256,b.sha256);assert.equal(a.sourceSha256,s.sha256);assert.deepEqual(s.audio,original);
 assert.equal((await inspectWav(a.blob)).checksum,a.sha256);
 for(let i=0;i<a.frames;i++)assert.equal(wav.readInt16LE(46+i*4),0);
});
test('anti-alias filter retains low-frequency test tone and suppresses above-Nyquist signal',async()=>{
 async function rms(freq){const s=fixture(4800,i=>12000*Math.sin(i*2*Math.PI*freq/rate)),out=await convertCandidateToSession(s),wav=await samples(out);let sum=0,n=0;for(let i=64;i<out.frames-64;i++){const v=wav.readInt16LE(44+i*4);sum+=v*v;n++}return Math.sqrt(sum/n)}
 assert.ok(await rms(1000)>8000);assert.ok(await rms(20000)<200);
});
test('corrupt or mislabelled source is rejected before conversion',async()=>{
 const s=fixture(4800,()=>0);s.audio[44]^=1;await assert.rejects(convertCandidateToSession(s),{code:'INVALID_AUDIO'});
 const bad=fixture(4800,()=>0);bad.audio.writeUInt32LE(44100,24);bad.sha256=createHash('sha256').update(bad.audio).digest('hex');await assert.rejects(convertCandidateToSession(bad),{code:'INVALID_AUDIO'});
});
