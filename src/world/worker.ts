import { Job, buffers, run } from './jobs';
const me = self as unknown as { onmessage: (e: MessageEvent<Job>) => void; postMessage(m: any, t: ArrayBuffer[]): void };
me.onmessage = (e) => { try { const d = run(e.data); me.postMessage(d, buffers(d)); } catch (err) { me.postMessage({ t: 'fail', n: e.data.n, msg: String((err as Error)?.stack ?? err) }, []); } };
