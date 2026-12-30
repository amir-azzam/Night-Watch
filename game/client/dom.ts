// A tiny element builder. Text always goes in as text, never as markup, since names come from players.
type Props = Partial<{
  class: string;
  text: string;
  src: string;
  alt: string;
  value: string;
  placeholder: string;
  maxLength: number;
  disabled: boolean;
  onclick: () => void;
  onkeydown: (e: KeyboardEvent) => void;
  oninput: () => void;
  onchange: () => void;
  type: string;
  min: string;
  max: string;
  checked: boolean;
  title: string;
  ariaHidden: string;
  role: string;
  hidden: boolean;
}>;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: (Node | string | null | false)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  const { class: cls, text, ...rest } = props;
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  // type has to be set before value, or a range input clamps the value to its old limits.
  const { type, min, max, ...others } = rest;
  Object.assign(node, Object.fromEntries(Object.entries({ type, min, max }).filter(([, v]) => v !== undefined)), others);
  for (const child of children) if (child) node.append(child);
  return node;
}

/** Replaces the children only when `key` changes, so buttons stay clickable between snapshots. */
export function renderWhenChanged(node: HTMLElement, key: string, build: () => (Node | null | false)[]) {
  if (node.dataset.key === key) return false;
  node.dataset.key = key;
  node.replaceChildren(...(build().filter(Boolean) as Node[]));
  return true;
}
