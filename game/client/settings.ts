// Player settings, kept in localStorage.
import { AIM_MODES, type AimMode } from '../shared/types';
export const CONTROLS = ['auto', 'touch', 'keys'] as const;
export type ControlsChoice = (typeof CONTROLS)[number];
export interface Settings {
  master: number; // 0..1
  music: number;
  sfx: number;
  aim: AimMode; // the last one chosen, here or with C
  showPing: boolean;
  controls: ControlsChoice; // 'auto' follows the device
}

export const DEFAULTS: Settings = { master: 0.8, music: 0.6, sfx: 0.8, aim: 'cursor', showPing: false, controls: 'auto' };
const KEY = 'nw.settings';

/** Takes whatever was stored and keeps only well formed values. */
export function parseSettings(raw: string | null): Settings {
  let saved: Record<string, unknown> = {};
  try {
    const value: unknown = JSON.parse(raw ?? '{}');
    if (typeof value === 'object' && value !== null) saved = value as Record<string, unknown>;
  } catch {
    // A broken entry falls back to the defaults.
  }
  const level = (k: 'master' | 'music' | 'sfx') =>
    typeof saved[k] === 'number' && Number.isFinite(saved[k]) ? Math.min(1, Math.max(0, saved[k])) : DEFAULTS[k];
  const flag = (k: 'showPing') => (typeof saved[k] === 'boolean' ? saved[k] : DEFAULTS[k]);
  // Older saves only knew whether auto-aim was on.
  const aim = AIM_MODES.find((mode) => mode === saved.aim) ?? (saved.autoAim === false ? 'manual' : DEFAULTS.aim);
  const controls = CONTROLS.find((choice) => choice === saved.controls) ?? DEFAULTS.controls;
  return { master: level('master'), music: level('music'), sfx: level('sfx'), aim, showPing: flag('showPing'), controls };
}

const read = () => (typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY));
export const settings: Settings = parseSettings(read());
const listeners = new Set<() => void>();

export function changeSettings(patch: Partial<Settings>) {
  Object.assign(settings, patch);
  localStorage.setItem(KEY, JSON.stringify(settings));
  for (const listener of listeners) listener();
}

export const onSettings = (listener: () => void) => void listeners.add(listener);

const aimListeners = new Set<(mode: AimMode) => void>();

/** A player's own choice of aim, from C or from the settings. It changes the live mode and is saved. */
export function chooseAim(aim: AimMode) {
  changeSettings({ aim });
  for (const listener of aimListeners) listener(aim);
}

export const onAimChosen = (listener: (mode: AimMode) => void) => void aimListeners.add(listener);
