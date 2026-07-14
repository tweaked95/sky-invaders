/** Sphere / AABB helpers */

export function spheresOverlap(ax, ay, az, ar, bx, by, bz, br) {
  const dx = ax - bx;
  const dy = ay - by;
  const dz = az - bz;
  const r = ar + br;
  return dx * dx + dy * dy + dz * dz <= r * r;
}

export function pointInAabb(px, pz, minX, maxX, minZ, maxZ) {
  return px >= minX && px <= maxX && pz >= minZ && pz <= maxZ;
}
