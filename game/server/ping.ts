// Round trip per connection, from ping messages the client echoes back.
const SMOOTHING = 0.25; // weight of the newest sample
const PENDING_CAP = 8; // a silent client cannot make the list grow

export const smoothPing = (previous: number | null, sample: number) =>
  previous === null ? sample : previous + (sample - previous) * SMOOTHING;

export class PingTracker {
  private sent = new Map<number, number>(); // ping number -> time sent
  private next = 0;
  private value: number | null = null;

  /** The number to put in the next ping. */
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
    this.value = smoothPing(this.value, Math.max(0, now - at));
  }

  /** Whole milliseconds, or -1 before the first reply. */
  get ms() {
    return this.value === null ? -1 : Math.round(this.value);
  }
}
