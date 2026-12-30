import type { ClientMsg, ServerMsg } from '../shared/protocol';
import { snapshotDecoder } from '../shared/wire';

const ACK_EVERY_MS = 20;

export function ackPacer() {
  let last = -Infinity;
  return (now: number) => {
    if (now - last < ACK_EVERY_MS) return false;
    last = now;
    return true;
  };
}

export class Net {
  private ws: WebSocket;
  private queue: string[] = [];

  constructor(onMessage: (msg: ServerMsg) => void, onClose: () => void) {
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    this.ws = new WebSocket(`${scheme}://${location.host}/ws`);
    this.ws.binaryType = 'arraybuffer';
    const decode = snapshotDecoder();
    this.ws.onopen = () => {
      for (const data of this.queue) this.ws.send(data);
      this.queue = [];
    };
    this.ws.onmessage = (e) => onMessage(typeof e.data === 'string'
      ? (JSON.parse(e.data) as ServerMsg)
      : decode(new Uint8Array(e.data as ArrayBuffer)));
    this.ws.onclose = onClose;
  }

  send(msg: ClientMsg) {
    const data = JSON.stringify(msg);
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(data);
    else if (this.ws.readyState === WebSocket.CONNECTING && msg.t !== 'in') this.queue.push(data);
  }
}
