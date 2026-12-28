import {PPQ,SAMPLE_RATE,validateSession} from '../project/session.mjs';
export const MIDI_GRID=PPQ/4;
export const pitchName=p=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][p%12]+(Math.floor(p/12)-1);
export const midiNotes=t=>t.clips.flatMap(c=>c.notes.map(n=>({...n,startTick:n.startTick+c.startTick})));
export function renderMidiTrack(track,left,right,bpm,masterGainDb){
  const gain=.16*10**((track.gainDb+masterGainDb)/20),gl=gain*Math.min(1,1-track.pan),gr=gain*Math.min(1,1+track.pan);
  for(const n of midiNotes(track)){
    const start=Math.round(n.startTick*60*SAMPLE_RATE/(PPQ*bpm)),end=Math.min(left.length,Math.round((n.startTick+n.durationTicks)*60*SAMPLE_RATE/(PPQ*bpm))),len=end-start;
    if(len<=0)continue;
    const step=2*Math.PI*440*2**((n.pitch-69)/12)/SAMPLE_RATE,attack=Math.max(1,Math.min(160,Math.floor(len/2))),release=Math.max(1,Math.min(320,Math.floor(len/2)));
    for(let i=0;i<len;i++){const sample=Math.sin(step*i)*(n.velocity/127)*Math.min(1,i/attack,(len-1-i)/release);left[start+i]+=sample*gl;right[start+i]+=sample*gr}
  }
}
const ascii=s=>Array.from(s,c=>c.charCodeAt(0));
const u32=n=>[n>>>24,(n>>>16)&255,(n>>>8)&255,n&255];
const vlq=n=>{const a=[n&127];while((n>>>=7)>0)a.unshift((n&127)|128);return a};
function chunk(tag,bytes){return [...ascii(tag),...u32(bytes.length),...bytes]}
function eventsToTrack(events){let last=0;const bytes=[];for(const e of events){bytes.push(...vlq(e.tick-last),...e.data);last=e.tick}bytes.push(0,255,47,0);return chunk('MTrk',bytes)}
// Standard MIDI file format 1. Overlapping same-pitch events are united per channel,
// preventing a premature note-off on hardware that cannot distinguish identical pitches.
export function exportMidi(session){
  validateSession(session);
  const tracks=['midi','drum'].flatMap(type=>session.tracks.filter(t=>t.type===type&&t.clips.some(c=>c.notes.length)));
  if(!tracks.length)throw new Error('No hay notas MIDI para exportar');
  const tempo=Math.round(60000000/session.tempoMap[0].bpm);
  const header=chunk('MThd',[0,1,0,tracks.length+1,PPQ>>8,PPQ&255]);
  const output=[...header,...eventsToTrack([{tick:0,data:[255,81,3,(tempo>>16)&255,(tempo>>8)&255,tempo&255]},{tick:0,data:[255,88,4,4,2,24,8]}])];
  tracks.forEach((t,index)=>{
    const channel=t.type==='drum'?9:index>=9?index+1:index,notes=midiNotes(t).sort((a,b)=>a.pitch-b.pitch||a.startTick-b.startTick||b.velocity-a.velocity),merged=[];
    for(const n of notes){const previous=merged.at(-1);if(previous?.pitch===n.pitch&&n.startTick<previous.end){previous.end=Math.max(previous.end,n.startTick+n.durationTicks)}else merged.push({...n,end:n.startTick+n.durationTicks})}
    const events=merged.flatMap(n=>[{tick:n.startTick,off:false,data:[144|channel,n.pitch,n.velocity]},{tick:n.end,off:true,data:[128|channel,n.pitch,0]}]).sort((a,b)=>a.tick-b.tick||Number(b.off)-Number(a.off));
    output.push(...eventsToTrack(events));
  });
  return new Blob([Uint8Array.from(output)],{type:'audio/midi'});
}
