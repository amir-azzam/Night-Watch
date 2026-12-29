// HTTP (client files) and WebSocket (/ws) on one port, plus the fixed-rate loop.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { PING_EVERY_MS, SNAP_HZ, TICK_HZ } from '../shared/data/rules';
import { parseClientMsg, type ProfileMsg, type ServerMsg } from '../shared/protocol';
import { ProfileStore } from './profiles';
import { Room, type Member } from './room';

const DIST = fileURLToPath(new URL('../dist/client', import.meta.url));
const ASSETS_DIR = join(DIST, 'assets') + sep;
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2',
  '.json': 'application/json', '.ico': 'image/x-icon',
  '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
};
const PROFILES = fileURLToPath(new URL('../data/profiles.json', import.meta.url));
const DEFAULT_MAX_ROOMS = 6;
const DEFAULT_MAX_SOCKETS = 64;

/** The path of a request, or null if a stranger sent something unparseable. */
export function requestPath(url: string | undefined): string | null {
  try {
    return decodeURIComponent(new URL(`http://x${url ?? '/'}`).pathname);
  } catch {
    return null;
  }
}

function serveStatic(req: IncomingMessage, res: ServerResponse) {
  const asked = requestPath(req.url);
  if (asked === null || asked.includes('\0')) return void res.writeHead(400).end();
  const path = normalize(asked);
  let file = join(DIST, path);
  if (file !== DIST && !file.startsWith(DIST + sep)) return void res.writeHead(403).end();
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html');
  if (!existsSync(file)) return void res.writeHead(503).end('Client not built. Run npm run build.');
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'cache-control': file.endsWith('.html')
      ? 'no-cache'
      : file.startsWith(ASSETS_DIR)
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=3600',
  });
  createReadStream(file).pipe(res);
}

function sameOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = req.headers.host?.toLowerCase();
  if (!host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host;
  } catch {
    return false;
  }
}

export interface TickStats { ticks: number; totalMs: number; maxMs: number }

export interface AppOptions {
  port: number;
  dev?: boolean;
  runSeconds?: number;
  /** Where the shop's profiles are saved. null keeps them in memory. */
  profilesPath?: string | null;
  maxRooms?: number;
  maxSockets?: number;
}

/** The meta shop: answers with the profile as it is after the request. */
function shop(profiles: ProfileStore, msg: ProfileMsg): ServerMsg {
  let error: string | null = null;
  if (msg.t === 'buy') error = profiles.buy(msg.pid, msg.id);
  else if (msg.t === 'unlock') error = profiles.unlock(msg.pid, msg.hero);
  else if (msg.t === 'refund') profiles.refund(msg.pid);
  return { t: 'profile', profile: profiles.view(msg.pid), ...(error ? { error } : {}) };
}

export async function startApp(opts: AppOptions) {
  // 0 leaves the length to the host of each room.
  const fixedSeconds = opts.runSeconds ?? (Number(process.env.RUN_SECONDS) || 0);
  const envMaxRooms = Number(process.env.MAX_ROOMS);
  const maxRooms = opts.maxRooms ?? (Number.isInteger(envMaxRooms) && envMaxRooms > 0 ? envMaxRooms : DEFAULT_MAX_ROOMS);
  const maxSockets = opts.maxSockets ?? DEFAULT_MAX_SOCKETS;
  const rooms = new Map<string, Room>();
  const profiles = new ProfileStore(opts.profilesPath === undefined ? PROFILES : opts.profilesPath);
  const stats: TickStats = { ticks: 0, totalMs: 0, maxMs: 0 };

  const serveHealth = (req: IncomingMessage, res: ServerResponse): boolean => {
    if (requestPath(req.url) !== '/healthz') return false;
    let players = 0;
    for (const room of rooms.values()) players += room.members.size;
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, players }));
    return true;
  };

  const http = createServer();
  if (opts.dev) {
    const { createServer: createVite } = await import('vite');
    const vite = await createVite({
      configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
      server: { middlewareMode: true, ws: { server: http }, allowedHosts: true },
      appType: 'spa',
    });
    http.on('request', (req, res) => { if (!serveHealth(req, res)) vite.middlewares(req, res); });
  } else {
    http.on('request', (req, res) => { if (!serveHealth(req, res)) serveStatic(req, res); });
  }

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 2048,
    // Skip zlib on tiny control frames and avoid cross-frame context locks behind reverse proxies.
    perMessageDeflate: { threshold: 512, serverNoContextTakeover: true, clientNoContextTakeover: true, zlibDeflateOptions: { level: 1 } },
  });
  // Vite's HMR socket shares the port, so only /ws is ours.
  http.on('upgrade', (req, socket, head) => {
    if (requestPath(req.url) !== '/ws') {
      if (!opts.dev) socket.destroy();
      return;
    }
    if (!sameOrigin(req)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    if (wss.clients.size >= maxSockets) {
      socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
      return;
    }
    if ('setNoDelay' in socket && typeof socket.setNoDelay === 'function') socket.setNoDelay(true);
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  wss.on('connection', (ws) => {
    let room: Room | null = null;
    let member: Member | null = null;
    const send = (data: string | Uint8Array) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(data);
    };
    // A slow link drops frames instead of building an ever longer queue.
    const busy = () => ws.bufferedAmount > 16 * 1024;
    ws.on('message', (raw) => {
      const msg = parseClientMsg(String(raw));
      if (!msg) return;
      if (msg.t === 'profile' || msg.t === 'buy' || msg.t === 'refund' || msg.t === 'unlock') {
        return send(JSON.stringify(shop(profiles, msg)));
      }
      if (msg.t !== 'join') {
        // A connection whose seat another one has taken over is ignored.
        if (!room || !member || member.send !== send) return;
        room.handle(member.id, msg);
        if (msg.t === 'leave') {
          if (room.members.size === 0) rooms.delete(room.code);
          room = member = null;
        }
        return;
      }
      if (member) return;
      let found = rooms.get(msg.room);
      if (!found) {
        if (rooms.size >= maxRooms) return send(JSON.stringify({ t: 'err', msg: 'The server is full' }));
        found = new Room(msg.room, fixedSeconds, profiles);
        rooms.set(msg.room, found);
      }
      const joined = found.join(msg.name, send, busy, msg.pid, msg.seat);
      if (typeof joined === 'string') return send(JSON.stringify({ t: 'err', msg: joined }));
      room = found;
      member = joined;
    });
    ws.on('error', () => ws.terminate());
    ws.on('close', () => {
      if (!room || !member) return;
      room.disconnect(member.id, send);
      if (room.members.size === 0) rooms.delete(room.code);
    });
  });

  // Fixed step with catch-up, so timer jitter does not slow the game down.
  const step = 1 / TICK_HZ;
  let last = performance.now();
  let owed = 0;
  let snapOwed = 0;
  // Snapshots are stamped with the time the sim has covered, not with the wall clock. Ticks run
  // late or in pairs, and a wall stamp would turn that into zombies speeding up and slowing down.
  let simMs = performance.now();
  const loop = setInterval(() => {
    const now = performance.now();
    owed = Math.min(owed + (now - last) / 1000, step * 5);
    last = now;
    while (owed >= step) {
      owed -= step;
      const began = performance.now();
      for (const room of rooms.values()) {
        room.step(step);
        // The last held seat can time out here.
        if (room.members.size === 0) rooms.delete(room.code);
      }
      simMs += step * 1000;
      snapOwed += step;
      if (snapOwed >= 1 / SNAP_HZ - 1e-9) {
        snapOwed -= 1 / SNAP_HZ;
        for (const room of rooms.values()) room.sendSnapshots(Math.round(simMs));
      }
      if (rooms.size) {
        const took = performance.now() - began;
        stats.ticks++;
        stats.totalMs += took;
        stats.maxMs = Math.max(stats.maxMs, took);
      }
    }
  }, 1000 / TICK_HZ / 2);

  const pings = setInterval(() => {
    for (const room of rooms.values()) room.sendPings(performance.now());
  }, PING_EVERY_MS);

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject);
    http.listen(opts.port, resolve);
  });
  const address = http.address();
  const port = typeof address === 'object' && address ? address.port : opts.port;

  return {
    port,
    rooms,
    stats,
    close: () => {
      clearInterval(loop);
      clearInterval(pings);
      for (const ws of wss.clients) ws.terminate();
      http.close();
    },
  };
}
