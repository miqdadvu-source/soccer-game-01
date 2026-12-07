// All synthesized sound, WebAudio only — no audio files. Everything is guarded:
// a browser without audio (or a muted tab) simply plays silent.
let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = !!value;
}

export function isMuted() {
  return muted;
}

function ac() {
  if (muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freqFrom, freqTo, seconds, type, gainValue, when = 0) {
  const c = ac();
  if (!c) return;
  try {
    const t0 = c.currentTime + when;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t0 + seconds);
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  } catch {
    // Sound is garnish; a failure never breaks the game.
  }
}

/** The thump of boot on ball. */
export function kickSound() {
  tone(150, 52, 0.13, 'sine', 0.5);
}

/** A short referee blast, or the full-time triple. */
export function whistle(kind) {
  if (kind === 'fulltime') {
    tone(2150, 2050, 0.28, 'square', 0.12, 0);
    tone(2150, 2050, 0.28, 'square', 0.12, 0.34);
    tone(2150, 1950, 0.7, 'square', 0.14, 0.68);
  } else {
    tone(2200, 2080, 0.22, 'square', 0.1);
  }
}

/** The crowd: filtered noise swelling up, then fading. */
export function cheer() {
  const c = ac();
  if (!c) return;
  try {
    const seconds = 2.2;
    const buffer = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = c.createGain();
    const t0 = c.currentTime;
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.exponentialRampToValueAtTime(0.4, t0 + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    src.connect(filter).connect(gain).connect(c.destination);
    src.start(t0);
    src.stop(t0 + seconds);
  } catch {
    // Silent is fine.
  }
}
