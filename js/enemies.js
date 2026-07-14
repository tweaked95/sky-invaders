import * as THREE from 'three';
import { spawnEnemyBullet } from './bullets.js';
import { sfxKill } from './audio.js';
import { getSupport } from './track.js';

const BODY = new THREE.MeshStandardMaterial({
  color: 0x3f9a55,
  emissive: 0x143820,
  emissiveIntensity: 0.45,
  roughness: 0.45,
  metalness: 0.25,
});
const EYE = new THREE.MeshStandardMaterial({
  color: 0xffd060,
  emissive: 0xcc8010,
  emissiveIntensity: 0.85,
  roughness: 0.3,
});

const SPAWN_AHEAD = 58;
const BEHIND_CULL = 20;
/** How far the formation may drift past its outermost alien */
const LANE_LIMIT = 5.5;

function makeAlienMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.55), BODY);
  g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.35, 0.45), BODY);
  head.position.y = 0.4;
  g.add(head);
  for (const sx of [-0.2, 0.2]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.1), EYE);
    eye.position.set(sx, 0.45, 0.28);
    g.add(eye);
  }
  for (const sx of [-0.55, 0.55]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.45, 0.2), BODY);
    arm.position.set(sx, 0.05, 0);
    g.add(arm);
  }
  return g;
}

export function createEnemySystem(scene) {
  return {
    scene,
    aliens: [],
    wave: 1,
    formationX: 0,
    formationDir: 1,
    fireTimer: 0,
    spawnAtPlayerZ: 8,
    awaitingSpawn: true,
    halfWidth: 0,
  };
}

function removeAlien(sys, alien) {
  if (alien.mesh.parent) sys.scene.remove(alien.mesh);
  alien.alive = false;
}

function clearAllAliens(sys) {
  for (const a of sys.aliens) {
    removeAlien(sys, a);
  }
  sys.aliens.length = 0;
}

export function resetEnemies(sys) {
  clearAllAliens(sys);
  sys.wave = 1;
  sys.formationX = 0;
  sys.formationDir = 1;
  sys.fireTimer = 0;
  sys.spawnAtPlayerZ = 8;
  sys.awaitingSpawn = true;
  sys.halfWidth = 0;
}

function spawnFormation(sys, baseZ, wave) {
  clearAllAliens(sys);

  // Grid grows sooner; later waves pack the road
  const cols = Math.min(7, 3 + Math.floor((wave + 1) / 2));
  const rows = Math.min(5, 2 + Math.floor(wave / 2));
  const spacingX = cols >= 6 ? 1.55 : 1.85;
  const spacingZ = 2.85;
  const support = getSupport(0, baseZ);
  const laneX = support.centerX || 0;
  const startLocal = -((cols - 1) * spacingX) / 2;
  const hp = 1 + Math.floor((wave - 1) / 3);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const mesh = makeAlienMesh();
      const localX = startLocal + c * spacingX;
      // Front row closest to player (lower Z offset from base)
      const localZ = (rows - 1 - r) * spacingZ;
      const y = 0.55 + r * 0.12;
      mesh.position.set(laneX + localX, y, baseZ + localZ);
      if (hp > 1) mesh.scale.setScalar(1 + (hp - 1) * 0.08);
      sys.scene.add(mesh);
      sys.aliens.push({
        mesh,
        alive: true,
        localX,
        localZ,
        baseY: y,
        baseZ,
        laneX,
        hp,
        maxHp: hp,
        radius: 0.55 + (hp - 1) * 0.04,
      });
    }
  }

  sys.halfWidth = ((cols - 1) * spacingX) / 2;
  sys.formationX = 0;
  sys.formationDir = 1;
  // First volley arrives sooner on later waves
  sys.fireTimer = Math.max(0.35, 1.35 - wave * 0.1);
  sys.awaitingSpawn = false;
}

function cullBehind(sys, playerZ) {
  for (const a of sys.aliens) {
    if (!a.alive) continue;
    const z = a.baseZ + a.localZ;
    if (z < playerZ - BEHIND_CULL) removeAlien(sys, a);
  }
}

function livingAliens(sys) {
  return sys.aliens.filter((a) => a.alive);
}

export function ensureWave(sys, playerZ) {
  cullBehind(sys, playerZ);

  const alive = livingAliens(sys);

  if (!alive.length && !sys.awaitingSpawn) {
    sys.wave += 1;
    // Less downtime between waves as difficulty climbs
    const gap = Math.max(5, 14 - sys.wave * 0.7);
    sys.spawnAtPlayerZ = playerZ + gap;
    sys.awaitingSpawn = true;
  }

  if (sys.awaitingSpawn && playerZ >= sys.spawnAtPlayerZ) {
    spawnFormation(sys, playerZ + SPAWN_AHEAD, sys.wave);
  }
}

export function updateEnemies(sys, dt, bulletSys, playerZ) {
  ensureWave(sys, playerZ);

  const alive = livingAliens(sys);
  if (!alive.length) return;

  const w = sys.wave;
  const moveSpeed = Math.min(8.5, 2.2 + w * 0.35);
  sys.formationX += sys.formationDir * moveSpeed * dt;

  const maxDrift = Math.max(0.5, LANE_LIMIT - sys.halfWidth);
  if (Math.abs(sys.formationX) > maxDrift) {
    sys.formationX = Math.sign(sys.formationX) * maxDrift;
    sys.formationDir *= -1;
    const drop = Math.min(1.4, 0.45 + w * 0.08);
    for (const a of alive) {
      a.baseZ -= drop;
    }
  }

  // Press harder toward the player each wave
  const approach = Math.min(3.2, 0.55 + w * 0.18);
  for (const a of alive) {
    a.baseZ -= approach * dt;
    const x = (a.laneX || 0) + a.localX + sys.formationX;
    const z = a.baseZ + a.localZ;
    a.mesh.position.set(
      x,
      a.baseY + Math.sin(performance.now() * 0.005 + a.localX) * 0.06,
      z
    );
  }

  sys.fireTimer -= dt;
  if (sys.fireTimer <= 0 && alive.length) {
    const interval = Math.max(0.32, 1.45 - w * 0.09);
    sys.fireTimer = interval;
    const shooters = alive.filter(
      (a) => a.mesh.position.z > playerZ + 3 && a.mesh.position.z < playerZ + 55
    );
    if (shooters.length) {
      const volley = Math.min(shooters.length, 1 + Math.floor((w - 1) / 2));
      for (let i = 0; i < volley; i++) {
        const pick = shooters[Math.floor(Math.random() * shooters.length)];
        spawnEnemyBullet(bulletSys, {
          x: pick.mesh.position.x,
          y: pick.mesh.position.y,
          z: pick.mesh.position.z - 0.4,
        });
      }
    }
  }
}

export function killAlien(sys, alien) {
  if (!alien.alive) return false;
  alien.hp = (alien.hp || 1) - 1;
  if (alien.hp > 0) {
    // Flash / shrink feedback for multi-hit aliens
    alien.mesh.scale.multiplyScalar(0.92);
    return false;
  }
  removeAlien(sys, alien);
  sfxKill();
  return true;
}

export function getAliveAliens(sys) {
  return livingAliens(sys);
}

export function livingCount(sys) {
  return livingAliens(sys).length;
}
