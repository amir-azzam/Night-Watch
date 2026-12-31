const WINDOW = 5;
const PENDING_CAP = 8; // a silent client cannot make the list grow
export const SLOW_PING_MS = 300;

export const smoothPing = (samples: readonly number[]) => [...samples].sort((a, b) => a - b)[(samples.length - 1) >> 1];

export class PingTracker {
  private sent = new Map<number, number>(); // ping number -> time sent
  private next = 0;
  private samples: number[] = [];
  private shown = -1;

  send(now: number): number {
    this.sent.set(++this.next, now);
    if (this.sent.size > PENDING_CAP) this.sent.delete(this.sent.keys().next().value!);
    return this.next;
  }

  /** Ignores numbers we did not send, so a client cannot invent its own ping. */
  reply(n: number, now: number) {
    const at = this.sent.get(n);
    if (at === undefined) return;
    this.sent.delete(n);
    this.samples.push(Math.max(0, now - at));
    if (this.samples.length > WINDOW) this.samples.shift();
    const median = Math.round(smoothPing(this.samples));
    this.shown = this.samples.length === 1 && median > SLOW_PING_MS ? -1 : median;
  }

  get ms() {
    return this.shown;
  }
}
