// Line icons on a 24 unit grid, one stroke width, coloured by the text around them.
import type { IconId } from '../../shared/data/cards';
import type { Shape } from '../../shared/data/heroes';

export type Icon = IconId | 'lock' | 'team' | 'pause';

const PATHS: Record<Icon, string> = {
  blades: 'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z',
  bolt: 'M13 2L5 13h6l-1 9 9-12h-6z',
  flame: 'M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 2-7 2 1 3 2 3 4 2-2 2-5 1-8z',
  boomerang: 'M4 4c9 1 15 7 16 16l-5-1c-1-6-5-9-10-10z',
  ring: 'M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2M12 9a3 3 0 100 6 3 3 0 000-6z',
  mine: 'M12 7a6 6 0 100 12 6 6 0 000-12zM12 3v4M4 13H2M22 13h-2M6 7L4 5M18 7l2-2',
  shell: 'M9 4h6l2 6v8H7v-8zM7 14h10M9 18v3M15 18v3',
  seed: 'M12 3c6 5 6 13 0 18-6-5-6-13 0-18zM12 9v8M12 13l3-3',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  round: 'M4 12h9M13 9h4c2 0 3 1 3 3s-1 3-3 3h-4zM4 8h5M4 16h5',
  damage: 'M14 4h6v6L10 20l-6-6zM4 20l4-4M7 11l6 6',
  area: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M12 9v6M9 12h6',
  projectiles: 'M5 19L19 5M12 5h7v7M5 12l6-6M12 19l6-6',
  duration: 'M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9',
  haste: 'M12 3a9 9 0 109 9M12 7v5l4 2M17 3l4 4',
  crit: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 2v6M12 16v6M2 12h6M16 12h6',
  armor: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8 11h8M8 15h8',
  heart: 'M12 20C5 15 3 12 3 9a5 5 0 019-3 5 5 0 019 3c0 3-2 6-9 11z',
  regen: 'M12 6v12M6 12h12M12 2a10 10 0 100 20 10 10 0 000-20z',
  boot: 'M8 3h7v10l5 3v4H6v-9zM6 17h14',
  magnet: 'M5 3h5v9a2 2 0 004 0V3h5v9a7 7 0 01-14 0zM5 7h5M14 7h5',
  star: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
  coin: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v10M9.5 9.5h4a1.8 1.8 0 010 3.5h-3a1.8 1.8 0 000 3.5h4',
  ping: 'M4 18v-3M9 18v-7M14 18V8M19 18V4',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 016 0v3',
  team: 'M9 5a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM3 20c0-4 2.500-6 6-6s6 2 6 6M16 5.500a3 3 0 010 6M18 14.500c2 1 3 2.700 3 5.500',
  pause: 'M9 5v14M15 5v14',
};

/** Filled marks for the two counters: a coin stack and a crate-stencil skull. */
const SOLID = {
  coin: 'M12 3.5c-4.97 0-9 1.68-9 3.75s4.03 3.75 9 3.75s9-1.68 9-3.75s-4.03-3.75-9-3.75zM12 5.4l3.2 1.85l-3.2 1.85l-3.2-1.85zM3 8.75c0 2.07 4.03 3.75 9 3.75s9-1.68 9-3.75v3c0 2.07-4.03 3.75-9 3.75s-9-1.68-9-3.75zM3 13.25c0 2.07 4.03 3.75 9 3.75s9-1.68 9-3.75v3c0 2.07-4.03 3.75-9 3.75s-9-1.68-9-3.75z',
  skull: 'M3 8L8 3H16L21 8V14L17 17V21H14V18H12.8V21H11.2V18H10V21H7V17L3 14ZM6 9L11 10V13H7L6 12ZM18 9L13 10V13H17L18 12ZM12 13.5L10.5 16.5H13.5Z',
};

export function solidIcon(name: keyof typeof SOLID, size: number, label: string): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24', width: String(size), height: String(size), fill: 'currentColor', role: 'img', 'aria-label': label,
  })) svg.setAttribute(k, v);
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', SOLID[name]);
  path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  return svg;
}

export function icon(name: Icon, size = 18): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24', width: String(size), height: String(size), fill: 'none', stroke: 'currentColor',
    'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  })) svg.setAttribute(k, v);
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}

/**
 * One mark for each ability shape, for the touch keys. The dot is the hero, so the mark says how
 * the ability is aimed.
 */
const SHAPE_PATHS: Record<Shape | 'dodge', [line: string, dot: string]> = {
  self: ['M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z', 'M12 11.500h.01'],
  ally: ['M16 4v8M12 8h8M10.500 13.500l2-2', 'M7 17h.01'],
  circle: ['M12 3a9 9 0 100 18 9 9 0 000-18z', 'M12 12h.01'],
  zone: ['M12 5a7 7 0 100 14 7 7 0 000-14zM12 2v6M12 16v6M2 12h6M16 12h6', 'M12 12h.01'],
  line: ['M9 16V3M15 16V3M9 3h6', 'M12 20h.01'],
  cone: ['M12 19L4 7M12 19l8-12M4 7c4-4 12-4 16 0', 'M12 20h.01'],
  dash: ['M12 15V3M7 8l5-5 5 5', 'M12 20h.01'],
  dodge: ['M5 6l6 6-6 6M13 6l6 6-6 6', ''],
};

export function shapeIcon(shape: Shape | 'dodge', size = 28): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24', width: String(size), height: String(size), fill: 'none', stroke: 'currentColor',
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  })) svg.setAttribute(k, v);
  SHAPE_PATHS[shape].forEach((d, i) => {
    if (!d) return;
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('stroke-width', i ? '4' : '1.5');
    svg.append(path);
  });
  return svg;
}
