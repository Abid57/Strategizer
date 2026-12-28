import { useEffect, useState } from 'react';
import { db, uid } from './db';
import { queuePreview } from './preview';

const VEXT = /\.(mp4|m4v|mov|mkv|webm|avi|wmv|mpg|mpeg|ts|ogv|3gp)$/i;
export const VIDEO_ACCEPT = 'video/*,.mkv,.mov,.avi,.webm,.m4v,.mp4,.wmv,.mpg,.mpeg,.ts';
export const isPdfFile = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
export const isVideoFile = (f: File) => f.type.startsWith('video') || VEXT.test(f.name);

/** chrome plays MKV (and MOV) only when the file is labelled as webm/mp4, so label it that way before playing */
export const playable = (b: Blob): Blob =>
  /matroska/i.test(b.type)
    ? new Blob([b], { type: 'video/webm' })
    : /quicktime|x-msvideo|octet-stream/i.test(b.type)
      ? new Blob([b], { type: 'video/mp4' })
      : b;
const mimeOf = (f: File) =>
  f.type || (/\.mkv$/i.test(f.name) ? 'video/x-matroska' : isVideoFile(f) ? 'video/mp4' : 'image/png');

/** small JPEG preview so hundreds of cards stay light: the real file is only opened when played */
function makeThumb(url: string, video: boolean, alpha = false): Promise<string | undefined> {
  return new Promise((res) => {
    const done = (v?: string) => {
      clearTimeout(t);
      res(v);
    };
    const t = setTimeout(() => done(undefined), 9000);
    const draw = (el: HTMLVideoElement | HTMLImageElement, w: number, h: number) => {
      const k = Math.min(1, 640 / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k));
      c.height = Math.max(1, Math.round(h * k));
      c.getContext('2d')!.drawImage(el, 0, 0, c.width, c.height);
      done(alpha ? c.toDataURL('image/webp', 0.85) : c.toDataURL('image/jpeg', 0.78));
    };
    if (video) {
      const v = document.createElement('video');
      v.muted = true;
      v.preload = 'auto';
      v.src = url;
      v.onerror = () => done(undefined);
      v.onloadeddata = () => {
        v.currentTime = Math.min(1, (v.duration || 2) / 4);
      };
      v.onseeked = () => {
        try {
          draw(v, v.videoWidth, v.videoHeight);
        } catch {
          done(undefined);
        }
        v.removeAttribute('src');
        v.load();
      };
    } else {
      const i = new Image();
      i.onload = () => {
        try {
          draw(i, i.naturalWidth, i.naturalHeight);
        } catch {
          done(undefined);
        }
      };
      i.onerror = () => done(undefined);
      i.src = url;
    }
  });
}

export async function putPdf(
  f: File,
): Promise<{ assetId: string; assetType: string; assetName: string; assetSize: number }> {
  const id = uid() + uid();
  await db.assets.put({
    id,
    blob: f.type ? f : new Blob([f], { type: 'application/pdf' }),
    name: f.name,
    type: 'pdf',
    size: f.size,
  });
  return { assetId: id, assetType: 'pdf', assetName: f.name, assetSize: f.size };
}

export async function putAsset(f: File): Promise<{ assetId: string; assetType: string; assetName: string }> {
  const video = isVideoFile(f);
  const blob = f.type ? f : new Blob([f], { type: mimeOf(f) });
  const tmp = URL.createObjectURL(playable(blob));
  const thumb = await makeThumb(tmp, video, /png|webp|gif|svg/i.test(f.type + f.name));
  URL.revokeObjectURL(tmp);
  const id = uid() + uid();
  await db.assets.put({ id, blob, thumb, name: f.name, type: video ? 'video' : 'image', size: f.size });
  if (video) queuePreview(id);
  return { assetId: id, assetType: video ? 'video' : 'image', assetName: f.name };
}

type Loaded = { url: string; thumb?: string };
const cache = new Map<string, Loaded>();
/** gives the playable address and preview picture for a stored file */
let fetchChain: Promise<unknown> = Promise.resolve();
/** want: download the real file from Drive now. big files wait until they are opened, to save memory. */
export function useAsset(id?: string, want = false): Loaded | null {
  const [v, setV] = useState<Loaded | null>(id ? (cache.get(id) ?? null) : null);
  useEffect(() => {
    if (!id) {
      setV(null);
      return;
    }
    const hit = cache.get(id);
    if (hit) {
      setV(hit);
      return;
    }
    let live = true;
    db.assets.get(id).then(async (r) => {
      if (!r) return;
      if (!r.blob.size && localStorage.getItem('stz-remote-' + id)) {
        const phone = matchMedia('(pointer:coarse),(max-width:820px)').matches;
        const realImg = r.type === 'image' && !/\.pdf$/i.test(r.name || '');
        if (!want && (!realImg || phone)) {
          if (live) setV({ url: '', thumb: r.thumb });
          return;
        } // only the preview is here: fetch the file from Drive when it is opened
        const l0 = { url: '', thumb: r.thumb };
        if (live) setV(l0);
        try {
          const { fetchAsset } = await import('./drive');
          (window as any).__mark?.('download file ' + id);
          const ok = await (fetchChain = fetchChain.then(() => fetchAsset(id)).catch(() => false));
          if (ok) {
            const r2 = await db.assets.get(id);
            if (r2?.blob.size) {
              const l = { url: URL.createObjectURL(playable(r2.blob)), thumb: r2.thumb };
              cache.set(id, l);
              if (live) setV(l);
            }
          }
        } catch {
          /* offline */
        }
        return;
      }
      const l = { url: URL.createObjectURL(playable(r.blob)), thumb: r.thumb };
      cache.set(id, l);
      if (live) setV(l);
    });
    return () => {
      live = false;
    };
  }, [id, want]);
  return v;
}
