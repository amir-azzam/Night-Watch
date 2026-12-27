// One rule for who a key press belongs to: the game, or a control the player is using. While the
// settings are open or a form field has focus the game hears nothing, and everything it was
// holding is dropped. Every key listener of the game asks here.

let settingsOpen = false;
const listeners = new Set<() => void>();

/** Runs `drop` each time the game stops hearing the keys, to let go of what is pressed. */
export function onInputBlocked(drop: () => void) {
  listeners.add(drop);
  return () => { listeners.delete(drop); };
}

export function interrupt() {
  for (const drop of listeners) drop();
}

export function setSettingsOpen(open: boolean) {
  settingsOpen = open;
  if (open) interrupt();
}

/** What a key event or focus change is aimed at, as far as this rule cares. */
type Target = { tagName?: string; isContentEditable?: boolean } | null;

export function isFormField(target: EventTarget | null) {
  const node = target as Target;
  return !!node && (node.isContentEditable === true || ['INPUT', 'SELECT', 'TEXTAREA'].includes(node.tagName ?? ''));
}

/**
 * Whether this key press is the game's to act on. A focused button keeps Space and Enter, which
 * press it. Releases are never asked about: they are always heard.
 */
export function gameKey(e: { code: string; target: EventTarget | null }) {
  if (settingsOpen || isFormField(e.target)) return false;
  const tag = (e.target as Target)?.tagName;
  return !((tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') && (e.code === 'Space' || e.code === 'Enter'));
}

// Tests import this with no window.
if (typeof window !== 'undefined') {
  window.addEventListener('focusin', (e) => { if (isFormField(e.target)) interrupt(); });
  window.addEventListener('blur', () => interrupt());
}
