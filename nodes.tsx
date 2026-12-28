import { useEffect, useRef, useState } from 'react';
import { Handle, NodeResizer, Position, useReactFlow, type NodeProps } from '@xyflow/react';
import { create } from 'zustand';
import { LOGOS } from './logos';
import { putAsset, putPdf, useAsset, VIDEO_ACCEPT } from './assets';
import { BRANDS, CREATIVE_IDS, ELEMENT_MAP, PLATFORMS, VIDEO_IDS } from './catalog';
import { SocialNode } from './social';
import { AyahNode } from './ayah';
import { BucketNode } from './bucket';
import { GalleryNode } from './gallery';
import { LinkNode } from './links';
import { ELEMENT_UI } from './elements';
import { StatusNode, BudgetNode, OwnerNode, NotesNode, DateNode } from './widgets';
import { absPos, branchesOf, children, CLOSED_H, useStore } from './store';
import type { Strategy } from './db';

export const useStrategies = create<{ list: Strategy[]; set: (l: Strategy[]) => void }>((set) => ({
  list: [],
  set: (list) => set({ list }),
}));
export const usePreview = create<{ id: string | null; show: (id: string | null) => void }>((set) => ({
  id: null,
  show: (id) => set({ id }),
}));
export const useMenu = create<{
  menu: { id: string; x: number; y: number } | null;
  open: (m: { id: string; x: number; y: number } | null) => void;
}>((set) => ({ menu: null, open: (menu) => set({ menu }) }));

export const formatPlanned = (d: any) =>
  d.plannedAt ? `${d.plannedAt.replace('T', ' ')} (${d.timeZone || 'Asia/Karachi'})` : '';

/** connection points on all four sides. any side can connect to any side. */
export const Sides = () => (
  <>
    <Handle id="l" type="source" position={Position.Left} />
    <Handle id="r" type="source" position={Position.Right} />
    <Handle id="t" type="source" position={Position.Top} />
    <Handle id="b" type="source" position={Position.Bottom} />
  </>
);

/* platform logos: brand colours built in, official logo files can be added by the user */
const LOGO_KEY = 'strategizer.logos';
const loadLogos = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(LOGO_KEY) || '{}');
  } catch {
    return {};
  }
};
export const useLogos = create<{ logos: Record<string, string>; setLogo: (p: string, url: string | null) => void }>(
  (set, get) => ({
    logos: loadLogos(),
    setLogo: (p, url) => {
      const logos = { ...get().logos };
      if (url) logos[p] = url;
      else delete logos[p];
      try {
        localStorage.setItem(LOGO_KEY, JSON.stringify(logos));
      } catch {
        /* ignore */
      }
      set({ logos });
    },
  }),
);

export function pickLogo(platform: string) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.onchange = () => {
    const f = inp.files?.[0];
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      const k = Math.min(1, 192 / Math.max(img.width, img.height));
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      useLogos.getState().setLogo(platform, c.toDataURL('image/png'));
    };
    img.src = URL.createObjectURL(f);
  };
  inp.click();
}

export function PlatformBadge({ p, size = 28 }: { p: string; size?: number }) {
  const logo = useLogos((s) => s.logos[p]);
  const pl = PLATFORMS.find((x) => x.id === p);
  if (logo) return <img className="pbadge img" src={logo} alt={p} style={{ width: size, height: size }} />;
  const lg = LOGOS[p];
  if (lg)
    return (
      <span className="pbadge" style={{ width: size, height: size, background: lg.bg }} title={p}>
        <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58} fill="#fff" aria-hidden>
          <path d={lg.path} />
        </svg>
      </span>
    );
  return (
    <span
      className="pbadge"
      style={{ width: size, height: size, fontSize: size * 0.4, background: pl?.grad ?? '#64748b' }}
    >
      {pl?.code ?? p.slice(0, 2)}
    </span>
  );
}

/** corner / edge anchors that scale a node while keeping its shape */
function ScaleAnchors({
  show,
  get,
  set,
  min,
  max,
  aspect,
}: {
  show: boolean;
  get: () => number;
  set: (v: number) => void;
  min: number;
  max: number;
  aspect: number;
}) {
  const rf = useReactFlow();
  if (!show) return null;
  const start = (axis: 'x' | 'y') => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const x0 = e.clientX,
      y0 = e.clientY,
      v0 = get(),
      z = rf.getZoom();
    const move = (ev: PointerEvent) => {
      const d = axis === 'x' ? (ev.clientX - x0) / z : (ev.clientY - y0) / z / aspect;
      set(Math.round(Math.min(max, Math.max(min, v0 + d))));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <>
      <span className="anchor br nodrag nopan" onPointerDown={start('x')} title="Drag to resize" />
      <span className="anchor r nodrag nopan" onPointerDown={start('x')} title="Drag to resize" />
      <span className="anchor b nodrag nopan" onPointerDown={start('y')} title="Drag to resize" />
    </>
  );
}

export function PlatformTags({ d }: { d: any }) {
  if (!d.platforms?.length) return null;
  return (
    <div className="tags">
      {(d.platforms as string[]).map((p) => (
        <span key={p} className="tag plat" style={{ borderColor: PLATFORMS.find((x) => x.id === p)?.color }}>
          <PlatformBadge p={p} size={13} />
          {p}
        </span>
      ))}
    </div>
  );
}

/** strategies hang off the sides of a node: a line, a glowing coloured dot, and the name under it */
export function Satellites({ id, d }: { id: string; d: any }) {
  const strategies = useStrategies((s) => s.list);
  const [open, setOpen] = useState<string | null>(null);
  const items = ((d.strategies as string[]) ?? [])
    .map((sid) => strategies.find((s) => s.id === sid))
    .filter(Boolean) as Strategy[];
  return (
    <>
      {items.map((st, i) => {
        const side = i % 2 === 0 ? 'r' : 'l';
        const lane = Math.floor(i / 2) % 2;
        const depth = Math.floor(i / 4);
        const len = 34 + depth * 78;
        const edge = side === 'r' ? 'left' : 'right';
        return (
          <div
            key={st.id}
            className={`sat ${side}`}
            style={{ top: lane === 0 ? '22%' : '78%' }}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <span className="satline" style={{ width: len, background: st.color }} />
            <button
              className="satdot nodrag nopan"
              aria-label={`Strategy ${st.name}`}
              title={st.description || st.name}
              style={{
                [edge]: len - 8,
                background: st.color,
                boxShadow: `0 0 6px 2px ${st.color}bb, 0 0 18px 5px ${st.color}55`,
              }}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(open === st.id ? null : st.id);
              }}
            />
            <span className="satname" style={{ [edge]: len - 48 }}>
              {st.name}
            </span>
            {open === st.id && (
              <div className="taginfo satinfo nodrag nopan" style={{ [edge]: len + 14 }}>
                <b>{st.name}</b>
                <div>{st.description || 'No description yet.'}</div>
                <button
                  className="link"
                  onClick={(e) => {
                    e.stopPropagation();
                    useStore.getState().toggleListItem(id, 'strategies', st.id);
                    setOpen(null);
                  }}
                >
                  Remove tag
                </button>
                {' · '}
                <button
                  className="link"
                  onClick={(e) => {
                    e.stopPropagation();
                    const s = useStore.getState();
                    const n = s.nodes.find((x) => x.id === id)!;
                    const a = absPos(s.nodes, n);
                    s.toggleListItem(id, 'strategies', st.id);
                    s.addStrategyNode(st.id, { x: a.x + (n.measured?.width ?? 200) + 70, y: a.y });
                    setOpen(null);
                  }}
                >
                  Detach
                </button>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

const SIZES: Record<string, [number, number]> = { '16:9': [16, 9], '9:16': [9, 16], '1:1': [1, 1] };
export function mediaSize(d: any, isVideo: boolean) {
  const f = d.format ?? (isVideo ? '16:9' : '1:1');
  const [w, h] =
    f === 'custom'
      ? [Number(d.customW) || 16, Number(d.customH) || 9]
      : f === 'orig'
        ? [Number(d.natW) || 1, Number(d.natH) || 1]
        : (SIZES[f] ?? [16, 9]);
  const def = w >= h ? 260 : Math.round(260 * 0.75 * (w / h));
  const width = d.mw ?? def;
  return { width, height: Math.round((width * h) / w), aspect: h / w, def };
}

export { VIDEO_ACCEPT };
// imports run one at a time to limit memory use
let queue: Promise<unknown> = Promise.resolve();
export function loadAsset(id: string, f: File) {
  useStore.getState().updateData(id, { assetName: f.name, importing: true });
  queue = queue.then(() =>
    putAsset(f)
      .then((p) => useStore.getState().updateData(id, { ...p, asset: '', importing: false }))
      .catch(() => useStore.getState().updateData(id, { importing: false })),
  );
}

function MediaNode({ id, d, selected, isVideo }: { id: string; d: any; selected: boolean; isVideo: boolean }) {
  const [playing, setPlaying] = useState(false);
  const [bad, setBad] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const size = mediaSize(d, isVideo);
  const a = useAsset(d.assetId, playing);
  const src = a?.url ?? (d.asset || '');
  const has = !!(d.assetId || d.asset);
  const video = has && (d.assetType === 'video' || (isVideo && d.assetType !== 'image'));
  const clear = !video && /\.(png|webp|gif|svg)$/i.test(d.assetName || d.asset || '');
  return (
    <div
      className={`mnode al-${d.align ?? 'center'} ${selected ? 'sel' : ''}`}
      style={{ width: size.width, ['--fs' as any]: `${d.fs ?? Math.max(10, Math.round((11 * size.width) / 260))}px` }}
      onClick={() => {
        if (!has && matchMedia('(pointer: coarse)').matches) input.current?.click();
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        has ? usePreview.getState().show(id) : input.current?.click();
      }}
    >
      <div className="mwrap">
        <input
          ref={input}
          type="file"
          hidden
          accept={isVideo ? VIDEO_ACCEPT : 'image/*'}
          onChange={(e) => e.target.files?.[0] && loadAsset(id, e.target.files[0])}
        />
        <div
          className={`media ${clear ? 'clear' : ''}`}
          style={{ height: size.height, ...(d.round != null ? { borderRadius: [0, 14, 28, 46][d.round] ?? 14 } : {}) }}
        >
          {d.importing && (
            <div className="mempty vbad" style={{ background: '#0008' }}>
              Adding…<small>{d.assetName}</small>
            </div>
          )}
          {video ? (
            playing && !src ? (
              <div className="mempty">
                Downloading from Drive…<small>one moment</small>
              </div>
            ) : playing ? (
              <video
                className="nodrag"
                src={src}
                controls
                autoPlay
                onError={() => {
                  setBad(true);
                  setPlaying(false);
                }}
                onEnded={() => setPlaying(false)}
                onDoubleClick={(e) => e.stopPropagation()}
              />
            ) : (
              <>
                {a?.thumb ? (
                  <img src={a.thumb} alt="" draggable={false} />
                ) : d.asset ? (
                  <video src={d.asset + '#t=0.1'} preload="metadata" muted />
                ) : null}
                <button
                  className="play nodrag"
                  onClick={(e) => {
                    e.stopPropagation();
                    setBad(false);
                    setPlaying(true);
                  }}
                  aria-label="Play video"
                >
                  ▶
                </button>
                {bad && (
                  <div className="mempty vbad">
                    This video's format can't be shown here<small>Convert it to MP4 (H.264), then add it again</small>
                  </div>
                )}
              </>
            )
          ) : has ? (
            <img
              src={clear ? a?.url || a?.thumb || src : (a?.thumb ?? src)}
              alt=""
              draggable={false}
              style={d.format === 'orig' || clear ? { objectFit: 'contain' } : undefined}
              onLoad={(e) => {
                const im = e.currentTarget;
                if (
                  im.naturalWidth &&
                  (d.natW !== im.naturalWidth || d.natH !== im.naturalHeight) &&
                  !(a?.url && im.src === a.thumb)
                )
                  useStore.getState().updateData(id, { natW: im.naturalWidth, natH: im.naturalHeight });
              }}
            />
          ) : (
            <div className="mempty">
              {matchMedia('(pointer: coarse)').matches
                ? isVideo
                  ? 'Tap to add a video'
                  : 'Tap to add a picture'
                : isVideo
                  ? 'Double-click to add a video'
                  : 'Double-click to add an image'}
              <small>{d.format === 'custom' ? `${d.customW || '?'}×${d.customH || '?'}` : d.format}</small>
            </div>
          )}
        </div>
        {d.count ? (
          <div className="mtag">
            {d.count} {d.countUnit ?? 'videos'}
          </div>
        ) : null}
        <Sides />
        <Satellites id={id} d={d} />
        <ScaleAnchors
          show={selected}
          get={() => size.width}
          set={(v) => useStore.getState().updateData(id, { mw: v })}
          min={90}
          max={1200}
          aspect={size.aspect}
        />
      </div>
      <div className="mlabel">
        <span>{d.label}</span>
        <button
          className="nodrag kebab"
          aria-label="Menu"
          onClick={(e) => {
            e.stopPropagation();
            useMenu.getState().open({ id, x: e.clientX, y: e.clientY });
          }}
        >
          ⋯
        </button>
      </div>
      {d.plannedAt && <div className="when pad">{formatPlanned(d)}</div>}
      <div className="pad">
        <PlatformTags d={d} />
      </div>
    </div>
  );
}

export const normUrl = (u: string) => {
  const t = (u || '').trim();
  if (!t || /^https?:\/\//i.test(t)) return t;
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(t) || /^(javascript|data|vbscript):/i.test(t) ? '' : 'https://' + t;
};
/** opens a link in a new tab. the desktop launcher runs from a file and has a helper that opens the default browser. */
export const openLink = (u: string) => {
  const x = normUrl(u);
  if (!x) return;
  const tab = () => window.open(x, '_blank', 'noopener');
  if (location.protocol !== 'file:') {
    tab();
    return;
  }
  fetch('http://127.0.0.1:47831/open?u=' + encodeURIComponent(x), { mode: 'no-cors' }).catch(tab);
};

/** grabs one picture of a window or tab that the user picks (works for any funnel, even ones that block previews) */
export async function captureScreen(): Promise<File | null> {
  const md = navigator.mediaDevices as any;
  if (!md?.getDisplayMedia) {
    alert('Screen capture is not available here. Use "Upload screenshot" instead.');
    return null;
  }
  let stream: MediaStream;
  try {
    stream = await md.getDisplayMedia({ video: true, audio: false, preferCurrentTab: false });
  } catch {
    return null;
  }
  const v = document.createElement('video');
  v.muted = true;
  v.srcObject = stream;
  await v.play();
  await new Promise((r) => setTimeout(r, 450));
  const c = document.createElement('canvas');
  c.width = v.videoWidth;
  c.height = v.videoHeight;
  c.getContext('2d')!.drawImage(v, 0, 0);
  stream.getTracks().forEach((t) => t.stop());
  const blob: Blob = await new Promise((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.88));
  return new File([blob], 'funnel-screenshot.jpg', { type: 'image/jpeg' });
}
export async function saveFunnelShot(id: string, f: File) {
  const r = await putAsset(f);
  useStore.getState().updateData(id, { shotId: r.assetId });
}

function FunnelNode({ id, d, selected }: { id: string; d: any; selected: boolean }) {
  const shot = useAsset(d.shotId);
  const size = mediaSize(d, false);
  const url = normUrl(d.url ?? '');
  let host = '';
  try {
    host = new URL(url).host;
  } catch {
    /* not a link yet */
  }
  const bar = 24,
    vw = 1280;
  const k = size.width / vw;
  return (
    <div
      className={`mnode fnode al-${d.align ?? 'center'} ${selected ? 'sel' : ''}`}
      style={{ width: size.width, ['--fs' as any]: `${d.fs ?? Math.max(10, Math.round((11 * size.width) / 260))}px` }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        url ? openLink(url) : useStore.getState().select(id);
      }}
      title={url ? 'Double-click to open the funnel' : 'Add the link in Details'}
    >
      <div className="mwrap">
        <div className="media browser" style={{ height: size.height }}>
          <div className="bbar" style={{ height: bar }}>
            <i />
            <i />
            <i />
            <span>{host || 'your-funnel.com'}</span>
            {url && (
              <button
                className="nodrag bopen"
                onClick={(e) => {
                  e.stopPropagation();
                  openLink(url);
                }}
                title="Open funnel"
              >
                Open
              </button>
            )}
          </div>
          {d.shotId ? (
            <div className="bframe" style={{ top: bar, height: size.height - bar }}>
              {shot && (
                <img
                  src={shot.url}
                  alt=""
                  draggable={false}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }}
                />
              )}
            </div>
          ) : url && !d.noPreview ? (
            <div className="bframe" style={{ top: bar, height: size.height - bar }}>
              <iframe
                title={d.label}
                src={url}
                tabIndex={-1}
                loading="lazy"
                style={{ width: vw, height: (size.height - bar) / k, transform: `scale(${k})` }}
              />
            </div>
          ) : (
            <div className="mempty" style={{ marginTop: bar }}>
              {url ? host : 'Paste your funnel link in Details'}
              <small>{url ? 'Preview is off' : 'Select this node, then open Details'}</small>
            </div>
          )}
        </div>
        <Sides />
        <Satellites id={id} d={d} />
        <ScaleAnchors
          show={selected}
          get={() => size.width}
          set={(v) => useStore.getState().updateData(id, { mw: v })}
          min={160}
          max={1400}
          aspect={size.aspect}
        />
      </div>
      <div className="mlabel">
        <span>{d.label}</span>
        <button
          className="nodrag kebab"
          aria-label="Menu"
          onClick={(e) => {
            e.stopPropagation();
            useMenu.getState().open({ id, x: e.clientX, y: e.clientY });
          }}
        >
          ⋯
        </button>
      </div>
      {d.plannedAt && <div className="when pad">{formatPlanned(d)}</div>}
      <div className="pad">
        <PlatformTags d={d} />
      </div>
    </div>
  );
}

/** a glowing end point: a plain neon orb with animated coloured light streaming from every side */
function CloseOrb({ id, selected }: { id: string; selected: boolean }) {
  return (
    <div className={`orb ${selected ? 'sel' : ''}`} title="Connect branches or anything into this orb">
      <NodeResizer isVisible={selected} minWidth={90} minHeight={90} keepAspectRatio color="#0a84ff" />
      <i className="halo h1" />
      <i className="halo h2" />
      <i className="ray rt" />
      <i className="ray rr" />
      <i className="ray rb" />
      <i className="ray rl" />
      <i className="ring" />
      <i className="core" />
      <Sides />
      <button
        className="nodrag orbmenu"
        aria-label="Menu"
        onClick={(e) => {
          e.stopPropagation();
          useMenu.getState().open({ id, x: e.clientX, y: e.clientY });
        }}
      >
        ⋯
      </button>
    </div>
  );
}

/** strategy dots and platform tags that hang on a card */
export function NodeExtras({ id, d }: { id: string; d: any }) {
  return (
    <>
      <Satellites id={id} d={d} />
      <div className="wgtags">
        <PlatformTags d={d} />
      </div>
    </>
  );
}

/** a task that is still open. the ring stays open until it is ticked. */
function PendingNode({ id, d, selected }: { id: string; d: any; selected: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const set = (p: any) => useStore.getState().updateData(id, p);
  const due = d.due ? new Date(d.due).getTime() : 0;
  const late = !d.done && due > 0 && due < now;
  const hrs = late ? Math.max(1, Math.round((now - due) / 3600000)) : 0;
  const state = d.done ? 'done' : late ? 'late' : 'open';
  return (
    <div className={`pend ${state} ${selected ? 'sel' : ''}`}>
      <NodeResizer isVisible={selected} minWidth={200} minHeight={150} color="#ff453a" />
      <Sides />
      <div className="ptop">
        <svg className="ptring" viewBox="0 0 36 36" aria-hidden>
          <circle className="ptbase" cx="18" cy="18" r="14" />
          <g className="ptspin">
            <circle className="ptarc" cx="18" cy="18" r="14" />
            <circle className="ptspark" cx="18" cy="18" r="14" />
          </g>
          <text x="18" y="23" textAnchor="middle" className="ptmark">
            {d.done ? '✓' : '!'}
          </text>
        </svg>
        <div className="ptt">
          <InlineText className="pttitle" value={d.label} onSave={(v) => set({ label: v })} />
          <small>{d.done ? 'Done' : late ? `Overdue by ${hrs}h` : due ? 'Pending' : 'Pending · no deadline'}</small>
        </div>
        <button
          className="nodrag kebab"
          aria-label="Menu"
          onClick={(e) => {
            e.stopPropagation();
            useMenu.getState().open({ id, x: e.clientX, y: e.clientY });
          }}
        >
          ⋯
        </button>
      </div>
      <NodeExtras id={id} d={d} />
      <textarea
        className="ptnote nodrag nowheel"
        value={d.note ?? ''}
        placeholder="What exactly needs to be done?"
        onChange={(e) => set({ note: e.target.value })}
        onKeyDown={(e) => e.stopPropagation()}
      />
      <div className="ptfoot nodrag">
        <input
          type="datetime-local"
          value={d.due ?? ''}
          onChange={(e) => set({ due: e.target.value })}
          aria-label="Deadline"
          onKeyDown={(e) => e.stopPropagation()}
        />
        <button className="ptdone" onClick={() => set({ done: !d.done })}>
          {d.done ? '↺ Reopen' : '✓ Done'}
        </button>
      </div>
    </div>
  );
}

const sizeText = (n?: number) =>
  n ? (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB') : '';
let pdfQueue: Promise<unknown> = Promise.resolve();
export function loadPdf(id: string, f: File) {
  useStore.getState().updateData(id, { assetName: f.name, importing: true });
  pdfQueue = pdfQueue.then(() =>
    putPdf(f)
      .then((p) => useStore.getState().updateData(id, { ...p, importing: false }))
      .catch(() => useStore.getState().updateData(id, { importing: false })),
  );
}

/** a PDF you attach to the plan (ebook, lead magnet, brochure). it reads right on the card and opens full size on demand. */
function PdfNode({ id, d, selected }: { id: string; d: any; selected: boolean }) {
  const [view, setView] = useState(false);
  const a = useAsset(d.assetId, view);
  const input = useRef<HTMLInputElement>(null);
  const has = !!d.assetId;
  return (
    <div
      className={`pdfn ${selected ? 'sel' : ''} ${view ? 'open' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDrop={(e) => {
        const f = e.dataTransfer.files?.[0];
        if (f && /pdf/i.test(f.type + f.name)) {
          e.preventDefault();
          e.stopPropagation();
          loadPdf(id, f);
        }
      }}
    >
      <NodeResizer isVisible={selected} minWidth={220} minHeight={150} color="#ff453a" />
      <Sides />
      <NodeExtras id={id} d={d} />
      <input
        ref={input}
        type="file"
        hidden
        accept="application/pdf,.pdf"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadPdf(id, f);
          e.target.value = '';
        }}
      />
      <div className="pdfhead">
        <span className="pdfbadge">PDF</span>
        <div className="pdft">
          <InlineText
            className="pdftitle"
            value={d.label}
            onSave={(v) => useStore.getState().updateData(id, { label: v })}
          />
          <small>
            {d.importing ? 'Adding…' : has ? `${d.assetName ?? ''} · ${sizeText(d.assetSize)}` : 'No file yet'}
          </small>
        </div>
        <button
          className="nodrag kebab"
          aria-label="Menu"
          onClick={(e) => {
            e.stopPropagation();
            useMenu.getState().open({ id, x: e.clientX, y: e.clientY });
          }}
        >
          ⋯
        </button>
      </div>
      {view && has && a?.url ? (
        <embed className="pdfview nodrag nowheel" src={a.url + '#toolbar=0&navpanes=0'} type="application/pdf" />
      ) : view && has ? (
        <div className="pdfpage">
          <small style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
            Downloading from Drive…
          </small>
        </div>
      ) : !has ? (
        <div className="pdfempty nodrag" onClick={() => input.current?.click()}>
          <b>＋ Add a PDF</b>
          <small>Click here or drop a .pdf file</small>
        </div>
      ) : (
        <div className="pdfpage">
          <i />
          <i />
          <i />
          <i className="s" />
        </div>
      )}
      {has && (
        <div className="pdffoot nodrag">
          <button onClick={() => setView(!view)}>{view ? 'Hide' : '👁 Read here'}</button>
          <button
            onClick={() => {
              if (a?.url) window.open(a.url, '_blank');
              else setView(true);
            }}
          >
            ↗ Open
          </button>
          <button onClick={() => input.current?.click()}>⇄ Replace</button>
        </div>
      )}
    </div>
  );
}

function PlatformNode({ id, d, selected }: { id: string; d: any; selected: boolean }) {
  const pl = PLATFORMS.find((p) => p.id === d.platform);
  return (
    <div
      className={`pnode ${selected ? 'sel' : ''}`}
      style={{ '--brand': pl?.color } as any}
      onDoubleClick={(e) => {
        e.stopPropagation();
        usePreview.getState().show(id);
      }}
      title="Double-click to open the platform page"
    >
      <NodeResizer isVisible={selected} minWidth={110} minHeight={80} color="#0a84ff" keepAspectRatio={false} />
      <Sides />
      <PlatformBadge p={d.platform} size={Math.min(64, 40 + 0)} />
      <b>{d.label}</b>
      <button
        className="nodrag kebab pk"
        aria-label="Menu"
        onClick={(e) => {
          e.stopPropagation();
          useMenu.getState().open({ id, x: e.clientX, y: e.clientY });
        }}
      >
        ⋯
      </button>
      <PlatformTags d={{ platforms: [] }} />
      <Satellites id={id} d={d} />
    </div>
  );
}

/** text that becomes an input on double-click; Enter or leaving the box saves it */
export function InlineText({
  value,
  onSave,
  className,
  placeholder,
}: {
  value: string;
  onSave: (v: string) => void;
  className?: string;
  placeholder?: string;
}) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(value);
  if (!edit)
    return (
      <span
        className={`${className ?? ''} inl`}
        title="Double-click to edit"
        onDoubleClick={(e) => {
          e.stopPropagation();
          setV(value);
          setEdit(true);
        }}
      >
        {value || <i className="muted">{placeholder}</i>}
      </span>
    );
  const done = () => {
    setEdit(false);
    if (v !== value) onSave(v);
  };
  return (
    <input
      autoFocus
      className={`${className ?? ''} nodrag nopan inlInput`}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={done}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') done();
        if (e.key === 'Escape') {
          setV(value);
          setEdit(false);
        }
      }}
      onPointerDown={(e) => e.stopPropagation()}
    />
  );
}

export const useFar = create<{ far: boolean }>(() => ({ far: false }));
const IS_PHONE = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse),(max-width:820px)').matches;
const LIGHT_FLAG = (() => {
  try {
    return localStorage.getItem('stz-light') === '1';
  } catch {
    return false;
  }
})();
/** phones: pictures, videos, PDFs and the Content Bucket are drawn as plain labelled boxes while zoomed far out (or after a crash), so the phone's memory is not used up */
function LightCard({ d }: { d: any }) {
  const icon =
    d.kind === 'bucket'
      ? '🧺'
      : d.kind === 'gallery'
        ? '🗂️'
        : d.kind === 'pdf'
          ? '📄'
          : d.kind === 'ayah'
            ? '📖'
            : d.social
              ? '💬'
              : /video|reel|short|ad/i.test(d.kind)
                ? '🎬'
                : '🖼️';
  const n = d.kind === 'bucket' ? ` · ${(d.items || []).filter((x: any) => x?.assetId).length}/30` : '';
  return (
    <div className="lightcard">
      <span>{icon}</span>
      <b>
        {d.label || d.kind}
        {n}
      </b>
    </div>
  );
}
function CampaignNodeInner({ id, data, selected, width }: NodeProps) {
  const d = data as any;
  const def = ELEMENT_MAP[d.kind];
  const brand = def?.brand ? BRANDS[def.brand] : undefined;
  {
    const UI = ELEMENT_UI[d.kind];
    if (UI) return <UI id={id} d={d} selected={!!selected} />;
  }
  if (d.kind === 'status') return <StatusNode id={id} d={d} selected={!!selected} />;
  if (d.kind === 'budget') return <BudgetNode id={id} d={d} selected={!!selected} />;
  if (d.kind === 'owner') return <OwnerNode id={id} d={d} selected={!!selected} />;
  if (d.kind === 'notes') return <NotesNode id={id} d={d} selected={!!selected} />;
  if (d.kind === 'dateTime') return <DateNode id={id} d={d} selected={!!selected} />;
  if (d.kind === 'link') return <LinkNode id={id} d={d} selected={!!selected} />;
  if (d.kind === 'gallery') return <GalleryNode id={id} d={d} selected={!!selected} />;
  if (d.kind === 'bucket') return <BucketNode id={id} d={d} selected={!!selected} />;
  if (d.kind === 'ayah') return <AyahNode id={id} d={d} selected={!!selected} />;
  if (d.kind === 'pdf') return <PdfNode id={id} d={d} selected={!!selected} />;
  if (d.kind === 'pending') return <PendingNode id={id} d={d} selected={!!selected} />;
  if (d.social) return <SocialNode id={id} d={d} selected={!!selected} />;
  if (d.kind === 'closeBranch') return <CloseOrb id={id} selected={!!selected} />;
  if (d.kind === 'funnel') return <FunnelNode id={id} d={d} selected={!!selected} />;
  if (CREATIVE_IDS.has(d.kind) && !['textPost', 'poll'].includes(d.kind))
    return <MediaNode id={id} d={d} selected={!!selected} isVideo={VIDEO_IDS.has(d.kind)} />;
  if (d.kind === 'platform') return <PlatformNode id={id} d={d} selected={!!selected} />;
  return (
    <div
      className={`cnode al-${d.align ?? 'left'} va-${d.valign ?? 'top'} ${brand ? 'brand' : ''} ${selected ? 'sel' : ''}`}
      style={{
        ...(brand ? { ['--b1' as any]: brand.c1, ['--b2' as any]: brand.c2 } : {}),
        ['--fs' as any]: `${d.fs ?? Math.max(11, Math.round((14 * ((width as number) ?? 190)) / 190))}px`,
      }}
    >
      <NodeResizer isVisible={!!selected} minWidth={120} minHeight={50} color="#0a84ff" />
      <Sides />
      <div className="chead">
        {brand && <PlatformBadge p={brand.logo} size={22} />}
        <InlineText
          className="clabel"
          value={d.label}
          onSave={(v) => useStore.getState().updateData(id, { label: v })}
        />
        <button
          className="nodrag kebab"
          aria-label="Node menu"
          title="Node menu"
          onClick={(e) => {
            e.stopPropagation();
            useMenu.getState().open({ id, x: e.clientX, y: e.clientY });
          }}
        >
          ⋯
        </button>
      </div>
      <div className="ckind">
        <InlineText
          value={d.sub ?? def?.category ?? ''}
          placeholder="Add a note"
          onSave={(v) => useStore.getState().updateData(id, { sub: v })}
        />
        {d.status ? ` · ${d.status}` : ''}
      </div>
      {d.plannedAt && <div className="when">{formatPlanned(d)}</div>}
      <PlatformTags d={d} />
      <Satellites id={id} d={d} />
    </div>
  );
}

export function CampaignNode(props: NodeProps) {
  const d = props.data as any;
  const far = useFar((s) => s.far);
  const heavy =
    d.kind === 'bucket' ||
    d.kind === 'gallery' ||
    d.kind === 'pdf' ||
    d.kind === 'ayah' ||
    !!d.social ||
    d.kind === 'funnel' ||
    (CREATIVE_IDS.has(d.kind) && !['textPost', 'poll'].includes(d.kind));
  const tg = d.tag === 'selected' || d.tag === 'maybe' ? d.tag : '';
  const glow = tg ? (
    <div className={`tagglow tg-${tg}`} style={{ ['--tgs' as any]: (d.tagGlow ?? 40) / 100 }}>
      <span>{tg === 'selected' ? '✓ Selected' : '? Maybe'}</span>
    </div>
  ) : null;
  const ring = d.color ? <div className="colorring" style={{ ['--cc' as any]: d.color }} /> : null;
  if (IS_PHONE && heavy && !props.selected && (far || LIGHT_FLAG))
    return (
      <>
        {<LightCard d={d} />}
        {ring}
        {glow}
      </>
    );
  return (
    <>
      <CampaignNodeInner {...props} />
      {ring}
      {glow}
    </>
  );
}
export function ABTestNode({ id, data, selected }: NodeProps) {
  const d = data as any;
  const nodes = useStore((s) => s.nodes);
  const n = branchesOf(nodes, id).length;
  return (
    <div className={`abnode ${selected ? 'sel' : ''}`}>
      {d.color && <div className="colorring" style={{ ['--cc' as any]: d.color }} />}
      <NodeResizer isVisible={!!selected} minWidth={150} minHeight={60} color="#8b5cf6" />
      <Sides />
      <div className="chead">
        <span className="clabel">{d.label}</span>
        <button
          className="nodrag kebab"
          aria-label="Test menu"
          onClick={(e) => {
            e.stopPropagation();
            useMenu.getState().open({ id, x: e.clientX, y: e.clientY });
          }}
        >
          ⋯
        </button>
      </div>
      <div className="ckind">
        {n} branches · {d.active ? 'Active' : 'Not active'}
      </div>
      {d.hypothesis && <div className="hyp">“{d.hypothesis}”</div>}
    </div>
  );
}

export function BranchNode({ id, data, selected }: NodeProps) {
  const d = data as any;
  const nodes = useStore((s) => s.nodes);
  const kids = children(nodes, id).length;
  const setClosed = useStore((s) => s.setBranchClosed);
  return (
    <div
      className={`branch ${d.closed ? 'closed' : ''} ${selected ? 'sel' : ''}`}
      style={{ borderColor: d.color, height: d.closed ? CLOSED_H : '100%' }}
    >
      {!d.closed && <NodeResizer minWidth={260} minHeight={140} isVisible={selected} color={d.color} />}
      <Sides />
      <div className="bhead" style={{ background: d.color }}>
        <span>Branch {d.label}</span>
        <span className="bcount">
          {kids} element{kids === 1 ? '' : 's'}
        </span>
        {d.closed && <span className="closedTag">Closed</span>}
        <button
          className="nodrag bbtn"
          onClick={(e) => {
            e.stopPropagation();
            setClosed(id, !d.closed);
          }}
        >
          {d.closed ? '↺ Reopen' : 'Close'}
        </button>
        <button
          className="nodrag bbtn"
          aria-label="Branch menu"
          onClick={(e) => {
            e.stopPropagation();
            useMenu.getState().open({ id, x: e.clientX, y: e.clientY });
          }}
        >
          ⋯
        </button>
      </div>
      {!d.closed && kids === 0 && <div className="bempty">Drag campaign elements here</div>}
    </div>
  );
}

/** a strategy floating freely on the canvas. drag it onto an element to snap it on. */
export function StrategyNode({ id, data, selected }: NodeProps) {
  const d = data as any;
  const st = useStrategies((s) => s.list).find((x) => x.id === d.strategyId);
  const c = st?.color ?? '#94a3b8';
  const k = d.scale ?? 1;
  return (
    <div
      className={`sfree ${selected ? 'sel' : ''}`}
      style={{ width: 110 * k }}
      title={st?.description || 'Drag onto an element to attach'}
    >
      <Sides />
      <span
        className="sdot"
        style={{
          width: 24 * k,
          height: 24 * k,
          background: c,
          boxShadow: `0 0 ${8 * k}px ${3 * k}px ${c}bb, 0 0 ${22 * k}px ${7 * k}px ${c}55`,
        }}
      />
      <span className="satname static" style={{ fontSize: 10 * k, maxWidth: 108 * k }}>
        {st?.name ?? 'Missing strategy'}
      </span>
      <ScaleAnchors
        show={!!selected}
        get={() => Math.round(k * 100)}
        set={(v) => useStore.getState().updateData(id, { scale: v / 100 })}
        min={50}
        max={300}
        aspect={1}
      />
    </div>
  );
}

export const nodeTypes = { campaign: CampaignNode, abtest: ABTestNode, branch: BranchNode, strategy: StrategyNode };
