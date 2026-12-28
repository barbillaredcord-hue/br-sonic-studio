import {inspectWav,SAMPLE_RATE} from '../project/session.mjs';
import {wav} from '../project/native-engine.mjs';
export const MAX_FILE_BYTES=16*1024*1024, MAX_AUDIO_SECONDS=60, MAX_LIVE_AUDIO_BYTES=64*1024*1024;
const ensure=(ok,msg)=>{if(!ok)throw new Error(msg)};
export function normalizeDecoded(audio){
  ensure(Number.isFinite(audio.sampleRate)&&audio.sampleRate>=8000&&audio.sampleRate<=192000&&Number.isSafeInteger(audio.length)&&audio.length>0,'Audio decodificado inválido');
  ensure([1,2].includes(audio.numberOfChannels),'Solo audio mono o estéreo');
  const seconds=audio.length/audio.sampleRate;ensure(seconds>=.05&&seconds<=MAX_AUDIO_SECONDS,'Duración permitida: 0.05 a 60 s');
  const length=Math.floor(seconds*SAMPLE_RATE+1e-7),data=[];
  for(let c=0;c<2;c++){
    const src=audio.getChannelData(Math.min(c,audio.numberOfChannels-1)),dst=new Float32Array(length);
    ensure(src.length===audio.length,'Canal inválido');
    for(let i=0;i<length;i++){const p=i*audio.sampleRate/SAMPLE_RATE,j=Math.floor(p),f=p-j;const v=src[j]*(1-f)+src[Math.min(j+1,src.length-1)]*f;dst[i]=Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0}
    data.push(dst);
  }
  return wav({numberOfChannels:2,length,sampleRate:SAMPLE_RATE,getChannelData:i=>data[i]});
}
export async function normalizeAudio(blob,{contextFactory=()=>{const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(!C)throw new Error('Web Audio no disponible');try{return new C({sampleRate:SAMPLE_RATE})}catch{return new C()}}}={}){
  ensure(blob instanceof Blob&&blob.size>0&&blob.size<=MAX_FILE_BYTES,'Archivo vacío o mayor a 16 MB');
  // Canonical local WAV remains byte-identical.
  let canonical=null;try{canonical=await inspectWav(blob)}catch{}
  if(canonical){ensure(canonical.frames>=SAMPLE_RATE*.05,'Audio demasiado corto');return blob}
  let ctx;
  try{ctx=contextFactory();const decoded=await ctx.decodeAudioData(await blob.arrayBuffer());return normalizeDecoded(decoded)}
  catch(error){throw new Error('No se pudo importar audio: '+(error.message||'formato no compatible'))}
  finally{if(ctx&&ctx.state!=='closed')try{await ctx.close()}catch{}}
}
export async function prepareAcquiredAudio(raw,{type,name,authorized,now=new Date().toISOString(),assetId=crypto.randomUUID(),contextFactory}={}){
  ensure(authorized===true,'Confirma que tienes derechos y consentimiento para utilizar el audio');
  ensure(['imported','recorded'].includes(type),'Procedencia inválida');
  ensure(raw instanceof Blob,'Audio inválido');
  name=String(name||'Audio').trim().slice(0,120)||'Audio';
  const blob=await normalizeAudio(raw,{contextFactory}),info=await inspectWav(blob);
  return {blob,asset:{id:assetId,mediaType:'audio/wav',sampleRate:SAMPLE_RATE,channels:2,...info,storageRef:assetId,ownerId:'local',
    provenance:{type,name,sourceMime:String(raw.type||'').slice(0,120),authorized:true,acquiredAt:now}}};
}
export function retainAudio(history,blobs){
  const ids=new Set([history.current,...history.past,...history.future].flatMap(s=>s.assets.map(a=>a.id)));
  const kept=Object.fromEntries(Object.entries(blobs).filter(([id])=>ids.has(id)));
  ensure(Object.values(kept).reduce((sum,b)=>sum+b.size,0)<=MAX_LIVE_AUDIO_BYTES,'Límite de memoria de audio local (64 MB). Guarda y reabre el proyecto para liberar historial.');
  return kept;
}
// Microphone capture is opt-in, no monitoring, no uploads. Browser chooses MIME.
export class LocalRecorder{
  constructor({mediaDevices=globalThis.navigator?.mediaDevices,RecorderClass=globalThis.MediaRecorder,onState=()=>{},onResult=()=>{},onError=()=>{},maxMs=60000}={}){
    this.mediaDevices=mediaDevices;this.RecorderClass=RecorderClass;this.onState=onState;this.onResult=onResult;this.onError=onError;this.maxMs=Math.min(60000,Math.max(1,maxMs));this.state='idle';this.token=0;this.stream=null;this.recorder=null;this.timer=null;this.chunks=[];this.bytes=0;
  }
  stateTo(s){this.state=s;this.onState(s)}
  release(){if(this.timer!==null)clearTimeout(this.timer);this.timer=null;if(this.stream)for(const t of this.stream.getTracks())t.stop();this.stream=null;this.recorder=null;this.chunks=[];this.bytes=0}
  async start({authorized=false}={}){
    if(this.state!=='idle')return;
    if(!authorized){this.onError('Confirma derechos y consentimiento antes de grabar');return}
    if(!this.mediaDevices?.getUserMedia||!this.RecorderClass){this.onError('Grabación no disponible en este navegador');return}
    const token=++this.token;this.stateTo('requesting');
    try{
      const stream=await this.mediaDevices.getUserMedia({audio:true,video:false});
      if(token!==this.token){for(const t of stream.getTracks())t.stop();return}
      this.stream=stream;const recorder=new this.RecorderClass(stream);this.recorder=recorder;
      recorder.ondataavailable=e=>{if(token!==this.token||!e.data?.size)return;this.bytes+=e.data.size;if(this.bytes>MAX_FILE_BYTES){this.cancel();this.onError('Grabación demasiado grande');return}this.chunks.push(e.data)};
      recorder.onerror=e=>{if(token===this.token){this.cancel();this.onError(e.error?.message||'Error de grabación')}};
      recorder.onstop=()=>{if(token!==this.token)return;const blob=new Blob(this.chunks,{type:recorder.mimeType||this.chunks[0]?.type||''});this.release();this.stateTo('idle');if(blob.size)this.onResult(blob);else this.onError('No se capturó audio')};
      recorder.start(250);this.stateTo('recording');this.timer=setTimeout(()=>this.stop(),this.maxMs);
    }catch(error){if(token===this.token){this.release();this.stateTo('idle');this.onError('No se pudo acceder al micrófono: '+(error.message||'permiso denegado'))}}
  }
  stop(){if(this.state!=='recording')return;this.stateTo('stopping');if(this.timer!==null)clearTimeout(this.timer);this.timer=null;try{this.recorder.stop()}catch(error){this.cancel();this.onError(error.message)}}
  cancel(){this.token++;const r=this.recorder;if(r&&r.state!=='inactive')try{r.stop()}catch{}this.release();this.stateTo('idle')}
}
