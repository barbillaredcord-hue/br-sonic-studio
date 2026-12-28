
import {getMixerState} from './mixer.mjs';
import {meterPercentage} from './metering.mjs';

export function createMixerUI({onEdit}) {
  const $ = id => document.getElementById(id);

  let history = null;
  let busy = false;
  let meters = null;
  let filter = 'all';

  const typeLabels = {
    audio: 'Audio',
    midi: 'MIDI',
    drum: 'Drums'
  };

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    node.className = cls;

    if (text !== undefined) {
      node.textContent = text;
    }

    return node;
  }

  function dispatch(command) {
    if (!history || busy) return;
    onEdit(command);
  }

  function dbLabel(value) {
    return `${value > 0 ? '+' : ''}${value.toFixed(1)} dB`;
  }

  function panLabel(value) {
    if (value === 0) return 'C';
    return `${value < 0 ? 'L' : 'R'} ${Math.round(Math.abs(value) * 100)}`;
  }

  function slider({
    label, value, min, max, step,
    format, onChange, vertical = false
  }) {
    const wrap = el('label', `mixer-control${vertical ? ' mixer-gain-control' : ' mixer-pan-control'}`);
    const title = el('span', 'mixer-label', label);
    const output = el('output', 'mixer-value', format(value));

    const input = el(
      'input',
      vertical ? 'mixer-fader' : 'mixer-pan'
    );

    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.disabled = busy;

    input.setAttribute('aria-label', label);
    input.setAttribute('aria-valuetext', format(value));

    input.oninput = () => {
      const next = Number(input.value);
      output.textContent = format(next);
      input.setAttribute('aria-valuetext', format(next));
    };

    input.onchange = () => {
      if (!busy) onChange(Number(input.value));
    };

    wrap.append(title, input, output);
    return wrap;
  }

  function toggle(label, active, cls, onClick, description) {
    const button = el(
      'button',
      `mixer-toggle ${cls}${active ? ' active' : ''}`,
      label
    );

    button.type = 'button';
    button.disabled = busy;
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label', description);
    button.onclick = onClick;

    return button;
  }

  function meterBar(channel, label) {
    const wrap = el('div', 'mixer-meter-channel');
    const rail = el('div', 'mixer-meter-rail');
    const fill = el('div', 'mixer-meter-fill');

    const db = channel?.peakDb ?? -120;
    const percent = meterPercentage(db);

    fill.style.height = `${percent}%`;

    if (channel?.clipping) {
      fill.classList.add('clipping');
    }

    rail.append(fill);
    rail.setAttribute('role', 'meter');
    rail.setAttribute('aria-label', label);
    rail.setAttribute('aria-valuemin', '-60');
    rail.setAttribute('aria-valuemax', '0');
    rail.setAttribute(
      'aria-valuenow',
      String(Math.max(-60, Math.min(0, db)))
    );
    rail.setAttribute(
      'aria-valuetext',
      channel ? dbLabel(db) : 'Sin medición'
    );

    wrap.append(
      rail,
      el('span', 'mixer-meter-label', label)
    );

    return wrap;
  }

  function stereoMeter(data) {
    const wrap = el('div', 'mixer-meter-block');
    const bars = el('div', 'mixer-stereo-meter');

    const scale = el('div', 'mixer-db-scale');
    scale.setAttribute('aria-hidden', 'true');
    for (const db of [0,-12,-24,-36,-48,-60]) scale.append(el('span', '', String(db)));
    bars.append(scale, meterBar(data?.left, 'L'), meterBar(data?.right, 'R'));

    const peak = el(
      'span',
      'mixer-peak',
      data ? dbLabel(data.peakDb) : 'Sin medir'
    );

    const clip = el(
      'span',
      `mixer-clip-indicator${data?.clipping ? ' active' : ''}`,
      data?.clipping ? 'CLIP' : '—'
    );

    const rms = el('span', 'mixer-rms', data ? 'RMS ' + dbLabel(data.rmsDb) : 'RMS —');
    const headroom = el('span', 'mixer-headroom', data?.headroomDb != null ? 'Margen ' + dbLabel(data.headroomDb) : 'Margen —');
    wrap.append(bars, peak, rms, headroom, clip);
    return wrap;
  }

  function trackStrip(track) {
    const strip = el(
      'article',
      `mixer-strip mixer-${track.type}`
    );

    if (!track.audible) {
      strip.classList.add('inaudible');
    }

    const name = el('h3', 'mixer-track-name', track.name);
    name.title = track.name;

    const kind = el(
      'span',
      'mixer-track-type',
      typeLabels[track.type] ?? track.type
    );

    const update = patch => dispatch({
      type: 'setTrackMix',
      trackId: track.id,
      patch
    });

    const pan = slider({
      label: `Pan · ${track.name}`,
      value: track.pan,
      min: -1,
      max: 1,
      step: 0.05,
      format: panLabel,
      onChange: value => update({pan: value})
    });

    const toggles = el('div', 'mixer-toggles');

    toggles.append(
      toggle(
        'M', track.mute, 'mute',
        () => update({mute: !track.mute}),
        `Silenciar ${track.name}`
      ),
      toggle(
        'S', track.solo, 'solo',
        () => update({solo: !track.solo}),
        `Solo ${track.name}`
      )
    );

    const gain = slider({
      label: `Vol · ${track.name}`,
      value: track.gainDb,
      min: -60,
      max: 6,
      step: 0.5,
      format: dbLabel,
      vertical: true,
      onChange: value => update({gainDb: value})
    });

    const body = el('div', 'mixer-strip-body');

    body.append(
      gain,
      stereoMeter(meters?.trackMeters?.[track.id])
    );

    const state = el('span', 'mixer-channel-state', track.mute ? 'Mute' : !track.audible ? 'Fuera de solo' : track.solo ? 'Solo' : 'Audible');
    strip.dataset.channelType = track.type;
    strip.append(name, kind, state, pan, toggles, body);

    return strip;
  }

  function masterStrip(master) {
    const strip = el(
      'article',
      'mixer-strip mixer-master'
    );

    const gain = slider({
      label: 'Volumen master',
      value: master.gainDb,
      min: -60,
      max: 6,
      step: 0.5,
      format: dbLabel,
      vertical: true,
      onChange: gainDb => dispatch({
        type: 'setMasterGain',
        gainDb
      })
    });

    const body = el('div', 'mixer-strip-body');

    body.append(
      gain,
      stereoMeter(meters?.meters)
    );

    strip.append(
      el('h3', 'mixer-track-name', 'MASTER'),
      el('span', 'mixer-track-type', 'Stereo Out'),
      el('span', 'mixer-channel-state', 'Salida'),
      body
    );

    return strip;
  }

  function render() {
    $('mixerPanel').hidden = !history;

    if (!history) {
      $('mixerChannels').replaceChildren();
      $('mixerMaster').replaceChildren();
      return;
    }

    const state = getMixerState(history.current);

    $('mixerSummary').textContent =
      `${state.channels.length} pistas · Master estéreo`;

    const visible = state.channels.filter(channel => filter === 'all' || channel.type === filter);
    $('mixerFilterCount').textContent = visible.length + ' / ' + state.channels.length;
    const channels = $('mixerChannels'), scrollLeft = channels.scrollLeft;
    channels.replaceChildren(...visible.map(trackStrip));
    if (!visible.length) channels.append(el('p', 'mixer-empty', state.channels.length ? 'No hay canales de este tipo.' : 'Añade pistas desde Pistas, MIDI o Drums.'));
    channels.scrollLeft = scrollLeft;
    $('mixerFilter').disabled = busy;

    $('mixerMaster').replaceChildren(
      masterStrip(state.master)
    );

    $('mixerReset').disabled = busy;

    $('mixerStatus').textContent = busy
      ? 'Actualizando mezcla…'
      : meters?.meters?.clipping
        ? `Saturación master: ${meters.meters.clippedSamples} muestras.`
        : 'Medición de la mezcla renderizada (no en tiempo real).';
  }

  $('mixerFilter').onchange = () => {
    filter = $('mixerFilter').value;
    render();
    $('mixerChannels').scrollLeft = 0;
  };

  $('mixerReset').onclick = () => {
    if (!history || busy) return;

    if (window.confirm('¿Restaurar todos los controles de mezcla?')) {
      dispatch({type: 'resetMixer'});
    }
  };

  return {
    render,

    setHistory(value) {
      history = value;
      meters = null;
      render();
    },

    setBusy(value) {
      busy = value;
      render();
    },

    setMeters(result) {
      meters = result;
      render();
    }
  };
}
