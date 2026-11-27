// Sky Courier: Kepulauan Run — the loop, the screens and the wiring.
// Title → briefing → flying → pause / debrief, plus the ?shot= scenes that
// render a fixed moment of a real flight for the screenshots.

import { MISSIONS, VIEW } from './config.js';
import { Input } from './input.js';
import { PlaneState } from './plane.js';
import { Terrain } from './terrain.js';
import { missionById } from './missions.js';
import { Renderer } from './render.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';

export const STEP = 1 / 60;

const SCREENS = {
  TITLE: 'title',
  BRIEFING: 'briefing',
  PLAY: 'play',
  PAUSE: 'pause',
  OVER: 'over',
};

const BEST_KEY = 'sky-courier-best';

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.input = new Input(canvas);
    this.renderer = new Renderer(canvas);
    this.terrain = new Terrain();
    this.plane = new PlaneState();
    this.mission = missionById('rings');
    this.sounds = new SoundBank();
    this.screen = SCREENS.TITLE;
    this.best = this.loadBest();
    this.accumulator = 0;
    this.lastTime = 0;
    this.shotMode = null;
    this.vistaTime = 0;
    this.statusEl = document.getElementById('status');
  }

  loadBest() {
    try {
      return Number(window.localStorage.getItem(BEST_KEY) || 0) || 0;
    } catch (error) {
      return 0;
    }
  }

  saveBest() {
    if (this.mission.score > this.best) {
      this.best = this.mission.score;
      try {
        window.localStorage.setItem(BEST_KEY, String(this.best));
      } catch (error) {
        // A best score that cannot be saved is still shown this session.
      }
    }
  }

  startMission(id) {
    this.terrain.reset();
    this.plane.reset();
    this.mission = missionById(id);
    this.mission.reset();
    this.plane.fuel = this.mission.def.fuel;
    this.screen = SCREENS.PLAY;
    this.sounds.resume();
    this.announce(`${this.mission.def.name}. ${this.mission.def.tagline}`);
  }

  announce(text) {
    if (this.statusEl) this.statusEl.textContent = text;
  }

  frame(timestamp) {
    const dt = Math.min(0.1, (timestamp - this.lastTime) / 1000 || STEP);
    this.lastTime = timestamp;
    this.accumulator += dt;
    while (this.accumulator >= STEP) {
      this.update(STEP);
      this.accumulator -= STEP;
    }
    this.draw();
    this.input.endFrame();
    requestAnimationFrame((t) => this.frame(t));
  }

  update(dt) {
    const input = this.input;
    this.vistaTime += dt;
    input.updateSteer(this.renderer.width);

    if (input.wasPressed('mute')) {
      this.sounds.muted = !this.sounds.muted;
    }

    if (this.screen === SCREENS.TITLE) {
      this.sounds.update(0, 0, false);
      return;
    }
    if (this.screen === SCREENS.BRIEFING) return;
    if (this.screen === SCREENS.PAUSE) {
      if (input.wasPressed('pause') || input.wasPressed('confirm')) this.screen = SCREENS.PLAY;
      return;
    }
    if (this.screen === SCREENS.OVER) {
      if (input.wasPressed('restart')) this.startMission(this.mission.def.id);
      return;
    }

    // Playing.
    if (input.wasPressed('pause')) {
      this.screen = SCREENS.PAUSE;
      return;
    }
    if (input.wasPressed('restart')) {
      this.startMission(this.mission.def.id);
      return;
    }
    if (input.wasPressed('gear')) {
      this.plane.gearDown = !this.plane.gearDown;
      this.sounds.blip(this.plane.gearDown ? 520 : 380, 0.12, 0.12);
    }
    if (input.wasPressed('flaps')) {
      this.plane.flaps = !this.plane.flaps;
      this.sounds.blip(this.plane.flaps ? 620 : 460, 0.12, 0.12);
    }
    if (input.wasPressed('drop')) this.plane.dropPressed = true;

    const stick = {
      pitch: -input.axis('down', 'up'),
      roll: input.axis('left', 'right'),
      throttle: input.axis('throttleDown', 'throttleUp'),
      mouse: input.steerX,
    };
    const events = {};
    this.plane.step(dt, stick, this.terrain, events);
    this.mission.step(dt, this.plane, this.terrain, this.sounds, events);
    this.sounds.update(this.plane.throttle, this.plane.speed, this.plane.mode === 'flying');

    if (this.plane.mode === 'crashed' && !this.mission.finished) {
      this.sounds.crash();
      this.mission.finish(false, this.plane.crashCause || 'The Cendrawasih is a write-off');
    }
    if (this.mission.finished) {
      this.saveBest();
      this.screen = SCREENS.OVER;
      this.announce(this.mission.won ? 'Sortie complete. Score ' + this.mission.score : 'Sortie over. ' + this.mission.endReason);
    }
  }

  /** The vista behind the title: a slow drift down the valley at sunset. */
  drawVista() {
    const ghost = new PlaneState();
    ghost.s = 1200 + this.vistaTime * 26;
    ghost.x = 0;
    ghost.y = 150 + Math.sin(this.vistaTime * 0.11) * 18;
    ghost.pitch = 0;
    ghost.roll = Math.sin(this.vistaTime * 0.23) * 6;
    const renderer = this.renderer;
    renderer.drawSky(980, 250);
    renderer.drawDistantRidges(this.vistaTime);
    renderer.drawGround(ghost, this.terrain);
    renderer.drawClouds(ghost, this.terrain, this.vistaTime);
    renderer.drawVignette();
  }

  draw() {
    const renderer = this.renderer;
    const rect = this.canvas.getBoundingClientRect();
    renderer.resize(rect.width, rect.height);
    renderer.begin();
    const time = this.vistaTime;

    if (this.screen === SCREENS.TITLE) {
      this.drawVista();
      renderer.drawTitle(this.best, MISSIONS, this.input, (id) => {
        this.mission = missionById(id);
        this.screen = SCREENS.BRIEFING;
        this.sounds.resume();
      });
      return;
    }
    if (this.screen === SCREENS.BRIEFING) {
      this.drawVista();
      renderer.drawBriefing(
        this.mission,
        this.input,
        () => this.startMission(this.mission.def.id),
        () => {
          this.screen = SCREENS.TITLE;
        },
      );
      return;
    }

    // In flight, paused or debriefed: the world is always behind the panels.
    const sunX = 980 - this.plane.heading * 2;
    renderer.drawSky(sunX, 250);
    renderer.drawDistantRidges(time);
    renderer.drawGround(this.plane, this.terrain);
    renderer.drawDropSmoke(this.plane, this.terrain, time);
    renderer.drawClouds(this.plane, this.terrain, time);
    renderer.drawRings(this.plane, this.terrain, time);
    if (this.plane.mode !== 'crashed') renderer.drawPlane(this.plane, time);
    renderer.drawVignette();
    renderer.drawCompass(this.plane.compassHeading());
    renderer.drawAirspeed(this.plane);
    renderer.drawAltitude(this.plane, this.terrain);
    renderer.drawAttitude(this.plane);
    renderer.drawThrottleFuel(this.plane);
    renderer.drawObjective(this.mission, this.terrain, this.plane);
    renderer.drawWarnings(this.plane, this.mission, time);
    renderer.drawMessage(this.mission);

    if (this.plane.mode === 'crashed' && this.screen === SCREENS.PLAY) {
      renderer.drawCrashBanner(this.plane);
    }
    if (this.screen === SCREENS.PAUSE) {
      renderer.drawPause(
        this.input,
        () => {
          this.screen = SCREENS.PLAY;
        },
        () => this.startMission(this.mission.def.id),
        () => {
          this.screen = SCREENS.TITLE;
        },
      );
    }
    if (this.screen === SCREENS.OVER) {
      renderer.drawDebrief(
        this.mission,
        this.best,
        this.input,
        () => this.startMission(this.mission.def.id),
        () => {
          this.screen = SCREENS.TITLE;
        },
      );
    }
  }
}

/** Boot: normal play, or one fixed screenshot scene when ?shot= is given. */
function boot() {
  const canvas = document.getElementById('game');
  const game = new Game(canvas);
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot) {
    game.shotMode = shot;
    const screen = stageShot(shot, game);
    game.screen = screen === 'title' ? SCREENS.TITLE : SCREENS.PLAY;
    // A shot is a still: draw once, at the game's fixed stage size.
    game.draw();
    document.title = 'Sky Courier — shot ' + shot;
    return;
  }
  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    game.renderer.resize(rect.width, rect.height);
  };
  window.addEventListener('resize', resize);
  resize();
  canvas.focus();
  requestAnimationFrame((t) => game.frame(t));
}

boot();
