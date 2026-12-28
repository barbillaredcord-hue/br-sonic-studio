import { linearToDb } from './mixer.mjs';

export const METERING_VERSION = 1;
export const METER_FLOOR_DB = -120;

function toMeterDb(value) {
  return Math.max(
    METER_FLOOR_DB,
    linearToDb(value)
  );
}

export function measureChannel(samples) {
  if (!(samples instanceof Float32Array) &&
      !(samples instanceof Float64Array)) {
    throw new Error('Muestras invalidas');
  }

  let peak = 0;
  let sumSquares = 0;
  let clippedSamples = 0;

  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i];

    if (!Number.isFinite(sample)) {
      throw new Error('Muestra no finita');
    }

    const amplitude = Math.abs(sample);

    peak = Math.max(peak, amplitude);
    sumSquares += sample * sample;

    if (amplitude > 1) {
      clippedSamples++;
    }
  }

  const rms = samples.length
    ? Math.sqrt(sumSquares / samples.length)
    : 0;

  const peakDb = toMeterDb(peak);

  return {
    samples: samples.length,
    peak,
    rms,
    peakDb,
    rmsDb: toMeterDb(rms),
    clippedSamples,
    clipping: clippedSamples > 0,
    headroomDb: peak === 0
      ? null
      : -peakDb
  };
}

export function measureStereo(left, right) {
  if (left.length !== right.length) {
    throw new Error('Canales incompatibles');
  }

  const l = measureChannel(left);
  const r = measureChannel(right);

  const peak = Math.max(l.peak, r.peak);
  const rms = Math.sqrt(
    (l.rms ** 2 + r.rms ** 2) / 2
  );

  return {
    version: METERING_VERSION,
    left: l,
    right: r,
    peak,
    rms,
    peakDb: toMeterDb(peak),
    rmsDb: toMeterDb(rms),
    clippedSamples:
      l.clippedSamples + r.clippedSamples,
    clipping: l.clipping || r.clipping,
    headroomDb: peak === 0
      ? null
      : -toMeterDb(peak)
  };
}

export function meterPercentage(
  db,
  minDb = -60,
  maxDb = 0
) {
  if (!Number.isFinite(db) ||
      !Number.isFinite(minDb) ||
      !Number.isFinite(maxDb) ||
      maxDb <= minDb) {
    throw new Error('Rango de medidor invalido');
  }

  return Math.max(
    0,
    Math.min(
      100,
      ((db - minDb) / (maxDb - minDb)) * 100
    )
  );
}