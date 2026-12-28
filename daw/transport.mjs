// Sonic Studio transport domain. No dependency on an external engine or DOM.
const EPS=1e-8;
const finite=(x)=>typeof x==='number'&&Number.isFinite(x);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const check=(ok,message)=>{if(!ok)throw new Error(message)};
export class Transport {
  constructor(clock=()=>0){
    this.clock=clock;this.duration=0;this.bpm=90;this.ppq=960;this.state='stopped';
    this.position=0;this.anchorTime=0;this.anchorPosition=0;this.loop={enabled:false,start:0,end:0};
  }
  load({duration,bpm,ppq=960}){
    check(finite(duration)&&duration>0&&duration<=60,'Duración fuera de límites');
    check(Number.isInteger(bpm)&&bpm>=60&&bpm<=160&&ppq===960,'Tempo inválido');
    this.duration=duration;this.bpm=bpm;this.ppq=ppq;this.state='stopped';this.position=0;
    this.anchorTime=0;this.anchorPosition=0;this.loop={enabled:false,start:0,end:duration};return this.snapshot();
  }
  clear(){this.duration=0;this.position=0;this.state='stopped';this.loop={enabled:false,start:0,end:0};return this.snapshot()}
  rawAt(time){return this.anchorPosition+Math.max(0,time-this.anchorTime)}
  mapPosition(raw){
    const {enabled,start,end}=this.loop;
    if(enabled&&raw>=end-EPS){const length=end-start,phase=(Math.max(raw,end)-start)%length;return phase<EPS||phase>=length-EPS?start:start+phase}
    return clamp(raw,0,this.duration);
  }
  snapshot(now=this.clock()){
    if(this.state==='playing'){
      const raw=this.rawAt(now);
      this.position=this.mapPosition(raw);
      if(!this.loop.enabled&&raw>=this.duration){this.position=this.duration;this.state='stopped'}
    }
    const beat=Math.floor((this.position*this.bpm/60)+EPS),tick=Math.floor(this.position*this.bpm*this.ppq/60+EPS);
    return {state:this.state,position:this.position,duration:this.duration,bpm:this.bpm,ppq:this.ppq,tick,bar:Math.floor(beat/4)+1,beat:beat%4+1,loop:{...this.loop}};
  }
  play(at=this.clock()){
    check(this.duration>0&&finite(at),'No hay audio para reproducir');
    this.snapshot();if(this.state==='playing')return this.snapshot();
    if(this.position>=this.duration)this.position=0;
    if(this.loop.enabled&&(this.position<this.loop.start||this.position>=this.loop.end))this.position=this.loop.start;
    this.anchorPosition=this.position;this.anchorTime=at;this.state='playing';return this.snapshot();
  }
  pause(){this.snapshot();if(this.state==='playing')this.state='paused';return this.snapshot()}
  stop(){this.state='stopped';this.position=0;return this.snapshot()}
  seek(seconds){
    check(this.duration>0&&finite(seconds),'Posición inválida');
    this.snapshot();this.position=clamp(seconds,0,this.duration);
    if(this.loop.enabled&&(this.position<this.loop.start||this.position>=this.loop.end))this.position=this.loop.start;
    if(this.position===this.duration)this.state='stopped';
    if(this.state==='playing'){this.anchorPosition=this.position;this.anchorTime=this.clock()}
    return this.snapshot();
  }
  setLoop({enabled,start,end}){
    check(this.duration>0&&typeof enabled==='boolean'&&finite(start)&&finite(end)&&start>=0&&end<=this.duration&&end-start>=0.25,'Loop inválido (mínimo 0.25 s)');
    this.snapshot();this.loop={enabled,start,end};
    if(enabled&&(this.position<start||this.position>=end))this.position=start;
    if(this.state==='playing'){this.anchorPosition=this.position;this.anchorTime=this.clock()}
    return this.snapshot();
  }
  // Click events in a half-open clock interval. Loops reset the musical position.
  // UI timers only fill this lookahead; audio clock remains the time authority.
  beatEvents(from,to){
    if(this.state!=='playing'||!finite(from)||!finite(to)||to<=from)return [];
    from=Math.max(from,this.anchorTime);if(to<=from)return [];
    const beatSeconds=60/this.bpm,events=[];
    let cursor=from;
    for(let segments=0;cursor<to-EPS&&events.length<64&&segments<64;segments++){
      const position=this.mapPosition(this.rawAt(cursor));
      const end=this.loop.enabled?this.loop.end:this.duration;
      if(!this.loop.enabled&&position>=end-EPS)break;
      const span=Math.min(to-cursor,end-position);if(span<=EPS)break;
      let beat=Math.ceil((position-EPS)/beatSeconds);
      for(;beat*beatSeconds<position+span-EPS;beat++){
        const when=cursor+beat*beatSeconds-position;
        if(when>=cursor-EPS)events.push({when:Math.max(cursor,when),accent:beat%4===0,beat:beat%4+1});
      }
      cursor+=span;
      if(!this.loop.enabled&&position+span>=end-EPS)break;
    }
    return events;
  }
}
