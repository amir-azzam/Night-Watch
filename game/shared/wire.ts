// How a snapshot travels. Zombies, projectiles and pickups are packed into bytes, and everything
// that did not change since the last frame is left out. Both ends keep state, which is safe
// because a WebSocket delivers every message, in order. The sender must not drop an encoded frame.
//
// [u8 full][u32 header bytes][header JSON]
// [u16 n][zombie x n][u16 n][projectile x n][u16 n][pickup x n][u16 n][removed pickup id x n]
import { ENEMY_STRIDE, PROJ_STRIDE, type PlayerSnap, type SelfSnap, type Snapshot } from './protocol';

const ENEMY_BYTES = 11; // id u32, type u8, x u16, y u16, hp u8, flags u8
const PROJ_BYTES = 15; // id i32, kind u8, x i16, y i16, angle*100 i16, radius u16, owner u16
const PICKUP_BYTES = 9; // id u32, kind u8, x u16, y u16

/** Sent every frame, or handled on its own. */
const UNTRACKED = new Set(['t', 'st', 'ps', 'fx', 'e', 'pr', 'pk']);

type Pickup = Snapshot['pk'][number];
type Seat = [id: number, n: string, h: PlayerSnap['h'], c: number];

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const u8 = (v: number) => clamp(v, 0, 255);
const u16 = (v: number) => clamp(v, 0, 65535);
const i16 = (v: number) => clamp(v, -32768, 32767);

export function snapshotEncoder() {
  const last = new Map<string, string>(); // header key -> the JSON last sent
  const pickups = new Map<number, Pickup>();
  let full = true;

  return (snap: Snapshot): Uint8Array => {
    const fields: string[] = [`"st":${snap.st}`];
    const track = (key: string, value: unknown) => {
      const json = JSON.stringify(value);
      if (last.get(key) === json) return;
      last.set(key, json);
      fields.push(`"${key}":${json}`);
    };
    for (const [key, value] of Object.entries(snap)) if (!UNTRACKED.has(key) && key !== 'me' && key !== 'lu') track(key, value);
    // Your build and the cards of a pick are long text that rarely changes, so they travel apart
    // from the cooldowns and the pick timer beside them.
    const { items, slots, sets, ...self } = snap.me ?? ({} as Partial<SelfSnap>);
    const { choices, ...pick } = snap.lu ?? ({} as Partial<NonNullable<Snapshot['lu']>>);
    track('me', snap.me && self);
    track('kit', snap.me && { items, slots, sets });
    track('lu', snap.lu && pick);
    track('cards', snap.lu && choices);
    // Name, hero and colour never change in a run, so they are sent apart from the rest.
    track('seats', snap.ps.map((p): Seat => [p.id, p.n, p.h, p.c]));
    fields.push(`"ps":${JSON.stringify(snap.ps.map(({ n: _n, h: _h, c: _c, ...moving }) => moving))}`);
    if (snap.fx.length) fields.push(`"fx":${JSON.stringify(snap.fx)}`);
    const header = new TextEncoder().encode(`{${fields.join(',')}}`);

    const changed: Pickup[] = [];
    const present = new Set<number>();
    for (const k of snap.pk) {
      present.add(k[0]);
      const had = pickups.get(k[0]);
      if (had && had[1] === k[1] && had[2] === k[2] && had[3] === k[3]) continue;
      pickups.set(k[0], k);
      changed.push(k);
    }
    const gone: number[] = [];
    for (const id of pickups.keys()) if (!present.has(id)) gone.push(id);
    for (const id of gone) pickups.delete(id);

    const zombies = snap.e.length / ENEMY_STRIDE, shots = snap.pr.length / PROJ_STRIDE;
    const out = new Uint8Array(1 + 4 + header.length + 8 + zombies * ENEMY_BYTES + shots * PROJ_BYTES
      + changed.length * PICKUP_BYTES + gone.length * 4);
    const view = new DataView(out.buffer);
    out[0] = full ? 1 : 0;
    full = false;
    view.setUint32(1, header.length);
    out.set(header, 5);
    let at = 5 + header.length;

    view.setUint16(at, zombies);
    at += 2;
    for (let i = 0; i < snap.e.length; i += ENEMY_STRIDE, at += ENEMY_BYTES) {
      const e = snap.e;
      view.setUint32(at, e[i]);
      view.setUint8(at + 4, e[i + 1]);
      view.setUint16(at + 5, u16(e[i + 2]));
      view.setUint16(at + 7, u16(e[i + 3]));
      view.setUint8(at + 9, u8(e[i + 4]));
      view.setUint8(at + 10, e[i + 5]);
    }
    view.setUint16(at, shots);
    at += 2;
    for (let i = 0; i < snap.pr.length; i += PROJ_STRIDE, at += PROJ_BYTES) {
      const q = snap.pr;
      view.setInt32(at, q[i]);
      view.setUint8(at + 4, q[i + 1]);
      view.setInt16(at + 5, i16(q[i + 2]));
      view.setInt16(at + 7, i16(q[i + 3]));
      view.setInt16(at + 9, i16(Math.round(q[i + 4] * 100)));
      view.setUint16(at + 11, u16(q[i + 5]));
      view.setUint16(at + 13, u16(q[i + 6]));
    }
    view.setUint16(at, changed.length);
    at += 2;
    for (const [id, kind, x, y] of changed) {
      view.setUint32(at, id);
      view.setUint8(at + 4, kind);
      view.setUint16(at + 5, u16(x));
      view.setUint16(at + 7, u16(y));
      at += PICKUP_BYTES;
    }
    view.setUint16(at, gone.length);
    at += 2;
    for (const id of gone) {
      view.setUint32(at, id);
      at += 4;
    }
    return out;
  };
}

export function snapshotDecoder() {
  let header: Record<string, unknown> = {};
  const pickups = new Map<number, Pickup>();

  return (bytes: Uint8Array): Snapshot => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes[0]) {
      header = {};
      pickups.clear();
    }
    const length = view.getUint32(1);
    const sent = JSON.parse(new TextDecoder().decode(bytes.subarray(5, 5 + length))) as Record<string, unknown>;
    header = { ...header, ...sent };
    let at = 5 + length;
    const count = () => {
      const n = view.getUint16(at);
      at += 2;
      return n;
    };

    const e: number[] = [];
    for (let n = count(); n > 0; n--, at += ENEMY_BYTES) {
      e.push(view.getUint32(at), view.getUint8(at + 4), view.getUint16(at + 5), view.getUint16(at + 7), view.getUint8(at + 9), view.getUint8(at + 10));
    }
    const pr: number[] = [];
    for (let n = count(); n > 0; n--, at += PROJ_BYTES) {
      pr.push(view.getInt32(at), view.getUint8(at + 4), view.getInt16(at + 5), view.getInt16(at + 7), view.getInt16(at + 9) / 100,
        view.getUint16(at + 11), view.getUint16(at + 13));
    }
    for (let n = count(); n > 0; n--, at += PICKUP_BYTES) {
      const id = view.getUint32(at);
      pickups.set(id, [id, view.getUint8(at + 4), view.getUint16(at + 5), view.getUint16(at + 7)]);
    }
    for (let n = count(); n > 0; n--, at += 4) pickups.delete(view.getUint32(at));

    const seats = new Map((header.seats as Seat[]).map(([id, n, h, c]) => [id, { n, h, c }]));
    const { seats: _seats, kit, cards, me, lu, ...rest } = header;
    return {
      ...(rest as unknown as Snapshot),
      me: me ? ({ ...(me as object), ...(kit as object) } as SelfSnap) : null,
      lu: lu ? ({ ...(lu as object), choices: cards } as NonNullable<Snapshot['lu']>) : null,
      t: 's',
      ps: (sent.ps as PlayerSnap[]).map((p) => ({ ...p, ...seats.get(p.id)! })),
      fx: (sent.fx as Snapshot['fx']) ?? [],
      e,
      pr,
      pk: [...pickups.values()],
    };
  };
}
