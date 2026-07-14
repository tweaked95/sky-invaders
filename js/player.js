import * as THREE from 'three';
import { strafeAxis, consumeJump, isJumpHeld, isFiring } from './input.js';
import { getSupport, getHazardHit } from './track.js';
import { sfxJump, sfxFall, sfxShoot } from './audio.js';

export const BASE_SPEED = 22;
const MAX_SPEED_MULT = 1.7;
const SPEED_RAMP_TIME = 70;
const STRAFE_SPEED = 18;
const JUMP_VEL = 11;
const GRAVITY = 32;
const MAX_HP = 100;
const FALL_LOCK_Y = 0.15;
const FALL_KILL_Y = -2.5;
/** Press jump slightly early — still counts after landing */
const JUMP_BUFFER = 0.16;
/** Leave a pad and still jump briefly */
const COYOTE_TIME = 0.12;

export function createPlayer(scene) {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xe8f4f6,
    metalness: 0.7,
    roughness: 0.28,
    envMapIntensity: 1.1,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x2ec4b0,
    emissive: 0x0d4f46,
    emissiveIntensity: 0.55,
    metalness: 0.55,
    roughness: 0.32,
  });
  const engineMat = new THREE.MeshStandardMaterial({
    color: 0xffb040,
    emissive: 0xff7a18,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.2,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7fd4ff,
    metalness: 0.9,
    roughness: 0.1,
    transparent: true,
    opacity: 0.75,
  });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.32, 1.7), bodyMat);
  hull.position.y = 0.28;
  hull.castShadow = true;
  group.add(hull);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.55), glassMat);
  cockpit.position.set(0, 0.48, 0.25);
  group.add(cockpit);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.75), accentMat);
  nose.position.set(0, 0.3, 1.05);
  nose.castShadow = true;
  group.add(nose);

  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.07, 0.6), accentMat);
  wingL.position.set(-0.85, 0.24, -0.05);
  wingL.castShadow = true;
  group.add(wingL);
  const wingR = wingL.clone();
  wingR.position.x = 0.85;
  group.add(wingR);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.35), accentMat);
  fin.position.set(0, 0.55, -0.55);
  group.add(fin);

  const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.35, 8), engineMat);
  engine.rotation.x = Math.PI / 2;
  engine.position.set(0, 0.24, -1.05);
  group.add(engine);

  const trail = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 1.1, 8),
    new THREE.MeshBasicMaterial({ color: 0xff9a30, transparent: true, opacity: 0.65 })
  );
  trail.rotation.x = Math.PI / 2;
  trail.position.set(0, 0.24, -1.65);
  group.add(trail);

  const engineLight = new THREE.PointLight(0xff8a28, 1.4, 8, 2);
  engineLight.position.set(0, 0.25, -1.3);
  group.add(engineLight);

  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.2, 24, 16),
    new THREE.MeshBasicMaterial({
      color: 0x5ecfc0,
      transparent: true,
      opacity: 0.16,
      wireframe: true,
      depthWrite: false,
    })
  );
  shieldMesh.visible = false;
  group.add(shieldMesh);

  group.position.set(0, 0.4, 4);
  scene.add(group);

  return {
    mesh: group,
    trail,
    shieldMesh,
    engineLight,
    x: 0,
    y: 0.4,
    z: 4,
    vy: 0,
    grounded: true,
    falling: false,
    jumpBuffer: 0,
    coyote: 0,
    speed: BASE_SPEED,
    runTime: 0,
    hp: MAX_HP,
    maxHp: MAX_HP,
    invuln: 0,
    fireCooldown: 0,
    multiShot: 0,
    rapidFire: 0,
    shieldHits: 0,
    hitFlash: 0,
    alive: true,
    squash: 1,
  };
}

export function resetPlayer(player) {
  player.x = 0;
  player.y = 0.4;
  player.z = 4;
  player.vy = 0;
  player.grounded = true;
  player.falling = false;
  player.jumpBuffer = 0;
  player.coyote = 0;
  player.speed = BASE_SPEED;
  player.runTime = 0;
  player.hp = MAX_HP;
  player.invuln = 0;
  player.fireCooldown = 0;
  player.multiShot = 0;
  player.rapidFire = 0;
  player.shieldHits = 0;
  player.hitFlash = 0;
  player.alive = true;
  player.squash = 1;
  player.shieldMesh.visible = false;
  player.mesh.visible = true;
  syncMesh(player);
}

export function getSpeedMult(player) {
  const t = Math.min(1, player.runTime / SPEED_RAMP_TIME);
  const s = t * t * (3 - 2 * t);
  return 1 + (MAX_SPEED_MULT - 1) * s;
}

function syncMesh(player) {
  player.mesh.position.set(player.x, player.y, player.z);
  player.mesh.scale.set(1, player.squash, 1);
  const bank = strafeAxis();
  player.mesh.rotation.z = -bank * 0.28;
  player.mesh.rotation.x = player.grounded ? 0 : -Math.min(0.3, Math.abs(player.vy) * 0.025);
  const mult = player.speed / BASE_SPEED;
  player.trail.scale.set(1, 0.9 + mult * 0.55, 1);
  player.trail.material.opacity = 0.45 + mult * 0.25;
  if (player.engineLight) player.engineLight.intensity = 1.1 + mult * 0.6;
  player.shieldMesh.visible = player.shieldHits > 0;
}

export function damagePlayer(player, amount, onFlash) {
  if (player.invuln > 0 || !player.alive) return false;
  if (player.shieldHits > 0) {
    player.shieldHits -= 1;
    player.invuln = 0.6;
    return true;
  }
  player.hp = Math.max(0, player.hp - amount);
  player.invuln = 1.0;
  player.hitFlash = 0.18;
  if (onFlash) onFlash();
  if (player.hp <= 0) player.alive = false;
  return true;
}

export function healPlayer(player, amount) {
  player.hp = Math.min(player.maxHp, player.hp + amount);
}

export function applyPowerup(player, type) {
  switch (type) {
    case 'health':
      healPlayer(player, 30);
      break;
    case 'multi':
      player.multiShot = Math.max(player.multiShot, 8);
      break;
    case 'rapid':
      player.rapidFire = Math.max(player.rapidFire, 8);
      break;
    case 'shield':
      player.shieldHits = Math.max(player.shieldHits, 2);
      break;
  }
}

export function killPlayer(player) {
  if (!player.alive) return;
  player.hp = 0;
  player.alive = false;
  player.falling = true;
  player.mesh.visible = true;
}

export function respawnPlayer(player, spawn) {
  player.x = spawn.x;
  player.y = spawn.y;
  player.z = spawn.z;
  player.vy = 0;
  player.grounded = true;
  player.falling = false;
  player.jumpBuffer = 0;
  player.coyote = COYOTE_TIME;
  player.alive = true;
  player.hp = Math.max(player.hp, 55);
  player.invuln = 2.5;
  player.mesh.visible = true;
  syncMesh(player);
}

/**
 * @returns {{ wantsFire: boolean, fireOrigins: [], envFail: boolean }}
 */
export function updatePlayer(player, dt, spawnBullet) {
  if (!player.alive) return { wantsFire: false, fireOrigins: [], envFail: false };

  player.runTime += dt;
  player.invuln = Math.max(0, player.invuln - dt);
  player.hitFlash = Math.max(0, player.hitFlash - dt);
  player.multiShot = Math.max(0, player.multiShot - dt);
  player.rapidFire = Math.max(0, player.rapidFire - dt);
  player.fireCooldown = Math.max(0, player.fireCooldown - dt);

  const speedMult = getSpeedMult(player);
  player.speed = BASE_SPEED * speedMult;
  player.z += player.speed * dt;
  player.x += strafeAxis() * STRAFE_SPEED * dt;

  player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
  if (consumeJump()) player.jumpBuffer = JUMP_BUFFER;

  const supportBefore = getSupport(player.x, player.z);
  const onDeck = supportBefore.onRoad && player.y >= 0.25 && player.y <= 0.55;

  if (!supportBefore.onRoad && player.y < FALL_LOCK_Y) {
    player.falling = true;
    player.grounded = false;
  }

  if (player.grounded && onDeck && !player.falling) {
    player.coyote = COYOTE_TIME;
  } else {
    player.coyote = Math.max(0, player.coyote - dt);
  }

  const canJump =
    !player.falling &&
    player.jumpBuffer > 0 &&
    ((player.grounded && onDeck) || player.coyote > 0);

  if (canJump) {
    player.vy = JUMP_VEL;
    player.grounded = false;
    player.coyote = 0;
    player.jumpBuffer = 0;
    player.squash = 1.25;
    sfxJump();
  }

  player.vy -= GRAVITY * dt;
  player.y += player.vy * dt;

  const stillSupported = getSupport(player.x, player.z);
  const wasAirborne = !player.grounded;
  if (
    !player.falling &&
    player.y <= 0.4 &&
    stillSupported.onRoad &&
    player.vy <= 0
  ) {
    player.y = 0.4;
    player.vy = 0;
    if (!player.grounded) player.squash = 0.75;
    player.grounded = true;
    player.coyote = COYOTE_TIME;
    const limit = stillSupported.halfWidth - 0.35;
    const cx = stillSupported.centerX || 0;
    player.x = Math.max(cx - limit, Math.min(cx + limit, player.x));

    // Landed while holding jump, or buffered jump — hop again immediately
    if (wasAirborne && (player.jumpBuffer > 0 || isJumpHeld())) {
      player.vy = JUMP_VEL;
      player.grounded = false;
      player.coyote = 0;
      player.jumpBuffer = 0;
      player.squash = 1.25;
      sfxJump();
    }
  } else if (!stillSupported.onRoad || player.y > 0.45) {
    player.grounded = false;
    if (!stillSupported.onRoad && player.y < FALL_LOCK_Y) {
      player.falling = true;
    }
  }

  if (!player.falling && player.invuln <= 0 && (player.grounded || player.y < 1.15)) {
    const hazard = getHazardHit(player.x, player.z, 0.5);
    if (hazard) {
      hazard.hit = true;
      sfxFall();
      syncMesh(player);
      return { wantsFire: false, fireOrigins: [], envFail: true };
    }
  }

  player.squash += (1 - player.squash) * Math.min(1, dt * 8);

  // Falling off the road ends the run
  if (player.y < FALL_KILL_Y || (player.falling && player.y < -0.5)) {
    sfxFall();
    killPlayer(player);
    syncMesh(player);
    return { wantsFire: false, fireOrigins: [], envFail: false };
  }

  player.mesh.visible = player.invuln <= 0 || Math.floor(player.invuln * 12) % 2 === 0;

  const fireOrigins = [];
  let wantsFire = false;
  if (isFiring() && player.fireCooldown <= 0 && !player.falling) {
    wantsFire = true;
    const cd = player.rapidFire > 0 ? 0.12 : 0.28;
    player.fireCooldown = cd;
    sfxShoot();
    const y = player.y + 0.3;
    const z = player.z + 1.2;
    if (player.multiShot > 0) {
      fireOrigins.push(
        { x: player.x, y, z, dx: -0.35 },
        { x: player.x, y, z, dx: 0 },
        { x: player.x, y, z, dx: 0.35 }
      );
    } else {
      fireOrigins.push({ x: player.x, y, z, dx: 0 });
    }
    if (spawnBullet) {
      for (const o of fireOrigins) spawnBullet(o);
    }
  }

  syncMesh(player);
  return { wantsFire, fireOrigins, envFail: false };
}

export function getPlayerBuffs(player) {
  const buffs = [];
  if (player.multiShot > 0) buffs.push({ id: 'multi', label: `MULTI ${player.multiShot.toFixed(1)}s` });
  if (player.rapidFire > 0) buffs.push({ id: 'rapid', label: `RAPID ${player.rapidFire.toFixed(1)}s` });
  if (player.shieldHits > 0) buffs.push({ id: 'shield', label: `SHIELD ×${player.shieldHits}` });
  return buffs;
}
