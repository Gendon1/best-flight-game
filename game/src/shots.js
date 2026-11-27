// The screenshot scenes behind ?shot=cover|rings|landing|title. Each one plays
// the real game forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot, so the frame is what a short flight really looks like
// and the same seed always gives the same frame.

const SAMPLE = 1 / 60;

/**
 * A gentle pilot: steer toward the next ring or strip, hold a sensible
 * altitude, keep the throttle near cruise.
 */
export function autopilot(plane, terrain, mission, targetAltitude) {
  const stick = { pitch: 0, roll: 0, throttle: 0, mouse: 0 };
  let targetX = plane.x;
  let targetY = targetAltitude;
  const ring = terrain.nextRing();
  if (mission.def.id === 'rings' && ring) {
    targetX = ring.x;
    targetY = ring.y;
  }
  if (mission.def.id === 'hop') {
    const strip = mission.nextStrip(terrain);
    if (strip) {
      targetX = strip.centre;
      targetY = plane.s > strip.start - 1400 ? 60 : 130;
    }
  }
  if (mission.def.id === 'courier') {
    const drop = mission.nextDrop(terrain);
    if (drop) {
      targetX = drop.x;
      targetY = 55;
    }
  }
  const dx = targetX - plane.x;
  const wantedRoll = Math.max(-0.35, Math.min(0.35, dx / 160));
  stick.roll = wantedRoll;
  const dy = targetY - plane.y;
  stick.pitch = Math.max(-1, Math.min(1, dy / 55));
  const wantedSpeed = 58;
  stick.throttle = plane.speed < wantedSpeed - 3 ? 0.5 : plane.speed > wantedSpeed + 3 ? -0.5 : 0;
  return stick;
}

/**
 * Run the named scene from a fresh world and return the screen to draw over it.
 * cover: mid-flight through the valley with a ring ahead.
 * rings: low through a ring, terrain close below.
 * landing: on final approach to the first strip, gear down.
 * title: the title vista, no flight at all.
 */
export function stageShot(name, game) {
  const { plane, terrain, mission } = game;
  terrain.reset();
  plane.reset();
  mission.reset();

  if (name === 'title') return 'title';

  if (name === 'landing') {
    // Start on final: lined up, gear down, slow, just above the valley floor.
    const strip = terrain.strips[0];
    plane.s = strip.start - 900;
    plane.x = strip.centre;
    plane.y = 95;
    plane.speed = 42;
    plane.throttle = 0.35;
    plane.gearDown = true;
    plane.flaps = true;
    for (let i = 0; i < 8 / SAMPLE; i += 1) {
      const stick = autopilot(plane, terrain, mission, 45);
      const events = {};
      plane.step(SAMPLE, stick, terrain, events);
    }
    mission.say('Final approach — Pulo Kencana strip ahead', 5);
    return 'play';
  }

  const seconds = name === 'rings' ? 40 : 30;
  const altitude = name === 'rings' ? 80 : 140;
  for (let i = 0; i < seconds / SAMPLE; i += 1) {
    const stick = autopilot(plane, terrain, mission, altitude);
    const events = {};
    plane.step(SAMPLE, stick, terrain, events);
    mission.step(SAMPLE, plane, terrain, game.sounds, events);
    if (plane.mode === 'crashed') break;
  }
  if (name === 'rings') mission.say('Thread the rings — a centre pass scores more', 5);
  return 'play';
}
