import { request } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp } from '../server/app';
import { WebSocket } from 'ws';
import type { ClientMsg, ServerMsg, Snapshot } from '../shared/protocol';
import { snapshotDecoder } from '../shared/wire';

describe('http server', () => {
  let app: Awaited<ReturnType<typeof startApp>>;
  beforeAll(async () => { app = await startApp({ port: 0, profilesPath: null }); });
  afterAll(() => app.close());

  const status = (path: string) =>
    new Promise<number>((resolve, reject) => {
      request({ port: app.port, path }, (res) => {
        res.resume();
        resolve(res.statusCode!);
      }).on('error', reject).end();
    });

  it('survives unparseable paths', async () => {
    expect(await status('/%')).toBe(400);
    await status('//');
    await status('/%00');
    await status('/..%2f..%2fpackage.json');
    expect([200, 503]).toContain(await status('/'));
  });
});

/** A browser tab: one socket with its own snapshot decoder. */
async function tab(port: number) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const got: ServerMsg[] = [];
  const decode = snapshotDecoder();
  ws.on('message', (raw, isBinary) => got.push(isBinary ? decode(raw as Buffer) : JSON.parse(String(raw))));
  await new Promise((resolve, reject) => ws.on('open', resolve).on('error', reject));
  /** The next message of one kind that has arrived, or arrives within a second. */
  const next = async <T extends ServerMsg['t']>(t: T) => {
    for (let waited = 0; waited < 200; waited++) {
      const at = got.findIndex((m) => m.t === t);
      if (at >= 0) return got.splice(0, at + 1)[at] as Extract<ServerMsg, { t: T }>;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    throw new Error(`no ${t} message`);
  };
  return { send: (msg: ClientMsg) => ws.send(JSON.stringify(msg)), next, got, close: () => ws.close() };
}

const until = async (done: () => boolean) => {
  for (let waited = 0; waited < 200 && !done(); waited++) await new Promise((resolve) => setTimeout(resolve, 5));
  expect(done()).toBe(true);
};

describe('over a WebSocket', () => {
  let app: Awaited<ReturnType<typeof startApp>>;
  beforeAll(async () => { app = await startApp({ port: 0, profilesPath: null }); });
  afterAll(() => app.close());

  it('answers the shop outside any room', async () => {
    const pid = 'shop-test-profile-01';
    const a = await tab(app.port);
    a.send({ t: 'profile', pid });
    expect((await a.next('profile')).profile).toMatchObject({ gold: 0, ranks: {} });
    a.send({ t: 'buy', pid, id: 'max_hp' });
    expect(await a.next('profile')).toMatchObject({ error: 'Not enough gold', profile: { gold: 0, ranks: {} } });
    a.send({ t: 'refund', pid });
    expect((await a.next('profile')).error).toBeUndefined();
    a.close();
  });

  it('keeps a lone player’s run through a page refresh', async () => {
    const pid = 'solo-test-profile-01';
    const first = await tab(app.port);
    first.send({ t: 'join', room: 'SOLO', name: 'a', pid });
    const { you } = await first.next('joined');
    first.send({ t: 'hero', id: 'kestil' });
    first.send({ t: 'start' });
    await first.next('s');
    const room = app.rooms.get('SOLO')!;
    const world = room.world!;
    const player = world.players[0];
    first.close();
    await until(() => player.away);

    const stopped = world.time;
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(app.rooms.get('SOLO')).toBe(room);
    expect(world.time).toBe(stopped);

    const again = await tab(app.port);
    again.send({ t: 'join', room: 'SOLO', name: 'a', pid });
    expect((await again.next('joined')).you).toBe(you);
    const snap: Snapshot = await again.next('s');
    expect(snap.ps).toMatchObject([{ id: you, h: 'kestil', away: false }]);
    expect(room.world).toBe(world);
    expect(world.players[0]).toBe(player);
    again.close();
  });
});
