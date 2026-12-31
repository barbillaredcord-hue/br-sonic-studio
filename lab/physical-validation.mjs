// Opt-in local acceptance checks. No network setup, credentials, or persistence here.
import {performance} from 'node:perf_hooks';
import {inspectWav} from '../project/session.mjs';
import {prepareInstrumentRenderBatch} from './instrument-render-preparation.mjs';
const fail=code=>{throw Object.assign(new Error(code),{code})};
const check=(value,code)=>{if(!value)fail(code)};

export async function assertAccessDenied(probe,{timeoutMs=5000}={}){
 check(typeof probe==='function','AUTH_PROBE_REQUIRED');
 check(Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=30000,'INVALID_TIMEOUT');
 let timer;
 try{await Promise.race([Promise.resolve().then(probe),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timeout')),timeoutMs)})])}catch(error){
  check(error?.status===401||error?.status===403,'AUTH_DENIAL_UNCONFIRMED');
  return {denied:true,status:error.status};
 }finally{clearTimeout(timer)}
 fail('AUTH_ACCESS_UNEXPECTED');
}

export async function measureDiagnosticWav(blob){
 const info=await inspectWav(blob),view=new DataView(await blob.arrayBuffer());
 let peak=0,squares=0,saturatedSamples=0;
 for(let offset=44;offset<view.byteLength;offset+=2){
  const v=view.getInt16(offset,true),a=Math.abs(v);
  peak=Math.max(peak,a);squares+=(v/32768)**2;
  if(v===32767||v===-32768)saturatedSamples++;
 }
 return {...info,peak,rms:Math.sqrt(squares/(info.frames*2)),saturatedSamples};
}

export async function validatePhysicalRender({enabled=false,session,catalog,draft,bridge,unauthorizedRead,unauthorizedRender}={}){
 check(enabled===true,'PHYSICAL_VALIDATION_DISABLED');
 const before=JSON.stringify(session);
 // Fail closed: an unavailable server or generic network error is not proof of access denial.
 await bridge.describe();
 const authorization={read:await assertAccessDenied(unauthorizedRead),render:await assertAccessDenied(unauthorizedRender)};
 const rssBefore=process.memoryUsage().rss,start=performance.now();
 const first=await prepareInstrumentRenderBatch(session,catalog,draft,{enabled:true,bridge,seed:1});
 const firstMs=performance.now()-start;
 const repeatStart=performance.now();
 const second=await prepareInstrumentRenderBatch(session,catalog,draft,{enabled:true,bridge,seed:1});
 const repeatMs=performance.now()-repeatStart,rssAfter=process.memoryUsage().rss;
 check(first.stems.length>0&&first.stems.length===second.stems.length,'STEM_COUNT_MISMATCH');
 const metrics=[];
 for(const [i,stem] of first.stems.entries()){
  const m=await measureDiagnosticWav(stem.blob),repeat=second.stems[i];
  check(stem.trackId===repeat.trackId&&m.checksum===stem.sha256&&m.checksum===repeat.sha256&&m.frames===stem.frames,'NONDETERMINISTIC_RENDER');
  check(m.peak>0&&m.rms>0,'SILENT_STEM');
  check(m.saturatedSamples===0&&stem.conversionClippedSamples===0&&repeat.conversionClippedSamples===0,'SATURATED_STEM');
  metrics.push({trackId:stem.trackId,frames:m.frames,peak:m.peak,rms:m.rms,saturatedSamples:m.saturatedSamples,sha256:m.checksum});
 }
 const controller=new AbortController();controller.abort();
 let cancelled=false;
 try{await prepareInstrumentRenderBatch(session,catalog,draft,{enabled:true,bridge,signal:controller.signal})}
 catch(error){cancelled=error?.code==='CANCELLED';if(!cancelled)fail('CANCELLATION_UNCONFIRMED')}
 check(cancelled,'CANCELLATION_UNCONFIRMED');
 check(JSON.stringify(session)===before&&!first.manifest.attached&&!second.manifest.attached,'SESSION_CHANGED');
 return {stems:first.stems,report:{version:1,automatedChecksPassed:true,authorization,repeatable:true,detached:true,preAborted:true,
  firstMs,repeatMs,rssBefore,rssAfter,metrics,
  pending:['listening','in-flight cancellation and server cleanup','listener exposure audit','browser transport security','Mac and iPhone acceptance']}};
}
