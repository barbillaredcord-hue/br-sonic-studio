import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {renderNative} from '../project/native-engine.mjs';
// Schedule-level regression with a fake OfflineAudioContext; no claim of DSP/audio parity.
export function contextFactory(trace){
  let next=0;
  const param=(key)=>new Proxy({}, {get:(o,p)=>['setValueAtTime','exponentialRampToValueAtTime','setTargetAtTime'].includes(p)?(...args)=>trace.push([key,p,...args]):o[p],set:(o,p,v)=>{trace.push([key,p,v]);o[p]=v;return true}});
  const node=(kind)=>{
    const id=next++,o={id};trace.push(['node',kind,id]);
    for(const key of ['frequency','detune','gain','pan','threshold','knee','ratio','attack','release','delayTime'])o[key]=param(id+':'+key);
    o.connect=n=>{trace.push(['connection',id,n.id]);return n};o.start=t=>trace.push(['start',id,t]);o.stop=t=>trace.push(['stop',id,t]);
    return new Proxy(o,{set:(x,p,v)=>{trace.push(['set',id,p,p==='buffer'?v.length:v]);x[p]=v;return true}});
  };
  return class {
    constructor(channels,length,sampleRate){this.length=length;this.sampleRate=sampleRate;this.channels=channels;trace.push(['context',channels,length,sampleRate]);this.destination=node('destination')}
    createGain(){return node('gain')}
    createOscillator(){return node('oscillator')}
    createBiquadFilter(){return node('filter')}
    createStereoPanner(){return node('panner')}
    createBufferSource(){return node('source')}
    createDynamicsCompressor(){return node('compressor')}
    createDelay(max){trace.push(['delayMax',max]);return node('delay')}
    createBuffer(channels,length,rate){trace.push(['buffer',channels,length,rate]);const data=new Float32Array(length);return {length,getChannelData:()=>data}}
    async startRendering(){const data=new Float32Array(this.length);trace.push(['render']);return {numberOfChannels:this.channels,length:this.length,sampleRate:this.sampleRate,getChannelData:()=>data}}
  }
}
export const fixtures=[['rap',15,90],['pop',15,90],['lofi',15,90],['electro',15,90],['rap',60,60],['electro',60,160]];
export const digest=trace=>createHash('sha256').update(JSON.stringify(trace)).digest('hex');
const expected=["a32724047a4939c92a0121d5e4501ecf96b18fbebcd2cf4468c5b40a07cb8ed5","0177a9072650f09a361d84d2d46670cbbdb9f770c1fa8e47a5d8568922030877","ac73a1d4fddb33f5330e4ca53d653a42482cf5e8578739fa0bbc9610af8494d4","7cecba606723102f0da717d5baa927ac3f6abb5d0fb5214ef0ec62876ecde41e","67b1e5840d192315803d698322ff989776dee6b03c37578148ea346f5e476963","c6783c41bf49e1fbcc9e1726d3d6b7e043bdc10943c9e2c767b38b66d95d8a82"]; // Replaced by verified SS-00A baseline trace below.
for(const [i,[style,seconds,bpm]] of fixtures.entries())test('legacy scheduling parity '+style+' '+seconds+'s '+bpm+' BPM',async()=>{
  const trace=[],blob=await renderNative({prompt:'baseline technical fixture',style,seconds,bpm},contextFactory(trace));
  assert.equal(blob.size,44+seconds*128000);assert.equal(digest(trace),expected[i]);
});
