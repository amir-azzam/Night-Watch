// Which of the four drawn facings shows an angle. Screen coordinates, so +y is down.
export type Dir = 'down' | 'up' | 'right' | 'left';

const CENTER: Record<Dir, number> = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
/** Extra angle a facing is held past its sector, so walking a diagonal does not flicker. */
const HOLD = 0.15;

const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export function dirOf(angle: number, previous?: Dir): Dir {
  if (previous && apart(angle, CENTER[previous]) <= Math.PI / 4 + HOLD) return previous;
  // A fresh diagonal reads as left or right.
  if (apart(angle, CENTER.right) <= Math.PI / 4 + 1e-6) return 'right';
  if (apart(angle, CENTER.left) <= Math.PI / 4 + 1e-6) return 'left';
  return Math.sin(angle) > 0 ? 'down' : 'up';
}

/** Turns part of the way from one angle to another, the short way round. */
export const easeAngle = (from: number, to: number, dt: number, rate = 14) =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * (1 - Math.exp(-rate * dt));

/** Whether side view art should be mirrored. Held near straight up and down, so it does not flicker. */
export const facesLeft = (angle: number, was: boolean) => (Math.cos(angle) < -0.2 ? true : Math.cos(angle) > 0.2 ? false : was);
