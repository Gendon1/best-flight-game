// Sky Courier: Kepulauan Run — every tunable number lives here so the flight model,
// the missions and the renderer all agree on one set of facts.

export const VIEW = {
  width: 1280,
  height: 720,
  horizon: 0.42, // fraction of the screen height where the horizon sits
  focal: 620, // perspective focal length, in pixels
  far: 2600, // metres ahead the ground strips reach
  near: 40, // metres ahead the nearest strip sits
};

export const PLANE = {
  cruiseSpeed: 62, // m/s, the speed the throttle naturally holds
  maxSpeed: 96,
  stallSpeed: 24, // below this the wing stops flying and the plane sinks
  maxPitch: 16, // degrees of climb or dive the stick commands
  maxRoll: 52, // degrees of bank the stick commands
  turnRate: 0.55, // how fast bank turns the nose, rad/s at full bank
  climbRate: 9.5, // m/s of climb at full throttle and best climb speed
  sinkRate: 6.0, // m/s of sink with the throttle closed
  accel: 10, // m/s^2 the engine adds at full throttle
  drag: 0.055, // speed lost per second, proportional to speed squared
  fuelBurn: 0.55, // percent of the tank per second at full throttle
  fuelIdle: 0.12, // percent per second at idle
  runwayWidth: 26, // metres of tarmac the strips offer
  gearSpeedMax: 55, // m/s: faster than this with the gear down rattles the airframe
};

export const WORLD = {
  seed: 20261126,
  corridorHalf: 700, // metres either side of the route the valley stays flyable
  routeSwing: 260, // metres the valley centre weaves side to side
  hillHeight: 90, // metres of rolling hill above the valley floor
  ridgeHeight: 320, // metres the side ridges rise
  valleyFloor: 12, // metres, the lowest the valley floor sits
  cloudCount: 26,
  ringRadius: 16, // metres, the rings the pilot threads
};

// Sunset palette, one style for sky, sea, land and instruments.
export const PALETTE = {
  skyTop: '#232c52',
  skyMid: '#7a5a8e',
  skyLow: '#e08a4c',
  horizonGlow: '#f7c873',
  sunCore: '#ffe9a8',
  sunGlow: '#ff9e57',
  sea: '#2e6f8e',
  seaDeep: '#1d4a68',
  sand: '#d9b380',
  grass: '#5d8a4a',
  fieldA: '#7fae56',
  fieldB: '#c2a95c',
  forest: '#2f6b3a',
  rock: '#6b5a52',
  snow: '#e8e4da',
  tarmac: '#3c3f46',
  tarmacLine: '#f2e9c9',
  ring: '#ffd94a',
  ringGlow: '#ff8c2e',
  hudInk: '#ffe9b0',
  hudDim: '#b9c4d6',
  panel: 'rgba(12, 18, 38, 0.72)',
  panelEdge: 'rgba(255, 233, 176, 0.45)',
};

// The three sorties. Each one names its own goal, its rings, its strips and its
// drop zones, so the same flight model plays three different games.
export const MISSIONS = [
  {
    id: 'rings',
    name: 'Ring Run',
    tagline: 'Thread twelve rings down the valley before the tank runs dry.',
    briefing:
      'Twelve glowing rings mark the old mail route through the Kepulauan valley. ' +
      'Fly through every one — a clean pass is 100 points, a centre pass is 150. ' +
      'Mind your throttle: full power drinks the tank, and a dry tank means gliding home.',
    rings: 12,
    fuel: 100,
    par: 150, // seconds the route should take at cruise
  },
  {
    id: 'hop',
    name: 'Island Hop',
    tagline: 'Put the Cendrawasih down softly on three island strips.',
    briefing:
      'Three strips, three islands, one little aeroplane. Line up on the tarmac, ' +
      'drop the gear, bleed the speed and flare before the wheels touch. ' +
      'A gentle touchdown scores high; a hard one bends the airframe and costs points.',
    strips: 3,
    fuel: 100,
    par: 210,
  },
  {
    id: 'courier',
    name: 'Courier Dash',
    tagline: 'Drop parcels on three villages, low and slow, against the clock.',
    briefing:
      'The villages of the outer islands are waiting on parcels. Fly low over each ' +
      'marked drop zone — under 60 metres, under 50 m/s — and release with Space. ' +
      'Three good drops before the clock runs out wins the contract.',
    drops: 3,
    fuel: 100,
    par: 180,
  },
];

export const SCORE = {
  ringClean: 100,
  ringCentre: 150,
  landingSoft: 300,
  landingOk: 180,
  landingHard: 60,
  dropGood: 200,
  dropLate: 80,
  timeBonusPerSecond: 5,
};
