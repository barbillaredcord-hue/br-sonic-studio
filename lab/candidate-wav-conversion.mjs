// Offline, Node-only validation conversion. Never adds a clip or changes the session.
import {createHash} from 'node:crypto';
import {inspectWav,SAMPLE_RATE} from '../project/session.mjs';
const INPUT_RATE=48000;
const hash=b=>createHash('sha256').update(b).digest('hex');
const check=condition=>{if(!condition)throw Object.assign(new Error('INVALID_AUDIO'),{code:'INVALID_AUDIO'})};
// 63-tap windowed-sinc anti-alias filter, with the two rational phases of 3:2.
const radius=31,cutoff=.30;
const kernel=phase=>{
 const weights=[];
 for(let j=-radius;j<=radius;j++){
  const x=j-phase,z=2*cutoff*x;
  const sinc=z===0?1:Math.sin(Math.PI*z)/(Math.PI*z);
  const w=.42+.5*Math.cos(Math.PI*x/(radius+1))+.08*Math.cos(2*Math.PI*x/(radius+1));
  weights.push(2*cutoff*sinc*w);
 }
 const sum=weights.reduce((a,b)=>a+b,0);return weights.map(x=>x/sum);
};
const filters=[kernel(0),kernel(.5)];
export async function convertCandidateToSession(source){
 check(source?.audio instanceof Uint8Array&&source.sampleRate===INPUT_RATE&&source.channels===2&&Number.isSafeInteger(source.frames)&&source.frames>=2&&source.frames<=60*INPUT_RATE&&source.audio.byteLength===44+source.frames*4);
 const input=Buffer.from(source.audio);
 check(hash(input)===source.sha256&&input.toString('ascii',0,4)==='RIFF'&&input.readUInt32LE(4)===input.length-8&&input.toString('ascii',8,16)==='WAVEfmt '&&input.readUInt32LE(16)===16&&input.readUInt16LE(20)===1&&input.readUInt16LE(22)===2&&input.readUInt32LE(24)===INPUT_RATE&&input.readUInt32LE(28)===INPUT_RATE*4&&input.readUInt16LE(32)===4&&input.readUInt16LE(34)===16&&input.toString('ascii',36,40)==='data'&&input.readUInt32LE(40)===input.length-44);
 const frames=Math.floor(source.frames*SAMPLE_RATE/INPUT_RATE),output=Buffer.alloc(44+frames*4);
 input.copy(output,0,0,44);output.writeUInt32LE(output.length-8,4);output.writeUInt32LE(SAMPLE_RATE,24);output.writeUInt32LE(SAMPLE_RATE*4,28);output.writeUInt32LE(output.length-44,40);
 let clippedSamples=0;
 for(let i=0;i<frames;i++){
  const center=Math.floor(i*3/2),weights=filters[i%2];
  let l=0,r=0;
  for(let j=-radius;j<=radius;j++){
   const pos=44+Math.max(0,Math.min(source.frames-1,center+j))*4,w=weights[j+radius];
   l+=input.readInt16LE(pos)*w;r+=input.readInt16LE(pos+2)*w;
  }
  for(const [c,value] of [[0,l],[1,r]]){
   const rounded=Math.round(value);if(rounded<-32768||rounded>32767)clippedSamples++;
   output.writeInt16LE(Math.max(-32768,Math.min(32767,rounded)),44+i*4+c*2);
  }
 }
 const blob=new Blob([output],{type:'audio/wav'}),info=await inspectWav(blob);
 check(info.frames===frames&&info.checksum===hash(output));
 return {blob,frames,sampleRate:SAMPLE_RATE,channels:2,sha256:info.checksum,sourceSha256:source.sha256,clippedSamples,sessionCompatible:true,attached:false};
}
