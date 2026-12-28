import { validateSession } from '../project/session.mjs';

export const MIXER_VERSION = 1;

const TRACK_PARAMS = [
  'gainDb',
  'pan',
  'mute',
  'solo'
];

function copySession(session) {
  validateSession(session);
  return structuredClone(session);
}

export function updateTrackMix(session, trackId, patch) {
  const next = copySession(session);

  const track = next.tracks.find(
    item => item.id === trackId
  );

  if (!track) {
    throw new Error('Pista no encontrada');
  }

  if (!patch || typeof patch !== 'object' ||
      Array.isArray(patch)) {
    throw new Error('Parametros invalidos');
  }

  for (const [key, value] of Object.entries(patch)) {
    if (!TRACK_PARAMS.includes(key)) {
      throw new Error(`Parametro no permitido: ${key}`);
    }

    if (key === 'mute' || key === 'solo') {
      if (typeof value !== 'boolean') {
        throw new Error(`${key} requiere un booleano`);
      }
    } else if (!Number.isFinite(value)) {
      throw new Error(`${key} requiere un numero finito`);
    }

    if (key === 'pan' && (value < -1 || value > 1)) {
      throw new Error('Paneo fuera de rango');
    }

    track[key] = value;
  }

  validateSession(next);
  return next;
}

export function updateMasterGain(session, gainDb) {
  if (!Number.isFinite(gainDb)) {
    throw new Error('Ganancia master invalida');
  }

  const next = copySession(session);

  next.masterBus.gainDb = gainDb;

  validateSession(next);
  return next;
}

export function resetMixer(session) {
  const next = copySession(session);

  for (const track of next.tracks) {
    track.gainDb = 0;
    track.pan = 0;
    track.mute = false;
    track.solo = false;
  }

  next.masterBus.gainDb = 0;

  validateSession(next);
  return next;
}

export function getMixerState(session) {
  validateSession(session);

  const hasSolo = session.tracks.some(
    track => track.solo
  );

  return {
    version: MIXER_VERSION,

    master: {
      gainDb: session.masterBus.gainDb
    },

    channels: session.tracks.map(track => ({
      id: track.id,
      name: track.name,
      type: track.type,
      gainDb: track.gainDb,
      pan: track.pan,
      mute: track.mute,
      solo: track.solo,

      audible:
        !track.mute &&
        (!hasSolo || track.solo)
    }))
  };
}

export function dbToLinear(db) {
  if (!Number.isFinite(db)) {
    throw new Error('Decibeles invalidos');
  }

  return 10 ** (db / 20);
}

export function linearToDb(value) {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error('Amplitud invalida');
  }

  return value === 0
    ? -Infinity
    : 20 * Math.log10(value);
}