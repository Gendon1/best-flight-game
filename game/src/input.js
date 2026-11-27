// Keyboard and mouse state, plus the clickable buttons the menus register.
// The game reads this one object; nothing else touches the DOM events.
// Mouse positions are stored in the game's logical 1280x720 space, so the
// buttons the renderer registers line up with the pointer at any window size.

import { VIEW } from './config.js';
export const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  throttleUp: ['ShiftLeft', 'ShiftRight', 'KeyE'],
  throttleDown: ['ControlLeft', 'ControlRight', 'KeyQ'],
  gear: ['KeyG'],
  flaps: ['KeyF'],
  drop: ['Space'],
  pause: ['KeyP', 'Escape'],
  restart: ['KeyR'],
  mute: ['KeyM'],
  confirm: ['Enter'],
};

const ACTION_BY_CODE = {};
for (const [action, codes] of Object.entries(KEYS)) {
  for (const code of codes) ACTION_BY_CODE[code] = action;
}

export class Input {
  constructor(canvas) {
    this.held = new Set();
    this.pressed = new Set(); // actions pressed since the last frame was read
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    this.clicked = false; // a click since the last frame was read
    this.buttons = []; // {x, y, w, h, onClick} registered by the renderer each frame
    this.steerX = 0; // -1..1, mouse offset from screen centre while steering
    this.steering = false; // mouse held down in flight steers the plane

    canvas.addEventListener('keydown', (event) => {
      const action = ACTION_BY_CODE[event.code];
      if (action) {
        event.preventDefault();
        if (!this.held.has(action)) this.pressed.add(action);
        this.held.add(action);
      }
    });
    canvas.addEventListener('keyup', (event) => {
      const action = ACTION_BY_CODE[event.code];
      if (action) this.held.delete(action);
    });
    canvas.addEventListener('blur', () => this.held.clear());
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = ((event.clientX - rect.left) / rect.width) * VIEW.width;
      this.mouseY = ((event.clientY - rect.top) / rect.height) * VIEW.height;
    });
    canvas.addEventListener('mousedown', (event) => {
      this.mouseDown = true;
      this.steering = true;
      const rect = canvas.getBoundingClientRect();
      this.mouseX = ((event.clientX - rect.left) / rect.width) * VIEW.width;
      this.mouseY = ((event.clientY - rect.top) / rect.height) * VIEW.height;
    });
    canvas.addEventListener('mouseup', () => {
      this.mouseDown = false;
      this.steering = false;
      this.clicked = true;
    });
    canvas.tabIndex = 0;
  }

  /** True while the action's key is held down. */
  down(action) {
    return this.held.has(action);
  }

  /** True once, on the frame the action's key went down. */
  wasPressed(action) {
    return this.pressed.has(action);
  }

  /** -1, 0 or 1 from a pair of held keys. */
  axis(negative, positive) {
    return (this.held.has(positive) ? 1 : 0) - (this.held.has(negative) ? 1 : 0);
  }

  /** Register a button for this frame; clicks on it fire onClick. */
  addButton(x, y, w, h, onClick) {
    this.buttons.push({ x, y, w, h, onClick });
  }

  /** Call at the end of each frame: fires clicks, then clears one-shot state. */
  endFrame() {
    if (this.clicked) {
      for (const button of this.buttons) {
        if (
          this.mouseX >= button.x &&
          this.mouseX <= button.x + button.w &&
          this.mouseY >= button.y &&
          this.mouseY <= button.y + button.h
        ) {
          button.onClick();
          break;
        }
      }
    }
    this.buttons.length = 0;
    this.pressed.clear();
    this.clicked = false;
    // Mouse steering: how far the pointer sits from the centre, as -1..1.
    this.steerX = 0;
  }

  /** Refresh the mouse-steer value from the pointer's logical position. */
  updateSteer(width) {
    if (!this.steering) {
      this.steerX = 0;
      return;
    }
    this.steerX = Math.max(-1, Math.min(1, (this.mouseX - width / 2) / (width / 3)));
  }
}
