// Small pure pieces that animations are built from.
import type { Motion } from './profiles';

export interface Pose { dx: number; dy: number; rot: number; sx: number; sy: number }

export const restPose = (): Pose => ({ dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 });

/** Idle and walking wobble per enemy type. `t` is in cycles, `amp` comes from the profile. */
export const MOTIONS: Record<Motion, (pose: Pose, t: number, amp: number) => void> = {
  sway: (p, t, amp) => { p.rot += Math.sin(t * Math.PI * 2) * amp; },
  bob: (p, t, amp) => {
    const s = Math.abs(Math.sin(t * Math.PI));
    p.sx += s * amp;
    p.sy -= s * amp * 0.5;
  },
  squash: (p, t, amp) => {
    const s = Math.sin(t * Math.PI * 2) * amp;
    p.sx += s;
    p.sy -= s;
  },
  rear: (p, t, amp) => { p.dx -= Math.max(0, Math.sin(t * Math.PI * 2)) * amp; },
  stomp: (p, t, amp) => {
    // Slow lift, hard landing.
    const k = t % 1;
    const s = k < 0.75 ? (k / 0.75) * amp : (1 - (k - 0.75) / 0.25) * amp;
    p.sx += s;
    p.sy += s;
  },
  pulse: (p, t, amp) => {
    const s = Math.sin(t * Math.PI * 2) * amp;
    p.sx += s;
    p.sy += s;
  },
  still: () => {},
};

/** 0 to 1 with a small overshoot, for popping into place. */
export const overshoot = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
