/** DOM HUD / overlay */

const els = {};
let startHandler = null;

export function initUI() {
  els.score = document.getElementById('score');
  els.wave = document.getElementById('wave');
  els.speed = document.getElementById('speed');
  els.hpFill = document.getElementById('hp-fill');
  els.buffs = document.getElementById('buffs');
  els.overlay = document.getElementById('overlay');
  els.title = document.getElementById('overlay-title');
  els.msg = document.getElementById('overlay-msg');
  els.btn = document.getElementById('start-btn');
  els.finalScore = document.getElementById('final-score');
  els.finalScoreValue = document.getElementById('final-score-value');
  els.finalScoreWave = document.getElementById('final-score-wave');
  els.controls = document.getElementById('controls-list');
}

export function updateHUD({ score, wave, hp, maxHp, buffs, speed, speedMult }) {
  els.score.textContent = String(score);
  els.wave.textContent = String(wave);
  if (els.speed && speed != null) {
    els.speed.textContent = String(speed);
    els.speed.classList.toggle('hot', (speedMult || 1) >= 1.25);
  }
  const pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
  els.hpFill.style.width = `${pct}%`;
  els.hpFill.classList.toggle('low', pct <= 30);

  els.buffs.innerHTML = '';
  for (const b of buffs) {
    const span = document.createElement('span');
    span.className = 'buff';
    span.textContent = b.label;
    els.buffs.appendChild(span);
  }
}

export function showOverlay({
  title,
  message,
  buttonText,
  onStart,
  score = null,
  wave = null,
  showControls = false,
}) {
  els.overlay.classList.remove('hidden');
  els.title.textContent = title;
  els.msg.textContent = message;
  els.btn.textContent = buttonText;

  if (els.controls) {
    els.controls.classList.toggle('hidden', !showControls);
  }

  if (els.finalScore) {
    if (score != null) {
      els.finalScore.classList.remove('hidden');
      els.finalScoreValue.textContent = String(score);
      els.finalScoreWave.textContent = wave != null ? `WAVE ${wave}` : '';
    } else {
      els.finalScore.classList.add('hidden');
      els.finalScoreValue.textContent = '';
      els.finalScoreWave.textContent = '';
    }
  }

  let armed = true;
  startHandler = () => {
    if (!armed) return;
    armed = false;
    els.btn.onclick = null;
    startHandler = null;
    try {
      onStart();
    } catch (err) {
      console.error('Start failed:', err);
      els.overlay.classList.remove('hidden');
    }
  };
  els.btn.onclick = startHandler;
  queueMicrotask(() => els.btn.focus());
}

export function hideOverlay() {
  els.overlay.classList.add('hidden');
}

export function flashHit() {
  document.body.classList.remove('hit-flash');
  void document.body.offsetWidth;
  document.body.classList.add('hit-flash');
  setTimeout(() => document.body.classList.remove('hit-flash'), 200);
}
