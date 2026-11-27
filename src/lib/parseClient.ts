import type { Activity } from './types';

export interface ParseRequest {
  reqId: number;
  name: string;
  bytes: Uint8Array;
}

export type ParsedActivity = Omit<Activity, 'streamParts' | 'streamBytes' | 'importedAt'>;

export type ParseResponse =
  | { reqId: number; ok: true; summary: ParsedActivity; stream: Uint8Array }
  | { reqId: number; ok: false; skipped: boolean; error: string };

/** Pool di worker che decodificano i FIT senza bloccare l'interfaccia. */
export class ParsePool {
  private workers: Worker[] = [];
  private idle: Worker[] = [];
  private queue: { req: ParseRequest; resolve: (r: ParseResponse) => void }[] = [];
  private pending = new Map<number, (r: ParseResponse) => void>();
  private nextId = 1;

  constructor(size = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1))) {
    for (let i = 0; i < size; i++) {
      const w = new Worker(new URL('../workers/parse.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (ev: MessageEvent<ParseResponse>) => {
        const cb = this.pending.get(ev.data.reqId);
        this.pending.delete(ev.data.reqId);
        this.idle.push(w);
        this.pump();
        cb?.(ev.data);
      };
      this.workers.push(w);
      this.idle.push(w);
    }
  }

  parse(name: string, bytes: Uint8Array): Promise<ParseResponse> {
    return new Promise((resolve) => {
      this.queue.push({ req: { reqId: this.nextId++, name, bytes }, resolve });
      this.pump();
    });
  }

  private pump() {
    while (this.idle.length && this.queue.length) {
      const w = this.idle.pop()!;
      const { req, resolve } = this.queue.shift()!;
      this.pending.set(req.reqId, resolve);
      w.postMessage(req, [req.bytes.buffer]);
    }
  }

  terminate() {
    this.workers.forEach((w) => w.terminate());
  }
}
