// The three sorties as playable state: what the pilot must do next, what it is
// worth, and when the sortie is won, lost or simply over.

import { MISSIONS, SCORE } from './config.js';
import { FLIGHT } from './plane.js';

export class Mission {
  constructor(definition) {
    this.def = definition;
    this.reset();
  }

  reset() {
    this.score = 0;
    this.elapsed = 0;
    this.ringsHit = 0;
    this.landings = 0;
    this.dropsHit = 0;
    this.nextStripIndex = 0;
    this.message = '';
    this.messageTime = 0;
    this.finished = false;
    this.won = false;
    this.endReason = '';
    this.bestStreak = 0;
  }

  /** The strip the Island Hop wants next, or null when the hop is done. */
  nextStrip(terrain) {
    if (this.nextStripIndex >= terrain.strips.length) return null;
    return terrain.strips[this.nextStripIndex];
  }

  /** The drop zone the Courier Dash wants next, or null when all are done. */
  nextDrop(terrain) {
    for (const drop of terrain.drops) if (!drop.done) return drop;
    return null;
  }

  say(text, seconds = 3.2) {
    this.message = text;
    this.messageTime = seconds;
  }

  /** One frame of mission logic: rings, drops, landings, fuel and the clock. */
  step(dt, plane, terrain, sounds, events) {
    if (this.finished) return;
    this.elapsed += dt;
    if (this.messageTime > 0) this.messageTime -= dt;

    if (events.fuelEmpty) {
      this.say('Fuel empty — glide her down gently!', 4);
      sounds.alarm();
    }

    if (this.def.id === 'rings') this.stepRings(plane, terrain, sounds);
    if (this.def.id === 'hop') this.stepHop(plane, terrain, sounds, events);
    if (this.def.id === 'courier') this.stepCourier(plane, terrain, sounds);

    // Out of fuel and on the ground with nowhere to go ends the sortie.
    if (plane.fuel <= 0 && plane.mode === FLIGHT.LANDED && !this.finished) {
      this.finish(false, 'Out of fuel on the ground');
    }
    // Damage writes the plane off.
    if (plane.damage >= 100 && plane.mode === FLIGHT.CRASHED) {
      this.finish(false, plane.crashCause || 'The Cendrawasih is a write-off');
    }
    // Over the par time with the goal unmet ends the courier's contract.
    if (this.def.id === 'courier' && this.elapsed > this.def.par + 90 && !this.finished) {
      this.finish(false, 'The contract window closed');
    }
  }

  stepRings(plane, terrain, sounds) {
    const ring = terrain.nextRing();
    if (!ring) {
      const bonus = Math.max(0, Math.round((this.def.par - this.elapsed) * SCORE.timeBonusPerSecond));
      this.score += bonus;
      this.finish(true, `All twelve rings threaded — time bonus +${bonus}`);
      return;
    }
    // Crossing the ring's distance with the plane inside its circle scores.
    if (plane.s >= ring.s - 6 && plane.s < ring.s + 30 && !ring.passed) {
      const dx = plane.x - ring.x;
      const dy = plane.y - ring.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      if (distance < 16) {
        ring.passed = true;
        const centre = distance < 6;
        ring.centrePass = centre;
        this.ringsHit += 1;
        this.score += centre ? SCORE.ringCentre : SCORE.ringClean;
        this.say(
          centre ? `Centre pass! +${SCORE.ringCentre}` : `Ring ${this.ringsHit} of 12 — +${SCORE.ringClean}`,
          2.4,
        );
        sounds.ringChime(centre);
      }
    }
    // Flying past a ring unflown is a miss, not a disaster.
    if (plane.s > ring.s + 60 && !ring.passed) {
      ring.passed = true;
      this.say(`Missed a ring — the next one is ahead`, 2.4);
      sounds.alarm();
    }
  }

  stepHop(plane, terrain, sounds, events) {
    if (events.landed && plane.landedStrip) {
      const wanted = this.nextStrip(terrain);
      if (wanted && plane.landedStrip === wanted) {
        const quality = events.landingQuality;
        const points = quality === 'soft' ? SCORE.landingSoft : quality === 'ok' ? SCORE.landingOk : SCORE.landingHard;
        this.score += points;
        this.landings += 1;
        this.nextStripIndex += 1;
        this.say(
          quality === 'soft'
            ? `Butter smooth on ${wanted.name} — +${points}`
            : quality === 'ok'
              ? `Down safe on ${wanted.name} — +${points}`
              : `Down, but hard, on ${wanted.name} — +${points}`,
          3.2,
        );
        sounds.thud();
        plane.fuel = 100; // the strip crew refuels the plane
        if (this.nextStripIndex >= terrain.strips.length) {
          const bonus = Math.max(0, Math.round((this.def.par - this.elapsed) * SCORE.timeBonusPerSecond));
          this.score += bonus;
          this.finish(true, `All three strips visited — time bonus +${bonus}`);
        } else {
          // Taking off again: back in the air from the strip.
          plane.mode = FLIGHT.FLYING;
          plane.onGround = false;
          plane.y = terrain.groundHeight(plane.s, plane.x) + 2;
          plane.speed = 40;
          plane.throttle = 0.7;
        }
      } else {
        this.say('Wrong strip — the hop wants the next one down the valley', 3);
      }
    }
    if (events.stopped && plane.mode === FLIGHT.LANDED) {
      // Rolled to a stop on a strip: stand by for the next leg.
      this.say('Parked. Press R to fly the next leg.', 4);
    }
  }

  stepCourier(plane, terrain, sounds) {
    const drop = this.nextDrop(terrain);
    if (!drop) {
      const bonus = Math.max(0, Math.round((this.def.par - this.elapsed) * SCORE.timeBonusPerSecond));
      this.score += bonus;
      this.finish(true, `Every parcel delivered — time bonus +${bonus}`);
      return;
    }
    // A drop counts when the pilot releases low and slow over the marked field.
    if (plane.dropPressed) {
      plane.dropPressed = false;
      const over = Math.abs(plane.s - drop.s) < 160 && Math.abs(plane.x - drop.x) < 120;
      const low = plane.y < 75;
      const slow = plane.speed < 52;
      if (over && low && slow) {
        drop.done = true;
        this.dropsHit += 1;
        this.score += SCORE.dropGood;
        this.say(`Parcel away over ${drop.name} — +${SCORE.dropGood}`, 2.6);
        sounds.dropChime();
      } else if (over) {
        this.say('Too high or too fast for a drop — come in low and slow', 2.6);
        sounds.alarm();
      } else {
        this.say('Nothing below but valley — the drop field is marked with smoke', 2.6);
      }
    }
    // The next village is always marked with a smoke column the pilot can see.
  }

  finish(won, reason) {
    this.finished = true;
    this.won = won;
    this.endReason = reason;
  }

  /** Short objective line for the HUD banner. */
  objective(terrain, plane) {
    if (this.def.id === 'rings') {
      const ring = terrain.nextRing();
      if (!ring) return 'Route complete';
      const ahead = Math.max(0, Math.round(ring.s - plane.s));
      return `Ring ${this.ringsHit + 1} of 12 — ${ahead} m ahead`;
    }
    if (this.def.id === 'hop') {
      const strip = this.nextStrip(terrain);
      if (!strip) return 'Hop complete';
      const ahead = Math.max(0, Math.round(strip.start - plane.s));
      return `Land on ${strip.name} — ${ahead} m down the valley`;
    }
    const drop = this.nextDrop(terrain);
    if (!drop) return 'All parcels delivered';
    const ahead = Math.max(0, Math.round(drop.s - plane.s));
    return `Drop over ${drop.name} — ${ahead} m ahead, low and slow`;
  }
}

export function missionById(id) {
  const def = MISSIONS.find((mission) => mission.id === id) || MISSIONS[0];
  return new Mission(def);
}
