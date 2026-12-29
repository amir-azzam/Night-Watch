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

  const get = (path: string) =>
    new Promise<{ status: number; body: string; headers: Record<string, string | string[] | undefined> }>((resolve, reject) => {
      request({ port: app.port, path }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => resolve({ status: res.statusCode!, body, headers: res.headers }));
      }).on('error', reject).end();
    });

  it('survives unparseable paths', async () => {
    expect((await get('/%')).status).toBe(400);
    await get('//');
    await get('/%00');
    await get('/..%2f..%2fpackage.json');
    expect([200, 503]).toContain((await get('/')).status);
  });

  it('reports room and player counts on /healthz', async () => {
    const idle = await get('/healthz');
    expect(idle.status).toBe(200);
    expect(idle.headers['cache-control']).toBe('no-store');
    expect(JSON.parse(idle.body)).toEqual({ ok: true, rooms: 0, players: 0 });

    const client = await tab(app.port);
    client.send({ t: 'join', room: 'HLTH', name: 'a' });
    await client.next('joined');
    const busy = await get('/healthz');
    expect(JSON.parse(busy.body)).toEqual({ ok: true, rooms: 1, players: 1 });
    client.close();
    await until(() => app.rooms.size === 0);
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

  it('enforces same-origin on WebSocket upgrades and caps rooms & sockets', async () => {
    const guarded = await startApp({ port: 0, profilesPath: null, maxRooms: 1, maxSockets: 2 });
    try {
      await expect(new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`ws://localhost:${guarded.port}/ws`, { headers: { origin: 'https://evil.example' } });
        ws.on('open', () => { ws.close(); resolve(); });
        ws.on('unexpected-response', (_req, res) => reject(new Error(`status:${res.statusCode}`)));
        ws.on('error', reject);
      })).rejects.toThrow('status:403');

      const okOrigin = new WebSocket(`ws://localhost:${guarded.port}/ws`, { headers: { origin: `http://localhost:${guarded.port}` } });
      await new Promise<void>((resolve, reject) => okOrigin.on('open', resolve).on('error', reject));

      const second = await tab(guarded.port);
      second.send({ t: 'join', room: 'ROOM', name: 'a' });
      await second.next('joined');

      await expect(new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`ws://localhost:${guarded.port}/ws`);
        ws.on('open', () => { ws.close(); resolve(); });
        ws.on('unexpected-response', (_req, res) => reject(new Error(`status:${res.statusCode}`)));
        ws.on('error', reject);
      })).rejects.toThrow('status:503');

      await new Promise<void>((resolve) => { okOrigin.once('close', () => resolve()); okOrigin.close(); });
      await new Promise((resolve) => setTimeout(resolve, 20));
      const third = await tab(guarded.port);
      third.send({ t: 'join', room: 'FULL', name: 'b' });
      expect(await third.next('err')).toMatchObject({ msg: 'The server is full' });
      second.close();
      third.close();
    } finally {
      guarded.close();
    }
  });
});
