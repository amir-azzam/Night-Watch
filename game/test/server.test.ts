import { request } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp } from '../server/app';

describe('http server', () => {
  let app: Awaited<ReturnType<typeof startApp>>;
  beforeAll(async () => { app = await startApp({ port: 0 }); });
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
