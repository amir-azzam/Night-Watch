// The buses: effects and music each lose their harsh top, meet in a limiter, then take the volume.

const THRESHOLD = -12;
const RATIO = 20;
/**
 * A Web Audio compressor adds make-up gain of its own: 0.6 of what it would take off a full scale
 * signal. This undoes it, so quiet sounds keep their level.
 */
const UNDO_MAKEUP = 10 ** ((THRESHOLD * (1 - 1 / RATIO) * 0.6) / 20);
/** Levels of the two buses before the player's sliders, set from offline renders. */
const SFX_TRIM = 1.3;
const MUSIC_TRIM = 0.5;

export interface Buses {
  sfx: AudioNode;
  music: AudioNode;
  volume(master: number, music: number, sfx: number): void;
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, freq: number, gain = 0) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = 0.5;
  f.gain.value = gain;
  return f;
}

export function buses(ctx: BaseAudioContext, out: AudioNode = ctx.destination): Buses {
  const master = ctx.createGain();
  master.connect(out);
  const trim = ctx.createGain();
  trim.gain.value = UNDO_MAKEUP;
  trim.connect(master);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = THRESHOLD;
  limiter.ratio.value = RATIO;
  limiter.knee.value = 4;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.2;
  limiter.connect(trim);

  const bus = (first: BiquadFilterNode, then: BiquadFilterNode, level: number) => {
    const volume = ctx.createGain(), fixed = ctx.createGain();
    fixed.gain.value = level;
    volume.connect(fixed).connect(first).connect(then).connect(limiter);
    return volume;
  };
  const sfx = bus(filter(ctx, 'highshelf', 5000, -4), filter(ctx, 'lowpass', 10000), SFX_TRIM);
  const music = bus(filter(ctx, 'highshelf', 3500, -6), filter(ctx, 'lowpass', 6000), MUSIC_TRIM);
  return {
    sfx,
    music,
    volume(m, mu, s) {
      master.gain.value = m;
      music.gain.value = mu;
      sfx.gain.value = s;
    },
  };
}
