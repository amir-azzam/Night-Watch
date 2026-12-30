import { describe, expect, it } from 'vitest';
import { PingTracker } from '../server/ping';

function feed(samples: number[]) {
  const ping = new PingTracker();
  const shown: number[] = [];
  let now = 0;
  for (const sample of samples) {
    now += 10_000;
    ping.reply(ping.send(now), now + sample);
    shown.push(ping.ms);
  }
  return shown;
}

describe('ping smoothing', () => {
  it.each([301, 1200])('holds back a lone first reply of %i ms until a second one', (stall) => {
    expect(feed([stall])).toEqual([-1]);
  });

  it('shows a first reply of 300 ms or less at once', () => {
    expect(feed([70])).toEqual([70]);
    expect(feed([300])).toEqual([300]);
  });

  it('reports a slow connection once two replies agree', () => {
    expect(feed([350, 350])).toEqual([-1, 350]);
  });

  it.each([600, 2000])('forgets a %i ms startup stall on the very next reply', (stall) => {
    expect(feed([stall, 70, 70, 70]).slice(1)).toEqual([70, 70, 70]);
  });

  it('ignores one stall between steady replies', () => {
    expect(feed([70, 70, 70, 2000, 70]).slice(3)).toEqual([70, 70]);
  });

  it('reports a connection that is really slow', () => {
    expect(feed([350, 350, 350, 350, 350])).toEqual([-1, 350, 350, 350, 350]);
  });

  it('follows a connection that turns slow within three replies', () => {
    expect(feed([70, 70, 70, 70, 70, 350, 350, 350]).at(-1)).toBe(350);
  });
});
