import { purrWave } from './purr';

/** How loud Mozi purrs with the slider all the way up. In the middle, where it starts, she stays below the tick of a button. */
const PURR = 0.022;

/** Every sound is synthesised here with WebAudio; there are no audio files. */
export class Sound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private beeper: { osc: OscillatorNode; gain: GainNode } | null = null;
  private purrer: GainNode | null = null;
  /** The "Mozi purring" setting, 0 to 1. */
  purring = 0.5;
  private volume = 0.7;
  private muted = false;

  /** Browsers only allow sound after a click, so this runs from the start button. */
  start() {
    if (this.ctx) return;
    this.ctx = new AudioContext();
    this.out = this.ctx.createGain();
    const limiter = this.ctx.createDynamicsCompressor();
    this.out.connect(limiter).connect(this.ctx.destination);
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.apply();
  }
  get ready() { return this.ctx?.state === 'running'; }
  setVolume(volume: number, muted: boolean) { this.volume = volume; this.muted = muted; this.apply(); }
  private apply() { if (this.out && this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02); }

  private tone(freq: number, seconds: number, { to = freq, type = 'sine' as OscillatorType, gain = 0.3, delay = 0, attack = 0.004 } = {}) {
    if (!this.ctx || !this.out) return;
    const t = this.ctx.currentTime + delay, osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t + seconds);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(g).connect(this.out);
    osc.start(t); osc.stop(t + seconds + 0.02);
  }
  private hiss(seconds: number, { freq, q = 1, gain = 0.3, delay = 0, type = 'bandpass', to = freq }: { freq: number; q?: number; gain?: number; delay?: number; type?: BiquadFilterType; to?: number }) {
    if (!this.ctx || !this.out || !this.noise) return;
    const t = this.ctx.currentTime + delay, src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    src.buffer = this.noise; src.loop = true;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + seconds);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    src.connect(f).connect(g).connect(this.out);
    src.start(t, Math.random() * 0.5); src.stop(t + seconds + 0.02);
  }

  tick() { this.tone(1900, 0.03, { gain: 0.06, type: 'triangle' }); }
  pick() { this.tone(420, 0.08, { to: 640, gain: 0.16, type: 'triangle' }); }
  drop() { this.tone(170, 0.12, { to: 80, gain: 0.4 }); this.hiss(0.05, { freq: 900, gain: 0.14 }); }
  /** Clip opening on the first terminal. */
  clipOpen() { this.hiss(0.03, { freq: 3200, gain: 0.2 }); this.tone(900, 0.05, { to: 1300, gain: 0.12, type: 'triangle' }); }
  /** Clip biting: the most heard sound in the game. */
  clipSnap() {
    this.hiss(0.025, { freq: 4200, gain: 0.35 });
    this.tone(1500, 0.05, { to: 700, gain: 0.2, type: 'triangle', delay: 0.012 });
    this.tone(260, 0.09, { to: 150, gain: 0.32, delay: 0.012 });
  }
  unclip() { this.tone(700, 0.07, { to: 320, gain: 0.16, type: 'triangle' }); this.hiss(0.04, { freq: 2600, gain: 0.12 }); }
  dial() { this.hiss(0.018, { freq: 2300, gain: 0.35, q: 3 }); this.tone(520, 0.03, { gain: 0.14, type: 'square' }); }
  suspense(seconds: number) {
    this.tone(90, seconds, { to: 380, gain: 0.16, type: 'sawtooth', attack: seconds * 0.8 });
    this.tone(180, seconds, { to: 764, gain: 0.08, type: 'triangle', attack: seconds * 0.8 });
  }
  clack() { this.hiss(0.05, { freq: 1800, gain: 0.7 }); this.tone(210, 0.16, { to: 60, gain: 0.7 }); this.tone(1250, 0.04, { to: 500, gain: 0.3, type: 'square' }); }
  pop() {
    this.hiss(0.14, { freq: 1400, to: 300, gain: 0.9, type: 'lowpass' });
    this.tone(480, 0.16, { to: 50, gain: 0.8 });
    this.hiss(0.6, { freq: 5200, gain: 0.13, delay: 0.06, q: 0.5 });
  }
  /** One bright note; a higher one for each step. */
  ding(delay = 0, step = 0) { const f = [880, 1109, 1319][step] ?? 880; this.tone(f, 0.5, { gain: 0.2, delay }); this.tone(f * 2, 0.3, { gain: 0.07, delay, type: 'triangle' }); }
  page() { this.hiss(0.16, { freq: 1500, to: 3800, gain: 0.16, q: 0.7 }); this.hiss(0.07, { freq: 900, gain: 0.1, delay: 0.13 }); }
  /** Rubber stamp on paper. */
  stamp() { this.tone(130, 0.14, { to: 55, gain: 0.6 }); this.hiss(0.05, { freq: 700, gain: 0.35, type: 'lowpass' }); }
  sizzle() { this.hiss(0.22, { freq: 5200 + Math.random() * 2000, gain: 0.07, q: 0.6 }); }
  fusePop() { this.hiss(0.05, { freq: 3000, gain: 0.7 }); this.tone(900, 0.1, { to: 90, gain: 0.5, type: 'square' }); }
  hum() { this.tone(330, 0.5, { to: 660, gain: 0.12, type: 'triangle', attack: 0.1 }); }
  jingle() {
    [523, 659, 784, 1047, 988, 1047, 1319].forEach((f, i) => {
      const delay = [0, 0.1, 0.2, 0.3, 0.48, 0.58, 0.7][i], long = i === 6 ? 0.7 : 0.22;
      this.tone(f, long, { delay, gain: 0.24, type: 'triangle' });
      this.tone(f / 2, long, { delay, gain: 0.13, type: 'square' });
    });
  }
  fail() { [311, 294, 277, 220].forEach((f, i) => this.tone(f, i === 3 ? 0.55 : 0.2, { delay: i * 0.2, gain: 0.17, type: 'sawtooth', to: i === 3 ? 196 : f })); }
  /** Muffled gibberish, one blip a syllable. */
  mumble(text: string, pitch = 1) {
    const n = Math.min(14, Math.ceil(text.length / 7));
    for (let i = 0; i < n; i++) this.tone((150 + Math.random() * 90) * pitch, 0.07, { delay: i * 0.085, gain: 0.09, type: 'sawtooth', to: (130 + Math.random() * 90) * pitch });
  }
  /** Small crunches, one per chew. */
  crunch() { this.hiss(0.05, { freq: 1700 + Math.random() * 900, gain: 0.09, q: 1.5 }); }
  sniff() { this.hiss(0.09, { freq: 2600, to: 3600, gain: 0.03, q: 0.8 }); }

  /** Mozi's purr, meant to be noticed only when nothing else is going on: well below a button click. Level 0 to 1. */
  purr(level: number) {
    if (!this.ctx || !this.out) return;
    if (!this.purrer) {
      if (level <= 0 || !this.purring) return;
      const wave = purrWave(this.ctx.sampleRate), buffer = this.ctx.createBuffer(1, wave.length, this.ctx.sampleRate), src = this.ctx.createBufferSource();
      buffer.copyToChannel(wave, 0); src.buffer = buffer; src.loop = true;
      this.purrer = this.ctx.createGain(); this.purrer.gain.value = 0;
      src.connect(this.purrer).connect(this.out); src.start();
    }
    this.purrer.gain.setTargetAtTime(level * PURR * this.purring, this.ctx.currentTime, 0.25);
  }

  /** A relay pulling in or letting go. */
  relay(on: boolean) { this.hiss(0.02, { freq: 3600, gain: 0.4, q: 2 }); this.tone(on ? 760 : 560, 0.05, { to: 210, gain: 0.35, type: 'square' }); }
  ratchet() { for (let i = 0; i < 3; i++) this.hiss(0.02, { freq: 2600 + i * 300, gain: 0.3, q: 3, delay: i * 0.06 }); }
  coins() { [1568, 2093, 1760].forEach((f, i) => this.tone(f, 0.22, { delay: i * 0.07, gain: 0.12, type: 'triangle' })); }
  /** A lot of money, all at once, somewhere else. One coin comes down later. */
  poof() { this.hiss(0.34, { freq: 1500, to: 240, gain: 0.34, q: 0.5, type: 'lowpass' }); this.tone(210, 0.2, { to: 60, gain: 0.32 }); this.tone(2350, 0.26, { delay: 1.75, gain: 0.07, type: 'triangle' }); this.tone(2350, 0.16, { delay: 1.93, gain: 0.05, type: 'triangle' }); }
  /** One clap of two hands. */
  clap() { this.hiss(0.045, { freq: 1300 + Math.random() * 500, gain: 0.2, q: 0.9 }); this.hiss(0.09, { freq: 620, gain: 0.07 }); }
  yelp() { this.tone(520, 0.22, { to: 900, gain: 0.18, type: 'sawtooth' }); this.hiss(0.1, { freq: 900, gain: 0.3 }); }

  private motorVoice: { hum: OscillatorNode; whine: OscillatorNode; level: GainNode; whineLevel: GainNode; squeal: GainNode; squealTone: OscillatorNode; grind: GainNode; air: GainNode } | null = null;
  /** The running machine. speed in rad/s of the motor, load as a share of what it may take, the rest 0 to 1. */
  machine(speed: number, load: number, squeal: number, grind: number, air: number) {
    if (!this.ctx || !this.out || !this.noise) return;
    const { ctx } = this, now = ctx.currentTime;
    if (!this.motorVoice) {
      if (speed < 1 && load < 0.05) return;
      const osc = (type: OscillatorType, to: AudioNode) => { const o = ctx.createOscillator(); o.type = type; o.connect(to); o.start(now); return o; };
      const gain = (to: AudioNode) => { const g = ctx.createGain(); g.gain.value = 0; g.connect(to); return g; };
      const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 900; soft.connect(this.out);
      const level = gain(soft), whineLevel = gain(soft), squealLevel = gain(this.out);
      const rough = (freq: number, q: number) => { const g = gain(this.out!), f = ctx.createBiquadFilter(), src = ctx.createBufferSource(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; src.buffer = this.noise; src.loop = true; src.connect(f).connect(g); src.start(now); return g; };
      this.motorVoice = { hum: osc('sawtooth', level), whine: osc('triangle', whineLevel), level, whineLevel, squeal: squealLevel, squealTone: osc('sawtooth', squealLevel), grind: rough(420, 1.6), air: rough(700, 0.5) };
    }
    const v = this.motorVoice, to = (p: AudioParam, x: number, s = 0.05) => p.setTargetAtTime(x, now, s), on = Math.min(1, speed / 25 + load * 0.5);
    // Three brushes and two poles make six bumps a turn; a stalled motor only growls with its current.
    to(v.hum.frequency, 48 + speed * 0.72); to(v.whine.frequency, 90 + speed * 2.6);
    to(v.level.gain, on * (0.028 + 0.05 * Math.min(load, 2)) * (speed < 3 ? 1.3 : 1)); to(v.whineLevel.gain, Math.min(1, speed / 90) * 0.022);
    to(v.squealTone.frequency, 1050 + Math.random() * 260, 0.03); to(v.squeal.gain, squeal * 0.02);
    to(v.grind.gain, grind * (0.1 + 0.14 * Math.random()), 0.02); to(v.air.gain, air * 0.09, 0.15);
  }

  private engineVoice: { thump: OscillatorNode; body: OscillatorNode; level: GainNode; miss: GainNode; whirr: GainNode; whirrTone: OscillatorNode; beat: OscillatorNode; depth: GainNode } | null = null;
  /** A car engine: one soft thump for every cylinder that burns something, a hole where one does not, and the starter's whine. */
  engine(rpm: number, fires: boolean[], cranking: boolean) {
    if (!this.ctx || !this.out) return;
    const { ctx } = this, now = ctx.currentTime;
    if (!this.engineVoice) {
      if (rpm < 1) return;
      const gain = (to: AudioNode, value = 0) => { const g = ctx.createGain(); g.gain.value = value; g.connect(to); return g; }, soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 340; soft.connect(this.out);
      const osc = (type: OscillatorType, to: AudioNode | AudioParam) => { const o = ctx.createOscillator(); o.type = type; if (to instanceof AudioParam) o.connect(to); else o.connect(to); o.start(now); return o; };
      const level = gain(soft), miss = gain(level, 1), whirr = gain(soft), depth = ctx.createGain(); depth.gain.value = 0; depth.connect(miss.gain);
      this.engineVoice = { level, miss, whirr, depth, thump: osc('sawtooth', miss), body: osc('triangle', miss), whirrTone: osc('sawtooth', whirr), beat: osc('sine', depth) };
    }
    const v = this.engineVoice, to = (p: AudioParam, x: number, s = 0.06) => p.setTargetAtTime(x, now, s), n = fires.length || 4, burning = fires.filter(Boolean).length, hz = (rpm / 120) * n;
    to(v.thump.frequency, Math.max(8, hz)); to(v.body.frequency, Math.max(8, hz * 2)); to(v.beat.frequency, Math.max(1, rpm / 120)); // every cylinder has its turn once in two turns
    to(v.level.gain, burning && rpm > 60 ? 0.09 : rpm > 60 ? 0.02 : 0, 0.1); to(v.depth.gain, burning ? Math.min(0.75, (1 - burning / n) * 2.4) : 0);
    to(v.whirrTone.frequency, 90 + rpm * 0.9); to(v.whirr.gain, cranking ? 0.05 : 0, 0.03);
  }

  /** Air let out of a cylinder by a valve. */
  psst() { this.hiss(0.16, { freq: 4200, to: 2400, gain: 0.13, q: 0.6 }); }
  crack() { for (let i = 0; i < 5; i++) this.hiss(0.05, { freq: 1800 + Math.random() * 1500, gain: 0.3, q: 2, delay: i * 0.035 }); this.tone(170, 0.2, { to: 70, gain: 0.3, delay: 0.1 }); }
  private labVoice: { horn: GainNode; leak: GainNode; pump: GainNode } | null = null;
  /** Things in the control lab that go on and on: the horn, a leak (0 to 1), the compressor. */
  labNoise(horn: boolean, leak: number, pump: boolean) {
    if (!this.ctx || !this.out || !this.noise) return;
    const { ctx } = this, now = ctx.currentTime;
    if (!this.labVoice) {
      if (!horn && !leak && !pump) return;
      const gain = (to: AudioNode) => { const g = ctx.createGain(); g.gain.value = 0; g.connect(to); return g; }, soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1500; soft.connect(this.out);
      const osc = (type: OscillatorType, f: number, to: AudioNode) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(now); };
      const toot = gain(soft), air = gain(this.out), chug = gain(soft); osc('square', 415, toot); osc('square', 523, toot); osc('sawtooth', 52, chug); osc('triangle', 104, chug);
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(); src.buffer = this.noise; src.loop = true; f.type = 'highpass'; f.frequency.value = 3600; src.connect(f).connect(air); src.start(now);
      this.labVoice = { horn: toot, leak: air, pump: chug };
    }
    this.labVoice.horn.gain.setTargetAtTime(horn ? 0.05 : 0, now, 0.012); this.labVoice.leak.gain.setTargetAtTime(leak * 0.035, now, 0.08); this.labVoice.pump.gain.setTargetAtTime(pump ? 0.03 : 0, now, 0.1);
  }

  beep(on: boolean) {
    if (!this.ctx || !this.out) return;
    if (!this.beeper) {
      if (!on) return;
      const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
      osc.frequency.value = 2350; osc.type = 'square'; gain.gain.value = 0;
      osc.connect(gain).connect(this.out); osc.start();
      this.beeper = { osc, gain };
    }
    this.beeper.gain.gain.setTargetAtTime(on ? 0.05 : 0, this.ctx.currentTime, 0.004);
  }
}
