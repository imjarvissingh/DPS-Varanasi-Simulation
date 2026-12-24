// Test a circular footprint against the closest point on each wall or object.
const radius = 0.35;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));

export function movement(me, bounds, colliders) {
  function hit(x, z) {
    if (x < bounds.x1 || x > bounds.x2) return [1, 0];
    if (z < bounds.z1 || z > bounds.z2) return [0, 1];
    for (const [left, top, right, bottom] of colliders) {
      if (x <= left - radius || x >= right + radius ||
          z <= top - radius || z >= bottom + radius) continue;
      const dx = x - clamp(x, left, right), dz = z - clamp(z, top, bottom);
      const distance = Math.hypot(dx, dz);
      if (distance < radius) return [dx / distance || 0, dz / distance || 0];
    }
  }
  const blocked = (x, z) => !!hit(x, z);
  let safeX = me.x, safeZ = me.z;
  function move(dx, dz) {
    if (blocked(me.x, me.z)) {
      me.x = safeX;
      me.z = safeZ;
    }
    const steps = Math.ceil(Math.hypot(dx, dz) / 0.12) || 1;
    dx /= steps;
    dz /= steps;
    for (let i = 0; i < steps; i++) {
      let x = me.x + dx, z = me.z + dz;
      const normal = hit(x, z);
      if (normal) {
        // Keep the tangential component, including around rounded corners.
        const [nx, nz] = normal;
        const into = dx * nx + dz * nz;
        x -= into * nx;
        z -= into * nz;
        if (blocked(x, z)) break;
      }
      safeX = me.x = x;
      safeZ = me.z = z;
    }
  }
  return { blocked, move };
}
