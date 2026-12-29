// Procedural Web Audio buffers for each hero's signature attack and ability cast cues.
// Pure math on Float32Array so it works cleanly in browsers and can be tested without AudioContext.
import type { HeroId } from '../../shared/types';

export type HeroAttackSfx = `atk_${HeroId}`;
export type CastSfx = 'cast_slam' | 'cast_dash' | 'cast_zone' | 'cast_ally' | 'cast_self' | 'cast_ult';
export type SynthSfx = HeroAttackSfx | CastSfx;

const TAU = Math.PI * 2;

function rng(seed: number) {
  let s = seed | 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function render(sampleRate: number, seconds: number, fill: (t: number, i: number, n: number) => number): Float32Array {
  const length = Math.max(1, Math.ceil(seconds * sampleRate));
  const data = new Float32Array(length);
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const v = fill(i / sampleRate, i, length);
    data[i] = v;
    const a = Math.abs(v);
    if (a > peak) peak = a;
  }
  const fadeIn = Math.min(length, Math.max(1, Math.floor(sampleRate * 0.002)));
  const fadeOut = Math.min(length, Math.max(1, Math.floor(sampleRate * 0.015)));
  const scale = peak > 1e-6 ? 0.88 / peak : 1;
  for (let i = 0; i < length; i++) {
    const env = Math.min(1, i / fadeIn) * Math.min(1, (length - i) / fadeOut);
    data[i] *= scale * env;
  }
  return data;
}

/** Synthesize one take of a hero attack or cast sound at the given sample rate. */
export function synthesizeSfx(name: SynthSfx, sampleRate = 44100, take = 0): Float32Array {
  const r = rng((name.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 17) ^ ((take + 1) * 2654435761)) >>> 0);
  const det = 1 + (take - 1) * 0.035;
  let p1 = 0, p2 = 0, p3 = 0, lp = 0, hp = 0, bp = 0, prev = 0;

  const noise = () => r() * 2 - 1;
  const lowpass = (x: number, cut: number) => {
    const a = Math.min(0.99, (TAU * cut) / (sampleRate + TAU * cut));
    return (lp += (x - lp) * a);
  };
  const highpass = (x: number, cut: number) => {
    const a = sampleRate / (sampleRate + TAU * cut);
    hp = a * (hp + x - prev);
    prev = x;
    return hp;
  };
  const bandpass = (x: number, cut: number) => {
    const l = lowpass(x, cut * 1.4);
    const a = sampleRate / (sampleRate + TAU * cut * 0.65);
    bp = a * (bp + l - prev);
    prev = l;
    return bp;
  };

  switch (name) {
    // Torven: tight suppressed 5.56mm tactical M4 carbine crack + crisp mechanical bolt cycle
    case 'atk_torven':
      return render(sampleRate, 0.14, (t) => {
        const f = (980 * Math.exp(-t * 85) + 125) * det;
        p1 += (TAU * f) / sampleRate;
        const crack = highpass(noise(), 1900) * Math.exp(-t * 68) * 1.15;
        const thump = Math.sin(p1) * Math.exp(-t * 36) * 0.85;
        const bolt = t > 0.024 ? Math.sin(TAU * 2350 * det * (t - 0.024)) * Math.exp(-(t - 0.024) * 95) * 0.28 : 0;
        const air = lowpass(noise(), 3400) * Math.exp(-t * 28) * 0.45;
        return crack + thump + bolt + air;
      });

    // Pella: hollow flare/shell mortar thoomp + short sizzling flare tail
    case 'atk_pella':
      return render(sampleRate, 0.28, (t) => {
        const f = (230 * Math.exp(-t * 18) + 64) * det;
        p1 += (TAU * f) / sampleRate;
        const tube = Math.sin(p1) * Math.exp(-t * 13) * 1.1;
        const pop = Math.sin(TAU * 420 * det * t) * Math.exp(-t * 48) * 0.45;
        const hiss = highpass(noise(), 2600) * Math.exp(-t * 11) * 0.34;
        return tube + pop + hiss;
      });

    // Sivra: organic botanical seed sling fwip-pop + soft harmonic wood chime
    case 'atk_sivra':
      return render(sampleRate, 0.2, (t) => {
        const f = (340 + 480 * Math.exp(-t * 34)) * det;
        p1 += (TAU * f) / sampleRate;
        p2 += (TAU * 660 * det) / sampleRate;
        const pop = Math.sin(p1) * Math.exp(-t * 28) * 0.85;
        const chime = Math.sin(p2) * Math.exp(-t * 16) * 0.32;
        const whip = bandpass(noise(), 1500) * Math.exp(-t * 32) * 0.65;
        return pop + chime + whip;
      });

    // Brontel: heavy ballistic steel shield bash — armored clang + deep bass thud
    case 'atk_brontel':
      return render(sampleRate, 0.26, (t) => {
        const f = (165 * Math.exp(-t * 24) + 54) * det;
        p1 += (TAU * f) / sampleRate;
        const thud = Math.sin(p1) * Math.exp(-t * 16) * 1.15;
        const plate = (Math.sin(TAU * 480 * det * t) * 0.45 + Math.sin(TAU * 745 * det * t) * 0.32 + Math.sin(TAU * 1190 * det * t) * 0.2) * Math.exp(-t * 19);
        const grit = lowpass(noise(), 1200) * Math.exp(-t * 42) * 0.55;
        return thud + plate + grit;
      });

    // Ombru: deep furnace ember nova — warm resonant bloom + crackling fire rush
    case 'atk_ombru':
      return render(sampleRate, 0.32, (t) => {
        const f = (140 * Math.exp(-t * 9) + 52) * det;
        p1 += (TAU * f) / sampleRate;
        const bloom = Math.sin(p1) * Math.sin(Math.min(1, t / 0.04) * Math.PI * 0.5) * Math.exp(-t * 8.5) * 0.95;
        const rush = lowpass(noise(), 950 + 1400 * Math.exp(-t * 8)) * Math.exp(-t * 9.5) * 0.9;
        const crackle = r() > 0.975 ? noise() * Math.exp(-t * 7) * 0.9 : 0;
        return bloom + rush + crackle;
      });

    // Kestil: razor steel scissor/blade shing-slice — fast high metallic sweep + crisp air cut
    case 'atk_kestil':
      return render(sampleRate, 0.17, (t) => {
        const sweep = (2900 - 1350 * Math.min(1, t / 0.12)) * det;
        p1 += (TAU * sweep) / sampleRate;
        p2 += (TAU * sweep * 1.49) / sampleRate;
        const steel = (Math.sin(p1) * 0.55 + Math.sin(p2) * 0.35) * Math.exp(-t * 24);
        const air = highpass(noise(), 2200) * Math.sin(Math.min(1, t / 0.03) * Math.PI * 0.5) * Math.exp(-t * 28) * 0.85;
        return steel + air;
      });

    // Dorrum: heavy industrial wrench/pipe smash — sub-bass wham + gritty iron crunch
    case 'atk_dorrum':
      return render(sampleRate, 0.29, (t) => {
        const f = (190 * Math.exp(-t * 26) + 46) * det;
        p1 += (TAU * f) / sampleRate;
        const wham = Math.tanh(Math.sin(p1) * 1.6) * Math.exp(-t * 14) * 1.1;
        const iron = (Math.sin(TAU * 310 * det * t) * 0.4 + Math.sin(TAU * 525 * det * t) * 0.28) * Math.exp(-t * 16);
        const crunch = lowpass(noise(), 1600) * Math.exp(-t * 30) * 0.7;
        return wham + iron + crunch;
      });

    // Veskir: taut piercing longbow twang + swift arrow fletching whoosh
    case 'atk_veskir':
      return render(sampleRate, 0.22, (t) => {
        const f = (260 * Math.exp(-t * 14) + 148) * det;
        p1 += (TAU * f) / sampleRate;
        p2 += (TAU * f * 2.02) / sampleRate;
        const twang = (Math.sin(p1) * 0.8 + Math.sin(p2) * 0.35) * Math.exp(-t * 16);
        const snap = highpass(noise(), 3000) * Math.exp(-t * 95) * 0.45;
        const fletch = bandpass(noise(), 1800) * Math.exp(-Math.max(0, t - 0.015) * 22) * (t > 0.015 ? 0.65 : 0);
        return twang + snap + fletch;
      });

    // Nacreth: alchemical tide vial — glassy liquid lob + bubbly splash shimmer
    case 'atk_nacreth':
      return render(sampleRate, 0.24, (t) => {
        const f = (420 + 520 * (1 - Math.exp(-t * 22))) * det;
        p1 += (TAU * f) / sampleRate;
        p2 += (TAU * 1120 * det) / sampleRate;
        const plop = Math.sin(p1) * Math.exp(-t * 24) * 0.75;
        const glass = Math.sin(p2) * Math.exp(-t * 20) * 0.28;
        const splash = bandpass(noise(), 2400) * Math.exp(-t * 16) * 0.7;
        return plop + glass + splash;
      });

    // Tullo: clockwork crab pincer — sharp double metallic clack-snip
    case 'atk_tullo':
      return render(sampleRate, 0.16, (t) => {
        const hit1 = Math.exp(-t * 75) * (Math.sin(TAU * 1450 * det * t) * 0.6 + highpass(noise(), 2200) * 0.75);
        const t2 = t - 0.052;
        const hit2 = t2 > 0 ? Math.exp(-t2 * 70) * (Math.sin(TAU * 1820 * det * t2) * 0.75 + Math.sin(TAU * 890 * det * t2) * 0.35 + highpass(noise(), 2600) * 0.6) : 0;
        return hit1 + hit2;
      });

    // Dedicated ability cast cues
    case 'cast_slam':
      return render(sampleRate, 0.32, (t) => {
        p1 += (TAU * (220 * Math.exp(-t * 18) + 48) * det) / sampleRate;
        return Math.sin(p1) * Math.exp(-t * 11) + lowpass(noise(), 900) * Math.exp(-t * 18) * 0.65;
      });

    case 'cast_dash':
      return render(sampleRate, 0.18, (t) => {
        const cut = 500 + 2600 * Math.sin(Math.min(1, t / 0.16) * Math.PI);
        return bandpass(noise(), cut) * Math.exp(-t * 16) * 1.1;
      });

    case 'cast_zone':
      return render(sampleRate, 0.3, (t) => {
        p1 += (TAU * (300 + 220 * Math.exp(-t * 12)) * det) / sampleRate;
        p2 += (TAU * 450 * det) / sampleRate;
        return (Math.sin(p1) * 0.65 + Math.sin(p2) * 0.35) * Math.exp(-t * 10) + lowpass(noise(), 1400) * Math.exp(-t * 14) * 0.35;
      });

    case 'cast_ally':
      return render(sampleRate, 0.28, (t) => {
        p1 += (TAU * 523.25 * det) / sampleRate;
        p2 += (TAU * 659.25 * det) / sampleRate;
        p3 += (TAU * 783.99 * det) / sampleRate;
        return (Math.sin(p1) * 0.45 + Math.sin(p2) * 0.4 + Math.sin(p3) * 0.35) * Math.exp(-t * 10);
      });

    case 'cast_self':
      return render(sampleRate, 0.22, (t) => {
        p1 += (TAU * (180 + 240 * Math.min(1, t / 0.12)) * det) / sampleRate;
        return Math.sin(p1) * Math.exp(-t * 14) * 0.85 + Math.sin(TAU * 720 * det * t) * Math.exp(-t * 22) * 0.3;
      });

    case 'cast_ult':
      return render(sampleRate, 0.46, (t) => {
        const sub = (130 * Math.exp(-t * 8) + 46) * det;
        p1 += (TAU * sub) / sampleRate;
        p2 += (TAU * 220 * det) / sampleRate;
        p3 += (TAU * 329.63 * det) / sampleRate;
        const swell = Math.sin(Math.min(1, t / 0.05) * Math.PI * 0.5) * Math.exp(-t * 5.2);
        return (Math.sin(p1) * 0.9 + Math.sin(p2) * 0.45 + Math.sin(p3) * 0.35) * swell + lowpass(noise(), 1200) * Math.exp(-t * 9) * 0.4;
      });
  }
}

export const SYNTH_SFX: readonly SynthSfx[] = [
  'atk_pella', 'atk_sivra', 'atk_brontel', 'atk_torven', 'atk_ombru',
  'atk_kestil', 'atk_dorrum', 'atk_veskir', 'atk_nacreth', 'atk_tullo',
  'cast_slam', 'cast_dash', 'cast_zone', 'cast_ally', 'cast_self', 'cast_ult',
];

export function buildSynthBuffers(ctx: BaseAudioContext): Map<SynthSfx, AudioBuffer[]> {
  const out = new Map<SynthSfx, AudioBuffer[]>();
  for (const name of SYNTH_SFX) {
    const takes: AudioBuffer[] = [];
    for (let take = 0; take < 3; take++) {
      const pcm = synthesizeSfx(name, ctx.sampleRate, take);
      const buf = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
      buf.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
      takes.push(buf);
    }
    out.set(name, takes);
  }
  return out;
}
