const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const handler=require('../api/music.js'),health=require('../api/health.js');
const oldFetch=global.fetch, oldKey=process.env.FAL_KEY,oldPin=process.env.BR_SONIC_ADMIN_PIN,oldEnabled=process.env.BR_EXTERNAL_AI_ENABLED;
after(()=>{global.fetch=oldFetch;for(const [key,value] of [['FAL_KEY',oldKey],['BR_SONIC_ADMIN_PIN',oldPin],['BR_EXTERNAL_AI_ENABLED',oldEnabled]]){if(value===undefined)delete process.env[key];else process.env[key]=value}});
function response(){return {code:0,headers:{},body:null,setHeader(k,v){this.headers[k]=v;return this},status(c){this.code=c;return this},json(b){this.body=b;return this}}}
async function call({method='POST',pin='fixture-pin',body={},configured=true,enabled='true',provider={ok:true,json:async()=>({request_id:'fixture-request'})}}={}){
  if(enabled===null)delete process.env.BR_EXTERNAL_AI_ENABLED;else process.env.BR_EXTERNAL_AI_ENABLED=enabled;
  if(configured){process.env.FAL_KEY='fixture-key';process.env.BR_SONIC_ADMIN_PIN='fixture-pin'}else{delete process.env.FAL_KEY;delete process.env.BR_SONIC_ADMIN_PIN}
  const calls=[];global.fetch=async(...args)=>{calls.push(args);if(provider instanceof Error)throw provider;return provider};
  const res=response();await handler({method,headers:{'x-br-admin':pin},body},res);return {res,calls};
}
test('method rejected and no-store',async()=>{const {res,calls}=await call({method:'GET'});assert.equal(res.code,405);assert.equal(res.headers['Cache-Control'],'no-store');assert.equal(calls.length,0)});
test('missing configuration fails closed',async()=>{const {res,calls}=await call({configured:false});assert.equal(res.code,503);assert.equal(calls.length,0)});
test('wrong PIN fails closed for both equal and unequal length',async()=>{for(const pin of ['bad','fixture-xxx']){const {res,calls}=await call({pin});assert.equal(res.code,401);assert.equal(calls.length,0)}});
test('short prompt rejected',async()=>{const {res,calls}=await call({body:{action:'submit',prompt:'short'}});assert.equal(res.code,400);assert.equal(calls.length,0)});
test('instrumental submit normalizes limits and excludes lyrics',async()=>{const {res,calls}=await call({body:{action:'submit',prompt:'x'.repeat(2100),lyrics:'ignore',instrumental:true}});assert.equal(res.code,202);assert.equal(res.body.requestId,'fixture-request');assert.equal(calls.length,1);const body=JSON.parse(calls[0][1].body);assert.equal(body.prompt.length,2000);assert.equal(body.lyrics,'');assert.equal(body.is_instrumental,true);assert.equal(body.lyrics_optimizer,false)});
test('lyrics limit and optimizer flag',async()=>{for(const lyrics of ['', 'x'.repeat(3600)]){const {res,calls}=await call({body:{action:'submit',prompt:'original technical sample',lyrics}});assert.equal(res.code,202);const b=JSON.parse(calls[0][1].body);assert.equal(b.lyrics.length,Math.min(3500,lyrics.length));assert.equal(b.lyrics_optimizer,!lyrics)}});
test('provider non-OK maps to 502',async()=>{const {res}=await call({body:{action:'submit',prompt:'original technical sample'},provider:{ok:false,status:429}});assert.equal(res.code,502);assert.equal(res.body.providerStatus,429)});
test('provider missing request ID maps to 502',async()=>{const {res}=await call({body:{action:'submit',prompt:'original technical sample'},provider:{ok:true,json:async()=>({})}});assert.equal(res.code,502)});
test('provider exception maps to generic 502',async()=>{const {res}=await call({body:{action:'submit',prompt:'original technical sample'},provider:new Error('fixture-private')});assert.equal(res.code,502);assert(!JSON.stringify(res.body).includes('fixture-private'))});
test('malformed requestId rejected',async()=>{const {res,calls}=await call({body:{action:'status',requestId:'../invalid'}});assert.equal(res.code,400);assert.equal(calls.length,0)});
test('status and result map provider response',async()=>{for(const action of ['status','result']){const {res,calls}=await call({body:{action,requestId:'fixture-request'},provider:{ok:true,json:async()=>({status:'COMPLETED',audio:{url:'https://example.invalid/fixture.wav'}})}});assert.equal(res.code,200);assert.equal(calls.length,1);assert.equal(action==='status'?res.body.status:res.body.audioUrl,action==='status'?'COMPLETED':'https://example.invalid/fixture.wav')}});
test('unknown action rejected',async()=>{const {res,calls}=await call({body:{action:'unknown'}});assert.equal(res.code,400);assert.equal(calls.length,0)});
test('health GET returns engine availability, POST rejected, no secret fields',()=>{process.env.FAL_KEY='fixture-key';process.env.BR_SONIC_ADMIN_PIN='fixture-pin';process.env.BR_EXTERNAL_AI_ENABLED='true';const r=response();health({method:'GET'},r);assert.deepEqual(r.body,{status:'ok',nativeEngine:true,externalAIEnabled:true});const p=response();health({method:'POST'},p);assert.equal(p.code,405)});
test('actual WAV encoder PCM16 header, channels, interleaving and clamping',async()=>{
  const {wav:encode}=await import('../project/native-engine.mjs');
  const channels=[Float32Array.from([-1,0,.5,2]),Float32Array.from([1,-.5,0,-2])];
  const blob=encode({numberOfChannels:2,length:4,sampleRate:32000,getChannelData:i=>channels[i]});
  assert.equal(blob.type,'audio/wav'); const b=Buffer.from(await blob.arrayBuffer());
  assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.readUInt32LE(4),52);
  assert.equal(b.toString('ascii',8,16),'WAVEfmt '); assert.equal(b.readUInt32LE(16),16);
  assert.equal(b.readUInt16LE(20),1);assert.equal(b.readUInt16LE(22),2);assert.equal(b.readUInt32LE(24),32000);
  assert.equal(b.readUInt32LE(28),128000);assert.equal(b.readUInt16LE(32),4);assert.equal(b.readUInt16LE(34),16);
  assert.equal(b.toString('ascii',36,40),'data');assert.equal(b.readUInt32LE(40),16);
  assert.deepEqual(Array.from({length:8},(_,i)=>b.readInt16LE(44+2*i)),[-32768,32767,0,-16384,16384,0,32767,-32768]);
});

test('external AI defaults OFF even with configured credentials for every action',async()=>{for(const enabled of [null,'false','TRUE','1',''])for(const action of ['submit','status','result']){const {res,calls}=await call({enabled,body:{action,prompt:'original technical sample',requestId:'fixture-request'}});assert.equal(res.code,503);assert.equal(calls.length,0)}delete process.env.BR_EXTERNAL_AI_ENABLED;const r=response();health({method:'GET'},r);assert.equal(r.body.externalAIEnabled,false)});
