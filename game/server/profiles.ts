// The meta shop's save file: gold, upgrade ranks and unlocked heroes, keyed by the random id a
// browser keeps in localStorage. There is no account.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { SHOP } from '../shared/data/design';
import type { ProfileView } from '../shared/protocol';
import type { HeroId } from '../shared/types';

export interface Profile {
  gold: number;
  ranks: Record<string, number>;
  unlocked: HeroId[]; // locked heroes bought or earned
  starter?: boolean; // the one-time first run award is spent
}

/** The first paid run is topped up to this, the price of the cheapest upgrade. */
export const STARTER_GOLD = Math.min(...SHOP.upgrades.map((u) => u.costs[0]));

const fresh = (): Profile => ({ gold: 0, ranks: {}, unlocked: [] });
const locked = (hero: HeroId) => SHOP.heroes.locked.find((l) => l.id === hero);

/** Keeps only what a profile may hold, so a hand edited file cannot break a run. */
function clean(raw: Partial<Profile> | undefined): Profile {
  const out = fresh();
  if (Number.isFinite(raw?.gold)) out.gold = Math.max(0, Math.floor(raw!.gold!));
  for (const u of SHOP.upgrades) {
    const n = Math.floor(Number(raw?.ranks?.[u.id]));
    if (n > 0) out.ranks[u.id] = Math.min(u.ranks, n);
  }
  if (raw?.starter) out.starter = true;
  out.unlocked = SHOP.heroes.locked.map((l) => l.id).filter((id) => raw?.unlocked?.includes(id));
  return out;
}

export class ProfileStore {
  private profiles = new Map<string, Profile>();

  /** With no path the profiles live in memory only. */
  constructor(private readonly path: string | null = null) {
    if (!path || !existsSync(path)) return;
    try {
      for (const [pid, raw] of Object.entries(JSON.parse(readFileSync(path, 'utf8')) as Record<string, Profile>)) {
        this.profiles.set(pid, clean(raw));
      }
    } catch (error) {
      // Keep the unreadable file for a person to look at, instead of writing over it.
      renameSync(path, `${path}.bad`);
      console.error(`Could not read ${path}, moved it to ${path}.bad:`, error);
    }
  }

  private read(pid: string): Profile {
    return this.profiles.get(pid) ?? fresh();
  }

  private write(pid: string, profile: Profile) {
    this.profiles.set(pid, profile);
    if (!this.path) return;
    try {
      mkdirSync(dirname(this.path), { recursive: true });
      writeFileSync(`${this.path}.tmp`, JSON.stringify(Object.fromEntries(this.profiles), null, 1));
      renameSync(`${this.path}.tmp`, this.path);
    } catch (error) {
      console.error(`Could not save ${this.path}:`, error);
    }
  }

  view(pid: string): ProfileView {
    const p = this.read(pid);
    return { gold: p.gold, ranks: { ...p.ranks }, unlocked: [...SHOP.heroes.freeFromStart, ...p.unlocked] };
  }

  ranks(pid: string): Record<string, number> {
    return { ...this.read(pid).ranks };
  }

  mayPick(pid: string, hero: HeroId): boolean {
    return !locked(hero) || this.read(pid).unlocked.includes(hero);
  }

  /** Buys one rank. Returns why it could not, or null. */
  buy(pid: string, id: string): string | null {
    const p = this.read(pid);
    const u = SHOP.upgrades.find((x) => x.id === id);
    if (!u) return 'No such upgrade';
    const have = p.ranks[id] ?? 0;
    if (have >= u.ranks) return 'Already at the last rank';
    if (p.gold < u.costs[have]) return 'Not enough gold';
    this.write(pid, { ...p, gold: p.gold - u.costs[have], ranks: { ...p.ranks, [id]: have + 1 } });
    return null;
  }

  /** Gives back every coin spent on upgrades. Heroes stay unlocked. */
  refund(pid: string) {
    const p = this.read(pid);
    let spent = 0;
    for (const u of SHOP.upgrades) for (let k = 0; k < (p.ranks[u.id] ?? 0); k++) spent += u.costs[k];
    if (spent) this.write(pid, { ...p, gold: p.gold + spent, ranks: {} });
  }

  unlock(pid: string, hero: HeroId): string | null {
    const p = this.read(pid);
    const l = locked(hero);
    if (!l || p.unlocked.includes(hero)) return 'Already unlocked';
    if (p.gold < l.gold) return 'Not enough gold';
    this.write(pid, { ...p, gold: p.gold - l.gold, unlocked: [...p.unlocked, hero] });
    return null;
  }

  /**
   * Adds a run's gold and the heroes it earned. The first run that pays anything is topped up
   * so the balance buys the cheapest upgrade. Returns the balance, the top up and the new unlocks.
   */
  pay(pid: string, gold: number, earned: readonly HeroId[]): { gold: number; starter: number; unlocked: HeroId[] } {
    const p = this.read(pid);
    const unlocked = earned.filter((h) => locked(h) && !p.unlocked.includes(h));
    const first = !p.starter && gold > 0;
    const starter = first ? Math.max(0, STARTER_GOLD - p.gold - gold) : 0;
    const next = { ...p, gold: p.gold + gold + starter, unlocked: [...p.unlocked, ...unlocked], starter: p.starter || first };
    this.write(pid, next);
    return { gold: next.gold, starter, unlocked };
  }
}
