import * as THREE from 'three';
import { applyPowerup } from './player.js';
import { spheresOverlap } from './collision.js';
import { sfxPowerup } from './audio.js';

const TYPES = [
  { id: 'health', color: 0x4dff9a, chance: 0.28, label: 'HP' },
  { id: 'multi', color: 0xffd789, chance: 0.28, label: '×3' },
  { id: 'rapid', color: 0x7ec8ff, chance: 0.24, label: 'RF' },
  { id: 'shield', color: 0x5ecfc0, chance: 0.2, label: 'SH' },
];

function pickType() {
  const r = Math.random();
  let acc = 0;
  for (const t of TYPES) {
    acc += t.chance;
    if (r <= acc) return t;
  }
  return TYPES[0];
}

export function createPowerupSystem(scene) {
  return { scene, drops: [] };
}

export function resetPowerups(sys) {
  for (const d of sys.drops) {
    sys.scene.remove(d.mesh);
  }
  sys.drops.length = 0;
}

export function maybeDrop(sys, x, y, z) {
  if (Math.random() > 0.38) return;
  const type = pickType();
  const mat = new THREE.MeshStandardMaterial({
    color: type.color,
    emissive: type.color,
    emissiveIntensity: 0.75,
    roughness: 0.25,
    metalness: 0.45,
  });
  const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mat);
  mesh.castShadow = true;
  mesh.position.set(x, y + 0.6, z);
  sys.scene.add(mesh);
  sys.drops.push({
    mesh,
    type: type.id,
    x,
    y: y + 0.6,
    z,
    life: 12,
    radius: 0.55,
    spin: randSpin(),
  });
}

function randSpin() {
  return 1.5 + Math.random() * 2;
}

export function updatePowerups(sys, dt, player) {
  for (let i = sys.drops.length - 1; i >= 0; i--) {
    const d = sys.drops[i];
    d.life -= dt;
    d.y = 0.7 + Math.sin(performance.now() * 0.005 + d.x) * 0.15;
    // gentle drift toward player on X/Z when close
    const dz = player.z - d.z;
    if (dz > -5 && dz < 25) {
      d.x += (player.x - d.x) * dt * 0.6;
      d.z += Math.min(player.speed * 0.15, 4) * dt;
    }
    d.mesh.position.set(d.x, d.y, d.z);
    d.mesh.rotation.y += d.spin * dt;
    d.mesh.rotation.x += d.spin * 0.4 * dt;

    if (
      spheresOverlap(d.x, d.y, d.z, d.radius, player.x, player.y + 0.3, player.z, 0.9)
    ) {
      applyPowerup(player, d.type);
      sfxPowerup();
      sys.scene.remove(d.mesh);
      sys.drops.splice(i, 1);
      continue;
    }

    if (d.life <= 0 || d.z < player.z - 20) {
      sys.scene.remove(d.mesh);
      sys.drops.splice(i, 1);
    }
  }
}
