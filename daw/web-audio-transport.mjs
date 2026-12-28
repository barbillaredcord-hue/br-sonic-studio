import {Transport} from './transport.mjs';

// Web Audio adapter for Sonic's already-rendered stereo asset. No generator or DSP extraction.
export class WebAudioTransport {
  constructor({contextFactory=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)(),onChange=()=>{},onError=()=>{}}={}){
    this.contextFactory=contextFactory;this.onChange=onChange;this.onError=onError;
    this.context=null;this.model=new Transport(()=>this.context?.currentTime??0);this.blob=null;this.buffer=null;
    this.source=null;this.pending=false;this.generation=0;this.metronome=false;this.clicks=new Set();this.timer=null;this.scheduledUntil=0;
  }
  snapshot(){const s=this.model.snapshot();return {...s,pending:this.pending,metronome:this.metronome}}
  notify(){this.onChange(this.snapshot())}
  load(blob,{duration,bpm,ppq=960}){
    if(!(blob instanceof Blob))throw new Error('Audio no disponible');
    this.clear();this.blob=blob;this.model.load({duration,bpm,ppq});this.notify();
  }
  clear(){this.generation++;this.pending=false;this.killSource();this.stopClicks();this.buffer=null;this.blob=null;this.model.clear();this.notify()}
  ensureContext(){
    if(this.context?.state==='closed'){this.context=null;this.buffer=null}
    if(!this.context){
      this.context=this.contextFactory();
      this.context.onstatechange=()=>{
        if(this.context?.state!=='running'&&this.model.state==='playing'){
          this.model.pause();this.killSource();this.stopClicks();this.notify();
          this.onError('Audio interrumpido. Pulsa reproducir para continuar.');
        }
      };
    }
    return this.context;
  }
  async play(){
    if(this.pending||this.model.snapshot().state==='playing'||!this.blob)return;
    const token=++this.generation;this.pending=true;this.notify();
    try{
      const ctx=this.ensureContext();
      if(ctx.state!=='running')await ctx.resume();
      if(token!==this.generation)return;
      if(ctx.state!=='running')throw new Error('El navegador no habilitó el audio');
      if(!this.buffer){
        const b=await ctx.decodeAudioData(await this.blob.arrayBuffer());if(token!==this.generation)return;
        if(Math.abs(b.duration-this.model.duration)>0.025)throw new Error('La duración decodificada no coincide con la sesión');
        this.buffer=b;
      }
      if(ctx.state!=='running')throw new Error('Audio interrumpido durante la preparación');
      this.startSource();
    }catch(error){if(token===this.generation){this.model.pause();this.killSource();this.stopClicks();this.onError(error.message||'Audio no disponible');throw error}}
    finally{if(token===this.generation){this.pending=false;this.notify()}}
  }
  killSource(){
    const source=this.source;this.source=null;
    if(source){source.onended=null;try{source.stop()}catch{}try{source.disconnect()}catch{}}
  }
  stopClicks(){
    if(this.timer!==null){clearInterval(this.timer);this.timer=null}
    for(const click of this.clicks){try{click.stop()}catch{}try{click.disconnect()}catch{}}
    this.clicks.clear();
  }
  startSource(){
    const ctx=this.context;
    this.killSource();this.stopClicks();
    const when=ctx.currentTime+0.025,s=this.model.play(when);
    const source=ctx.createBufferSource();source.buffer=this.buffer;
    source.loop=s.loop.enabled;
    if(source.loop){source.loopStart=s.loop.start;source.loopEnd=s.loop.end}
    source.connect(ctx.destination);this.source=source;
    source.onended=()=>{
      if(this.source!==source)return;
      this.source=null;try{source.disconnect()}catch{}this.stopClicks();
      if(!this.model.loop.enabled){this.model.state='stopped';this.model.position=this.model.duration}
      this.notify();
    };
    try{source.start(when,s.position)}catch(e){this.killSource();this.model.pause();throw e}
    this.startMetronome();
  }
  pause(){this.generation++;this.pending=false;this.model.pause();this.killSource();this.stopClicks();this.notify()}
  stop(){this.generation++;this.pending=false;this.model.stop();this.killSource();this.stopClicks();this.notify()}
  changeWhilePlaying(change){
    const wasPlaying=this.model.snapshot().state==='playing';
    if(wasPlaying){this.model.pause();this.killSource();this.stopClicks()}
    try{change()}catch(e){if(wasPlaying&&this.buffer)this.startSource();this.notify();throw e}
    if(wasPlaying&&this.buffer&&this.model.position<this.model.duration)this.startSource();
    this.notify();
  }
  seek(seconds){if(this.pending)return;this.changeWhilePlaying(()=>this.model.seek(seconds))}
  setLoop(loop){if(this.pending)return;this.changeWhilePlaying(()=>this.model.setLoop(loop))}
  setMetronome(enabled){this.metronome=Boolean(enabled);this.stopClicks();if(this.model.snapshot().state==='playing')this.startMetronome();this.notify()}
  startMetronome(){
    if(!this.metronome||this.model.state!=='playing')return;
    this.scheduledUntil=Math.max(this.context.currentTime,this.model.anchorTime);
    const schedule=()=>{
      if(this.model.snapshot().state!=='playing'||this.context.state!=='running'){this.stopClicks();return}
      const from=Math.max(this.context.currentTime,this.scheduledUntil),to=this.context.currentTime+0.12;
      if(to<=from)return;
      for(const event of this.model.beatEvents(from,to))this.click(event);
      this.scheduledUntil=to;
    };
    schedule();this.timer=setInterval(schedule,25);
  }
  click({when,accent}){
    const ctx=this.context,o=ctx.createOscillator(),g=ctx.createGain();
    o.frequency.value=accent?1000:750;g.gain.setValueAtTime(0.0001,when);g.gain.exponentialRampToValueAtTime(0.09,when+0.005);g.gain.exponentialRampToValueAtTime(0.0001,when+0.045);
    o.connect(g);g.connect(ctx.destination);this.clicks.add(o);
    o.onended=()=>{this.clicks.delete(o);try{o.disconnect();g.disconnect()}catch{}};
    o.start(when);o.stop(when+0.05);
  }
}
