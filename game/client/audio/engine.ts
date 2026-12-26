// Plays the score as layers that fade in and out. It only needs a BaseAudioContext and someone to
// call schedule(), so the game and an offline render run the same code.
import { Instruments } from './instruments';
import type { Mood } from './danger';
import { BEAT, LAYERS, composeBar, rng, type Inst, type Layer, type Note } from './score';

export type Scene = Mood | 'menu' | 'paused';

/** How loud each layer is in each scene. */
export const MIX: Record<Scene, Record<Layer, number>> = {
  menu: { bed: 1, calm: 0.8, fight: 0, horde: 0, boss: 0 },
  calm: { bed: 1, calm: 1, fight: 0, horde: 0, boss: 0 },
  fight: { bed: 0.75, calm: 0.45, fight: 1, horde: 0, boss: 0 },
  horde: { bed: 0.65, calm: 0, fight: 0.9, horde: 1.5, boss: 0 },
  boss: { bed: 0.6, calm: 0, fight: 0, horde: 0, boss: 1 },
  paused: { bed: 0.5, calm: 0, fight: 0, horde: 0, boss: 0 },
};
/** Seconds to fade a layer in and out. */
const FADE_IN = 2;
const FADE_OUT = 4;
/** A pause should be heard at once. */
const PAUSE_FADE = 1;
const gainOf = (db: number) => 10 ** (db / 20);
/** How far the music steps back during a card pick, and for a moment at a warning. */
const CARD_DUCK = gainOf(-6);
const WARN = { db: -4, seconds: 0.5 };
/** Sets the whole of the music against the effects. */
const LEVEL = 1;

/** A short stone-street echo, made from fading noise. */
function room(ctx: BaseAudioContext, seed: number) {
  const r = rng(seed), length = Math.floor(ctx.sampleRate * 2.2);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let low = 0;
    for (let i = 0; i < length; i++) {
      low += (r() * 2 - 1 - low) * 0.35;
      data[i] = low * (1 - i / length) ** 3;
    }
  }
  const node = ctx.createConvolver();
  node.buffer = buffer;
  return node;
}

export class MusicEngine {
  private layers = new Map<Layer, GainNode>();
  private instruments: Instruments;
  private scene: Scene | null = null;
  /** Until when each layer can still be heard, so a fading one keeps its notes. */
  private audibleUntil = new Map<Layer, number>();
  private beat = 0;
  private origin = -1;
  private bar = -1;
  private notes: Note[] = [];
  private cardGain: GainNode;
  private warnGain: GainNode;
  private picking = false;
  /** The instrument the map leans on, from the next bar on. */
  lead: Inst | undefined;

  constructor(private readonly ctx: BaseAudioContext, out: AudioNode, readonly seed = 1) {
    this.instruments = new Instruments(ctx, seed);
    const level = ctx.createGain();
    level.gain.value = LEVEL;
    this.cardGain = ctx.createGain();
    this.warnGain = ctx.createGain();
    level.connect(this.cardGain).connect(this.warnGain).connect(out);
    const echo = room(ctx, seed), wet = ctx.createGain();
    wet.gain.value = 0.35;
    echo.connect(wet).connect(level);
    for (const layer of LAYERS) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(level);
      gain.connect(echo);
      this.layers.set(layer, gain);
    }
  }

  /** Crossfades to this scene, starting at time `at`. */
  set(scene: Scene, at = this.ctx.currentTime) {
    const before = this.scene;
    if (scene === before) return;
    this.scene = scene;
    for (const [layer, node] of this.layers) {
      // From the last target, not gain.value: not every browser reports an automated value.
      const from = before ? MIX[before][layer] : 0, to = MIX[scene][layer];
      // setTargetAtTime carries on from wherever an unfinished fade has got to.
      node.gain.cancelScheduledValues(at);
      node.gain.setTargetAtTime(to, at, (scene === 'paused' ? PAUSE_FADE : to > from ? FADE_IN : FADE_OUT) / 3);
      if (to > 0) this.audibleUntil.set(layer, Infinity);
      else if (from > 0) this.audibleUntil.set(layer, at + FADE_OUT);
    }
  }

  /** Holds the music lower while cards are being picked. */
  cards(picking: boolean, at = this.ctx.currentTime) {
    if (picking === this.picking) return;
    this.picking = picking;
    this.cardGain.gain.setTargetAtTime(picking ? CARD_DUCK : 1, at, 0.1);
  }

  /** Steps back for a moment, to make room for a warning. */
  warn(at = this.ctx.currentTime) {
    const gain = this.warnGain.gain;
    gain.cancelScheduledValues(at);
    gain.setTargetAtTime(gainOf(WARN.db), at, 0.015);
    gain.setTargetAtTime(1, at + WARN.seconds, 0.08);
  }

  /** Books every note that starts before `until`. */
  schedule(until: number) {
    const now = this.ctx.currentTime;
    if (this.origin < 0) this.origin = now + 0.1;
    // After a long pause, carry on from now instead of playing the missed notes all at once.
    this.beat = Math.max(this.beat, Math.ceil((now - this.origin) / BEAT));
    for (; this.origin + this.beat * BEAT < until; this.beat++) {
      const bar = Math.floor(this.beat / 4), inBar = this.beat % 4;
      if (bar !== this.bar) {
        this.bar = bar;
        this.notes = composeBar(this.seed, bar, this.lead);
      }
      for (const note of this.notes) {
        if (Math.floor(note.beat) !== inBar) continue;
        const t = this.origin + (bar * 4 + note.beat) * BEAT;
        if (t < now || !((this.audibleUntil.get(note.layer) ?? 0) > t)) continue;
        this.instruments.play(this.layers.get(note.layer)!, note, t);
      }
    }
  }
}
