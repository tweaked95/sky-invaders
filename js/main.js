import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { initInput, consumePause } from './input.js';
import { initTrack, updateTrack, resetTrack, ensureSafeRunway } from './track.js';
import {
  createPlayer,
  resetPlayer,
  updatePlayer,
  damagePlayer,
  respawnPlayer,
  getPlayerBuffs,
  getSpeedMult,
  BASE_SPEED,
} from './player.js';
import {
  createBulletSystem,
  spawnPlayerBullet,
  updateBullets,
  clearBullets,
  getActiveBullets,
} from './bullets.js';
import {
  createEnemySystem,
  resetEnemies,
  updateEnemies,
  killAlien,
  getAliveAliens,
  livingCount,
} from './enemies.js';
import {
  createPowerupSystem,
  resetPowerups,
  maybeDrop,
  updatePowerups,
} from './powerups.js';
import { spheresOverlap } from './collision.js';
import {
  initUI,
  updateHUD,
  showOverlay,
  hideOverlay,
  flashHit,
} from './ui.js';
import { resumeAudio, sfxHit, sfxDamage } from './audio.js';

const KILL_SCORE = 100;
const WAVE_BONUS = 500;

let renderer, scene, camera, clock, composer;
let player, bullets, enemies, powerups;
let score = 0;
let lastLiving = 0;
let state = 'title';
let starField;
let nebula;
let planet;

function createStarField() {
  const count = 1800;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const c1 = new THREE.Color(0xc8fff6);
  const c2 = new THREE.Color(0xffe0a8);
  const c3 = new THREE.Color(0xa8c8ff);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 260;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 140 + 10;
    positions[i * 3 + 2] = Math.random() * 500 - 80;
    const c = Math.random() < 0.7 ? c1 : Math.random() < 0.5 ? c2 : c3;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.42,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.9,
    vertexColors: true,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}

function createAtmosphere(scene) {
  const nebMat = new THREE.MeshBasicMaterial({
    color: 0x0a3040,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  nebula = new THREE.Mesh(new THREE.PlaneGeometry(180, 80), nebMat);
  nebula.position.set(-40, 30, 120);
  nebula.rotation.y = 0.4;
  scene.add(nebula);

  const neb2 = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 60),
    new THREE.MeshBasicMaterial({
      color: 0x2a1810,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  neb2.position.set(50, 25, 160);
  neb2.rotation.y = -0.35;
  scene.add(neb2);

  planet = new THREE.Mesh(
    new THREE.SphereGeometry(28, 32, 24),
    new THREE.MeshStandardMaterial({
      color: 0x1a4050,
      emissive: 0x082028,
      emissiveIntensity: 0.4,
      roughness: 0.85,
      metalness: 0.1,
    })
  );
  planet.position.set(-70, -10, 220);
  scene.add(planet);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(34, 42, 64),
    new THREE.MeshBasicMaterial({
      color: 0xc9a35a,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = Math.PI / 2.4;
  ring.rotation.z = 0.4;
  planet.add(ring);
}

function initScene() {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.position = 'fixed';
  renderer.domElement.style.inset = '0';
  renderer.domElement.style.zIndex = '0';
  document.body.prepend(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x03060e);
  scene.fog = new THREE.FogExp2(0x03060e, 0.011);

  camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 500);
  camera.position.set(0, 6, -8);

  const hemi = new THREE.HemisphereLight(0x9ad8d0, 0x081018, 0.7);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe6c8, 1.35);
  sun.position.set(-12, 22, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 120;
  sun.shadow.camera.left = -40;
  sun.shadow.camera.right = 40;
  sun.shadow.camera.top = 40;
  sun.shadow.camera.bottom = -40;
  sun.shadow.bias = -0.0002;
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0x3a9aaa, 0.45);
  fill.position.set(14, 6, -6);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xffb070, 0.25);
  rim.position.set(0, 4, -20);
  scene.add(rim);

  starField = createStarField();
  scene.add(starField);
  createAtmosphere(scene);

  initTrack(scene);
  player = createPlayer(scene);
  bullets = createBulletSystem(scene);
  enemies = createEnemySystem(scene);
  powerups = createPowerupSystem(scene);

  try {
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.45,
      0.55,
      0.82
    );
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  } catch (err) {
    console.warn('Postprocessing unavailable, using raw renderer:', err);
    composer = null;
  }

  clock = new THREE.Clock();
  window.addEventListener('resize', onResize);
}

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (composer) composer.setSize(w, h);
}

function startGame() {
  // Hide immediately so the click always feels responsive
  hideOverlay();
  state = 'playing';
  document.body.dataset.gameState = 'playing';

  try {
    resumeAudio();
    resetTrack();
    resetPlayer(player);
    const spawn = ensureSafeRunway(0, 0, 110);
    player.x = spawn.x;
    player.y = spawn.y;
    player.z = spawn.z;
    player.invuln = 1.5;
    clearBullets(bullets);
    resetEnemies(enemies);
    resetPowerups(powerups);
    score = 0;
    lastLiving = 0;
    clock.start();
  } catch (err) {
    console.error('startGame error:', err);
    state = 'title';
    document.body.dataset.gameState = 'title';
    showOverlay({
      title: 'SKY INVADERS',
      message: 'Could not start — check the console, then try again.',
      buttonText: 'RETRY',
      showControls: true,
      onStart: startGame,
    });
  }
}

function handleEnvFail() {
  // Respawn just ahead on a freshly carved straight platform — no death loop
  const spawn = ensureSafeRunway(player.z + 8, 0, 110);
  respawnPlayer(player, spawn);
  clearBullets(bullets);
  flashHit();
}

function gameOver() {
  state = 'gameover';
  document.body.dataset.gameState = 'gameover';
  showOverlay({
    title: 'GAME OVER',
    message: 'The sky roads claim another pilot.',
    buttonText: 'RETRY',
    score,
    wave: enemies.wave,
    showControls: false,
    onStart: startGame,
  });
}

function togglePause() {
  if (state === 'playing') {
    state = 'paused';
    document.body.dataset.gameState = 'paused';
    showOverlay({
      title: 'PAUSED',
      message: 'Roads wait for no one — but we made an exception.',
      buttonText: 'RESUME',
      showControls: false,
      onStart: () => {
        state = 'playing';
        document.body.dataset.gameState = 'playing';
        hideOverlay();
        clock.getDelta();
      },
    });
  } else if (state === 'paused') {
    hideOverlay();
    state = 'playing';
    document.body.dataset.gameState = 'playing';
    clock.getDelta();
  }
}

function updateCamera(dt) {
  const boost = getSpeedMult(player);
  const target = new THREE.Vector3(
    player.x * 0.55,
    player.y + 5.0 + boost * 0.15,
    player.z - (9.5 + boost * 0.8)
  );
  camera.position.lerp(target, 1 - Math.pow(0.0008, dt));
  const look = new THREE.Vector3(player.x * 0.28, player.y + 1.1, player.z + 14);
  camera.lookAt(look);
  starField.position.z = player.z * 0.35;
  if (nebula) nebula.position.z = player.z * 0.2 + 100;
  if (planet) planet.position.z = player.z * 0.15 + 200;
}

function handleCollisions() {
  const active = getActiveBullets(bullets);
  const aliens = getAliveAliens(enemies);

  for (const b of active) {
    if (b.fromPlayer) {
      for (const a of aliens) {
        if (!a.alive) continue;
        const p = a.mesh.position;
        if (spheresOverlap(b.x, b.y, b.z, b.radius, p.x, p.y, p.z, a.radius)) {
          b.active = false;
          b.mesh.visible = false;
          if (killAlien(enemies, a)) {
            score += KILL_SCORE;
            maybeDrop(powerups, p.x, p.y, p.z);
            sfxHit();
          }
        }
      }
    } else if (player.alive) {
      if (
        spheresOverlap(b.x, b.y, b.z, b.radius, player.x, player.y + 0.3, player.z, 0.7)
      ) {
        b.active = false;
        b.mesh.visible = false;
        if (damagePlayer(player, 18, flashHit)) sfxDamage();
      }
    }
  }

  for (const a of aliens) {
    const p = a.mesh.position;
    if (spheresOverlap(p.x, p.y, p.z, a.radius, player.x, player.y + 0.3, player.z, 0.75)) {
      if (killAlien(enemies, a)) score += KILL_SCORE / 2;
      if (damagePlayer(player, 25, flashHit)) sfxDamage();
    }
  }

  const living = livingCount(enemies);
  if (lastLiving > 0 && living === 0) {
    score += WAVE_BONUS * enemies.wave;
  }
  lastLiving = living;
}

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, clock.getDelta());

  if (consumePause() && (state === 'playing' || state === 'paused')) {
    togglePause();
  }

  if (state === 'playing') {
    updateTrack(player.z);
    const result = updatePlayer(player, dt, (origin) => spawnPlayerBullet(bullets, origin));
    if (result.envFail) handleEnvFail();

    updateBullets(bullets, dt);
    updateEnemies(enemies, dt, bullets, player.z);
    updatePowerups(powerups, dt, player);
    handleCollisions();
    updateCamera(dt);

    const mult = getSpeedMult(player);
    updateHUD({
      score,
      wave: enemies.wave,
      hp: player.hp,
      maxHp: player.maxHp,
      buffs: getPlayerBuffs(player),
      speed: Math.round(BASE_SPEED * mult),
      speedMult: mult,
    });

    if (!player.alive) gameOver();
  } else if (state === 'title' || state === 'gameover') {
    camera.position.lerp(new THREE.Vector3(0, 8, -6), 0.02);
    camera.lookAt(0, 1, 20);
  }

  if (composer) composer.render();
  else renderer.render(scene, camera);
}

function main() {
  document.body.dataset.gameState = 'title';
  try {
    initUI();
    initInput();
    initScene();
    showOverlay({
      title: 'SKY INVADERS',
      message: 'Fly the sky roads. Blast the invaders. Grab the drops.',
      buttonText: 'START',
      showControls: true,
      onStart: startGame,
    });
    clock.start();
    tick();
  } catch (err) {
    console.error('Boot failed:', err);
    const msg = document.getElementById('overlay-msg');
    const btn = document.getElementById('start-btn');
    if (msg) {
      msg.textContent =
        'Failed to load WebGL. Serve via http://localhost (not file://) and check the console.';
    }
    if (btn) {
      btn.textContent = 'RELOAD';
      btn.onclick = () => location.reload();
    }
  }
}

main();
