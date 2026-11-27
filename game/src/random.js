// A tiny seeded random source, so the same seed always builds the same valley,
// the same clouds and the same mission layout — screenshots included.

/** Mulberry32: a small, fast seeded generator with a decent spread. */
export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A 1-D value-noise field: smooth hills from a seeded lattice. */
export function makeNoise1D(seed, spacing) {
  const rng = makeRng(seed);
  const lattice = new Map();
  const at = (index) => {
    if (!lattice.has(index)) lattice.set(index, rng() * 2 - 1);
    return lattice.get(index);
  };
  return function noise(position) {
    const scaled = position / spacing;
    const base = Math.floor(scaled);
    const frac = scaled - base;
    const smooth = frac * frac * (3 - 2 * frac);
    return at(base) * (1 - smooth) + at(base + 1) * smooth;
  };
}

/** A 2-D value-noise field, for patchy fields and forest clumps. */
export function makeNoise2D(seed, spacing) {
  const rng = makeRng(seed);
  const lattice = new Map();
  const at = (ix, iz) => {
    const key = ix + ':' + iz;
    if (!lattice.has(key)) lattice.set(key, rng() * 2 - 1);
    return lattice.get(key);
  };
  return function noise(x, z) {
    const sx = x / spacing;
    const sz = z / spacing;
    const bx = Math.floor(sx);
    const bz = Math.floor(sz);
    const fx = sx - bx;
    const fz = sz - bz;
    const sx1 = fx * fx * (3 - 2 * fx);
    const sz1 = fz * fz * (3 - 2 * fz);
    const top = at(bx, bz) * (1 - sx1) + at(bx + 1, bz) * sx1;
    const bottom = at(bx, bz + 1) * (1 - sx1) + at(bx + 1, bz + 1) * sx1;
    return top * (1 - sz1) + bottom * sz1;
  };
}

export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Shortest signed angle from `from` to `to`, in degrees, wrapped to [-180, 180]. */
export function angleDelta(from, to) {
  let d = (to - from) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}
