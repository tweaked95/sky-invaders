/** Keyboard / mouse input state */

const keys = new Set();
let fireHeld = false;
let jumpPressed = false;
let pausePressed = false;

const FIRE_KEYS = new Set(['j', 'J', 'Control']);
const JUMP_KEYS = new Set(['w', 'W', ' ', 'ArrowUp']);
const PAUSE_KEYS = new Set(['p', 'P', 'Escape']);
const LEFT_KEYS = new Set(['a', 'A', 'ArrowLeft']);
const RIGHT_KEYS = new Set(['d', 'D', 'ArrowRight']);

function onKeyDown(e) {
  const playing = document.body.dataset.gameState === 'playing';
  keys.add(e.code === 'Space' ? ' ' : e.key);
  if (FIRE_KEYS.has(e.key) || e.key === 'Control') fireHeld = true;
  if (JUMP_KEYS.has(e.key) || e.code === 'Space') jumpPressed = true;
  if (PAUSE_KEYS.has(e.key)) pausePressed = true;
  // Only trap keys during play — otherwise Space/arrows can't activate START
  if (
    playing &&
    (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key) ||
      e.code === 'Space')
  ) {
    e.preventDefault();
  }
}

function onKeyUp(e) {
  keys.delete(e.code === 'Space' ? ' ' : e.key);
  if (FIRE_KEYS.has(e.key) || e.key === 'Control') {
    if (![...keys].some((k) => FIRE_KEYS.has(k) || k === 'Control')) fireHeld = false;
  }
}

function onMouseDown(e) {
  if (e.button === 0 && document.body.dataset.gameState === 'playing') fireHeld = true;
}

function onMouseUp(e) {
  if (e.button === 0) fireHeld = false;
}

export function initInput() {
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('blur', () => {
    keys.clear();
    fireHeld = false;
  });
}

export function strafeAxis() {
  let x = 0;
  for (const k of keys) {
    if (LEFT_KEYS.has(k)) x += 1;
    if (RIGHT_KEYS.has(k)) x -= 1;
  }
  return Math.max(-1, Math.min(1, x));
}

export function isFiring() {
  return fireHeld;
}

export function consumeJump() {
  if (!jumpPressed) return false;
  jumpPressed = false;
  return true;
}

/** True while a jump key is held (for landing → re-jump). */
export function isJumpHeld() {
  for (const k of keys) {
    if (JUMP_KEYS.has(k) || k === ' ') return true;
  }
  return false;
}

export function consumePause() {
  if (!pausePressed) return false;
  pausePressed = false;
  return true;
}
