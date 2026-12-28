// Shared data contract for the local sequencer; no independent engine dependency.
export const DRUM_LANES=Object.freeze([
  Object.freeze({pitch:36,name:'Kick'}),Object.freeze({pitch:38,name:'Snare'}),
  Object.freeze({pitch:39,name:'Clap'}),Object.freeze({pitch:42,name:'Hi-hat cerrado'}),
  Object.freeze({pitch:46,name:'Hi-hat abierto'}),Object.freeze({pitch:45,name:'Tom'}),
  Object.freeze({pitch:49,name:'Crash'}),Object.freeze({pitch:75,name:'Claves'})
]);
export const DRUM_PITCHES=Object.freeze(DRUM_LANES.map(x=>x.pitch));
export const DRUM_STEP=240,DRUM_BAR=3840,DRUM_BARS=Object.freeze([1,2,4]);
