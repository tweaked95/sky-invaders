import * as THREE from 'three';

/** Procedural floating sky-road — offset lanes, splits, and hazards */

const KEEP_AHEAD_DIST = 340;
const KEEP_BEHIND_DIST = 70;

const GAP_LEN_MIN = 6;
const GAP_LEN_MAX = 9;
const SOLID_LEN_MIN = 12;
const SOLID_LEN_MAX = 20;

const MAT_ROAD = new THREE.MeshStandardMaterial({
  color: 0x0a1e2a,
  roughness: 0.55,
  metalness: 0.45,
});
const MAT_STRIPE = new THREE.MeshStandardMaterial({
  color: 0x1a3a48,
  roughness: 0.4,
  metalness: 0.5,
  emissive: 0x061820,
  emissiveIntensity: 0.35,
});
const MAT_EDGE = new THREE.MeshStandardMaterial({
  color: 0x4dffd6,
  emissive: 0x1a8f7a,
  emissiveIntensity: 0.85,
  roughness: 0.3,
  metalness: 0.55,
});
const MAT_HAZARD = new THREE.MeshStandardMaterial({
  color: 0xd4452a,
  emissive: 0x8a2008,
  emissiveIntensity: 0.75,
  roughness: 0.35,
  metalness: 0.4,
});
const MAT_HAZARD_BAND = new THREE.MeshStandardMaterial({
  color: 0xffc857,
  emissive: 0xaa7010,
  emissiveIntensity: 0.6,
  roughness: 0.4,
  metalness: 0.3,
});

let sceneRef = null;
let nextIndex = 0;
let nextZ = 0;
let lastWasGap = false;
let laneTarget = 0;
let lastLane = 0;
const segments = [];

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function nudgeLane(amount) {
  laneTarget = THREE.MathUtils.clamp(laneTarget + amount, -5.5, 5.5);
  const next = THREE.MathUtils.clamp(
    lastLane + THREE.MathUtils.clamp(laneTarget - lastLane, -3.2, 3.2),
    -6,
    6
  );
  lastLane = next;
  return next;
}

function trackDifficulty(index) {
  // Soft start, then climbs toward max challenge around segment ~50
  return Math.min(1, Math.max(0, (index - 6) / 44));
}

function pickType(index) {
  if (index < 4) return 'solid';
  const d = trackDifficulty(index);

  if (lastWasGap) {
    // After a gap, prefer landings — harder landings as difficulty rises
    if (d > 0.55 && Math.random() < 0.45) return pick(['narrow', 'bridge', 'islands']);
    return pick(['narrow', 'offset', 'solid', 'mesa', 'bridge']);
  }

  const r = Math.random();
  // Gaps and precision layouts become more common; solids rarer
  const gapChance = 0.08 + d * 0.14;
  const hardChance = 0.28 + d * 0.32;

  if (r < gapChance) return 'gap';
  if (r < gapChance + hardChance) {
    return pick(['narrow', 'bridge', 'islands', 'zigzag', 'funnel', 'chicane', 'split']);
  }
  if (r < gapChance + hardChance + 0.18) return pick(['offset', 'triple', 'mesa']);
  return 'solid';
}

function pickLength(type, index = 0) {
  const d = trackDifficulty(index);
  if (type === 'gap') {
    const min = GAP_LEN_MIN + d * 1.5;
    const max = GAP_LEN_MAX + d * 2.5;
    return rand(min, max);
  }
  if (type === 'narrow' || type === 'bridge') return rand(14, 20);
  // Stepping layouts need enough length to land and jump again at cruise speed
  if (type === 'islands' || type === 'zigzag') return rand(30, 40);
  if (type === 'mesa') return rand(12, 16);
  if (type === 'funnel' || type === 'triple') return rand(20, 28);
  if (type === 'split' || type === 'chicane' || type === 'offset') return rand(14, 20);
  return rand(SOLID_LEN_MIN, SOLID_LEN_MAX);
}

function addDeck(group, width, length, localX, localZ = 0) {
  const thickness = 0.7;
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(width, thickness, Math.max(0.5, length - 0.25)),
    MAT_ROAD
  );
  deck.position.set(localX, -thickness / 2, localZ);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(0.35, width * 0.08), 0.04, Math.max(0.4, length - 0.45)),
    MAT_STRIPE
  );
  stripe.position.set(localX, 0.02, localZ);
  group.add(stripe);

  const edgeH = 0.2;
  const edgeW = 0.18;
  for (const side of [-1, 1]) {
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(edgeW, edgeH, Math.max(0.5, length - 0.25)),
      MAT_EDGE
    );
    edge.position.set(localX + side * (width / 2 - edgeW / 2), edgeH / 2, localZ);
    edge.castShadow = true;
    group.add(edge);
  }
}

function addHazard(group, localX, localZ, w, h, d) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), MAT_HAZARD);
  mesh.position.set(localX, h / 2, localZ);
  mesh.castShadow = true;
  group.add(mesh);
  const band = new THREE.Mesh(
    new THREE.BoxGeometry(w * 1.02, h * 0.18, d * 1.02),
    MAT_HAZARD_BAND
  );
  band.position.set(localX, h * 0.55, localZ);
  group.add(band);
  return { localX, localZ, halfW: w / 2 + 0.15, halfD: d / 2 + 0.15, height: h };
}

function buildSegmentVisual(type, length, pads, hazards) {
  const group = new THREE.Group();
  if (type === 'gap') return group;

  for (const p of pads) {
    const padLen = p.length != null ? p.length : length;
    const localZ = p.localZ != null ? p.localZ : 0;
    addDeck(group, p.width, padLen, p.centerX, localZ);
  }

  for (const h of hazards) {
    addHazard(group, h.localX, h.localZ, h.w, h.h, h.d);
  }

  return group;
}

/** Pad helper: optional z0/z1 in [0, segLen] along the segment. */
function padAt(centerX, width, segLen, z0 = 0, z1 = null) {
  const end = z1 == null ? segLen : z1;
  const length = Math.max(1, end - z0);
  const localZ = z0 + length / 2 - segLen / 2;
  return {
    centerX,
    width,
    length,
    localZ,
    z0,
    z1: end,
  };
}

function makePadsAndHazards(type, segLen, index = 0) {
  const pads = [];
  const hazards = [];
  const L = segLen;
  const d = trackDifficulty(index);

  if (type === 'gap') {
    return { pads, hazards };
  }

  if (type === 'narrow') {
    const side = Math.abs(lastLane) < 0.8 ? pick([-1, 1]) * rand(2.5, 4.2) : lastLane;
    const centerX = nudgeLane(side - lastLane);
    pads.push(padAt(centerX, rand(2.6, 3.4), L));
    return { pads, hazards };
  }

  if (type === 'bridge') {
    // Long thin span — precision strafe
    const centerX = nudgeLane(pick([-1, 1]) * rand(1.5, 3.5));
    pads.push(padAt(centerX, rand(2.2, 2.8), L));
    return { pads, hazards };
  }

  if (type === 'offset') {
    const swing = pick([-1, 1]) * rand(2.8, 4.8);
    const centerX = nudgeLane(swing);
    pads.push(padAt(centerX, rand(4.5, 6.2), L));
    return { pads, hazards };
  }

  if (type === 'mesa') {
    // Short wide landing pad
    const centerX = nudgeLane(pick([-1, 1]) * rand(0.5, 2.5));
    pads.push(padAt(centerX, rand(10, 13), L));
    return { pads, hazards };
  }

  if (type === 'split') {
    const gap = rand(2.2, 3.4);
    const w = rand(3.2, 4.2);
    const mid = nudgeLane(pick([-1, 1]) * rand(0.4, 1.6));
    pads.push(padAt(mid - (w / 2 + gap / 2), w, L));
    pads.push(padAt(mid + (w / 2 + gap / 2), w, L));
    return { pads, hazards };
  }

  if (type === 'triple') {
    // Three parallel lanes
    const mid = nudgeLane(pick([-1, 1]) * rand(0.2, 1.2));
    const w = rand(2.6, 3.2);
    const spacing = w + rand(1.6, 2.4);
    pads.push(padAt(mid - spacing, w, L));
    pads.push(padAt(mid, w, L));
    pads.push(padAt(mid + spacing, w, L));
    return { pads, hazards };
  }

  if (type === 'funnel') {
    // Wide entry → narrow exit (each half long enough to re-jump)
    const mid = nudgeLane(pick([-1, 1]) * rand(0.5, 2.0));
    const midZ = L * 0.5;
    pads.push(padAt(mid, rand(9, 11), L, 0, midZ - 0.5));
    pads.push(padAt(mid + pick([-1, 1]) * rand(0.5, 1.5), rand(3.5, 4.5), L, midZ + 0.5, L));
    return { pads, hazards };
  }

  if (type === 'islands') {
    // Two long stepping stones — room to land and jump again
    const n = 2;
    const gap = 1.2;
    const padLen = (L - gap) / n;
    let x = lastLane;
    for (let i = 0; i < n; i++) {
      x = THREE.MathUtils.clamp(x + pick([-1, 1]) * rand(1.8, 3.2), -5.5, 5.5);
      const z0 = i * (padLen + gap);
      const z1 = z0 + padLen;
      pads.push(padAt(x, rand(4.0, 5.5), L, z0, z1));
    }
    lastLane = x;
    laneTarget = x;
    return { pads, hazards };
  }

  if (type === 'zigzag') {
    // Left then right — each slab ≥ ~half segment so you can hop again
    const a = nudgeLane(pick([-1, 1]) * rand(2.5, 4.2));
    const b = THREE.MathUtils.clamp(a + (a >= 0 ? -1 : 1) * rand(3.5, 5.5), -5.5, 5.5);
    const mid = L * 0.5;
    pads.push(padAt(a, rand(4.5, 6.0), L, 0, mid - 0.6));
    pads.push(padAt(b, rand(4.5, 6.0), L, mid + 0.6, L));
    lastLane = b;
    laneTarget = b;
    return { pads, hazards };
  }

  if (type === 'chicane') {
    const centerX = nudgeLane(pick([-1, 1]) * rand(0.6, 2.2));
    const width = rand(9, 11);
    pads.push(padAt(centerX, width, L));
    const openSide = pick([-1, 1]);
    const blockX = centerX - openSide * rand(0.4, 1.6);
    hazards.push({
      localX: blockX,
      localZ: rand(-2, 2),
      w: rand(2.2, 3.0),
      h: rand(1.4, 2.0),
      d: rand(1.6, 2.2),
    });
    return { pads, hazards };
  }

  // solid
  const centerX = nudgeLane(pick([-1, 0, 1]) * rand(0.8, 2.8));
  const width = rand(7.5, 10);
  pads.push(padAt(centerX, width, L));

  // Pillars show up more often deeper into the run
  if (Math.random() < 0.28 + d * 0.4) {
    const side = pick([-1, 1]);
    hazards.push({
      localX: centerX - side * rand(0.5, 2.2),
      localZ: rand(-2.5, 2.5),
      w: rand(1.8, 2.6),
      h: rand(1.2, 1.9),
      d: rand(1.5, 2.4),
    });
  }
  if (d > 0.55 && Math.random() < 0.35) {
    hazards.push({
      localX: centerX + pick([-1, 1]) * rand(0.3, 1.8),
      localZ: rand(-3, 3),
      w: rand(1.6, 2.2),
      h: rand(1.3, 2.0),
      d: rand(1.4, 2.0),
    });
  }

  return { pads, hazards };
}

function makeSegment(index) {
  const type = index < 4 ? 'solid' : pickType(index);
  const length = pickLength(type, index);

  let pads;
  let hazards;

  if (index < 4) {
    lastLane = 0;
    laneTarget = 0;
    pads = [padAt(0, 12, length)];
    hazards = [];
  } else {
    ({ pads, hazards } = makePadsAndHazards(type, length, index));
  }

  const zStart = nextZ;
  const zEnd = zStart + length;
  nextZ = zEnd;

  const hazardSpecs = hazards.map((h) => ({
    localX: h.localX,
    localZ: h.localZ,
    w: h.w,
    h: h.h,
    d: h.d,
  }));

  const mesh = buildSegmentVisual(type, length, pads, hazardSpecs);
  mesh.position.set(0, 0, zStart + length / 2);
  sceneRef.add(mesh);

  lastWasGap = type === 'gap';

  const primary = pads[0] || { centerX: lastLane, width: 0 };

  return {
    index,
    type,
    pads,
    length,
    zStart,
    zEnd,
    mesh,
    centerX: primary.centerX,
    width: primary.width,
    hazards: hazardSpecs.map((h) => ({
      x: h.localX,
      z: zStart + length / 2 + h.localZ,
      halfW: h.w / 2 + 0.2,
      halfD: h.d / 2 + 0.2,
      hit: false,
    })),
  };
}

export function initTrack(scene) {
  sceneRef = scene;
  clearTrack();
  nextIndex = 0;
  nextZ = 0;
  lastWasGap = false;
  laneTarget = 0;
  lastLane = 0;
  while (nextZ < KEEP_AHEAD_DIST) {
    segments.push(makeSegment(nextIndex++));
  }
}

function clearTrack() {
  for (const s of segments) {
    sceneRef.remove(s.mesh);
    s.mesh.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
  }
  segments.length = 0;
}

export function resetTrack() {
  clearTrack();
  nextIndex = 0;
  nextZ = 0;
  lastWasGap = false;
  laneTarget = 0;
  lastLane = 0;
  while (nextZ < KEEP_AHEAD_DIST) {
    segments.push(makeSegment(nextIndex++));
  }
  // Guaranteed clean start runway
  ensureSafeRunway(0, 0, 110);
}

export function updateTrack(playerZ) {
  const minKeep = playerZ - KEEP_BEHIND_DIST;
  while (segments.length && segments[0].zEnd < minKeep) {
    const old = segments.shift();
    sceneRef.remove(old.mesh);
  }
  while (nextZ < playerZ + KEEP_AHEAD_DIST) {
    segments.push(makeSegment(nextIndex++));
  }
}

export function getSegmentAt(z) {
  for (const s of segments) {
    if (z >= s.zStart && z < s.zEnd) return s;
  }
  return null;
}

export function getSupport(x, z) {
  const seg = getSegmentAt(z);
  if (!seg || seg.type === 'gap' || !seg.pads.length) {
    return { onRoad: false, y: 0, halfWidth: 0, centerX: 0 };
  }

  const localAlong = z - seg.zStart;
  let best = null;
  for (const p of seg.pads) {
    if (p.z0 != null && p.z1 != null) {
      if (localAlong < p.z0 || localAlong >= p.z1) continue;
    }
    const half = p.width / 2;
    const dx = Math.abs(x - p.centerX);
    if (dx <= half) {
      best = { pad: p, half, dx };
      break;
    }
    if (!best || dx - half < best.dx - best.half) {
      best = { pad: p, half, dx };
    }
  }

  if (!best) {
    return { onRoad: false, y: 0, halfWidth: 0, centerX: 0 };
  }

  const onRoad = best.dx <= best.half;
  const pad = best.pad;

  return {
    onRoad: !!onRoad,
    y: 0,
    halfWidth: pad.width / 2,
    centerX: pad.centerX,
    segment: seg,
  };
}

export function getHazardHit(x, z, radius = 0.55) {
  const seg = getSegmentAt(z);
  if (!seg || !seg.hazards.length) return null;
  for (const h of seg.hazards) {
    if (h.hit) continue;
    if (Math.abs(x - h.x) <= h.halfW + radius && Math.abs(z - h.z) <= h.halfD + radius) {
      return h;
    }
  }
  return null;
}

function rebuildSegmentMesh(seg) {
  if (seg.mesh && sceneRef) {
    sceneRef.remove(seg.mesh);
    seg.mesh.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
  }
  const mesh = buildSegmentVisual(seg.type, seg.length, seg.pads, []);
  mesh.position.set(0, 0, seg.zStart + seg.length / 2);
  sceneRef.add(mesh);
  seg.mesh = mesh;
}

/**
 * Carve a long, wide, hazard-free straight runway so spawns can't death-loop.
 * Returns a safe spawn pose on that runway.
 */
export function ensureSafeRunway(atZ, centerX = 0, runwayLength = 100) {
  const z0 = Math.max(0, atZ - 4);
  const z1 = atZ + runwayLength;

  while (nextZ < z1 + SEGMENT_LOOKAHEAD()) {
    segments.push(makeSegment(nextIndex++));
  }

  const cx = THREE.MathUtils.clamp(centerX, -4, 4);
  lastLane = cx;
  laneTarget = cx;

  for (const s of segments) {
    if (s.zEnd <= z0) continue;
    if (s.zStart >= z1) break;

    s.type = 'solid';
    s.pads = [padAt(cx, 12, s.length)];
    s.hazards = [];
    s.centerX = cx;
    s.width = 12;
    rebuildSegmentMesh(s);
  }

  return { x: cx, y: 0.4, z: atZ + 2 };
}

function SEGMENT_LOOKAHEAD() {
  return 40;
}

export function nextSolidSpawn(fromZ) {
  return ensureSafeRunway(fromZ + 6, 0, 100);
}

export function getSegments() {
  return segments;
}
