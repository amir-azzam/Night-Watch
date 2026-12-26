// Every music sound, made in code: oscillators, filtered noise, and samples computed once.
import { BEAT, rng, type Inst, type Note } from './score';

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

type Fill = (t: number, i: number) => number;

function sample(ctx: BaseAudioContext, seconds: number, fill: Fill): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs((data[i] = fill(i / ctx.sampleRate, i))));
  const tail = Math.min(data.length, Math.floor(ctx.sampleRate * 0.02));
  for (let i = 0; i < data.length; i++) data[i] *= (0.9 / (peak || 1)) * Math.min(1, (data.length - i) / tail);
  return buffer;
}

/** A struck skin: a sine that drops in pitch, with a little noise on the attack. */
function drum(ctx: BaseAudioContext, from: number, to: number, seconds: number, grit: number, seed: number) {
  const r = rng(seed);
  let phase = 0, low = 0;
  return sample(ctx, seconds, (t) => {
    phase += (2 * Math.PI * (to + (from - to) * Math.exp(-t * 28))) / ctx.sampleRate;
    low += (r() * 2 - 1 - low) * 0.25;
    return (Math.sin(phase) * Math.exp((-t * 5) / seconds) + low * grit * Math.exp(-t * 45)) * Math.min(1, t / 0.002);
  });
}

/** Karplus-Strong: a burst of noise going round a delay line sounds like a plucked wire. */
function string(ctx: BaseAudioContext, freq: number, seed: number) {
  const r = rng(seed);
  const length = Math.max(2, Math.round(ctx.sampleRate / freq));
  const ring = new Float32Array(length);
  let last = 0;
  for (let i = 0; i < length; i++) ring[i] = last = last * 0.55 + (r() * 2 - 1) * 0.45; // a soft pick
  return sample(ctx, 2.2, (t, i) => {
    const at = i % length, value = ring[at];
    ring[at] = (value + ring[(at + 1) % length]) * 0.4975;
    return value * Math.exp(-t * 1.2);
  });
}

export class Instruments {
  private cache = new Map<string, AudioBuffer>();
  private noise: AudioBuffer;
  private random: () => number;

  constructor(private readonly ctx: BaseAudioContext, seed: number) {
    this.random = rng(seed);
    const r = rng(seed + 1);
    this.noise = sample(ctx, 3, () => r() * 2 - 1);
  }

  private made(key: string, make: () => AudioBuffer) {
    let buffer = this.cache.get(key);
    if (!buffer) this.cache.set(key, (buffer = make()));
    return buffer;
  }

  /** A gain that rises over `attack`, holds, then dies away over `release`. */
  private env(out: AudioNode, t: number, peak: number, attack: number, hold: number, release: number) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + attack + hold);
    g.gain.setTargetAtTime(0, t + attack + hold, release / 4);
    g.connect(out);
    return { g, end: t + attack + hold + release * 1.5 };
  }

  private filter(out: AudioNode, type: BiquadFilterType, freq: number, q = 0.7) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.connect(out);
    return f;
  }

  private osc(out: AudioNode, type: OscillatorType, freq: number, t: number, end: number, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    o.connect(out);
    o.start(t);
    o.stop(end);
    return o;
  }

  private buffer(out: AudioNode, buffer: AudioBuffer, t: number, gain: number, rate = 1) {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = buffer;
    s.playbackRate.value = rate;
    g.gain.value = gain;
    s.connect(g).connect(out);
    s.start(t);
  }

  private breath(out: AudioNode, t: number, end: number) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    s.connect(out);
    s.start(t, this.random() * 2);
    s.stop(end);
  }

  /** Slow movement of a parameter, so long notes are not frozen. */
  private sway(target: AudioParam, rate: number, depth: number, t: number, end: number) {
    const amount = this.ctx.createGain();
    amount.gain.value = depth;
    amount.connect(target);
    this.osc(amount, 'sine', rate, t, end);
  }

  play(out: AudioNode, note: Note, t: number) {
    const { ctx } = this;
    const vel = note.vel * (0.92 + this.random() * 0.16);
    const length = note.dur * BEAT;
    const f = hz(note.midi);
    const make: Record<Inst, () => void> = {
      drone: () => {
        const { g, end } = this.env(out, t, vel * 0.115, 1.5, length - 1.5, 2.5);
        const low = this.filter(g, 'lowpass', 320);
        this.sway(low.frequency, 0.07 + this.random() * 0.08, 110, t, end);
        this.osc(low, 'sawtooth', f, t, end, -6);
        this.osc(low, 'sawtooth', f, t, end, 6);
        this.osc(g, 'sine', f, t, end);
      },
      pad: () => {
        const { g, end } = this.env(out, t, vel * 0.075, 1.2, length - 1.2, 2);
        const low = this.filter(g, 'lowpass', 700 + this.random() * 500);
        this.osc(low, 'triangle', f, t, end, -8);
        this.osc(low, 'sawtooth', f, t, end, 7);
      },
      wind: () => {
        const { g, end } = this.env(out, t, vel * 0.09, length * 0.5, 0, length);
        const band = this.filter(g, 'bandpass', 250 + this.random() * 500, 2.5);
        this.sway(band.frequency, 0.11 + this.random() * 0.2, 140, t, end);
        this.breath(band, t, end);
      },
      pluck: () => this.buffer(out, this.made(`s${note.midi}`, () => string(ctx, f, note.midi)), t, vel * 0.55),
      bell: () => {
        const { g, end } = this.env(out, t, vel * 0.13, 0.008, 0, 2.2);
        this.osc(g, 'sine', f, t, end);
        const partial = this.env(out, t, vel * 0.035, 0.005, 0, 0.7);
        this.osc(partial.g, 'sine', f * 2.76, t, partial.end);
      },
      reed: () => {
        const { g, end } = this.env(out, t, vel * 0.11, 0.18, Math.max(0, length - 0.3), 0.6);
        const low = this.filter(g, 'lowpass', 1400, 1);
        const o = this.osc(low, 'triangle', f, t, end);
        this.sway(o.detune, 4.8, 9, t + 0.3, end);
        const air = this.env(out, t, vel * 0.012, 0.1, Math.max(0, length - 0.3), 0.3);
        this.breath(this.filter(air.g, 'bandpass', f * 2, 4), t, air.end);
      },
      bowed: () => {
        const { g, end } = this.env(out, t, vel * 0.07, 0.45, Math.max(0, length - 0.5), 0.9);
        const low = this.filter(g, 'lowpass', 1100, 1.5);
        for (const d of [-5, 5]) this.sway(this.osc(low, 'sawtooth', f, t, end, d).detune, 5.2, 7, t + 0.4, end);
      },
      clank: () => {
        // Metal somewhere down the street: partials that do not line up. With a pitch it is the
        // lead, so it is struck on that note and louder.
        const base = note.midi ? f : 180 + this.random() * 260;
        const loud = note.midi ? 2.2 : 1;
        for (const [ratio, level] of [[1, 0.05], [2.31, 0.035], [3.87, 0.02], [5.2, 0.012]]) {
          const { g, end } = this.env(out, t, vel * level * loud, 0.002, 0, 1.4 / ratio + 0.3);
          this.osc(g, 'sine', base * ratio, t, end);
        }
      },
      bass: () => {
        const { g, end } = this.env(out, t, vel * 0.2, 0.012, length * 0.6, length * 0.7);
        const low = this.filter(g, 'lowpass', 500, 2);
        low.frequency.setValueAtTime(900, t);
        low.frequency.setTargetAtTime(220, t, 0.09);
        this.osc(low, 'sawtooth', f, t, end);
        this.osc(g, 'sine', f, t, end);
      },
      kick: () => this.buffer(out, this.made('kick', () => drum(ctx, 140, 46, 0.45, 0.4, 3)), t, vel * 0.45),
      taiko: () => this.buffer(out, this.made('taiko', () => drum(ctx, 130, 55, 0.9, 1.1, 5)), t, vel * 0.55, 0.96 + this.random() * 0.08),
      tom: () => this.buffer(out, this.made('tom', () => drum(ctx, 190, 110, 0.5, 0.7, 7)), t, vel * 0.32, 2 ** ((note.midi - 45) / 12)),
      rim: () => this.buffer(out, this.made('rim', () => {
        const r = rng(11);
        return sample(ctx, 0.12, (s) => (Math.sin(2 * Math.PI * 820 * s) + (r() * 2 - 1) * 0.6) * Math.exp(-s * 55) * Math.min(1, s / 0.001));
      }), t, vel * 0.16, 0.95 + this.random() * 0.1),
      snare: () => this.buffer(out, this.made('snare', () => {
        const r = rng(13);
        let low = 0;
        return sample(ctx, 0.3, (s) => {
          low += (r() * 2 - 1 - low) * 0.45;
          return (low * 1.6 + Math.sin(2 * Math.PI * 175 * s) * 0.5) * Math.exp(-s * 16) * Math.min(1, s / 0.002);
        });
      }), t, vel * 0.22, 0.95 + this.random() * 0.1),
      shaker: () => this.buffer(out, this.made('shaker', () => {
        const r = rng(17);
        let last = 0;
        // High passed noise with a soft swell.
        return sample(ctx, 0.11, (s) => {
          const n = r() * 2 - 1, high = n - last;
          last = n;
          return high * Math.min(1, s / 0.02) * Math.exp(-s * 40);
        });
      }), t, vel * 0.07, 0.8 + this.random() * 0.15),
      brass: () => {
        const { g, end } = this.env(out, t, vel * 0.1, 0.06, Math.max(0, length - 0.1), 0.35);
        const low = this.filter(g, 'lowpass', 300, 1);
        low.frequency.setValueAtTime(300, t);
        low.frequency.linearRampToValueAtTime(1500, t + 0.12);
        low.frequency.setTargetAtTime(700, t + 0.12, 0.3);
        this.osc(low, 'sawtooth', f, t, end, -9);
        this.osc(low, 'sawtooth', f, t, end, 9);
      },
      trem: () => {
        const { g, end } = this.env(out, t, vel * 0.045, 1, length - 1, 0.8);
        const pulse = ctx.createGain();
        pulse.gain.value = 0.6;
        pulse.connect(g);
        this.sway(pulse.gain, 7 + this.random() * 2, 0.4, t, end);
        const low = this.filter(pulse, 'lowpass', 1800);
        this.osc(low, 'sawtooth', f, t, end, -7);
        this.osc(low, 'sawtooth', f * 2 ** (1 / 12), t, end, 4);
      },
      toll: () => {
        for (const [ratio, level] of [[0.5, 0.09], [1, 0.07], [1.19, 0.04], [2.0, 0.02]]) {
          const { g, end } = this.env(out, t, vel * level, 0.006, 0, 3.5);
          this.osc(g, 'sine', f * ratio, t, end);
        }
      },
    };
    make[note.inst]();
  }
}
