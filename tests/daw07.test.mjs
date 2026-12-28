import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createSession,
  validateSession
} from '../project/session.mjs';

import {
  updateTrackMix,
  updateMasterGain,
  resetMixer,
  getMixerState,
  dbToLinear,
  linearToDb
} from '../daw/mixer.mjs';

import {
  applyEdit,
  TimelineHistory
} from '../daw/timeline.mjs';

import {
  prepareSave,
  snapshot
} from '../project/store.mjs';

const base = () => {
  let s = createSession({
    id: 'mixer-test',
    bpm: 120,
    now: '2026-12-27T00:00:00.000Z'
  });

  s = applyEdit(s, {
    type: 'addTrack',
    id: 'audio',
    name: 'Audio'
  });

  s = applyEdit(s, {
    type: 'addMidiClip',
    trackId: 'midi',
    clipId: 'm1'
  });

  s = applyEdit(s, {
    type: 'addDrumPattern',
    trackId: 'drums',
    clipId: 'd1'
  });

  return s;
};

test('Mixer initializes all channel types', () => {
  const state = getMixerState(base());

  assert.equal(state.channels.length, 3);
  assert.equal(state.master.gainDb, 0);

  assert.deepEqual(
    state.channels.map(t => t.type),
    ['audio', 'midi', 'drum']
  );

  assert.ok(state.channels.every(t => t.audible));
});

test('Track gain is non destructive', () => {
  const original = base();

  const next = updateTrackMix(
    original, 'audio', { gainDb: -12 }
  );

  assert.equal(original.tracks[0].gainDb, 0);
  assert.equal(next.tracks[0].gainDb, -12);
  validateSession(next);
});

test('Track gain respects session limits', () => {
  for (const gainDb of [-61, 7, NaN, Infinity]) {
    assert.throws(() =>
      updateTrackMix(base(), 'audio', { gainDb })
    );
  }

  for (const gainDb of [-60, 0, 6]) {
    assert.equal(
      updateTrackMix(base(), 'audio', { gainDb })
        .tracks[0].gainDb,
      gainDb
    );
  }
});

test('Pan respects stereo boundaries', () => {
  for (const pan of [-1, 0, 1]) {
    assert.equal(
      updateTrackMix(base(), 'audio', { pan })
        .tracks[0].pan,
      pan
    );
  }

  for (const pan of [-2, 2, NaN]) {
    assert.throws(() =>
      updateTrackMix(base(), 'audio', { pan })
    );
  }
});

test('Mute disables only selected channel', () => {
  const s = updateTrackMix(
    base(), 'audio', { mute: true }
  );

  const channels = getMixerState(s).channels;

  assert.equal(channels[0].audible, false);
  assert.equal(channels[1].audible, true);
  assert.equal(channels[2].audible, true);
});

test('Solo isolates selected channels', () => {
  let s = updateTrackMix(
    base(), 'midi', { solo: true }
  );

  assert.deepEqual(
    getMixerState(s).channels.map(t => t.audible),
    [false, true, false]
  );

  s = updateTrackMix(
    s, 'drums', { solo: true }
  );

  assert.deepEqual(
    getMixerState(s).channels.map(t => t.audible),
    [false, true, true]
  );
});

test('Mute takes priority over solo', () => {
  const s = updateTrackMix(
    base(), 'audio', { mute: true, solo: true }
  );

  assert.ok(
    getMixerState(s).channels.every(t => !t.audible)
  );
});

test('Master gain validates its range', () => {
  const s = updateMasterGain(base(), -6);

  assert.equal(s.masterBus.gainDb, -6);

  for (const value of [-61, 7, NaN, Infinity]) {
    assert.throws(() =>
      updateMasterGain(base(), value)
    );
  }
});

test('Invalid channels and parameters rejected', () => {
  const s = base();

  assert.throws(() =>
    updateTrackMix(s, 'missing', { gainDb: 0 })
  );

  assert.throws(() =>
    updateTrackMix(s, 'audio', { name: 'Changed' })
  );

  assert.throws(() =>
    updateTrackMix(s, 'audio', { mute: 'true' })
  );

  assert.throws(() =>
    updateTrackMix(s, 'audio', { solo: 1 })
  );
});

test('Reset restores all mixer defaults', () => {
  let s = updateTrackMix(base(), 'audio', {
    gainDb: -20,
    pan: -1,
    mute: true,
    solo: true
  });

  s = updateMasterGain(s, -10);
  s = resetMixer(s);

  assert.deepEqual(s, base());
});

test('Decibel conversions are consistent', () => {
  assert.equal(dbToLinear(0), 1);
  assert.equal(linearToDb(1), 0);
  assert.equal(linearToDb(0), -Infinity);

  assert.ok(
    Math.abs(dbToLinear(-6) - 0.501187) < 0.00001
  );

  assert.ok(
    Math.abs(linearToDb(dbToLinear(-12)) + 12)
      < 0.000001
  );

  assert.throws(() => linearToDb(-1));
  assert.throws(() => dbToLinear(NaN));
});

test('Mixer supports timeline undo and redo', () => {
  const h = new TimelineHistory(base());

  h.apply({
    type: 'setTrackMix',
    trackId: 'audio',
    patch: { gainDb: -12, pan: 0.5 }
  });

  assert.equal(h.current.tracks[0].gainDb, -12);
  assert.equal(h.undo().tracks[0].gainDb, 0);
  assert.equal(h.redo().tracks[0].gainDb, -12);
});

test('Master gain and reset support history', () => {
  const h = new TimelineHistory(base());

  h.apply({
    type: 'setMasterGain',
    gainDb: -8
  });

  assert.equal(h.current.masterBus.gainDb, -8);

  h.apply({ type: 'resetMixer' });

  assert.equal(h.current.masterBus.gainDb, 0);
  assert.equal(h.undo().masterBus.gainDb, -8);
});

test('Invalid mixer edit is atomic', () => {
  const h = new TimelineHistory(base());
  const original = structuredClone(h.current);

  assert.throws(() => h.apply({
    type: 'setTrackMix',
    trackId: 'audio',
    patch: { gainDb: -12, pan: 5 }
  }));

  assert.deepEqual(h.current, original);
  assert.equal(h.past.length, 0);
});

test('Mixer settings survive project persistence', () => {
  let s = updateTrackMix(base(), 'midi', {
    gainDb: -9,
    pan: 0.7,
    solo: true
  });

  s = updateMasterGain(s, -3);

  const record = prepareSave(
    null, s, {}, '2026-12-27T00:00:01.000Z'
  );

  const restored = snapshot(record).session;

  assert.deepEqual(
    getMixerState(restored),
    getMixerState(s)
  );
});
import {
  measureChannel,
  measureStereo,
  meterPercentage
} from '../daw/metering.mjs';

test('Meter silence has zero amplitude', () => {
  const m = measureChannel(new Float32Array(128));

  assert.equal(m.peak, 0);
  assert.equal(m.rms, 0);
  assert.equal(m.peakDb, -120);
  assert.equal(m.clipping, false);
  assert.equal(m.headroomDb, null);
});

test('Meter measures full scale correctly', () => {
  const m = measureChannel(
    Float32Array.from([1, -1, 1, -1])
  );

  assert.equal(m.peak, 1);
  assert.equal(m.rms, 1);
  assert.equal(m.peakDb, 0);
  assert.equal(m.clipping, false);
});

test('Meter measures half amplitude', () => {
  const m = measureChannel(
    Float32Array.from([0.5, -0.5])
  );

  assert.ok(Math.abs(m.peakDb + 6.0206) < 0.001);
  assert.ok(Math.abs(m.rmsDb + 6.0206) < 0.001);
});

test('Meter detects clipping above full scale', () => {
  const m = measureChannel(
    Float32Array.from([0, 1.2, -1.4, 0.5])
  );

  assert.equal(m.clippedSamples, 2);
  assert.equal(m.clipping, true);
  assert.ok(m.headroomDb < 0);
});

test('Meter calculates RMS of sine wave', () => {
  const samples = Float32Array.from(
    {length: 1024},
    (_, i) => Math.sin(i * 2 * Math.PI / 1024)
  );

  const m = measureChannel(samples);

  assert.ok(Math.abs(m.rms - Math.SQRT1_2) < 0.0001);
  assert.ok(Math.abs(m.rmsDb + 3.0103) < 0.001);
});

test('Stereo meter preserves independent channels', () => {
  const m = measureStereo(
    Float32Array.from([0.5, -0.5]),
    Float32Array.from([1, -1])
  );

  assert.equal(m.left.peak, 0.5);
  assert.equal(m.right.peak, 1);
  assert.equal(m.peak, 1);
});

test('Stereo meter counts clipping on both channels', () => {
  const m = measureStereo(
    Float32Array.from([1.5, 0]),
    Float32Array.from([0, -1.5])
  );

  assert.equal(m.clippedSamples, 2);
  assert.equal(m.clipping, true);
});

test('Meter rejects invalid PCM data', () => {
  assert.throws(() =>
    measureChannel(Float32Array.from([NaN]))
  );

  assert.throws(() =>
    measureChannel(Float32Array.from([Infinity]))
  );

  assert.throws(() =>
    measureStereo(
      new Float32Array(2),
      new Float32Array(3)
    )
  );
});

test('Meter display percentage is bounded', () => {
  assert.equal(meterPercentage(-60), 0);
  assert.equal(meterPercentage(-30), 50);
  assert.equal(meterPercentage(0), 100);
  assert.equal(meterPercentage(6), 100);
  assert.equal(meterPercentage(-120), 0);
  assert.throws(() => meterPercentage(NaN));
});

import {
  renderArrangement
} from '../daw/timeline-preview.mjs';

import {
  wav
} from '../project/native-engine.mjs';

import {
  prepareAcquiredAudio
} from '../daw/audio-acquisition.mjs';

async function audioFixture(amplitude = 0.5) {
  const samples = new Float32Array(64000)
    .fill(amplitude);

  const raw = wav({
    numberOfChannels: 2,
    length: samples.length,
    sampleRate: 32000,
    getChannelData: () => samples
  });

  const {asset, blob} = await prepareAcquiredAudio(
    raw, {
      type: 'imported',
      name: 'Mixer fixture',
      authorized: true,
      assetId: 'fixture'
    }
  );

  const session = applyEdit(
    createSession({
      id: 'meter-test',
      bpm: 120
    }),
    {
      type: 'addAsset',
      asset,
      trackId: 'audio',
      clipId: 'clip'
    }
  );

  return {
    session,
    blob,
    blobs: {fixture: blob}
  };
}

test('Empty arrangement reports silent meters', async () => {
  const result = await renderArrangement(
    createSession({bpm:120}), {}
  );

  assert.equal(result.blob, null);
  assert.equal(result.meters.peak, 0);
  assert.equal(result.meters.clipping, false);
});

test('Original WAV remains unchanged with meters', async () => {
  const f = await audioFixture();
  const r = await renderArrangement(f.session, f.blobs);

  assert.deepEqual(
    await r.blob.arrayBuffer(),
    await f.blob.arrayBuffer()
  );

  assert.ok(Math.abs(r.meters.peak - 0.5) < 0.001);
});

test('Master gain changes measured amplitude', async () => {
  const f = await audioFixture();

  const s = updateMasterGain(f.session, -6);
  const r = await renderArrangement(s, f.blobs);

  assert.ok(Math.abs(r.meters.peak - 0.2506) < 0.001);
});

test('Track pan changes independent stereo meters', async () => {
  const f = await audioFixture();

  const s = updateTrackMix(
    f.session, 'audio', {pan: -1}
  );

  const r = await renderArrangement(s, f.blobs);

  assert.ok(r.meters.left.peak > 0.49);
  assert.equal(r.meters.right.peak, 0);
});

test('Muted track produces silent master meters', async () => {
  const f = await audioFixture();

  const s = updateTrackMix(
    f.session, 'audio', {mute: true}
  );

  const r = await renderArrangement(s, f.blobs);

  assert.equal(r.meters.peak, 0);
  assert.equal(r.meters.rms, 0);
});

test('Master detects clipping before WAV encoding', async () => {
  const f = await audioFixture(0.8);

  let s = updateTrackMix(
    f.session, 'audio', {gainDb: 6}
  );

  s = updateMasterGain(s, 6);

  const r = await renderArrangement(s, f.blobs);

  assert.ok(r.meters.peak > 1);
  assert.equal(r.meters.clipping, true);
  assert.ok(r.clipped > 0);
  assert.equal(r.clipped, r.meters.clippedSamples);
});

// DAW-07C.3 - Individual Track Metering

test('Individual audio meter measures actual signal', async () => {
  const f = await audioFixture();
  const r = await renderArrangement(f.session, f.blobs);
  const m = r.trackMeters.audio;

  assert.equal(m.audible, true);
  assert.ok(Math.abs(m.peak - 0.5) < 0.001);
  assert.ok(Math.abs(m.rms - 0.5) < 0.001);
  assert.equal(m.clipping, false);
});

test('Individual meter respects track gain', async () => {
  const f = await audioFixture();

  const s = updateTrackMix(
    f.session, 'audio', {gainDb: -6}
  );

  const r = await renderArrangement(s, f.blobs);

  assert.ok(
    Math.abs(r.trackMeters.audio.peak - 0.2506) < 0.001
  );
});

test('Individual meter respects stereo pan', async () => {
  const f = await audioFixture();

  const s = updateTrackMix(
    f.session, 'audio', {pan: -1}
  );

  const r = await renderArrangement(s, f.blobs);
  const m = r.trackMeters.audio;

  assert.ok(m.left.peak > 0.49);
  assert.equal(m.right.peak, 0);
});

test('Individual meter is silent when muted', async () => {
  const f = await audioFixture();

  const s = updateTrackMix(
    f.session, 'audio', {mute: true}
  );

  const r = await renderArrangement(s, f.blobs);
  const m = r.trackMeters.audio;

  assert.equal(m.audible, false);
  assert.equal(m.peak, 0);
  assert.equal(m.rms, 0);
  assert.equal(m.clipping, false);
});

test('Individual meter is independent of master gain', async () => {
  const f = await audioFixture();

  const a = await renderArrangement(
    f.session, f.blobs
  );

  const s = updateMasterGain(f.session, -12);
  const b = await renderArrangement(s, f.blobs);

  assert.deepEqual(
    a.trackMeters.audio,
    b.trackMeters.audio
  );

  assert.ok(b.meters.peak < a.meters.peak);
});

test('Solo excludes other track meters', async () => {
  const f = await audioFixture();

  let s = applyEdit(f.session, {
    type: 'addTrack',
    id: 'silent'
  });

  s = updateTrackMix(
    s, 'silent', {solo: true}
  );

  const r = await renderArrangement(s, f.blobs);

  assert.equal(r.trackMeters.audio.audible, false);
  assert.equal(r.trackMeters.audio.peak, 0);
  assert.equal(r.trackMeters.silent.audible, true);
  assert.equal(r.trackMeters.silent.peak, 0);
});

test('Track clipping remains visible before master attenuation', async () => {
  const f = await audioFixture(0.8);

  let s = updateTrackMix(
    f.session, 'audio', {gainDb: 6}
  );

  s = updateMasterGain(s, -12);

  const r = await renderArrangement(s, f.blobs);

  assert.equal(r.trackMeters.audio.clipping, true);
  assert.ok(r.trackMeters.audio.peak > 1);
  assert.equal(r.meters.clipping, false);
});

test('Empty tracks report valid silent meters', async () => {
  const s = applyEdit(
    createSession({bpm: 120}),
    {
      type: 'addTrack',
      id: 'empty'
    }
  );

  const r = await renderArrangement(s, {});

  assert.equal(r.blob, null);
  assert.equal(r.trackMeters.empty.peak, 0);
  assert.equal(r.trackMeters.empty.rms, 0);
  assert.equal(r.trackMeters.empty.left.samples, 0);
  assert.equal(r.trackMeters.empty.clipping, false);
});

test('Track metering does not mutate session', async () => {
  const f = await audioFixture();
  const original = structuredClone(f.session);

  await renderArrangement(f.session, f.blobs);

  assert.deepEqual(f.session, original);
});

// DAW-07C.4 - MIDI & Drum Metering

function mixerMidiFixture() {
  let s = applyEdit(
    createSession({bpm:120}),
    {
      type:'addMidiClip',
      trackId:'midi',
      clipId:'m'
    }
  );

  return applyEdit(s,{
    type:'addNote',
    clipId:'m',
    id:'note1',
    pitch:60,
    startTick:0,
    durationTicks:240,
    velocity:96
  });
}

function mixerDrumFixture() {
  let s = applyEdit(
    createSession({bpm:120}),
    {
      type:'addDrumPattern',
      trackId:'drums',
      clipId:'d'
    }
  );

  return applyEdit(s,{
    type:'setDrumStep',
    clipId:'d',
    id:'hit1',
    pitch:36,
    step:0,
    velocity:96
  });
}

test('MIDI meter measures actual synthesized signal', async () => {
  const r = await renderArrangement(
    mixerMidiFixture(), {}
  );

  const m = r.trackMeters.midi;

  assert.equal(m.audible,true);
  assert.ok(m.peak > 0);
  assert.ok(m.rms > 0);
  assert.ok(Number.isFinite(m.peakDb));
});

test('MIDI meter respects gain', async () => {
  const s = mixerMidiFixture();
  const a = await renderArrangement(s,{});

  const b = await renderArrangement(
    updateTrackMix(s,'midi',{gainDb:-6}),{}
  );

  const ratio =
    b.trackMeters.midi.peak /
    a.trackMeters.midi.peak;

  assert.ok(Math.abs(ratio - 10**(-6/20)) < 0.001);
});

test('MIDI meter respects stereo pan', async () => {
  const s = updateTrackMix(
    mixerMidiFixture(),'midi',{pan:1}
  );

  const r = await renderArrangement(s,{});

  assert.equal(r.trackMeters.midi.left.peak,0);
  assert.ok(r.trackMeters.midi.right.peak > 0);
});

test('Muted MIDI channel reports silence', async () => {
  const s = updateTrackMix(
    mixerMidiFixture(),'midi',{mute:true}
  );

  const r = await renderArrangement(s,{});

  assert.equal(r.trackMeters.midi.audible,false);
  assert.equal(r.trackMeters.midi.peak,0);
  assert.equal(r.meters.peak,0);
});

test('Drum meter measures actual percussion signal', async () => {
  const r = await renderArrangement(
    mixerDrumFixture(),{}
  );

  const m = r.trackMeters.drums;

  assert.equal(m.audible,true);
  assert.ok(m.peak > 0);
  assert.ok(m.rms > 0);
  assert.ok(Number.isFinite(m.peakDb));
});

test('Drum meter respects gain', async () => {
  const s = mixerDrumFixture();
  const a = await renderArrangement(s,{});

  const b = await renderArrangement(
    updateTrackMix(s,'drums',{gainDb:-6}),{}
  );

  const ratio =
    b.trackMeters.drums.peak /
    a.trackMeters.drums.peak;

  assert.ok(Math.abs(ratio - 10**(-6/20)) < 0.001);
});

test('Drum meter respects stereo pan', async () => {
  const s = updateTrackMix(
    mixerDrumFixture(),'drums',{pan:-1}
  );

  const r = await renderArrangement(s,{});

  assert.ok(r.trackMeters.drums.left.peak > 0);
  assert.equal(r.trackMeters.drums.right.peak,0);
});

test('Muted drum channel reports silence', async () => {
  const s = updateTrackMix(
    mixerDrumFixture(),'drums',{mute:true}
  );

  const r = await renderArrangement(s,{});

  assert.equal(r.trackMeters.drums.audible,false);
  assert.equal(r.trackMeters.drums.peak,0);
  assert.equal(r.meters.peak,0);
});

test('Mixed MIDI and drums respect solo isolation', async () => {
  let s = mixerMidiFixture();

  s = applyEdit(s,{
    type:'addDrumPattern',
    trackId:'drums',
    clipId:'d'
  });

  s = applyEdit(s,{
    type:'setDrumStep',
    clipId:'d',
    pitch:36,
    step:0,
    velocity:96
  });

  const a = await renderArrangement(s,{});

  assert.ok(a.trackMeters.midi.peak > 0);
  assert.ok(a.trackMeters.drums.peak > 0);

  s = updateTrackMix(s,'drums',{solo:true});

  const b = await renderArrangement(s,{});

  assert.equal(b.trackMeters.midi.peak,0);
  assert.equal(b.trackMeters.midi.audible,false);
  assert.ok(b.trackMeters.drums.peak > 0);
});

test('MIDI and drum meters are deterministic', async () => {
  for(const s of [
    mixerMidiFixture(),
    mixerDrumFixture()
  ]) {
    const a = await renderArrangement(s,{});
    const b = await renderArrangement(s,{});

    assert.deepEqual(a.trackMeters,b.trackMeters);
    assert.deepEqual(a.meters,b.meters);
  }
});

function masterMixedFixture() {
  let s = mixerMidiFixture();

  s = applyEdit(s,{
    type:'addDrumPattern',
    trackId:'drums',
    clipId:'d'
  });

  return applyEdit(s,{
    type:'setDrumStep',
    clipId:'d',
    pitch:36,
    step:0,
    velocity:96
  });
}

test('Master bus preserves unity gain', async () => {
  const s = mixerMidiFixture();
  const r = await renderArrangement(s,{});

  assert.ok(r.meters.peak > 0);

  assert.equal(
    r.meters.peak,
    r.trackMeters.midi.peak
  );

  assert.equal(
    r.meters.rms,
    r.trackMeters.midi.rms
  );
});

test('Master gain is applied exactly once', async () => {
  const s = masterMixedFixture();

  const a = await renderArrangement(s,{});

  const b = await renderArrangement(
    updateMasterGain(s,-12),{}
  );

  const expected = 10 ** (-12/20);

  assert.ok(
    Math.abs(
      b.meters.peak/a.meters.peak - expected
    ) < 0.000001
  );

  assert.ok(
    Math.abs(
      b.meters.rms/a.meters.rms - expected
    ) < 0.000001
  );
});

test('Master gain preserves all channel meters', async () => {
  const s = masterMixedFixture();

  const a = await renderArrangement(s,{});

  const b = await renderArrangement(
    updateMasterGain(s,6),{}
  );

  assert.deepEqual(
    a.trackMeters,
    b.trackMeters
  );
});

test('Master bus preserves stereo separation', async () => {
  let s = masterMixedFixture();

  s = updateTrackMix(
    s,'midi',{pan:-1}
  );

  s = updateTrackMix(
    s,'drums',{pan:1}
  );

  const r = await renderArrangement(s,{});

  assert.equal(
    r.trackMeters.midi.right.peak,0
  );

  assert.equal(
    r.trackMeters.drums.left.peak,0
  );

  assert.equal(
    r.meters.left.peak,
    r.trackMeters.midi.left.peak
  );

  assert.equal(
    r.meters.right.peak,
    r.trackMeters.drums.right.peak
  );
});

test('Master bus respects multiple solo channels', async () => {
  let s = masterMixedFixture();

  const a = await renderArrangement(s,{});

  s = updateTrackMix(
    s,'midi',{solo:true}
  );

  s = updateTrackMix(
    s,'drums',{solo:true}
  );

  const b = await renderArrangement(s,{});

  assert.deepEqual(a.meters,b.meters);

  assert.deepEqual(
    await a.blob.arrayBuffer(),
    await b.blob.arrayBuffer()
  );
});

test('Master bus is silent with all channels muted', async () => {
  let s = masterMixedFixture();

  s = updateTrackMix(
    s,'midi',{mute:true}
  );

  s = updateTrackMix(
    s,'drums',{mute:true}
  );

  s = updateMasterGain(s,6);

  const r = await renderArrangement(s,{});

  assert.equal(r.meters.peak,0);
  assert.equal(r.meters.rms,0);
  assert.equal(r.clipped,0);
  assert.equal(r.meters.clipping,false);
});

test('Master bus rendering is deterministic', async () => {
  const s = masterMixedFixture();

  const a = await renderArrangement(s,{});
  const b = await renderArrangement(s,{});

  assert.deepEqual(a.meters,b.meters);

  assert.deepEqual(
    a.trackMeters,b.trackMeters
  );

  assert.deepEqual(
    await a.blob.arrayBuffer(),
    await b.blob.arrayBuffer()
  );
});

test('Master bus reset restores original mix', async () => {
  const s = masterMixedFixture();

  const a = await renderArrangement(s,{});

  let changed = updateMasterGain(s,-18);

  changed = updateTrackMix(
    changed,'midi',{
      gainDb:-12,
      pan:-1,
      mute:true
    }
  );

  changed = updateTrackMix(
    changed,'drums',{
      gainDb:3,
      pan:1,
      solo:true
    }
  );

  const restored = resetMixer(changed);

  const b = await renderArrangement(
    restored,{}
  );

  assert.deepEqual(a.meters,b.meters);

  assert.deepEqual(
    a.trackMeters,b.trackMeters
  );

  assert.deepEqual(
    await a.blob.arrayBuffer(),
    await b.blob.arrayBuffer()
  );
});

async function twoAudioTracks(a,b){
 const first=await audioFixture(a);
 const samples=new Float32Array(64000).fill(b);
 const raw=wav({numberOfChannels:2,length:samples.length,sampleRate:32000,getChannelData:()=>samples});
 const {asset,blob}=await prepareAcquiredAudio(raw,{type:'imported',name:'Second fixture',authorized:true,assetId:'second'});
 return {session:applyEdit(first.session,{type:'addAsset',asset,trackId:'audio2',clipId:'clip2'}),blobs:{...first.blobs,second:blob}};
}
test('Integrated mixer sums coherent channels before master',async()=>{
 const {session,blobs}=await twoAudioTracks(.25,.25);
 const r=await renderArrangement(session,blobs);
 assert.ok(Math.abs(r.meters.peak-.5)<.0001);
 assert.equal(r.clipped,0);
});
test('Integrated mixer cancels opposite phase',async()=>{
 const {session,blobs}=await twoAudioTracks(.5,-.5);
 const r=await renderArrangement(session,blobs);
 assert.ok(r.meters.peak<=1/32768);
 assert.equal(r.clipped,0);
});
test('Integrated mixer reports summed clipping and master attenuation',async()=>{
 const {session,blobs}=await twoAudioTracks(.75,.75);
 const r=await renderArrangement(session,blobs);
 assert.ok(r.meters.peak>1);
 assert.ok(r.clipped>0);
 assert.equal(r.trackMeters.audio.clippedSamples,0);
 assert.equal(r.trackMeters.audio2.clippedSamples,0);
 const attenuated=await renderArrangement(updateMasterGain(session,-6),blobs);
 assert.equal(attenuated.clipped,0);
 assert.ok(Math.abs(attenuated.meters.peak-r.meters.peak*10**(-6/20))<.000001);
});
test('Integrated mixer encodes saturated PCM without wraparound',async()=>{
 const {session,blobs}=await twoAudioTracks(.75,.75);
 const r=await renderArrangement(session,blobs);
 const v=new DataView(await r.blob.arrayBuffer());
 assert.equal(v.getInt16(44,true),32767);
 assert.equal(v.getInt16(46,true),32767);
});
