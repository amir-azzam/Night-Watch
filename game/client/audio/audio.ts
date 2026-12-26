// Plays audio/manifest.json when it exists: {sfx: {name: [files]}, music: {menu, run, boss}}.
// A missing manifest or file means silence, never an error.
import { onSettings, settings } from '../settings';
import { SOUND_RULES, Throttle, type Music, type Sfx } from './cues';

const FADE_SECONDS = 1.5;
const ROOT = 'audio/';

interface Manifest { sfx?: Record<string, string[] | string>; music?: Partial<Record<Music, string>> }

export class GameAudio {
  private ctx: AudioContext | null = null;
  private sfxGain!: GainNode;
  private musicGain!: GainNode;
  private masterGain!: GainNode;
  private sounds = new Map<string, AudioBuffer[]>();
  private tracks = new Map<Music, AudioBuffer>();
  private playing: { name: Music; source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private wanted: Music = 'menu';
  private throttle = new Throttle();
  /** How many times each sound has started, for the screenshot check. */
  readonly counts: Record<string, number> = {};

  async load() {
    let manifest: Manifest;
    try {
      const res = await fetch(`${ROOT}manifest.json`);
      // The server answers a missing file with the app page, so check what came back.
      if (!res.ok || !res.headers.get('content-type')?.includes('json')) return;
      manifest = (await res.json()) as Manifest;
    } catch {
      return;
    }
    const ctx = (this.ctx = new AudioContext());
    this.masterGain = ctx.createGain();
    this.masterGain.connect(ctx.destination);
    this.sfxGain = ctx.createGain();
    this.sfxGain.connect(this.masterGain);
    this.musicGain = ctx.createGain();
    this.musicGain.connect(this.masterGain);
    this.applyVolume();
    onSettings(() => this.applyVolume());
    // Browsers keep audio silent until the player does something.
    const unlock = () => void ctx.resume().catch(() => {});
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    unlock();

    for (const [name, files] of Object.entries(manifest.sfx ?? {})) {
      for (const file of [files].flat()) {
        void this.buffer(file).then((b) => {
          if (b) this.sounds.set(name, [...(this.sounds.get(name) ?? []), b]);
        });
      }
    }
    for (const [name, file] of Object.entries(manifest.music ?? {}) as [Music, string][]) {
      void this.buffer(file).then((b) => {
        if (!b) return;
        this.tracks.set(name, b);
        if (name === this.wanted) this.startMusic();
      });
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
    this.masterGain.gain.value = settings.master;
    this.sfxGain.gain.value = settings.sfx;
    this.musicGain.gain.value = settings.music;
  }

  play(name: Sfx, loudness = 1) {
    const ctx = this.ctx;
    const takes = this.sounds.get(name);
    if (!ctx || ctx.state !== 'running' || !takes) return;
    const rule = SOUND_RULES[name];
    if (!this.throttle.ok(name, ctx.currentTime, rule.gap)) return;
    const source = ctx.createBufferSource();
    source.buffer = takes[Math.floor(Math.random() * takes.length)];
    source.playbackRate.value = 1 + (Math.random() * 2 - 1) * rule.vary;
    const gain = ctx.createGain();
    gain.gain.value = rule.gain * loudness;
    source.connect(gain).connect(this.sfxGain);
    source.start();
    this.counts[name] = (this.counts[name] ?? 0) + 1;
  }

  /** Crossfades to the track for this state. */
  music(name: Music) {
    if (name === this.wanted && this.playing) return;
    this.wanted = name;
    this.startMusic();
  }

  get track() {
    return this.playing?.name ?? null;
  }

  private startMusic() {
    const ctx = this.ctx;
    const buffer = this.tracks.get(this.wanted);
    if (!ctx || this.playing?.name === this.wanted) return;
    const old = this.playing;
    if (old) {
      old.gain.gain.setValueAtTime(old.gain.gain.value, ctx.currentTime);
      old.gain.gain.linearRampToValueAtTime(0, ctx.currentTime + FADE_SECONDS);
      old.source.stop(ctx.currentTime + FADE_SECONDS);
      this.playing = null;
    }
    if (!buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + FADE_SECONDS);
    source.connect(gain).connect(this.musicGain);
    source.start();
    this.playing = { name: this.wanted, source, gain };
  }
}

export const audio = new GameAudio();
