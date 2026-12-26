// The composer. Pure: a seed and a bar number give the notes of that bar, for every layer. Nothing
// is a fixed loop: chords, lead instrument, melody, patterns and fills are all drawn again.
import type { MapId } from '../../shared/data/map';

export const BPM = 96;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;

export type Layer = 'bed' | 'calm' | 'fight' | 'horde' | 'boss';
export const LAYERS: readonly Layer[] = ['bed', 'calm', 'fight', 'horde', 'boss'];

export type Inst =
  | 'drone' | 'pad' | 'wind' | 'pluck' | 'bell' | 'reed' | 'bowed' | 'clank'
  | 'bass' | 'kick' | 'rim' | 'shaker' | 'tom' | 'snare' | 'brass' | 'taiko' | 'trem' | 'toll';

export interface Note {
  layer: Layer;
  inst: Inst;
  beat: number; // from the start of the bar, 0 to under 4
  dur: number; // beats
  midi: number; // pitch, 0 for unpitched sounds
  vel: number; // 0..1
}

/** Bars per chord and per phrase. */
const CHORD_BARS = 2;
export const PHRASE_BARS = 8;

/** mulberry32: a small seeded random source. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mix = (seed: number, a: number, b = 0) => (Math.imul(seed ^ 0x9e3779b9, 2654435761) ^ Math.imul(a + 1, 40503) ^ Math.imul(b + 7, 1597334677)) >>> 0;
const pick = <T>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)];

// D minor, leaning dorian and phrygian. Each chord is [root in semitones above D, intervals].
type Chord = readonly [root: number, tones: readonly number[]];
const Dm: Chord = [0, [0, 3, 7]], Dm9: Chord = [0, [0, 3, 7, 14]], Bb: Chord = [8, [0, 4, 7]], Gm: Chord = [5, [0, 3, 7]],
  F: Chord = [3, [0, 4, 7]], C: Chord = [10, [0, 4, 7]], Am: Chord = [7, [0, 3, 7]], Eb: Chord = [1, [0, 4, 7]],
  Asus: Chord = [7, [0, 5, 7]], A: Chord = [7, [0, 4, 7]], G: Chord = [5, [0, 4, 7]];

export const PROGRESSIONS: readonly (readonly Chord[])[] = [
  [Dm, Bb, F, C], [Dm, Gm, Bb, Asus], [Dm9, F, G, Dm], [Dm, C, Bb, A], [Gm, Dm, Eb, Asus],
  [Dm, Am, Bb, Gm], [Bb, C, Dm, Dm9], [Dm, Eb, Dm, C], [F, C, Gm, Dm], [Dm9, Bb, Gm, A],
];
export const BOSS_PROGRESSIONS: readonly (readonly Chord[])[] = [
  [Dm, Eb, Dm, Eb], [Dm, Bb, Eb, Dm], [Dm, Dm, Eb, A], [Dm, Gm, Eb, Bb], [Dm, Eb, C, A],
];

/** Index of the progression of a phrase. It is never the one of the phrase before. */
export function progressionAt(seed: number, phrase: number, count: number): number {
  // Stepping by 1..count-1 each phrase can never stand still.
  const step = (p: number) => 1 + Math.floor(rng(mix(seed, p, 3))() * (count - 1));
  let at = Math.floor(rng(mix(seed, 0, 4))() * count);
  for (let p = 1; p <= phrase; p++) at = (at + step(p)) % count;
  return at;
}

const LEADS: readonly Inst[] = ['pluck', 'bell', 'reed', 'bowed'];

/** What each map leans on, from the music part of docs/design-v4.md. */
export const MAP_LEAD: Record<MapId, Inst> = { city: 'pluck', camp: 'reed', farm: 'bowed', hospital: 'bell', railyard: 'clank' };

/**
 * The lead changes every two phrases and never repeats back to back. A map's own lead plays twice
 * as often as each of the others.
 */
export function leadAt(seed: number, phrase: number, favorite?: Inst): Inst {
  const block = Math.floor(phrase / 2);
  if (!favorite) return LEADS[progressionAt(mix(seed, 91), block, LEADS.length)];
  const pool = LEADS.includes(favorite) ? LEADS : [...LEADS, favorite];
  // Leaving out the one before pulls the shares toward each other, so the draw itself has to
  // lean harder than two to one for the result to be two to one.
  const heavy = (2 * (pool.length - 2)) / (pool.length - 3);
  let lead: Inst | undefined;
  for (let b = 0; b <= block; b++) {
    const weights = pool.map((inst) => (inst === lead ? 0 : inst === favorite ? heavy : 1));
    let left = rng(mix(seed, b, 91))() * weights.reduce((sum, w) => sum + w, 0);
    lead = pool[weights.findIndex((w) => (left -= w) < 0)];
  }
  return lead!;
}

const ROOT = 38; // D2
const note = (layer: Layer, inst: Inst, beat: number, dur: number, midi: number, vel: number): Note => ({ layer, inst, beat, dur, midi, vel });

/** A chord tone in the octave that starts `octave` octaves above D2. */
const tone = ([root, tones]: Chord, i: number, octave: number) =>
  ROOT + root + tones[i % tones.length] + 12 * (octave + Math.floor(i / tones.length));

export function composeBar(seed: number, bar: number, favorite?: Inst): Note[] {
  const phrase = Math.floor(bar / PHRASE_BARS), inPhrase = bar % PHRASE_BARS;
  const chordNo = Math.floor(inPhrase / CHORD_BARS);
  const chord = PROGRESSIONS[progressionAt(seed, phrase, PROGRESSIONS.length)][chordNo];
  const dark = BOSS_PROGRESSIONS[progressionAt(mix(seed, 17), phrase, BOSS_PROGRESSIONS.length)][chordNo];
  const r = rng(mix(seed, bar)); // this bar
  const p = rng(mix(seed, phrase, 1)); // steady through the phrase, so it has a groove
  const fill = inPhrase === PHRASE_BARS - 1 ? 1 : inPhrase === 3 && r() < 0.5 ? 0.5 : 0;
  const out: Note[] = [];
  bed(out, chord, inPhrase, r);
  calm(out, chord, leadAt(seed, phrase, favorite), rng(mix(seed, phrase, inPhrase % 4 + 10)), r, inPhrase);
  fight(out, chord, p, r, fill);
  horde(out, chord, p, r, fill);
  boss(out, dark, p, r, inPhrase, fill);
  return out;
}

function bed(out: Note[], chord: Chord, inPhrase: number, r: () => number) {
  if (inPhrase % CHORD_BARS === 0) {
    out.push(note('bed', 'drone', 0, CHORD_BARS * 4, tone(chord, 0, 0), 0.6));
    // A new voicing each time: which tone is on top.
    const turn = Math.floor(r() * 3);
    for (let i = 0; i < 3; i++) out.push(note('bed', 'pad', 0, CHORD_BARS * 4, tone(chord, i + turn, 1), 0.5));
  }
  if (r() < 0.22) out.push(note('bed', 'wind', r() * 2, 4 + r() * 4, 0, 0.3 + r() * 0.3));
}

function calm(out: Note[], chord: Chord, lead: Inst, motif: () => number, r: () => number, inPhrase: number) {
  // The motif comes back inside its phrase (bar n and n + 4), and is bent a little the second time.
  const resting = inPhrase % 4 === 3 ? r() < 0.7 : r() < 0.15;
  const held = lead === 'reed' || lead === 'bowed';
  if (!resting) {
    let beat = pick(motif, [0, 0, 0.5, 1]);
    let step = Math.floor(motif() * 4);
    while (beat < 3.5) {
      const dur = held ? pick(motif, [1.5, 2, 3]) : pick(motif, [0.5, 1, 1, 1.5, 2]);
      if (inPhrase >= 4 && r() < 0.25) step += r() < 0.5 ? 1 : -1;
      step = Math.max(0, Math.min(5, step + pick(motif, [-2, -1, -1, 1, 1, 2])));
      out.push(note('calm', lead, beat, Math.min(dur, 4 - beat), tone(chord, step, 2), 0.45 + r() * 0.3));
      beat += dur + (motif() < 0.35 ? 1 : 0);
    }
  }
  if (r() < 0.45) {
    const from = pick(r, [0, 1, 2]), step = pick(r, [0.5, 0.75]);
    for (let i = 0; i < 3; i++) out.push(note('calm', 'pluck', 2 + i * step, 1, tone(chord, from + i, 1), 0.25 + r() * 0.15));
  }
  if (r() < 0.18) out.push(note('calm', 'clank', Math.floor(r() * 8) / 2, 2, 0, 0.3 + r() * 0.3));
}

const BASS_PATTERNS: readonly (readonly number[])[] = [
  [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], [0, 0.75, 1.5, 2, 2.75, 3.5], [0, 1, 1.5, 2.5, 3], [0, 0.5, 1.5, 2, 3, 3.5], [0, 1.5, 2, 3.5],
];
const KICKS: readonly (readonly number[])[] = [[0, 2], [0, 2.5], [0, 1.5, 2], [0, 2, 3.5]];

function fight(out: Note[], chord: Chord, p: () => number, r: () => number, fill: number) {
  const bass = pick(p, BASS_PATTERNS), kick = pick(p, KICKS), shake = pick(p, [0.5, 0.5, 1]);
  for (const b of bass) {
    if (r() < 0.08) continue;
    const up = r() < 0.12 ? pick(r, [7, 12]) : 0;
    out.push(note('fight', 'bass', b, 0.4, tone(chord, 0, 0) + up, b === 0 ? 0.8 : 0.45 + r() * 0.2));
  }
  for (const b of kick) out.push(note('fight', 'kick', b, 0.5, 0, b === 0 ? 0.8 : 0.6));
  for (const b of [1, 3]) if (r() > 0.1) out.push(note('fight', 'rim', b, 0.3, 0, 0.35 + r() * 0.15));
  for (let b = 0; b < 4; b += shake) out.push(note('fight', 'shaker', b + (shake === 1 ? 0.5 : 0), 0.2, 0, b % 1 ? 0.18 : 0.3));
  if (fill) for (let b = 4 - 2 * fill; b < 4; b += 0.25) if (r() < 0.55) out.push(note('fight', r() < 0.5 ? 'rim' : 'tom', b, 0.25, 45 + Math.floor(r() * 3) * 4, 0.2 + (b - 2) * 0.15 + r() * 0.1));
}

const TOMS: readonly (readonly number[])[] = [
  [0, 0.75, 1.5, 2.5, 3.25], [0, 0.5, 1.75, 2, 3.5], [0.75, 1.5, 2.25, 3, 3.75], [0, 1.25, 1.5, 2.75, 3.5], [0.5, 1, 2.5, 3, 3.25],
];

function horde(out: Note[], chord: Chord, p: () => number, r: () => number, fill: number) {
  const toms = pick(p, TOMS), stabs = pick(p, [[0], [0, 2.5], [1.5, 3], [0, 1.5, 3]]);
  const low = 43 + Math.floor(p() * 3) * 2;
  for (const [i, b] of toms.entries()) {
    if (r() < 0.1) continue;
    out.push(note('horde', 'tom', b, 0.4, low + (i % 2) * 5 + (r() < 0.2 ? 3 : 0), 0.45 + r() * 0.3));
  }
  for (let b = 0.5; b < 4; b += 1) if (r() < 0.8) out.push(note('horde', 'bass', b, 0.3, tone(chord, 0, 1), 0.3 + r() * 0.15));
  if (r() < 0.75) for (const b of stabs) {
    for (const i of [0, 2]) out.push(note('horde', 'brass', b, 0.6, tone(chord, i, 1), 0.4 + r() * 0.2));
  }
  out.push(note('horde', 'snare', 3, 0.3, 0, 0.45));
  if (fill) for (let b = 4 - 2 * fill; b < 4; b += 0.25) out.push(note('horde', 'snare', b, 0.2, 0, 0.15 + (b - 2) * 0.12 + r() * 0.1));
}

const TAIKOS: readonly (readonly number[])[] = [[0, 0.75, 2, 2.75], [0, 1.5, 2, 3, 3.5], [0, 0.5, 2, 2.5, 3.5], [0, 1.75, 2.5, 3.25]];

function boss(out: Note[], chord: Chord, p: () => number, r: () => number, inPhrase: number, fill: number) {
  const drums = pick(p, TAIKOS);
  for (const b of drums) out.push(note('boss', 'taiko', b, 1, 0, b === 0 ? 0.9 : 0.5 + r() * 0.25));
  out.push(note('boss', 'snare', 2, 0.4, 0, 0.55));
  for (let b = 0; b < 4; b += 0.5) {
    if (r() < 0.12) continue;
    // The half step above the root is what makes it sound wrong.
    const bite = b >= 3 && r() < 0.3 ? 1 : 0;
    out.push(note('boss', 'bass', b, 0.35, tone(chord, 0, 0) + bite, b % 2 ? 0.45 : 0.65));
  }
  if (inPhrase % CHORD_BARS === 0) {
    const hold = pick(r, [3, 5, 6]);
    for (const i of [0, 1]) out.push(note('boss', 'brass', 0, hold, tone(chord, i, 1), 0.55));
    out.push(note('boss', 'trem', 0, CHORD_BARS * 4, tone(chord, pick(r, [1, 2, 3]), 2), 0.35 + r() * 0.2));
  }
  if (inPhrase % 4 === 0 || r() < 0.12) out.push(note('boss', 'toll', 0, 4, tone(chord, 0, 2), 0.5));
  if (r() < 0.3) out.push(note('boss', 'brass', 2.5 + Math.floor(r() * 3) * 0.5, 0.4, tone(chord, pick(r, [1, 2]), 2), 0.35));
  if (fill) for (let b = 4 - 2 * fill; b < 4; b += 0.25) if (r() < 0.75) out.push(note('boss', 'tom', b, 0.25, 41 + Math.floor(r() * 4) * 3, 0.3 + (b - 2) * 0.2));
}
