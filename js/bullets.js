import * as THREE from 'three';

const POOL = 80;

const playerMat = new THREE.MeshBasicMaterial({ color: 0x7ff5e4 });
const enemyMat = new THREE.MeshBasicMaterial({ color: 0xff6a3a });

export function createBulletSystem(scene) {
  const bullets = [];
  const geo = new THREE.BoxGeometry(0.12, 0.12, 0.55);

  for (let i = 0; i < POOL; i++) {
    const mesh = new THREE.Mesh(geo, playerMat);
    mesh.visible = false;
    scene.add(mesh);
    bullets.push({
      mesh,
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vz: 0,
      fromPlayer: true,
      life: 0,
      radius: 0.25,
    });
  }

  return { bullets, scene };
}

function acquire(sys) {
  for (const b of sys.bullets) {
    if (!b.active) return b;
  }
  return null;
}

export function spawnPlayerBullet(sys, { x, y, z, dx = 0 }) {
  const b = acquire(sys);
  if (!b) return;
  b.active = true;
  b.x = x;
  b.y = y;
  b.z = z;
  b.vx = dx * 28;
  b.vz = 55;
  b.fromPlayer = true;
  b.life = 2.2;
  b.radius = 0.28;
  b.mesh.material = playerMat;
  b.mesh.visible = true;
  b.mesh.position.set(x, y, z);
}

export function spawnEnemyBullet(sys, { x, y, z }) {
  const b = acquire(sys);
  if (!b) return;
  b.active = true;
  b.x = x;
  b.y = y;
  b.z = z;
  b.vx = 0;
  b.vz = -28;
  b.fromPlayer = false;
  b.life = 3.5;
  b.radius = 0.3;
  b.mesh.material = enemyMat;
  b.mesh.visible = true;
  b.mesh.position.set(x, y, z);
}

export function updateBullets(sys, dt) {
  for (const b of sys.bullets) {
    if (!b.active) continue;
    b.life -= dt;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.mesh.position.set(b.x, b.y, b.z);
    if (b.life <= 0 || Math.abs(b.x) > 40) {
      b.active = false;
      b.mesh.visible = false;
    }
  }
}

export function clearBullets(sys) {
  for (const b of sys.bullets) {
    b.active = false;
    b.mesh.visible = false;
  }
}

export function getActiveBullets(sys) {
  return sys.bullets.filter((b) => b.active);
}
