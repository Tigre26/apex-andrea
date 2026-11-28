/** Pool di worker che decodificano i FIT senza bloccare l'interfaccia. */
export class ParsePool {
    workers = [];
    idle = [];
    queue = [];
    pending = new Map();
    nextId = 1;
    constructor(size = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1))) {
        for (let i = 0; i < size; i++) {
            const w = new Worker(new URL('../workers/parse.worker.ts', import.meta.url), { type: 'module' });
            w.onmessage = (ev) => {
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
    parse(name, bytes) {
        return new Promise((resolve) => {
            this.queue.push({ req: { reqId: this.nextId++, name, bytes }, resolve });
            this.pump();
        });
    }
    pump() {
        while (this.idle.length && this.queue.length) {
            const w = this.idle.pop();
            const { req, resolve } = this.queue.shift();
            this.pending.set(req.reqId, resolve);
            w.postMessage(req, [req.bytes.buffer]);
        }
    }
    terminate() {
        this.workers.forEach((w) => w.terminate());
    }
}
