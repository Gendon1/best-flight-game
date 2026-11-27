// The valley the Cendrawasih flies down: a winding route, rolling ground, three
// island strips, a river, and the clouds and rings that hang over it all.
// Everything is a pure function of distance and seed, so the world never changes
// under the pilot and a replay always shows the same valley.

import { WORLD } from './config.js';
import { clamp, lerp, makeNoise1D, makeNoise2D, makeRng } from './random.js';

const ROUTE_LENGTH = 30000; // metres of valley the missions use

/** Where the valley centre sits, sideways, at distance `s` along the route. */
export function routeCentre(s) {
  const a = Math.sin(s * 0.00021) * WORLD.routeSwing;
  const b = Math.sin(s * 0.000071 + 1.7) * WORLD.routeSwing * 0.6;
  return a + b;
}

/** How sharply the valley turns at distance `s`, in radians per metre. */
export function routeTurn(s) {
  const step = 20;
  return (routeCentre(s + step) - routeCentre(s - step)) / (2 * step);
}

export class Terrain {
  constructor(seed = WORLD.seed) {
    this.seed = seed;
    this.hills = makeNoise1D(seed + 11, 420);
    this.ridges = makeNoise1D(seed + 23, 900);
    this.patch = makeNoise2D(seed + 37, 260);
    this.riverWander = makeNoise1D(seed + 51, 1400);
    this.rng = makeRng(seed + 97);
    this.strips = this.buildStrips();
    this.rings = this.buildRings();
    this.drops = this.buildDrops();
    this.clouds = this.buildClouds();
  }

  /** Three airstrips, spread along the route, each flat and facing down-valley. */
  buildStrips() {
    const names = ['Pulo Kencana', 'Pulo Angin', 'Pulo Senja'];
    const starts = [5200, 13200, 21800];
    return starts.map((start, index) => ({
      name: names[index],
      start,
      end: start + 620,
      centre: routeCentre(start + 310),
      heading: Math.atan(routeTurn(start + 310)),
    }));
  }

  /** Twelve rings down the valley for the Ring Run, weaving side to side. */
  buildRings() {
    const rings = [];
    const rng = makeRng(this.seed + 131);
    for (let i = 0; i < 12; i += 1) {
      const s = 2600 + i * 1900 + rng() * 300;
      const centre = routeCentre(s);
      rings.push({
        s,
        x: centre + (rng() * 2 - 1) * 120,
        y: 95 + rng() * 110,
        passed: false,
        centrePass: false,
      });
    }
    return rings;
  }

  /** Three villages waiting on parcels, each with a marked drop field. */
  buildDrops() {
    const villages = ['Desa Ombak', 'Desa Padi', 'Desa Karang'];
    const at = [8400, 16800, 24600];
    return at.map((s, index) => ({
      name: villages[index],
      s,
      x: routeCentre(s) + (index % 2 === 0 ? 90 : -90),
      done: false,
    }));
  }

  buildClouds() {
    const clouds = [];
    const rng = makeRng(this.seed + 173);
    for (let i = 0; i < WORLD.cloudCount; i += 1) {
      clouds.push({
        s: rng() * ROUTE_LENGTH,
        x: (rng() * 2 - 1) * WORLD.corridorHalf,
        y: 250 + rng() * 150,
        scale: 50 + rng() * 90,
        drift: 0.4 + rng() * 0.8,
      });
    }
    return clouds;
  }

  /** Height of the ground, in metres, at route distance `s` and sideways `x`. */
  groundHeight(s, x) {
    const centre = routeCentre(s);
    const off = x - centre;
    const across = clamp(Math.abs(off) / WORLD.corridorHalf, 0, 1);
    // The valley floor is gentle; the sides rise into ridges.
    const floor = WORLD.valleyFloor + this.hills(s) * 14 + this.hills(s * 0.37 + 500) * 8;
    const wall = Math.pow(across, 2.2) * WORLD.ridgeHeight;
    const ridgeNoise = this.ridges(s * 0.5 + Math.abs(off) * 0.4) * 46 * across;
    // The river carves a shallow channel near the valley centre.
    const riverX = centre + this.riverWander(s) * 130;
    const riverDip = Math.max(0, 1 - Math.abs(x - riverX) / 46) * 7;
    return Math.max(2, floor + wall + ridgeNoise - riverDip);
  }

  /** The strip the plane is over right now, or null when it is not over one. */
  stripAt(s, x) {
    for (const strip of this.strips) {
      if (s >= strip.start && s <= strip.end && Math.abs(x - strip.centre) <= 90) return strip;
    }
    return null;
  }

  /** True when the point is tarmac: on a strip and inside its width. */
  onTarmac(s, x) {
    const strip = this.stripAt(s, x);
    if (!strip) return false;
    return Math.abs(x - strip.centre) <= 13;
  }

  /** Colour of the ground at a point, by height, patchiness and the river. */
  groundColour(s, x) {
    const h = this.groundHeight(s, x);
    const centre = routeCentre(s);
    const riverX = centre + this.riverWander(s) * 130;
    if (Math.abs(x - riverX) < 28 && h < 26) return '#2e6f8e';
    if (h < 20) return '#d9b380';
    if (h > 260) return '#e8e4da';
    if (h > 170) return '#6b5a52';
    const patch = this.patch(x, s);
    if (patch > 0.45) return '#2f6b3a';
    if (patch > 0.12) return '#5d8a4a';
    if (patch > -0.2) return (Math.floor(s / 260) + Math.floor(x / 260)) % 2 === 0 ? '#7fae56' : '#c2a95c';
    return '#5d8a4a';
  }

  /** The next ring the pilot has not passed yet, or null when the route is done. */
  nextRing() {
    for (const ring of this.rings) if (!ring.passed) return ring;
    return null;
  }

  reset() {
    for (const ring of this.rings) {
      ring.passed = false;
      ring.centrePass = false;
    }
    for (const drop of this.drops) drop.done = false;
  }
}

export { ROUTE_LENGTH };
