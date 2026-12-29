// Effects come from audio/manifest.json: {sfx: {name: [files]}}. Music is composed in code, see
// score.ts. A missing manifest or file means that sound is silent, never an error.
import { onSettings, settings } from '../settings';
import type { Snapshot } from '../../shared/protocol';
import { buildSynthBuffers } from './attackSfx';
import { SOUND_RULES, Throttle, Voices, musicFor, warns, type Music, type Sfx } from './cues';
import { mood } from './danger';
import { MusicEngine, type Scene } from './engine';
import { buses, type Buses } from './mix';
import { MAP_LEAD, type Inst } from './score';

const ROOT = 'audio/';
/** Music is booked this far ahead, which covers the slow timers of a background tab. */
const AHEAD_SECONDS = 1.5;
const TICK_MS = 200;

interface Manifest { sfx?: Record<string, string[] | string> }

export class GameAudio {
  private ctx: AudioContext | null = null;
  private out: Buses | null = null;
  private engine: MusicEngine | null = null;
  private sounds = new Map<string, AudioBuffer[]>();
  private wanted: Music = 'menu';
  private paused = false;
  private picking = false;
  private lead: Inst | undefined;
  private throttle = new Throttle();
  private voices = new Voices();
  /** How many times each sound has started, for the screenshot check. */
  readonly counts: Record<string, number> = {};

  /**
   * Browsers only let sound start from a key or a press, so nothing is made until the first one.
   * A later one resumes audio that the browser has since put to sleep.
   */
  load() {
    const gesture = (e: Event) => {
      // Escape does not count as using the page.
      if (e instanceof KeyboardEvent && e.code === 'Escape') return;
      if (!this.ctx) void this.start();
      void this.ctx?.resume().catch(() => {});
    };
    for (const type of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(type, gesture);
  }

  private async start() {
    let ctx: AudioContext;
    try {
      ctx = this.ctx = new AudioContext();
    } catch {
      return;
    }
    this.out = buses(ctx);
    this.engine = new MusicEngine(ctx, this.out.music, Math.floor(Math.random() * 2 ** 31));
    for (const [name, takes] of buildSynthBuffers(ctx)) this.sounds.set(name, takes);
    this.applyVolume();
    onSettings(() => this.applyVolume());
    setInterval(() => this.tick(), TICK_MS);

    let manifest: Manifest;
    try {
      const res = await fetch(`${ROOT}manifest.json`);
      // The server answers a missing file with the app page, so check what came back.
      if (!res.ok || !res.headers.get('content-type')?.includes('json')) return;
      manifest = (await res.json()) as Manifest;
    } catch {
      return;
    }
    for (const [name, files] of Object.entries(manifest.sfx ?? {})) {
      for (const file of [files].flat()) {
        void this.buffer(file).then((b) => {
          if (b) this.sounds.set(name, [...(this.sounds.get(name) ?? []), b]);
        });
      }
    }
  }

  private async buffer(file: string): Promise<AudioBuffer | null> {
    try {
      const res = await fetch(ROOT + file);
      if (!res.ok || res.headers.get('content-type')?.includes('html')) return null;
      return await this.ctx!.decodeAudioData(await res.arrayBuffer());
    } catch {
      return null;
    }
  }

  private applyVolume() {
    this.out?.volume(settings.master, settings.music, settings.sfx);
  }

  play(name: Sfx, loudness = 1) {
    const ctx = this.ctx;
    const takes = this.sounds.get(name);
    if (!ctx || !this.out || ctx.state !== 'running' || !takes) return;
    const rule = SOUND_RULES[name];
    if (!this.voices.free(name, rule.voices) || !this.throttle.ok(name, ctx.currentTime, rule.gap)) return;
    const source = ctx.createBufferSource();
    source.buffer = takes[Math.floor(Math.random() * takes.length)];
    source.playbackRate.value = 1 + (Math.random() * 2 - 1) * rule.vary;
    const gain = ctx.createGain();
    gain.gain.value = rule.gain * loudness * (1 - Math.random() * rule.varyGain);
    source.connect(gain).connect(this.out.sfx);
    source.onended = this.voices.take(name);
    source.start();
    this.counts[name] = (this.counts[name] ?? 0) + 1;
  }

  /** Which part of the game the music is for. */
  music(name: Music) {
    if (name === 'menu') {
      mood.reset();
      this.paused = this.picking = false;
      this.lead = undefined;
    }
    this.wanted = name;
    this.tick();
  }

  /** What of one snapshot the music answers to: the danger, the map, a pause, a pick and bad news. */
  follow(before: Snapshot | null, s: Snapshot, you: number) {
    const over = s.ph === 'won' || s.ph === 'lost';
    this.paused = !over && !!s.pause?.paused;
    this.picking = !over && !!s.lu;
    this.lead = over ? undefined : MAP_LEAD[s.map];
    if (!over && before && warns(before, s, you)) this.engine?.warn();
    this.music(musicFor(s));
  }

  /**
   * How much danger the crew is in: a number from 0 to 1, or a snapshot to read it from. musicFor()
   * already does this for every snapshot, so only other callers need it.
   */
  intensity(danger: number | Snapshot) {
    if (typeof danger === 'number') mood.set(danger, performance.now() / 1000);
    else mood.observe(danger);
  }

  get track(): Music | null {
    return this.engine ? this.wanted : null;
  }

  /** The layers now playing. */
  get scene(): Scene {
    if (this.paused) return 'paused';
    return this.wanted === 'menu' ? 'menu' : this.wanted === 'boss' ? 'boss' : mood.mood;
  }

  private tick() {
    const ctx = this.ctx;
    if (!ctx || !this.engine || ctx.state !== 'running') return;
    this.engine.set(this.scene);
    this.engine.cards(this.picking);
    this.engine.lead = this.lead;
    if (settings.master > 0 && settings.music > 0) this.engine.schedule(ctx.currentTime + AHEAD_SECONDS);
  }
}

export const audio = new GameAudio();
