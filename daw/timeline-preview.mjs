
import {measureStereo} from './metering.mjs';

import {
  validateSession,
  SAMPLE_RATE,
  inspectWav
} from '../project/session.mjs';

import {renderDrumTrack} from './drum-preview.mjs';
import {renderMidiTrack} from './midi.mjs';
import {wav} from '../project/native-engine.mjs';

import {
  ticksToFrames,
  timelineDuration,
  MAX_SECONDS,
  MAX_CLIPS
} from './timeline.mjs';

// DAW-07D: Shared channel renderer.
function renderAudioTrack(
  track, session, data, left, right, bpm
) {
  for (const c of track.clips) {
    const a = session.assets.find(
      a => a.id === c.assetId
    );

    const view = data.get(c.assetId);
    const start = ticksToFrames(c.startTick, bpm);

    const count = Math.min(
      ticksToFrames(c.durationTicks, bpm),
      a.frames - c.sourceOffsetFrames,
      left.length - start
    );

    const gain = 10 ** (
      (track.gainDb + c.gainDb) / 20
    );

    const gl = gain * Math.min(1, 1 - track.pan);
    const gr = gain * Math.min(1, 1 + track.pan);

    for (let i = 0; i < count; i++) {
      const offset =
        44 + (c.sourceOffsetFrames + i) * 4;

      left[start + i] +=
        view.getInt16(offset, true) / 32768 * gl;

      right[start + i] +=
        view.getInt16(offset + 2, true) / 32768 * gr;
    }
  }
}

// Render each channel once.
// Meter after fader and pan, before master.
function renderChannels(
  session, data, length, bpm
) {
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  const masterLeft = new Float64Array(length);
  const masterRight = new Float64Array(length);

  const trackMeters = Object.create(null);
  const solo = session.tracks.some(t => t.solo);

  for (const t of session.tracks) {
    left.fill(0);
    right.fill(0);

    const audible =
      !t.mute && (!solo || t.solo);

    if (audible && length > 0) {
      if (t.type === 'audio') {
        renderAudioTrack(
          t, session, data, left, right, bpm
        );
      }

      if (t.type === 'midi') {
        renderMidiTrack(
          t, left, right, bpm, 0
        );
      }

      if (t.type === 'drum') {
        renderDrumTrack(
          t, left, right, bpm, 0
        );
      }
    }

    trackMeters[t.id] = {
      ...measureStereo(left, right),
      audible
    };

    if (audible) {
      for (let i = 0; i < length; i++) {
        masterLeft[i] += left[i];
        masterRight[i] += right[i];
      }
    }
  }

  return {
    left: masterLeft,
    right: masterRight,
    trackMeters
  };
}

// Apply master gain after channel summation.
// Do not clamp before measuring clipping.
function applyMasterBus(left, right, gainDb) {
  const gain = 10 ** (gainDb / 20);

  if (gain !== 1) {
    for (let i = 0; i < left.length; i++) {
      left[i] *= gain;
      right[i] *= gain;
    }
  }

  return measureStereo(left, right);
}

export async function renderArrangement(
  session, blobs
) {
  validateSession(session);

  const bpm = session.tempoMap[0].bpm;
  const duration = timelineDuration(session);
  const length = Math.round(
    duration * SAMPLE_RATE
  );

  if (!length) {
    const mix = renderChannels(
      session, new Map(), 0, bpm
    );

    return {
      blob: null,
      duration: 0,
      clipped: 0,
      meters: measureStereo(
        mix.left, mix.right
      ),
      trackMeters: mix.trackMeters
    };
  }

  const clips = session.tracks.flatMap(
    t => t.clips.map(c => ({t, c}))
  );

  if (
    duration > MAX_SECONDS ||
    clips.length > MAX_CLIPS ||
    clips.reduce(
      (n, {c}) =>
        n + ticksToFrames(c.durationTicks, bpm),
      0
    ) > SAMPLE_RATE * 360
  ) {
    throw new Error(
      'Limites de previsualizacion superados'
    );
  }

  const data = new Map();

  for (const asset of session.assets) {
    const blob = blobs[asset.id];
    const info = await inspectWav(blob);

    if (
      info.checksum !== asset.checksum ||
      info.frames !== asset.frames
    ) {
      throw new Error(
        'Integridad del audio invalida'
      );
    }

    data.set(
      asset.id,
      new DataView(await blob.arrayBuffer())
    );
  }

  const {
    left,
    right,
    trackMeters
  } = renderChannels(
    session, data, length, bpm
  );

  // Preserve original WAV byte-for-byte
  // when its arrangement is untouched.
  if (
    clips.length === 1 &&
    clips[0].t.type === 'audio'
  ) {
    const {t, c} = clips[0];

    const a = session.assets.find(
      a => a.id === c.assetId
    );

    if (
      c.startTick === 0 &&
      c.sourceOffsetFrames === 0 &&
      length === a.frames &&
      ticksToFrames(c.durationTicks, bpm) === a.frames &&
      t.gainDb === 0 &&
      t.pan === 0 &&
      !t.mute &&
      c.gainDb === 0 &&
      session.masterBus.gainDb === 0 &&
      !session.tracks.some(x => x.solo && !t.solo)
    ) {
      const {
        audible,
        ...meters
      } = trackMeters[t.id];

      return {
        blob: blobs[a.id],
        duration,
        clipped: 0,
        meters,
        trackMeters
      };
    }
  }

  const meters = applyMasterBus(
    left,
    right,
    session.masterBus.gainDb
  );

  return {
    blob: wav({
      numberOfChannels: 2,
      length,
      sampleRate: SAMPLE_RATE,
      getChannelData: i => i ? right : left
    }),
    duration,
    clipped: meters.clippedSamples,
    meters,
    trackMeters
  };
}

/** Export existing tracks, not source separation. Master gain is excluded. */
export async function renderTrackExports(session, blobs, {mode='mixed'}={}) {
  validateSession(session);
  if (!['mixed','dry'].includes(mode)) throw new Error('Modo de exportacion invalido');
  session=structuredClone(session);
  const bpm=session.tempoMap[0].bpm, duration=timelineDuration(session);
  const length=Math.round(duration*SAMPLE_RATE);
  const clips=session.tracks.flatMap(t=>t.clips);
  if (!length || duration>MAX_SECONDS || clips.length>MAX_CLIPS ||
      clips.reduce((n,c)=>n+ticksToFrames(c.durationTicks,bpm),0)>SAMPLE_RATE*360 ||
      length*session.tracks.length*4>64*1024*1024) throw new Error('Limites de exportacion superados');
  const data=new Map();
  for(const a of session.assets){
    const blob=blobs[a.id],info=await inspectWav(blob);
    if(info.checksum!==a.checksum||info.frames!==a.frames) throw new Error('Integridad del audio invalida');
    data.set(a.id,new DataView(await blob.arrayBuffer()));
  }
  const left=new Float32Array(length),right=new Float32Array(length);
  const solo=session.tracks.some(t=>t.solo),files=[];
  for(const [i,original] of session.tracks.entries()){
    left.fill(0);right.fill(0);
    const t=mode==='dry'?{...original,gainDb:0,pan:0,mute:false,solo:false}:original;
    const audible=mode==='dry'||(!t.mute&&(!solo||t.solo));
    if(audible){
      if(t.type==='audio')renderAudioTrack(t,session,data,left,right,bpm);
      if(t.type==='midi')renderMidiTrack(t,left,right,bpm,0);
      if(t.type==='drum')renderDrumTrack(t,left,right,bpm,0);
    }
    const name=String(i+1).padStart(2,'0')+'-'+(t.name.normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,60)||'track')+'.wav';
    const blob=wav({numberOfChannels:2,length,sampleRate:SAMPLE_RATE,getChannelData:i=>i?right:left});
    files.push({name,blob,trackId:t.id,meters:measureStereo(left,right),audible});
  }
  return {files,manifest:{version:1,mode,bpm,duration,frames:length,sampleRate:SAMPLE_RATE,channels:2,bits:16,masterGainApplied:false,masterGainDb:session.masterBus.gainDb,tracks:files.map((f,i)=>({file:f.name,id:f.trackId,name:session.tracks[i].name,type:session.tracks[i].type,gainDb:session.tracks[i].gainDb,pan:session.tracks[i].pan,mute:session.tracks[i].mute,solo:session.tracks[i].solo,audible:f.audible,clippedSamples:f.meters.clippedSamples}))}};
}
