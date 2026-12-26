// This browser's save. The id is made once and kept, and everything else lives on the host's
// server under it. The seat remembers the room of this tab, so a refresh takes it back.
import { SHOP } from '../shared/data/design';
import { PROFILE_ID, type ProfileView } from '../shared/protocol';
import type { HeroId } from '../shared/types';

const ID_KEY = 'nw.pid';
const SEAT_KEY = 'nw.seat';

/** randomUUID only exists on https and localhost, and a friend on the same network is neither. */
function randomId() {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function profileId(): string {
  const saved = localStorage.getItem(ID_KEY);
  if (saved && PROFILE_ID.test(saved)) return saved;
  const made = randomId();
  localStorage.setItem(ID_KEY, made);
  return made;
}

/** `token` comes back with 'joined', and takes this tab's own seat when two tabs share a profile. */
export interface Seat { room: string; name: string; token?: string }

export function savedSeat(): Seat | null {
  try {
    const seat = JSON.parse(sessionStorage.getItem(SEAT_KEY) ?? 'null') as Seat | null;
    return seat && typeof seat.room === 'string' && typeof seat.name === 'string' ? seat : null;
  } catch {
    return null;
  }
}

export const keepSeat = (seat: Seat | null) =>
  (seat ? sessionStorage.setItem(SEAT_KEY, JSON.stringify(seat)) : sessionStorage.removeItem(SEAT_KEY));

export interface ProfileState { view: ProfileView | null; error: string }

export const profile: ProfileState = { view: null, error: '' };
const listeners = new Set<() => void>();
export const onProfile = (listener: () => void) => void listeners.add(listener);

export function setProfile(view: ProfileView, error = '') {
  profile.view = view;
  profile.error = error;
  for (const listener of listeners) listener();
}

export interface LockedHero { task: string; gold: number; canBuy: boolean }

/** Heroes this profile still has to unlock. None until the server has answered. */
export function lockedHeroes(view: ProfileView | null = profile.view): Partial<Record<HeroId, LockedHero>> {
  if (!view) return {};
  return Object.fromEntries(SHOP.heroes.locked
    .filter((h) => !view.unlocked.includes(h.id))
    .map((h) => [h.id, { task: h.task, gold: h.gold, canBuy: view.gold >= h.gold }]));
}
