/** Lightweight Web Audio SFX */

let ctx = null;

function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function beep({ freq = 440, dur = 0.08, type = 'square', gain = 0.04, slide = 0 }) {
  const c = ac();
  const t0 = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g);
  g.connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export function resumeAudio() {
  ac();
}

export function sfxShoot() {
  beep({ freq: 680, dur: 0.06, type: 'square', gain: 0.035, slide: -280 });
}

export function sfxHit() {
  beep({ freq: 180, dur: 0.12, type: 'sawtooth', gain: 0.05, slide: -100 });
}

export function sfxKill() {
  beep({ freq: 320, dur: 0.1, type: 'triangle', gain: 0.045, slide: 220 });
}

export function sfxPowerup() {
  beep({ freq: 520, dur: 0.08, type: 'sine', gain: 0.05, slide: 200 });
  setTimeout(() => beep({ freq: 780, dur: 0.1, type: 'sine', gain: 0.04 }), 70);
}

export function sfxJump() {
  beep({ freq: 240, dur: 0.1, type: 'triangle', gain: 0.04, slide: 180 });
}

export function sfxBoost() {
  beep({ freq: 140, dur: 0.18, type: 'sawtooth', gain: 0.03, slide: 260 });
}

export function sfxDamage() {
  beep({ freq: 90, dur: 0.2, type: 'sawtooth', gain: 0.06, slide: -50 });
}

export function sfxFall() {
  beep({ freq: 300, dur: 0.35, type: 'triangle', gain: 0.05, slide: -250 });
}
