import { playable } from './assets';
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { db } from './db';

/** makes a small, phone-friendly copy of a video (about 640 px wide, no sound). the original stays on the computer; Drive and the phone get this copy. */
export const PREVIEW_MIN = 6 * 1024 * 1024;
const FPS = 10;

export async function makePreview(file: Blob, onPct?: (p: number) => void): Promise<Blob | undefined> {
  const W: any = window;
  if (!W.VideoEncoder || !W.VideoFrame) return undefined;
  const url = URL.createObjectURL(playable(file));
  try {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = url;
    await new Promise<void>((ok, bad) => {
      v.onloadedmetadata = () => ok();
      v.onerror = () => bad(new Error('video'));
    });
    const dur = v.duration;
    if (!isFinite(dur) || dur <= 0 || dur > 3 * 3600) return undefined;
    const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
    const w = Math.max(2, Math.round((v.videoWidth * k) / 2) * 2),
      h = Math.max(2, Math.round((v.videoHeight * k) / 2) * 2);
    const codec = ['avc1.42001f', 'avc1.4d001f', 'avc1.64001f'].find(() => true)!;
    const cfg = { codec, width: w, height: h, bitrate: 450_000, framerate: FPS, avc: { format: 'avc' } };
    let ok = false;
    for (const c of ['avc1.42001f', 'avc1.4d001f', 'avc1.64001f']) {
      cfg.codec = c;
      try {
        if ((await W.VideoEncoder.isConfigSupported(cfg)).supported) {
          ok = true;
          break;
        }
      } catch {
        /* next */
      }
    }
    if (!ok) return undefined;
    const target = new ArrayBufferTarget();
    const mux = new Muxer({ target, video: { codec: 'avc', width: w, height: h }, fastStart: 'in-memory' });
    let err: any = null;
    const enc = new W.VideoEncoder({
      output: (chunk: any, meta: any) => mux.addVideoChunk(chunk, meta),
      error: (e: any) => {
        err = e;
      },
    });
    enc.configure(cfg);
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const cx = cv.getContext('2d')!;
    const n = Math.max(1, Math.floor(dur * FPS));
    for (let i = 0; i < n; i++) {
      if (err) throw err;
      await new Promise<void>((res) => {
        const t = setTimeout(res, 4000);
        v.onseeked = () => {
          clearTimeout(t);
          res();
        };
        v.currentTime = Math.min(dur - 0.05, i / FPS);
      });
      cx.drawImage(v, 0, 0, w, h);
      const f = new W.VideoFrame(cv, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      enc.encode(f, { keyFrame: i % (FPS * 4) === 0 });
      f.close();
      while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 8));
      if (i % 20 === 0) onPct?.(i / n);
    }
    await enc.flush();
    mux.finalize();
    enc.close();
    return new Blob([target.buffer], { type: 'video/mp4' });
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(url);
  }
}

let chain: Promise<unknown> = Promise.resolve();
/** runs one at a time in the background; when a copy is ready, tells the sync to upload it */
export function queuePreview(id: string) {
  chain = chain
    .then(async () => {
      const a = await db.assets.get(id);
      if (!a || a.type !== 'video' || a.preview || !a.blob.size || a.blob.size < PREVIEW_MIN) return;
      const p = await makePreview(a.blob);
      const b = await db.assets.get(id);
      if (!b) return;
      if (p && p.size < b.blob.size) await db.assets.put({ ...b, preview: p, pv: 'ok' });
      else await db.assets.put({ ...b, pv: 'fail' });
      window.dispatchEvent(new Event('stz-sync'));
    })
    .catch(() => undefined);
}
if (typeof window !== 'undefined') (window as any).__stzPreview = makePreview;
