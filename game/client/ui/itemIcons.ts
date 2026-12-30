// One icon per build item, on a 32 unit grid: flat fills with a dark edge, like the painted
// icons of the art pack, so no two items look alike on a card, in the item line or on the board.
import { ITEMS } from '../../shared/data/design';
import type { ItemId } from '../../shared/types';

const CREAM = '#efe6cf', STEEL = '#8f9aa1', DARK = '#4a5054', RED = '#d9543f', AMBER = '#e0a33a', GREEN = '#86b86b', BLUE = '#72b7d6', TAN = '#b88a58';

/** A filled shape with the dark edge. */
const f = (fill: string, d: string) => `<path fill="${fill}" d="${d}"/>`;
/** A line of colour over a wider dark one, so it keeps the edge the filled shapes have. */
const l = (color: string, d: string, width = 2) =>
  `<path fill="none" stroke-width="${width + 3}" d="${d}"/><path fill="none" stroke="${color}" stroke-width="${width}" d="${d}"/>`;
const c = (fill: string, x: number, y: number, r: number) => `<circle fill="${fill}" cx="${x}" cy="${y}" r="${r}"/>`;

const ART: Record<ItemId, string> = {
  // A round with its nose drilled out.
  hollow_points: f(AMBER, 'M10 29V15h12v14z') + f(CREAM, 'M10 15c0-6 2-11 4-12l2 5 2-5c2 1 4 6 4 12z') + l(DARK, 'M10 24h12', 1),
  // A long box magazine with rounds showing.
  extended_mag: f(STEEL, 'M10 6h11l5 22-10 2z') + f(AMBER, 'M11 2h9v5h-9z') + l(DARK, 'M13 13h9M15 19h9M16 25h9', 1),
  scope: f(DARK, 'M3 11h8l2 2h6l2-2h8v10h-8l-2-2h-6l-2 2H3z') + f(STEEL, 'M13 6h6v7h-6z') + f(BLUE, 'M25 13h3v6h-3z') + f(STEEL, 'M12 19h3v8h-3zM17 19h3v8h-3z'),
  whetstone: f(STEEL, 'M3 22l17-9 9 5-17 9z') + f(DARK, 'M3 22l9 5v3l-9-5zM12 27l17-9v3l-17 9z') + f(CREAM, 'M9 13L26 3l1 4-15 9z') + l(AMBER, 'M5 12l3 1M8 7l2 3', 1),
  // An armour piercing round: steel tip on a brass case.
  steel_core: f(AMBER, 'M5 27l4-12 8 8-12 4z') + f(CREAM, 'M9 15l8-8 8 8-8 8z') + f(STEEL, 'M17 7l12-4-4 12z'),
  weighted_grip: f(TAN, 'M11 3h10l1 19H10z') + l(DARK, 'M11 9h10M11 14h10', 1) + f(STEEL, 'M7 22h18l2 7H5z'),
  fuel_can: f(RED, 'M6 9h15l5 5v16H6z') + f(DARK, 'M9 3h9v6H9z') + l(CREAM, 'M11 15l10 10M21 15L11 25'),
  wide_nozzle: f(STEEL, 'M3 12h9l10-8v24l-10-8H3z') + f(DARK, 'M22 4h3v24h-3z') + l(AMBER, 'M28 8l2-2M28 16h3M28 24l2 2'),
  extra_barrel: f(STEEL, 'M3 8h25v6H3z') + f(STEEL, 'M3 16h25v6H3z') + f(DARK, 'M5 22h9l-2 8H7z') + f(CREAM, 'M26 8h3v6h-3zM26 16h3v6h-3z'),
  bounty_poster: f(CREAM, 'M6 3h20v26l-3-2-3 2-4-2-4 2-3-2-3 2z') + c(TAN, 16, 13, 5) + f(TAN, 'M9 23c1-4 4-5 7-5s6 1 7 5z') + c(RED, 16, 4, 2),
  plate_carrier: f(GREEN, 'M7 3h5l1 5h6l1-5h5v9l2 3v14H5V15l2-3z') + f(DARK, 'M9 13h14v9H9z') + l(CREAM, 'M12 17h8', 1),
  ration_box: f(TAN, 'M3 11h26v18H3z') + f(CREAM, 'M3 11l4-6h18l4 6z') + f(GREEN, 'M11 15h10v10H11z') + l(CREAM, 'M16 17v6M13 20h6', 1),
  trauma_kit: f(RED, 'M3 9h26v20H3z') + l(DARK, 'M11 9V4h10v5') + f(CREAM, 'M13 13h6v4h4v6h-4v4h-6v-4H9v-6h4z'),
  // A dome of padding with rivets.
  riot_padding: f(DARK, 'M5 3h22v17c0 5-5 8-11 10-6-2-11-5-11-10z') + f(BLUE, 'M9 8h14v5H9z') + f(STEEL, 'M9 16h14v4c-1 3-4 4-7 6-3-2-6-3-7-6z') + c(CREAM, 8, 5.5, 1.2) + c(CREAM, 24, 5.5, 1.2),
  spiked_guard: f(CREAM, 'M16 1l3 8 8-4-2 9 6 3-7 4 3 9-8-4-3 6-3-6-8 4 3-9-7-4 6-3-2-9 8 4z') + c(DARK, 16, 17, 6) + c(STEEL, 16, 17, 2.5),
  adrenaline_shot: f(CREAM, 'M7 19l12-12 6 6-12 12z') + f(RED, 'M11 19l7-7 3 3-7 7z') + l(STEEL, 'M9 23l-6 6M20 6l6 6M23 9l4-4') + f(STEEL, 'M25 3l3-2 3 3-2 3z'),
  running_shoes: f(BLUE, 'M5 9h9l4 7 10 4v6H5z') + f(CREAM, 'M4 26h25v4H4z') + l(CREAM, 'M13 14l4-2M15 18l4-2', 1) + l(AMBER, 'M1 13h3M1 18h3', 1),
  battery_pack: f(DARK, 'M7 7h18v23H7z') + f(STEEL, 'M10 3h4v4h-4zM18 3h4v4h-4z') + f(AMBER, 'M18 10l-8 10h5l-1 8 8-11h-5z'),
  // A lit fuse coiled on itself.
  long_fuse: l(TAN, 'M4 28c10 4 24 0 22-7S8 20 8 13s9-8 14-4', 3) + f(RED, 'M22 9l1-7 3 4 5-2-3 6 3 4-6-1z') + c(AMBER, 25, 8, 2),
  salvage_magnet: f(RED, 'M4 4h8v13a4 4 0 008 0V4h8v13a12 12 0 01-24 0z') + f(CREAM, 'M4 4h8v6H4zM20 4h8v6h-8z') + l(AMBER, 'M16 2v6', 1),
  knee_pads: f(DARK, 'M9 3c6-2 8-2 14 0l3 13-4 13H10L6 16z') + f(STEEL, 'M11 9h10l2 9-3 6h-8l-3-6z') + l(AMBER, 'M2 10h5M25 10h5M2 23h6M24 23h6'),
  coolant_lines: l(BLUE, 'M3 7h13a5 5 0 010 10h-4a5 5 0 000 10h9', 4) + l(CREAM, 'M25 3v12M20 6l10 6M30 6l-10 6', 1) + f(STEEL, 'M21 23h8v8h-8z'),
  stun_charges: f(DARK, 'M9 9h14v21H9z') + f(AMBER, 'M9 15h14v5H9z') + f(STEEL, 'M11 5h10v4H11z') + l(CREAM, 'M5 6L2 3M27 6l3-3M16 3V1') + l(BLUE, 'M5 18l-3 2 3 2-3 2M27 18l3 2-3 2 3 2', 1),
  field_radio: f(GREEN, 'M7 11h18v19H7z') + l(STEEL, 'M11 11V2') + f(DARK, 'M10 14h12v6H10z') + c(CREAM, 12.5, 25, 2) + c(AMBER, 19.5, 25, 2) + l(CREAM, 'M25 3a7 7 0 010 8M20 5a3 3 0 010 4', 1),
};

export function itemIcon(id: ItemId, size: number): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 32 32', width: String(size), height: String(size), class: 'item-icon', 'data-item': id,
    stroke: '#101214', 'stroke-width': '1.5', 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'aria-hidden': 'true',
  })) svg.setAttribute(k, v);
  svg.innerHTML = ART[id]; // fixed art from the table above, never player text
  return svg;
}

/** "2 of 3" while a set is being built. A finished one says so, however many of its items you hold. */
export const setCount = ({ have, need }: { have: number; need: number }) => (have >= need ? 'Set complete' : `${have} of ${need}`);

export const itemChips = (ids: readonly ItemId[]) => ids.map((id) => ({ id, name: ITEMS[id].name, title: ITEMS[id].effect }));
