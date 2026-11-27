/// <reference lib="webworker" />
import { parseFit, NotAnActivityError } from '../lib/fit';
import { summarize } from '../lib/summarize';
import { encodeStream, gunzip } from '../lib/stream';
import type { ParseRequest, ParseResponse } from '../lib/parseClient';

self.onmessage = async (ev: MessageEvent<ParseRequest>) => {
  const { reqId, name } = ev.data;
  let bytes = ev.data.bytes;
  let res: ParseResponse;
  try {
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = await gunzip(bytes);
    const p = parseFit(bytes);
    const summary = summarize({ ...p, source: 'fit', sourceRef: name });
    const stream = await encodeStream(p.stream);
    res = { reqId, ok: true, summary, stream };
    (self as unknown as Worker).postMessage(res, [stream.buffer]);
    return;
  } catch (e) {
    res = {
      reqId,
      ok: false,
      skipped: e instanceof NotAnActivityError,
      error: e instanceof Error ? e.message : String(e),
    };
  }
  (self as unknown as Worker).postMessage(res);
};
