// The Cendrawasih's flight model: throttle, pitch, roll and the air's answer.
// It is deliberately forgiving — a bush plane, not a fighter — but it still stalls,
// still drinks fuel at full power, and still punishes a landing taken too fast.

import { PLANE } from './config.js';
import { clamp, lerp } from './random.js';
import { routeCentre, routeTurn } from './terrain.js';

export const FLIGHT = {
  FLYING: 'flying',
  LANDED: 'landed',
  CRASHED: 'crashed',
};

export class PlaneState {
  constructor() {
    this.reset();
  }

  reset() {
    this.s = 400; // metres down the route
    this.x = routeCentre(400);
    this.y = 120; // metres above sea level
    this.speed = 58; // m/s
    this.pitch = 0; // degrees, positive climbs
    this.roll = 0; // degrees, positive banks right
    this.heading = 0; // degrees off the valley's direction
    this.throttle = 0.62;
    this.fuel = 100;
    this.damage = 0;
    this.gearDown = false;
    this.flaps = false;
    this.mode = FLIGHT.FLYING;
    this.verticalSpeed = 0;
    this.groundSpeed = 0;
    this.onGround = false;
    this.landedStrip = null;
    this.crashCause = '';
    this.touchdownRate = 0; // m/s of sink at the last touchdown
    this.time = 0;
  }

  /**
   * One fixed step of flight. `stick` carries pitch (-1..1), roll (-1..1) and
   * throttle changes; `terrain` answers ground height and strips.
   */
  step(dt, stick, terrain, events) {
    this.time += dt;
    if (this.mode === FLIGHT.CRASHED) return;

    // Throttle: Shift opens it, Ctrl closes it, gently.
    this.throttle = clamp(this.throttle + stick.throttle * dt * 0.55, 0, 1);

    // The stick commands pitch and roll; the airframe answers smoothly, not instantly.
    const targetPitch = stick.pitch * PLANE.maxPitch;
    const targetRoll = stick.roll * PLANE.maxRoll + stick.mouse * 30;
    this.pitch = lerp(this.pitch, targetPitch, Math.min(1, dt * 3.2));
    this.roll = lerp(this.roll, targetRoll, Math.min(1, dt * 3.6));

    // Bank turns the nose; the valley itself turns too, so the heading is relative.
    const turn = Math.sin((this.roll * Math.PI) / 180) * PLANE.turnRate;
    this.heading = clamp(this.heading + turn * dt * 57.3, -60, 60);
    const valleyTurn = routeTurn(this.s) * 57.3;
    const headingRad = ((this.heading + valleyTurn) * Math.PI) / 180;

    // Speed: the engine pushes, drag pulls, climbing costs speed, diving gives it back.
    const thrust = this.throttle * PLANE.accel;
    const drag = PLANE.drag * this.speed * (this.speed / 60);
    const climbCost = Math.sin((this.pitch * Math.PI) / 180) * 9.8 * 0.9;
    const flapDrag = this.flaps ? 3.2 : 0;
    this.speed = clamp(this.speed + (thrust - drag - climbCost - flapDrag) * dt, 0, PLANE.maxSpeed);

    // Lift: below stall speed the wing gives up and the plane sinks.
    const stalled = this.speed < PLANE.stallSpeed;
    const pitchRad = (this.pitch * Math.PI) / 180;
    let climb = Math.sin(pitchRad) * this.speed;
    if (stalled) climb = -PLANE.sinkRate * 1.6;
    if (!this.onGround) climb += this.verticalSpeed * 0.2;
    this.verticalSpeed = lerp(this.verticalSpeed, climb, Math.min(1, dt * 2.5));

    // Wind gusts push the plane sideways, stronger the higher it flies.
    const gust = Math.sin(this.time * 0.7) * 0.6 + Math.sin(this.time * 1.9 + 2) * 0.4;
    const gustPush = gust * clamp(this.y / 220, 0, 1) * 3.2;

    const forward = this.speed * dt;
    this.s += forward * Math.cos(headingRad);
    this.x += forward * Math.sin(headingRad) + gustPush * dt;
    this.y += this.verticalSpeed * dt;

    // Fuel: full throttle drinks, idle sips; an empty tank means a glider.
    const burn = lerp(PLANE.fuelIdle, PLANE.fuelBurn, this.throttle);
    this.fuel = Math.max(0, this.fuel - burn * dt);
    if (this.fuel <= 0 && this.throttle > 0) {
      this.throttle = 0;
      if (events) events.fuelEmpty = true;
    }

    // Gear down too fast rattles the airframe.
    if (this.gearDown && this.speed > PLANE.gearSpeedMax) {
      this.damage = Math.min(100, this.damage + dt * 2.5);
    }

    this.checkGround(terrain, events, dt);
  }

  /** Touchdown, landing or crash, decided by where and how the wheels meet the ground. */
  checkGround(terrain, events, dt) {
    const ground = terrain.groundHeight(this.s, this.x);
    if (this.y > ground + 0.6) {
      this.onGround = false;
      return;
    }
    this.y = ground;
    this.onGround = true;
    this.touchdownRate = -this.verticalSpeed;
    const tarmac = terrain.onTarmac(this.s, this.x);
    const strip = terrain.stripAt(this.s, this.x);
    const sink = this.touchdownRate;
    const tooFast = this.speed > 46;
    const tooSlow = this.speed < 18;

    if (this.mode === FLIGHT.LANDED) {
      // Rolling out: brakes and drag slow the plane to a stop.
      this.speed = Math.max(0, this.speed - dt * 9);
      this.verticalSpeed = 0;
      if (this.speed <= 0.5 && events) events.stopped = true;
      return;
    }

    if (tarmac && sink < 5.5 && !tooFast && !tooSlow) {
      // A landing: the softer the touchdown, the kinder the score.
      this.mode = FLIGHT.LANDED;
      this.landedStrip = strip;
      this.verticalSpeed = 0;
      this.groundSpeed = this.speed;
      if (events) {
        events.landed = true;
        events.landingQuality = sink < 1.6 ? 'soft' : sink < 3.4 ? 'ok' : 'hard';
      }
      if (sink > 3.4) this.damage = Math.min(100, this.damage + 14);
      return;
    }

    // Anything else that meets the ground is a crash.
    this.mode = FLIGHT.CRASHED;
    this.verticalSpeed = 0;
    if (events) {
      events.crashed = true;
      if (!tarmac && strip) this.crashCause = 'Ran off the strip into the rough';
      else if (sink >= 5.5) this.crashCause = 'Came down far too hard';
      else if (tooFast) this.crashCause = 'Touched down far too fast';
      else if (tooSlow) this.crashCause = 'Stalled onto the ground';
      else this.crashCause = 'Flew into the terrain';
    }
    this.damage = 100;
  }

  /** Heading across the ground, in degrees, for the compass tape. */
  compassHeading() {
    const valley = routeTurn(this.s) * 57.3;
    let heading = (this.heading + valley + 360) % 360;
    return heading;
  }

  /** Knots and feet, the numbers a pilot's instruments actually show. */
  knots() {
    return Math.round(this.speed * 1.944);
  }

  feet() {
    return Math.round(this.y * 3.281);
  }
}
