// Build the client, start the server and open a Cloudflare quick tunnel to it.
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.PORT) || 3000;

const build = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { cwd: root, stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);

const children = [];
let closing = false;
function close(code = 0) {
  if (closing) return;
  closing = true;
  for (const child of children) child.kill('SIGTERM');
  setTimeout(() => process.exit(code), 300);
}
process.on('SIGINT', () => close());
process.on('SIGTERM', () => close());
process.on('SIGHUP', () => close());

function start(label, command, args, onText) {
  const child = spawn(command, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  const tail = [];
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (chunk) => {
      tail.push(String(chunk));
      if (tail.length > 20) tail.shift();
      onText(String(chunk));
    });
  }
  child.on('error', (e) => { console.error(`${label} failed to start: ${e.message}`); close(1); });
  child.on('exit', (code) => {
    if (closing) return;
    console.error(`${label} stopped (code ${code}).\n${tail.join('')}`);
    close(1);
  });
}

let tunnelStarted = false;
start('Server', process.execPath, ['--import', 'tsx', 'server/index.ts'], (text) => {
  if (tunnelStarted || !text.includes('Game running')) return;
  tunnelStarted = true;
  console.log(text.trim());
  console.log('Opening tunnel...');
  let printed = false;
  start('Tunnel', 'cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://localhost:${port}`], (out) => {
    const url = out.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/)?.[0];
    if (!url || printed) return;
    printed = true;
    // Everyone has to open the same room, so the code is part of the link.
    const room = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join('');
    console.log(`\nSend this link to your friends:\n\n  ${url}/?room=${room}\n\nIt can take a few seconds to start working. Press Ctrl+C to stop.`);
  });
});
