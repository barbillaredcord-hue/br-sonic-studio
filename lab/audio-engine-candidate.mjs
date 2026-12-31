// Development-only Node consumer. Not imported by the browser entrypoint.
import {createHash,randomUUID} from 'node:crypto';
import {normalizeInstrumentCatalog,prepareInstrumentTrack} from '../daw/instrument-gateway.mjs';

const namespace='virtual-instruments/v1';
const rate=48000;
const fail=(code)=>{throw Object.assign(new Error(code),{code})};
const check=(value,code)=>{if(!value)fail(code)};
const id=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(value);
const codes=new Set(['INVALID_CONFIG','UNSUPPORTED_VERSION','UNSUPPORTED_PROFILE','LIMIT_EXCEEDED','BACKEND_UNAVAILABLE','TIMEOUT','CANCELLED','INVALID_AUDIO','INTERNAL']);
function safeError(error){
 const code=error?.name==='AbortError'?'CANCELLED':error?.data?.error?.code??error?.code;
 return Object.assign(new Error(codes.has(code)?code:'ENGINE_REQUEST_FAILED'),{code:codes.has(code)?code:'ENGINE_REQUEST_FAILED'});
}
export function mapCandidateCatalog(capabilities,response){
 check(capabilities?.namespace===namespace&&capabilities.contractVersion===1&&capabilities.runtime==='node'&&capabilities.offlineRender===true&&capabilities.referenceSdkValidated===true&&capabilities.remoteFallback===false&&capabilities.ppq===960&&capabilities.sampleRates?.includes(rate)&&capabilities.channels?.includes(2)&&capabilities.formats?.includes('wav-pcm16'),'INCOMPATIBLE_ENGINE');
 check(response?.contractVersion===1&&Array.isArray(response.instruments),'INVALID_CATALOG');
 return normalizeInstrumentCatalog({interfaceVersion:1,providerVersion:capabilities.backendVersion,instruments:response.instruments.map(item=>{
  const parameters=Object.entries(item.parameters??{}).map(([id,p])=>({id,label:id,type:p.integer?'integer':'number',min:p.min,max:p.max,default:p.defaultValue}));
  const supported=new Set(parameters.map(p=>p.id));
  const presets=(item.presets??[]).filter(p=>p.availability==='available').map(p=>{
   check(p.instrumentId===item.id,'INVALID_CATALOG');
   const values=Object.entries(p.parameters??{}).filter(([key,value])=>{
    if(supported.has(key))return true;
    // The reference preset has a neutral, unsupported resonance field.
    check(key==='resonance'&&value===0,'INVALID_CATALOG');return false;
   });
   return {id:p.id,label:p.id,revision:p.revision,parameters:Object.fromEntries(values)};
  });
  return {id:item.id,label:item.displayName,kind:item.drumNotes?'drum':'midi',available:item.availability==='available',parameters,presets};
 })});
}
export function prepareCandidateRequest(session,selections,catalog,{requestId=randomUUID(),seed=1}={}){
 check(id(requestId)&&Number.isSafeInteger(seed)&&seed>=0&&seed<=4294967295,'INVALID_CONFIG');
 check(Array.isArray(selections)&&selections.length>0&&selections.length<=32&&new Set(selections.map(s=>s.trackId)).size===selections.length,'INVALID_CONFIG');
 const plans=selections.map(({trackId,binding})=>prepareInstrumentTrack(session,trackId,catalog,binding));
 return {contractVersion:1,namespace,requestId,tempoBpm:plans[0].tempoBpm,ppq:plans[0].ppq,durationTicks:Math.max(...plans.map(p=>p.durationTicks)),tailSeconds:0,seed,output:{sampleRate:rate,channels:2,format:'wav-pcm16'},tracks:plans.map(p=>({
  instrumentId:p.instrumentId,...(p.presetId===null?{}:{preset:{id:p.presetId,revision:p.presetRevision}}),parameters:p.parameters,
  events:p.notes.map((n,i)=>({type:'note',id:'n'+i,channel:n.channel,note:n.pitch,velocity:n.velocity,startTick:n.startTick,durationTicks:n.durationTicks}))
 }))};
}
export function verifyCandidateWav(request,response){
 const r=response?.result;
 check(response?.state==='succeeded'&&response.contractVersion===1&&response.namespace===namespace&&response.requestId===request.requestId&&r&&r.audio instanceof Uint8Array,'INVALID_AUDIO');
 const frames=Math.ceil(request.durationTicks*60*rate/(request.tempoBpm*request.ppq));
 check(frames>0&&frames<=60*rate&&r.audio.byteLength===44+frames*4&&r.frames===frames&&r.sampleRate===rate&&r.channels===2&&r.format==='wav-pcm16','INVALID_AUDIO');
 const audio=Buffer.from(r.audio);
 check(audio.toString('ascii',0,4)==='RIFF'&&audio.readUInt32LE(4)===audio.length-8&&audio.toString('ascii',8,16)==='WAVEfmt '&&audio.readUInt32LE(16)===16&&audio.readUInt16LE(20)===1&&audio.readUInt16LE(22)===2&&audio.readUInt32LE(24)===rate&&audio.readUInt32LE(28)===rate*4&&audio.readUInt16LE(32)===4&&audio.readUInt16LE(34)===16&&audio.toString('ascii',36,40)==='data'&&audio.readUInt32LE(40)===audio.length-44,'INVALID_AUDIO');
 check(createHash('sha256').update(audio).digest('hex')===r.sha256,'INVALID_AUDIO');
 return {audio,frames,sampleRate:rate,channels:2,sha256:r.sha256,sessionCompatible:false};
}
// One active request per ID, with bounded local lifecycle and no cross-client cancellation.
function awaitAbortable(task,signal){
 if(signal.aborted)return Promise.reject(signal.reason);
 return new Promise((resolve,reject)=>{
  const abort=()=>reject(signal.reason);
  signal.addEventListener('abort',abort,{once:true});
  Promise.resolve().then(()=>{if(signal.aborted)throw signal.reason;return task()}).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
 });
}
export function createCandidateBridge({enabled=false,client,timeoutMs=70000}={}){
 const requireClient=()=>check(enabled===true&&client&&['capabilities','instruments','render','cancel'].every(k=>typeof client[k]==='function'),'BACKEND_UNAVAILABLE');
 check(Number.isSafeInteger(timeoutMs)&&timeoutMs>=1&&timeoutMs<=120000,'INVALID_CONFIG');
 const active=new Map();
 async function discover(){
  requireClient();
  let caps,items;
  try{[caps,items]=await Promise.all([client.capabilities(),client.instruments()])}catch(e){throw safeError(e)}
  return mapCandidateCatalog(caps,items);
 }
 async function describe(){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(Object.assign(new Error('TIMEOUT'),{code:'TIMEOUT'})),timeoutMs);
  try{return await awaitAbortable(discover,controller.signal)}finally{clearTimeout(timer)}
 }
 return Object.freeze({
  describe,
  async render(session,selections,options={}){
   requireClient();
   const {signal,requestId=randomUUID(),expectedCatalogSha256,...config}=options;
   if(expectedCatalogSha256!==undefined)check(typeof expectedCatalogSha256==='string'&&/^[a-f0-9]{64}$/.test(expectedCatalogSha256),'INVALID_CONFIG');
   check(id(requestId),'INVALID_CONFIG');
   if(signal?.aborted)fail('CANCELLED');
   check(!active.has(requestId),'INVALID_CONFIG');
   check(active.size<2,'LIMIT_EXCEEDED');
   const controller=new AbortController();
   const stop=code=>controller.abort(Object.assign(new Error(code),{code}));
   const onAbort=()=>stop('CANCELLED');
   active.set(requestId,{stop});
   signal?.addEventListener('abort',onAbort,{once:true});
   const timer=setTimeout(()=>stop('TIMEOUT'),timeoutMs);
   try{
    const catalog=await awaitAbortable(discover,controller.signal);
    if(expectedCatalogSha256!==undefined)check(createHash('sha256').update(JSON.stringify(catalog)).digest('hex')===expectedCatalogSha256,'CATALOG_CHANGED');
    const request=prepareCandidateRequest(session,selections,catalog,{...config,requestId});
    let response;
    try{response=await awaitAbortable(()=>client.render(request,{signal:controller.signal}),controller.signal)}catch(e){throw safeError(e)}
    if(controller.signal.aborted)throw controller.signal.reason;
    return verifyCandidateWav(request,response);
   }finally{clearTimeout(timer);signal?.removeEventListener('abort',onAbort);active.delete(requestId)}
  },
  async cancel(requestId){
   requireClient();check(id(requestId),'INVALID_CONFIG');
   const job=active.get(requestId);
   if(!job)return false;
   // Reference HTTP client aborts the request; its loopback server cancels on disconnect.
   // Only locally owned jobs may be cancelled; no arbitrary remote IDs are forwarded.
   job.stop('CANCELLED');return true;
  }
 });
}

