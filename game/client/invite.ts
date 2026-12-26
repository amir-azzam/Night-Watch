import { ROOM_CODE } from '../shared/protocol';

/** A room code, or the code inside a pasted invite link. null when there is neither. */
export function parseInvite(text: string): string | null {
  const trimmed = text.trim();
  const code = /[?&]room=([A-Za-z]{4})(?![A-Za-z])/.exec(trimmed)?.[1] ?? trimmed;
  return ROOM_CODE.test(code.toUpperCase()) ? code.toUpperCase() : null;
}

export function newRoomCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  return Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
}
