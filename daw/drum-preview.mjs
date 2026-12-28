// Provisional deterministic percussive audition. No samples, music model or external service.
import {PPQ,SAMPLE_RATE} from '../project/session.mjs';
import {DRUM_PITCHES} from '../project/drum-contract.mjs';
const cache=new Map();
export function percussionVoice(pitch){
  if(!DRUM_PITCHES.includes(pitch))throw new Error('Percusión no compatible');
  if(cache.has(pitch))return cache.get(pitch).slice();
  const seconds={36:.20,38:.15,39:.12,42:.055,46:.24,45:.18,49:.28,75:.08}[pitch];
  const wave=new Float32Array(Math.round(seconds*SAMPLE_RATE));let seed=(pitch*2654435761)>>>0,previous=0,phase=0;
  for(let i=0;i<wave.length;i++){
    const t=i/SAMPLE_RATE,env=Math.exp(-5*t/seconds)*Math.min(1,i/32,(wave.length-1-i)/64);
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;const noise=seed/2147483648-1,high=(noise-previous)*.5;previous=noise;
    let x=0;
    switch(pitch){
      case 36:phase+=2*Math.PI*(48+100*Math.exp(-t*48))/SAMPLE_RATE;x=Math.sin(phase)*.9+high*.08*Math.exp(-t*80);break;
      case 38:x=noise*.68+Math.sin(2*Math.PI*185*t)*.32*Math.exp(-t*24);break;
      case 39:x=high*(.45+.55*Math.exp(-((t-.016)**2)/.000012));break;
      case 42:case 46:case 49:x=high*.8+Math.sin(2*Math.PI*(pitch===49?4729:6217)*t)*.2;break;
      case 45:phase+=2*Math.PI*(110+95*Math.exp(-t*26))/SAMPLE_RATE;x=Math.sin(phase)*.8+noise*.08;break;
      case 75:x=Math.sin(2*Math.PI*1430*t)*.65+Math.sin(2*Math.PI*2130*t)*.25;break;
    }
    wave[i]=x*env;
  }
  cache.set(pitch,wave);return wave.slice();
}
export function renderDrumTrack(track,left,right,bpm,masterGainDb){
  const gain=.30*10**((track.gainDb+masterGainDb)/20),gl=gain*Math.min(1,1-track.pan),gr=gain*Math.min(1,1+track.pan);
  const voices=new Map();
  const frames=tick=>Math.round(tick*60*SAMPLE_RATE/(PPQ*bpm));
  for(const c of track.clips){
    const end=Math.min(left.length,frames(c.startTick+c.durationTicks));
    for(const n of c.notes){
      if(!voices.has(n.pitch))voices.set(n.pitch,percussionVoice(n.pitch));
      const v=voices.get(n.pitch),start=frames(c.startTick+n.startTick),count=Math.min(v.length,end-start),level=n.velocity/127;
      for(let i=0;i<count;i++){const sample=v[i]*level*Math.min(1,(count-1-i)/32);left[start+i]+=sample*gl;right[start+i]+=sample*gr}
    }
  }
}
