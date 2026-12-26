// Text and bars that stay the same size whatever the camera does: names, health and damage
// numbers, on a 2D canvas laid over the 3D one.
import type { Stage } from './stage';

interface Hit { x: number; y: number; up: number; value: number; age: number; key: number; big: boolean }

const LIFE = 0.7;
const COALESCE = 0.35;
const SMALL_CAP = 24;
const CAP = 60;
const FONT = '"IBM Plex Sans", system-ui, sans-serif';

export class Overlay {
  private canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private numbers: Hit[] = [];
  private at = { x: 0, y: 0 };

  constructor(parent: HTMLElement, private stage: Stage) {
    this.canvas.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    parent.append(this.canvas);
  }

  begin() {
    const ratio = Math.min(window.devicePixelRatio, 1.5);
    const { width, height } = this.stage;
    if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) {
      this.canvas.width = Math.round(width * ratio);
      this.canvas.height = Math.round(height * ratio);
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
    }
    this.g.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.g.clearRect(0, 0, width, height);
  }

  /** A health bar above a sim point, `up` world units off the ground. */
  bar(x: number, y: number, up: number, width: number, frac: number, color: string, lower = 0, height = 5) {
    const { x: px, y: py } = this.stage.project(x, y, up, this.at);
    const left = Math.round(px - width / 2), top = Math.round(py + lower);
    this.g.fillStyle = 'rgba(12,14,16,0.85)';
    this.g.fillRect(left - 1, top - 1, width + 2, height + 2);
    this.g.fillStyle = color;
    this.g.fillRect(left, top, width * Math.max(0, Math.min(1, frac)), height);
  }

  text(x: number, y: number, up: number, text: string, color = '#e8e4da', lift = 0, size = 13) {
    const { x: px, y: py } = this.stage.project(x, y, up, this.at);
    const g = this.g;
    g.font = `600 ${size}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(0,0,0,0.85)';
    g.strokeText(text, px, py - lift);
    g.fillStyle = color;
    g.fillText(text, px, py - lift);
  }

  /** Hits on one enemy close together add up into one number. */
  hurt(x: number, y: number, up: number, value: number, key: number, big = false) {
    if (value < 1) return;
    const held = this.numbers.find((n) => n.key === key && n.age < COALESCE);
    if (held) {
      held.value += value;
      held.x = x;
      held.y = y;
      if (big) held.big = true;
      return;
    }
    if (!big) {
      let small = 0;
      for (const n of this.numbers) if (!n.big) small++;
      while (small >= SMALL_CAP) {
        const idx = this.numbers.findIndex((n) => !n.big);
        if (idx < 0) break;
        this.numbers.splice(idx, 1);
        small--;
      }
    }
    if (this.numbers.length >= CAP) {
      const idx = this.numbers.findIndex((n) => !n.big);
      this.numbers.splice(idx >= 0 ? idx : 0, 1);
    }
    this.numbers.push({ x: x + (Math.random() - 0.5) * 40, y, up, value, age: 0, key, big });
  }

  /** `spare` is your own hero's sim position: numbers over it turn faint, or it is buried. */
  drawNumbers(dt: number, spare?: { x: number; y: number }) {
    const hero = spare && this.stage.project(spare.x, spare.y, 0.95, { x: 0, y: 0 });
    this.numbers = this.numbers.filter((n) => (n.age += dt) < LIFE);
    for (const n of this.numbers) {
      const k = n.age / LIFE;
      const at = hero && this.stage.project(n.x, n.y, n.up, this.at);
      const over = at && Math.abs(at.x - hero.x) < 46 && Math.abs(at.y - 30 * k - hero.y) < 70;
      this.g.globalAlpha = (k < 0.6 ? 1 : (1 - k) / 0.4) * (over ? 0.25 : 1);
      this.text(n.x, n.y, n.up, String(Math.round(n.value)), n.big ? '#ffd36a' : '#ffffff', 30 * k, n.big ? 18 : 13);
    }
    this.g.globalAlpha = 1;
  }

  clear() {
    this.numbers = [];
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}
