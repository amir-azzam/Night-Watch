// Zombies, the boss, props and pickups are drawn here once into canvas textures.
import type Phaser from 'phaser';
import { ENEMIES } from '../shared/data/enemies';
import { ENEMY_TYPES, type EnemyTypeId } from '../shared/types';
import { PLAYER_COLORS, css } from './palette';

type Ctx = CanvasRenderingContext2D;

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h)!;
  draw(tex.getContext());
  tex.refresh();
}

function circle(c: Ctx, x: number, y: number, r: number, fill: string, stroke?: string, width = 4) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.lineWidth = width;
    c.strokeStyle = stroke;
    c.stroke();
  }
}

/** A shambling figure seen from slightly above, arms forward, facing right. */
function zombie(c: Ctx, r: number, skin: string, cloth: string, eye: string) {
  const dark = '#141a12';
  c.lineCap = 'round';
  for (const side of [-1, 1]) {
    c.strokeStyle = dark;
    c.lineWidth = r * 0.42;
    c.beginPath();
    c.moveTo(-r * 0.1, side * r * 0.62);
    c.lineTo(r * 0.95, side * r * 0.45);
    c.stroke();
    c.strokeStyle = skin;
    c.lineWidth = r * 0.26;
    c.stroke();
  }
  circle(c, -r * 0.1, 0, r * 0.8, cloth, dark);
  circle(c, r * 0.12, 0, r * 0.55, skin, dark, 3);
  for (const side of [-1, 1]) circle(c, r * 0.4, side * r * 0.2, Math.max(2.5, r * 0.11), eye);
  c.strokeStyle = dark;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(r * 0.6, -r * 0.12);
  c.lineTo(r * 0.52, 0);
  c.lineTo(r * 0.62, r * 0.12);
  c.stroke();
}

const DRAW: Record<EnemyTypeId, (c: Ctx, r: number) => void> = {
  shambler: (c, r) => zombie(c, r, '#8fae6b', '#4d5a46', '#f4f0c0'),
  runner: (c, r) => zombie(c, r, '#b9c27a', '#7a4a3a', '#ffb050'),
  spitter: (c, r) => {
    zombie(c, r, '#7fbf8a', '#3f5550', '#e8ff70');
    circle(c, r * 0.55, 0, r * 0.24, '#b6f23c', '#2a3a10', 3);
  },
  bloater: (c, r) => {
    zombie(c, r, '#a8b060', '#6b6a3a', '#ffe060');
    for (const [dx, dy, s] of [[-0.4, -0.3, 0.2], [-0.2, 0.4, 0.26], [-0.55, 0.15, 0.16]]) {
      circle(c, r * dx, r * dy, r * s, '#d0d860', '#4a4a20', 3);
    }
  },
  brute: (c, r) => {
    circle(c, 0, 0, r * 1.12, 'rgba(255,190,60,0.35)', '#ffc14d', 5);
    zombie(c, r * 0.95, '#6f9060', '#39403a', '#ff5040');
  },
  nest: (c, r) => {
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      circle(c, Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75, r * 0.32, '#5c3a52', '#23121f', 3);
    }
    circle(c, 0, 0, r * 0.75, '#7a4660', '#23121f');
    circle(c, 0, 0, r * 0.38, '#c8e060', '#3a4a10', 3);
    circle(c, r * 0.08, -r * 0.06, r * 0.12, '#23121f');
  },
  hive_mother: (c, r) => {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.3;
      c.strokeStyle = '#1c1019';
      c.lineWidth = r * 0.2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5);
      c.quadraticCurveTo(Math.cos(a + 0.25) * r * 0.9, Math.sin(a + 0.25) * r * 0.9, Math.cos(a) * r, Math.sin(a) * r);
      c.stroke();
      c.strokeStyle = '#6d4560';
      c.lineWidth = r * 0.13;
      c.stroke();
    }
    circle(c, -r * 0.08, 0, r * 0.7, '#7c4a62', '#1c1019', 8);
    for (const [dx, dy, s] of [[-0.35, -0.3, 0.2], [-0.4, 0.28, 0.24], [0, 0.4, 0.14], [-0.02, -0.42, 0.16]]) {
      circle(c, r * dx, r * dy, r * s, '#b5cf55', '#33400f', 5);
    }
    circle(c, r * 0.36, 0, r * 0.34, '#8fae6b', '#1c1019', 6);
    for (const [dx, dy, s] of [[0.5, -0.14, 0.07], [0.5, 0.14, 0.07], [0.38, -0.05, 0.04], [0.38, 0.07, 0.035]]) {
      circle(c, r * dx, r * dy, r * s, '#ff5040');
    }
  },
  // A supply crate: olive planks, steel corners and a stencilled band.
  pod: (c, r) => {
    const w = r * 1.9, h = r * 1.6;
    c.fillStyle = '#6b7048';
    c.strokeStyle = '#1b1d10';
    c.lineWidth = 4;
    c.fillRect(-w / 2, -h / 2, w, h);
    c.strokeRect(-w / 2, -h / 2, w, h);
    c.lineWidth = 2;
    for (const y of [-h / 6, h / 6]) c.strokeRect(-w / 2, y, w, 0.5);
    c.fillStyle = '#d9d2b0';
    c.fillRect(-w / 2 + 6, -5, w - 12, 10);
    c.fillStyle = '#33361f';
    for (let x = -w / 2 + 12; x < w / 2 - 14; x += 14) c.fillRect(x, -5, 6, 10);
    c.fillStyle = '#b9bcc4';
    for (const x of [-w / 2, w / 2 - 10]) for (const y of [-h / 2, h / 2 - 10]) c.fillRect(x, y, 10, 10);
  },
};

export function buildTextures(scene: Phaser.Scene) {
  for (const type of ENEMY_TYPES) {
    const r = ENEMIES[type].radius * 1.2;
    const size = Math.ceil(r * 2 + 24);
    make(scene, `e_${type}`, size, size, (c) => {
      c.translate(size / 2, size / 2);
      DRAW[type](c, r);
    });
  }

  // A root cluster: pale gel roots around a knot, for the farm's quest.
  make(scene, 'e_root', 180, 180, (c) => {
    c.translate(90, 90);
    c.lineCap = 'round';
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + 0.4;
      for (const [width, color] of [[17, '#1c1710'], [9, '#8c7a55']] as const) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(Math.cos(a + 0.5) * 48, Math.sin(a + 0.5) * 48, Math.cos(a) * 76, Math.sin(a) * 76);
        c.stroke();
      }
    }
    circle(c, 0, 0, 34, '#6c5c3e', '#1c1710', 5);
    for (const [x, y, r] of [[-10, -8, 11], [12, 2, 9], [-4, 14, 7]]) circle(c, x, y, r, '#c3cf6a', '#3a3f14', 3);
  });

  // A blotch with droplets, white so each zombie type can tint it.
  make(scene, 'splat', 96, 96, (c) => {
    let seed = 23;
    const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    circle(c, 48, 48, 22, '#ffffff');
    for (let i = 0; i < 16; i++) {
      const a = rand() * Math.PI * 2;
      const far = 16 + rand() * 26;
      circle(c, 48 + Math.cos(a) * far, 48 + Math.sin(a) * far, 3 + rand() * 8 * (1 - far / 60), '#ffffff');
    }
  });

  // XP gems: a cut stone with a lit face, larger and a different hue as it is worth more.
  const gem = (key: string, r: number, color: string, light: string) =>
    make(scene, key, r * 2 + 6, r * 2 + 8, (c) => {
      c.translate(r + 3, r + 4);
      const shape = (points: [number, number][], fill: string) => {
        c.beginPath();
        points.forEach(([x, y], i) => (i ? c.lineTo(x * r, y * r) : c.moveTo(x * r, y * r)));
        c.closePath();
        c.fillStyle = fill;
        c.fill();
      };
      const outline: [number, number][] = [[-0.45, -0.85], [0.45, -0.85], [0.85, -0.3], [0, 1], [-0.85, -0.3]];
      shape(outline, color);
      shape([[-0.45, -0.85], [0.45, -0.85], [0.25, -0.3], [-0.25, -0.3]], light);
      shape([[-0.85, -0.3], [-0.25, -0.3], [0, 1]], 'rgba(255,255,255,0.22)');
      c.beginPath();
      outline.forEach(([x, y], i) => (i ? c.lineTo(x * r, y * r) : c.moveTo(x * r, y * r)));
      c.closePath();
      c.lineWidth = 2;
      c.strokeStyle = '#000000';
      c.stroke();
    });
  gem('k_xp1', 12, '#3f8fd8', '#a8dcff');
  gem('k_xp2', 15, '#38b59a', '#b6f5e4');
  gem('k_xp3', 19, '#8a62d8', '#dcc4ff');
  // An Access Card: a key card with a chip and a magnetic stripe.
  make(scene, 'k_card', 76, 52, (c) => {
    c.beginPath();
    c.roundRect(3, 3, 70, 46, 7);
    c.fillStyle = '#efe6cf';
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = '#241d0c';
    c.stroke();
    c.fillStyle = '#2b2b30';
    c.fillRect(5, 10, 66, 9);
    // A key, so the card reads as access to something.
    c.strokeStyle = '#8a5f12';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(22, 34, 7, 0, Math.PI * 2);
    c.moveTo(29, 34); c.lineTo(58, 34);
    c.moveTo(48, 34); c.lineTo(48, 43);
    c.moveTo(56, 34); c.lineTo(56, 41);
    c.stroke();
  });
  make(scene, 'k_heal', 44, 44, (c) => {
    c.fillStyle = '#5fd37a';
    c.strokeStyle = '#0d2413';
    c.lineWidth = 3;
    c.beginPath();
    for (const [x, y] of [[16, 4], [28, 4], [28, 16], [40, 16], [40, 28], [28, 28], [28, 40], [16, 40], [16, 28], [4, 28], [4, 16], [16, 16]]) c.lineTo(x, y);
    c.closePath();
    c.fill();
    c.stroke();
  });
  make(scene, 'k_vacuum', 44, 44, (c) => {
    c.strokeStyle = '#d8dce4';
    c.lineWidth = 11;
    c.beginPath();
    c.moveTo(10, 8); c.lineTo(10, 22);
    c.arc(22, 22, 12, Math.PI, 0, true);
    c.lineTo(34, 8);
    c.stroke();
    c.fillStyle = '#4a5160';
    c.fillRect(4, 4, 12, 8);
    c.fillRect(28, 4, 12, 8);
  });
  make(scene, 'k_gold', 36, 36, (c) => {
    circle(c, 18, 18, 15, '#f2c84b', '#5a4308', 3);
    circle(c, 18, 18, 7, '#f8dd85');
  });

  make(scene, 'p_shell', 30, 30, (c) => {
    circle(c, 15, 15, 12, '#f4f6fa', '#101216', 3);
    circle(c, 15, 15, 5, '#aab0bc');
  });
  make(scene, 'p_seed', 34, 34, (c) => {
    circle(c, 17, 17, 14, 'rgba(255,255,255,0.3)');
    circle(c, 17, 17, 8, '#ffffff', '#1a1c20', 2);
  });
  make(scene, 'p_round', 44, 10, (c) => {
    c.fillStyle = 'rgba(255,255,255,0.45)';
    c.fillRect(0, 3, 30, 4);
    c.fillStyle = '#ffffff';
    c.fillRect(24, 2, 20, 6);
  });
  make(scene, 'p_arrow', 46, 16, (c) => {
    c.fillStyle = '#c9ced8';
    c.fillRect(0, 6, 34, 4);
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.moveTo(30, 0); c.lineTo(46, 8); c.lineTo(30, 16);
    c.fill();
  });
  // A steel crescent: dark cutout inside, brass pivot, and a tip in the owner's seat colour.
  make(scene, 'p_rivet', 34, 12, (c) => {
    c.fillStyle = '#ffffff';
    c.strokeStyle = '#1a1c20';
    c.lineWidth = 2;
    c.fillRect(2, 3, 24, 6);
    c.strokeRect(2, 3, 24, 6);
    c.fillRect(24, 1, 8, 10);
    c.strokeRect(24, 1, 8, 10);
  });
  make(scene, 'p_drop', 30, 30, (c) => {
    c.translate(15, 15);
    c.beginPath();
    c.moveTo(13, 0);
    c.bezierCurveTo(2, -13, -13, -9, -13, 0);
    c.bezierCurveTo(-13, 9, 2, 13, 13, 0);
    c.fillStyle = '#ffffff';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#1a1c20';
    c.stroke();
    circle(c, -5, -3, 3, '#c8d0dc');
  });
  // A brass clockwork crab seen from above, claws forward. Tinted by its keeper's colour.
  make(scene, 'p_crab', 60, 60, (c) => {
    c.translate(30, 30);
    c.strokeStyle = '#2a1d06';
    c.lineCap = 'round';
    c.lineWidth = 5;
    for (const side of [-1, 1]) {
      for (const x of [-12, -3, 6]) {
        c.beginPath();
        c.moveTo(x, side * 9);
        c.lineTo(x - 5, side * 22);
        c.stroke();
      }
      c.beginPath();
      c.moveTo(8, side * 10);
      c.lineTo(20, side * 14);
      c.stroke();
      circle(c, 21, side * 14, 7, '#ffffff', '#2a1d06', 3);
    }
    circle(c, -3, 0, 14, '#ffffff', '#2a1d06', 3);
    circle(c, -3, 0, 5, '#8a6a20');
    for (const side of [-1, 1]) circle(c, 9, side * 5, 3, '#111111');
  });
  make(scene, 'p_drone', 52, 52, (c) => {
    c.translate(26, 26);
    for (const [x, y] of [[-15, -15], [15, -15], [-15, 15], [15, 15]]) {
      c.strokeStyle = '#1a1d26';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(x, y);
      c.stroke();
      circle(c, x, y, 8, 'rgba(255,255,255,0.45)', '#1a1d26', 2);
    }
    circle(c, 0, 0, 10, '#ffffff', '#1a1d26', 3);
    circle(c, 4, 0, 4, '#1a1d26');
  });
  PLAYER_COLORS.forEach((color, seat) => make(scene, `p_hook_${seat}`, 96, 96, (c) => {
    c.translate(48, 48);
    const body = new Path2D();
    body.moveTo(-30, -43);
    body.quadraticCurveTo(34, -38, 42, 0);
    body.quadraticCurveTo(34, 38, -30, 43);
    body.quadraticCurveTo(2, 20, 8, 0);
    body.quadraticCurveTo(2, -20, -30, -43);
    const steel = c.createLinearGradient(-24, -34, 34, 34);
    steel.addColorStop(0, '#f4f6fa');
    steel.addColorStop(0.5, '#8d95a3');
    steel.addColorStop(1, '#cfd4de');
    c.fillStyle = steel;
    c.fill(body);
    c.save();
    c.clip(body);
    c.fillStyle = css(color);
    c.fillRect(-34, -48, 30, 24);
    c.restore();
    c.lineWidth = 4;
    c.lineJoin = 'round';
    c.strokeStyle = '#0e1014';
    c.stroke(body);
    c.fillStyle = '#22252d';
    c.beginPath();
    c.ellipse(23, 0, 7, 17, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(-18, -38);
    c.quadraticCurveTo(29, -32, 37, 0);
    c.quadraticCurveTo(29, 32, -18, 38);
    c.stroke();
    circle(c, 23, 0, 6, '#d2a54a', '#4a340c', 2);
  }));
  make(scene, 'p_blade', 64, 64, (c) => {
    c.translate(32, 32);
    c.fillStyle = '#f4f6fa';
    c.strokeStyle = '#1a1d26';
    c.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      c.rotate(Math.PI / 2);
      c.beginPath();
      c.moveTo(0, -6); c.lineTo(30, -2); c.lineTo(8, 10);
      c.closePath();
      c.fill();
      c.stroke();
    }
  });
}
