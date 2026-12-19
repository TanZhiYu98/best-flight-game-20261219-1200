// audio.js — synthesised sound only: an engine that follows throttle and speed, and short one-shot
// tones for the cues sortie.js emits. Nothing is loaded; the context is created on the first gesture
// and every call is harmless if audio is unavailable.

export function unlockSound() {
  if (rig.ctx || rig.failed) {
    if (rig.ctx && rig.ctx.state === 'suspended') rig.ctx.resume().catch(() => {});
    return;
  }
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) throw new Error('no audio');
    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = 0.5;
    // a gentle compressor keeps stacked cues (ring chime over an engine surge) from clipping
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 8;
    master.connect(limiter);
    limiter.connect(ctx.destination);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const engine = ctx.createGain();
    engine.gain.value = 0;
    filter.connect(engine);
    engine.connect(master);
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscB.type = 'square';
    oscA.connect(filter);
    oscB.connect(filter);
    oscA.start();
    oscB.start();
    Object.assign(rig, { ctx, master, engine, filter, oscA, oscB });
  } catch (err) {
    rig.failed = true;
  }
}

export function soundStep(S, cues, muted) {
  const ctx = rig.ctx;
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const live = !muted && (S.phase === 'air' || S.phase === 'roll');
    const power = live ? 0.04 + 0.09 * S.throttle + (S.stalled ? 0.02 : 0) : 0;
    rig.engine.gain.setTargetAtTime(power, now, 0.08);
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    // the pitch warbles while the wing is stalled, so the warning is heard as well as seen
    const warble = S.stalled && S.phase === 'air' ? Math.sin(S.tick * 0.9) * 9 : 0;
    const base = 46 + 70 * S.throttle + S.v * 0.35 + warble;
    rig.oscA.frequency.setTargetAtTime(base, now, 0.1);
    rig.oscB.frequency.setTargetAtTime(base * 0.5 + 1.7, now, 0.1);
    rig.filter.frequency.setTargetAtTime(380 + 900 * S.throttle, now, 0.1);
    if (muted) return;
    for (const cue of cues) playCue(cue);
  } catch (err) {
    rig.failed = true;
  }
}

export function silence() {
  if (!rig.ctx) return;
  try {
    rig.engine.gain.setTargetAtTime(0, rig.ctx.currentTime, 0.04);
  } catch (err) {
    rig.failed = true;
  }
}

// ---- tones -------------------------------------------------------------------------------------------

const rig = { ctx: null, failed: false };

function tone(freq, dur, type, gain, slideTo, delay) {
  const ctx = rig.ctx;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(rig.master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function burst(dur, gain, cutoff, delay) {
  const ctx = rig.ctx;
  const t0 = ctx.currentTime + (delay || 0);
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < len; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = (seed / 4294967296 - 0.5) * (1 - i / len);
  }
  const src = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  f.type = 'lowpass';
  f.frequency.value = cutoff;
  g.gain.value = gain;
  src.buffer = buffer;
  src.connect(f);
  f.connect(g);
  g.connect(rig.master);
  src.start(t0);
}

function playCue(cue) {
  switch (cue) {
    case 'chime': tone(880, 0.18, 'sine', 0.2, 1175); break;
    case 'chime2': tone(880, 0.16, 'sine', 0.22, 1175); tone(1320, 0.28, 'sine', 0.2, 1760, 0.1); break;
    case 'clip': burst(0.18, 0.5, 2400); tone(210, 0.2, 'sawtooth', 0.16, 120); break;
    case 'miss': tone(300, 0.22, 'triangle', 0.14, 190); break;
    case 'drop': tone(620, 0.3, 'sine', 0.2, 360); tone(930, 0.22, 'sine', 0.14, 620, 0.12); break;
    case 'rescue': tone(520, 0.18, 'sine', 0.2); tone(780, 0.18, 'sine', 0.2, undefined, 0.12); tone(1040, 0.3, 'sine', 0.2, undefined, 0.24); break;
    case 'stall': tone(160, 0.45, 'sawtooth', 0.2, 120); tone(165, 0.45, 'square', 0.1, 115); break;
    case 'lowfuel': tone(740, 0.12, 'square', 0.12); tone(740, 0.12, 'square', 0.12, undefined, 0.22); break;
    case 'touch': burst(0.22, 0.6, 700); tone(88, 0.25, 'sine', 0.3, 60); break;
    case 'win': tone(523, 0.2, 'triangle', 0.22); tone(659, 0.2, 'triangle', 0.22, undefined, 0.16); tone(784, 0.4, 'triangle', 0.24, undefined, 0.32); break;
    case 'crash': burst(0.9, 0.9, 900); tone(70, 0.7, 'sawtooth', 0.3, 38); break;
    default: break;
  }
}
