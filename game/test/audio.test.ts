import { describe, expect, it } from 'vitest';
import { HERO_IDS } from '../shared/data/heroIds';
import { SYNTH_SFX, synthesizeSfx } from '../client/audio/attackSfx';
import { HERO_ATTACK_SOUND, MAX_VOICES, SOUND_RULES, Voices } from '../client/audio/cues';
import { MoodTracker, dangerOf } from '../client/audio/danger';
import { MIX } from '../client/audio/engine';
import { BPM, LAYERS, PHRASE_BARS, composeBar, progressionAt } from '../client/audio/score';
import type { Snapshot } from '../shared/protocol';

const snap = (near: number, players = 1) => ({
  ps: Array.from({ length: players }, () => ({ ls: 0, x: 0, y: 0, hp: 100, mhp: 100 })),
  e: Array.from({ length: near }, (_, i) => [i, 0, 100, 100, 100, 0]).flat(),
}) as unknown as Snapshot;

describe('danger and mood', () => {
  it('grows with nearby zombies and ignores far ones', () => {
    const far = snap(30);
    for (let i = 2; i < far.e.length; i += 6) far.e[i] = 5000;
    expect(dangerOf(far)).toBe(0);
    expect(dangerOf(snap(0))).toBe(0);
    expect(dangerOf(snap(10))).toBeGreaterThan(0.24);
    expect(dangerOf(snap(60))).toBe(1);
  });

  it('rises fast, calms down only after a hold, and lets the boss override', () => {
    const m = new MoodTracker();
    let t = 1;
    const run = (danger: number, seconds: number) => {
      for (let i = 0; i < seconds * 10; i++) m.set(danger, (t += 0.1));
    };
    run(0, 2);
    expect(m.mood).toBe('calm');
    run(0.4, 4);
    expect(m.mood).toBe('fight');
    run(1, 4);
    expect(m.mood).toBe('horde');
    run(0, 4);
    expect(m.mood).toBe('horde');
    run(0, 20);
    expect(m.mood).toBe('calm');
    m.set(0, t + 0.1, true);
    expect(m.mood).toBe('boss');
    m.reset();
    expect(m.mood).toBe('calm');
  });
});

describe('score', () => {
  // Pitches and timing only, so that loudness jitter does not count as variation.
  const shape = (seed: number, bar: number) => composeBar(seed, bar).map((n) => `${n.inst}:${n.beat}:${n.midi}`).join(' ');

  it('is the same for the same seed and keeps every note inside its bar', () => {
    expect(composeBar(5, 17)).toEqual(composeBar(5, 17));
    for (let bar = 0; bar < 200; bar++) {
      for (const n of composeBar(5, bar)) {
        expect(n.beat).toBeGreaterThanOrEqual(0);
        expect(n.beat).toBeLessThan(4);
        expect(n.dur).toBeGreaterThan(0);
      }
    }
  });

  it('never plays the same progression twice in a row', () => {
    for (let p = 1; p < 100; p++) expect(progressionAt(9, p, 10)).not.toBe(progressionAt(9, p - 1, 10));
  });

  it('does not repeat a phrase within ten minutes', () => {
    const bars = Math.ceil((10 * 60 * BPM) / 60 / 4);
    for (const seed of [1, 2, 3]) {
      const phrases = new Set<string>();
      const count = Math.floor(bars / PHRASE_BARS);
      for (let p = 0; p < count; p++) {
        phrases.add(Array.from({ length: PHRASE_BARS }, (_, b) => shape(seed, p * PHRASE_BARS + b)).join('|'));
      }
      expect(phrases.size).toBe(count);
    }
  });

  it('gives every layer notes and every scene a mix of them', () => {
    const played = new Set(Array.from({ length: 16 }, (_, b) => composeBar(1, b)).flat().map((n) => n.layer));
    expect([...played].sort()).toEqual([...LAYERS].sort());
    for (const scene of Object.values(MIX)) expect(Object.keys(scene).sort()).toEqual([...LAYERS].sort());
  });
});

describe('voice limits', () => {
  it('caps one cue and the crowd, but lets warnings through', () => {
    const v = new Voices();
    const held = Array.from({ length: SOUND_RULES.hit.voices }, () => v.take('hit'));
    expect(v.free('hit', SOUND_RULES.hit.voices)).toBe(false);
    held[0]();
    expect(v.free('hit', SOUND_RULES.hit.voices)).toBe(true);
    for (let i = 0; i < MAX_VOICES; i++) v.take(`other${i}`);
    expect(v.free('shot_bow', 3)).toBe(false);
    expect(v.free('player_hurt', 2)).toBe(true);
  });
});

describe('per-character attack sounds', () => {
  it('gives every hero a unique sound rule and synthesizes finite non-silent waveforms', () => {
    const cues = new Set(HERO_IDS.map((h) => HERO_ATTACK_SOUND[h]));
    expect(cues.size).toBe(HERO_IDS.length);
    for (const name of SYNTH_SFX) {
      expect(SOUND_RULES[name]).toBeDefined();
      const pcm = synthesizeSfx(name, 22050, 0);
      expect(pcm.length).toBeGreaterThan(500);
      let peak = 0;
      for (let i = 0; i < pcm.length; i++) {
        expect(Number.isFinite(pcm[i])).toBe(true);
        peak = Math.max(peak, Math.abs(pcm[i]));
      }
      expect(peak).toBeGreaterThan(0.5);
    }
  });
});
