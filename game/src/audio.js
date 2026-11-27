// All sound is synthesised with the Web Audio API — no audio files, no network.
// An engine hum that follows the throttle, wind that follows the airspeed, and
// short chimes, thuds and alarms for the moments that matter.

export class SoundBank {
  constructor() {
    this.context = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windSource = null;
    this.windGain = null;
    this.windFilter = null;
  }

  /** Build the graph lazily, on the first user gesture that allows it. */
  ensure() {
    if (this.context || typeof window === 'undefined') return;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.context = new Ctor();
      // Engine: two detuned saws through a low-pass, quiet until the throttle opens.
      this.engineOsc = this.context.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      const second = this.context.createOscillator();
      second.type = 'sawtooth';
      second.frequency.value = 55.7;
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      this.engineGain = this.context.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter);
      second.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.context.destination);
      this.engineOsc.start();
      second.start();
      this.engineSecond = second;
      // Wind: looped noise through a band-pass, louder and brighter with speed.
      const length = this.context.sampleRate * 2;
      const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      this.windSource = this.context.createBufferSource();
      this.windSource.buffer = buffer;
      this.windSource.loop = true;
      this.windFilter = this.context.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 600;
      this.windGain = this.context.createGain();
      this.windGain.gain.value = 0;
      this.windSource.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.context.destination);
      this.windSource.start();
    } catch (error) {
      this.context = null;
    }
  }

  resume() {
    this.ensure();
    if (this.context && this.context.state === 'suspended') {
      this.context.resume().catch(() => {});
    }
  }

  /** Call every frame: engine note follows throttle, wind follows airspeed. */
  update(throttle, speed, airborne) {
    if (!this.context || this.muted) {
      if (this.engineGain) this.engineGain.gain.value = 0;
      if (this.windGain) this.windGain.gain.value = 0;
      return;
    }
    const t = this.context.currentTime;
    const rpm = 48 + throttle * 62;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineSecond.frequency.setTargetAtTime(rpm * 1.013, t, 0.08);
    this.engineGain.gain.setTargetAtTime(airborne ? 0.05 + throttle * 0.075 : 0.02, t, 0.1);
    const wind = Math.max(0, (speed - 18) / 80);
    this.windGain.gain.setTargetAtTime(wind * 0.11, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(420 + wind * 900, t, 0.15);
  }

  /** A short tone with a quick decay, for chimes and alarms. */
  blip(frequency, duration, volume, type = 'sine') {
    if (!this.context || this.muted) return;
    try {
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      osc.type = type;
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, this.context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.context.currentTime + duration);
      osc.connect(gain);
      gain.connect(this.context.destination);
      osc.start();
      osc.stop(this.context.currentTime + duration + 0.02);
    } catch (error) {
      // A failed blip is never worth crashing the game over.
    }
  }

  ringChime(centre) {
    this.blip(880, 0.18, 0.16);
    setTimeout(() => this.blip(centre ? 1318 : 1108, 0.3, 0.16), 70);
  }

  dropChime() {
    this.blip(659, 0.15, 0.16);
    setTimeout(() => this.blip(988, 0.28, 0.16), 80);
  }

  thud() {
    this.blip(70, 0.25, 0.3, 'triangle');
  }

  alarm() {
    this.blip(440, 0.12, 0.14, 'square');
    setTimeout(() => this.blip(440, 0.12, 0.14, 'square'), 160);
  }

  crash() {
    if (!this.context || this.muted) return;
    this.blip(90, 0.5, 0.3, 'sawtooth');
    setTimeout(() => this.blip(55, 0.7, 0.25, 'sawtooth'), 120);
  }
}
