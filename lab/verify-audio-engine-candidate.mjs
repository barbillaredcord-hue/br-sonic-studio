// Run manually with a clean, locally available checkout of the authorized candidate.
// Credentials stay inside this Node process. No browser listener or proxy is created.
import {execFileSync} from 'node:child_process';
import {realpath,mkdtemp,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import {createSession} from '../project/session.mjs';
import {createCandidateBridge} from './audio-engine-candidate.mjs';
import {convertCandidateToSession} from './candidate-wav-conversion.mjs';
const expected='bd12de909855db368e7a74e283af0b0309673e4d';
let server;
try{
 if(!process.argv[2])throw Error('CHECKOUT_REQUIRED');
 const directory=await realpath(process.argv[2]);
 const git=(...args)=>execFileSync('git',['-C',directory,...args],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
 if(await realpath(git('rev-parse','--show-toplevel'))!==directory||git('rev-parse','HEAD')!==expected||git('status','--porcelain','--untracked-files=all'))throw Error('CHECKOUT_NOT_PINNED_OR_DIRTY');
 const load=path=>import(pathToFileURL(join(directory,path)).href);
 const [{createLocalServer},{createLocalClient}]=await Promise.all([load('packages/adapter/local-server.mjs'),load('packages/adapter/local-client.mjs')]);
 server=createLocalServer();
 const {port}=await server.start(0);
 const bridge=createCandidateBridge({enabled:true,client:createLocalClient({port,token:server.token})});
 const catalog=await bridge.describe();
 const melodic=catalog.instruments.find(i=>i.kind==='midi'&&i.available&&i.presets.length),drums=catalog.instruments.find(i=>i.kind==='drum'&&i.available&&!i.presets.length);
 if(!melodic||!drums)throw Error('CATALOG_INCOMPLETE');
 const s=createSession({bpm:120});
 // Isolated diagnostic events, not a song or a commercial sample.
 s.tracks=[{type:'midi',pitch:60,ticks:0},{type:'drum',pitch:36,ticks:480}].map(({type,pitch,ticks},i)=>({id:'track-'+i,type,name:type,gainDb:0,pan:0,mute:false,solo:false,busId:'master',fx:[],clips:[{id:'clip-'+i,trackId:'track-'+i,startTick:0,durationTicks:3840,notes:[{id:'n',pitch,startTick:ticks,durationTicks:240,velocity:80}]}]}));
 const selections=[{trackId:'track-0',binding:{instrumentId:melodic.id,presetId:melodic.presets[0].id,presetRevision:melodic.presets[0].revision}},{trackId:'track-1',binding:{instrumentId:drums.id,presetId:null,presetRevision:null}}];
 const start=performance.now(),result=await bridge.render(s,selections),elapsedMs=performance.now()-start;
 const converted=await convertCandidateToSession(result);
 const folder=await mkdtemp(join(tmpdir(),'sonic-daw06-'));
 const wavPath=join(folder,'diagnostic.wav');
 const catalogPath=join(folder,'instrument-catalog.json');
 await writeFile(catalogPath,JSON.stringify(catalog,null,2),{mode:0o600});
 await writeFile(wavPath,result.audio,{mode:0o600});
 const sessionWavPath=join(folder,'diagnostic-session-32k.wav');
 await writeFile(sessionWavPath,Buffer.from(await converted.blob.arrayBuffer()),{mode:0o600});
 let peak=0;for(let offset=44;offset<result.audio.length;offset+=2)peak=Math.max(peak,Math.abs(result.audio.readInt16LE(offset)));
 if(!peak)throw Error('SILENT_DIAGNOSTIC');
 console.log(JSON.stringify({passed:true,checkpoint:expected,instruments:catalog.instruments.length,elapsedMs,frames:result.frames,sampleRate:result.sampleRate,peak,sha256:result.sha256,sessionCompatible:result.sessionCompatible,wavPath,catalogPath,converted:{frames:converted.frames,sampleRate:converted.sampleRate,sha256:converted.sha256,clippedSamples:converted.clippedSamples,sessionCompatible:converted.sessionCompatible,attached:converted.attached,sessionWavPath}},null,2));
}catch(error){
 // Never print imported error details, request headers or credentials.
 console.error(JSON.stringify({passed:false,reason:['CHECKOUT_REQUIRED','CHECKOUT_NOT_PINNED_OR_DIRTY','CATALOG_INCOMPLETE','SILENT_DIAGNOSTIC'].includes(error.message)?error.message:'CANDIDATE_VALIDATION_FAILED'}));process.exitCode=1;
}finally{if(server)try{await server.stop()}catch{process.exitCode=1}}
