import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NodeResizer } from '@xyflow/react';
import { useStore } from './store';
import { putAsset, useAsset, VIDEO_ACCEPT } from './assets';

type Item = {
  id: string;
  assetId: string;
  name: string;
  video: boolean;
  mark?: boolean;
  rot?: number;
  flip?: boolean;
  w?: number;
  h?: number;
};
type Gal = { id: string; name: string; items: Item[] };
const uid = () => Math.random().toString(36).slice(2, 10);
let queue: Promise<unknown> = Promise.resolve();
export const GALLERY_DND = 'application/stz-gallery';
const ACCEPT = 'image/*,' + VIDEO_ACCEPT;
const isMedia = (f: File) =>
  f.type.startsWith('image') ||
  f.type.startsWith('video') ||
  /\.(png|jpe?g|gif|webp|svg|avif|bmp|mp4|mov|webm|mkv|m4v)$/i.test(f.name);
const isVid = (f: File) => f.type.startsWith('video') || /\.(mp4|mov|webm|mkv|m4v)$/i.test(f.name);

/** gallery: many pictures and videos kept in their own shape, in as many galleries as you like. mark the ideas you like, open them big, drag them out. */
export function GalleryNode({ id, d, selected }: { id: string; d: any; selected: boolean }) {
  const gals: Gal[] = d.galleries?.length ? d.galleries : [{ id: 'g1', name: 'Gallery 1', items: [] }];
  const gid = gals.find((g) => g.id === d.activeGallery)?.id ?? gals[0].id;
  const g = gals.find((x) => x.id === gid)!;
  const [only, setOnly] = useState(false),
    [busy, setBusy] = useState(0),
    [open, setOpen] = useState<number | null>(null),
    [over, setOver] = useState(false);
  const inp = useRef<HTMLInputElement>(null);
  const read = (): Gal[] => {
    const x = (useStore.getState().nodes.find((n) => n.id === id)?.data as any)?.galleries;
    return x?.length ? x : [{ id: 'g1', name: 'Gallery 1', items: [] }];
  };
  const write = (gs: Gal[], extra: any = {}) => useStore.getState().updateData(id, { galleries: gs, ...extra });
  const editGal = (gi: string, fn: (g: Gal) => Gal) => write(read().map((x) => (x.id === gi ? fn(x) : x)));
  const editItem = (it: string, fn: (i: Item) => Item) =>
    editGal(gid, (x) => ({ ...x, items: x.items.map((i) => (i.id === it ? fn(i) : i)) }));
  const addFiles = (fs: File[]) => {
    const list = fs.filter(isMedia);
    if (!list.length) return;
    setBusy((b) => b + list.length);
    list.forEach((f) => {
      queue = queue.then(() =>
        putAsset(f)
          .then((r) =>
            editGal(gid, (x) => ({
              ...x,
              items: [...x.items, { id: uid(), assetId: r.assetId, name: r.assetName, video: isVid(f) }],
            })),
          )
          .catch(() => undefined)
          .finally(() => setBusy((b) => b - 1)),
      );
    });
  };
  const addGallery = () => {
    const n = { id: uid(), name: 'Gallery ' + (read().length + 1), items: [] as Item[] };
    write([...read(), n], { activeGallery: n.id });
    setOnly(false);
  };
  const delGallery = () => {
    if (g.items.length && !window.confirm(`Delete "${g.name}" and its ${g.items.length} items from this gallery?`))
      return;
    const rest = read().filter((x) => x.id !== gid);
    write(rest.length ? rest : [{ id: uid(), name: 'Gallery 1', items: [] }], { activeGallery: rest[0]?.id });
  };
  const shown = g.items.map((it, i) => ({ it, i })).filter(({ it }) => !only || it.mark);
  const marked = g.items.filter((i) => i.mark).length;
  const toCanvas = (it: Item) => {
    const s = useStore.getState();
    const me = s.nodes.find((n) => n.id === id);
    const cnt = s.nodes.length;
    const nid = s.addElement(it.video ? 'video' : 'image', {
      x: (me?.position.x ?? 0) + ((me as any)?.width ?? 600) + 40 + (cnt % 5) * 30,
      y: (me?.position.y ?? 0) + (cnt % 5) * 30,
    });
    s.updateData(nid, {
      assetId: it.assetId,
      assetType: it.video ? 'video' : 'image',
      assetName: it.name,
      label: it.name.replace(/\.[^.]+$/, ''),
    });
  };
  const moveTo = (it: Item, to: string) => {
    const gs = read().map((x) =>
      x.id === gid
        ? { ...x, items: x.items.filter((i) => i.id !== it.id) }
        : x.id === to
          ? { ...x, items: [...x.items, it] }
          : x,
    );
    write(gs);
  };
  const remove = (it: Item) => editGal(gid, (x) => ({ ...x, items: x.items.filter((i) => i.id !== it.id) }));
  return (
    <div
      className={`gal nodrag-free ${selected ? 'sel' : ''} ${over ? 'over' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          e.stopPropagation();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false);
        const fs = [...e.dataTransfer.files];
        if (fs.length) {
          e.preventDefault();
          e.stopPropagation();
          addFiles(fs);
        }
      }}
    >
      <NodeResizer isVisible={selected} minWidth={320} minHeight={300} color="#0a84ff" />
      <div className="galtop">
        <div className="galdots nodrag nowheel">
          {gals.map((x, n) => (
            <GDot
              key={x.id}
              g={x}
              n={n + 1}
              on={x.id === gid}
              pick={() => {
                useStore.getState().updateData(id, { activeGallery: x.id });
                setOnly(false);
              }}
            />
          ))}
          <button className="galdot add" title="New gallery" onClick={addGallery}>
            ＋
          </button>
        </div>
      </div>
      <div className="galbar nodrag">
        <input
          className="galname"
          value={g.name}
          onChange={(e) => editGal(gid, (x) => ({ ...x, name: e.target.value }))}
          placeholder="Gallery name"
        />
        <span className="galcount">{g.items.length} items</span>
        <button className={`galchip ${only ? 'on' : ''}`} onClick={() => setOnly(!only)}>
          ★ Marked {marked}
        </button>
        <button className="galchip" onClick={() => inp.current?.click()}>
          ＋ Add
        </button>
        <button className="galchip del" title="Delete this gallery" onClick={delGallery}>
          🗑
        </button>
        <input
          ref={inp}
          type="file"
          hidden
          multiple
          accept={ACCEPT}
          onChange={(e) => {
            addFiles([...(e.target.files || [])]);
            e.target.value = '';
          }}
        />
      </div>
      <div className="galbody nodrag nowheel">
        {busy > 0 && <div className="galbusy">Adding {busy}…</div>}
        {!shown.length && (
          <div className="galempty" onClick={() => inp.current?.click()}>
            {only
              ? 'Nothing marked yet. Hover a picture and tap ★.'
              : 'Drop pictures and videos here, or tap to choose.'}
          </div>
        )}
        <div className="galgrid">
          {shown.map(({ it, i }) => (
            <GItem
              key={it.id}
              it={it}
              others={gals.filter((x) => x.id !== gid)}
              onOpen={() => setOpen(i)}
              onMark={() => editItem(it.id, (x) => ({ ...x, mark: !x.mark }))}
              onRot={(dr) => editItem(it.id, (x) => ({ ...x, rot: ((((x.rot || 0) + dr) % 360) + 360) % 360 }))}
              onFlip={() => editItem(it.id, (x) => ({ ...x, flip: !x.flip }))}
              onReset={() => editItem(it.id, (x) => ({ ...x, rot: 0, flip: false }))}
              onDims={(w, h) => editItem(it.id, (x) => (x.w === w && x.h === h ? x : { ...x, w, h }))}
              onCanvas={() => toCanvas(it)}
              onMove={(to) => moveTo(it, to)}
              onRemove={() => remove(it)}
            />
          ))}
        </div>
      </div>
      {open !== null && g.items[open] && (
        <Lightbox
          items={g.items}
          at={open}
          setAt={setOpen}
          onMark={(it) => editItem(it.id, (x) => ({ ...x, mark: !x.mark }))}
        />
      )}
    </div>
  );
}

function GDot({ g, n, on, pick }: { g: Gal; n: number; on: boolean; pick: () => void }) {
  const a = useAsset(g.items[0]?.assetId);
  return (
    <button
      className={`galdot ${on ? 'on' : ''}`}
      title={g.name}
      onClick={pick}
      style={a?.thumb ? { backgroundImage: `url(${a.thumb})` } : undefined}
    >
      {!a?.thumb && n}
    </button>
  );
}

function GItem({
  it,
  others,
  onOpen,
  onMark,
  onRot,
  onFlip,
  onReset,
  onDims,
  onCanvas,
  onMove,
  onRemove,
}: {
  it: Item;
  others: Gal[];
  onOpen: () => void;
  onMark: () => void;
  onRot: (d: number) => void;
  onFlip: () => void;
  onReset: () => void;
  onDims: (w: number, h: number) => void;
  onCanvas: () => void;
  onMove: (to: string) => void;
  onRemove: () => void;
}) {
  const a = useAsset(it.assetId);
  const [menu, setMenu] = useState(false),
    [tap, setTap] = useState(false);
  const odd = ((it.rot || 0) / 90) % 2 === 1;
  const w = it.w || 4,
    h = it.h || 3;
  return (
    <div
      className={`galitem ${it.mark ? 'marked' : ''} ${tap ? 'tap' : ''}`}
      onClick={() => setTap(!tap)}
      style={{ aspectRatio: odd ? `${h} / ${w}` : `${w} / ${h}` }}
      draggable
      onMouseLeave={() => {
        setMenu(false);
        setTap(false);
      }}
      onDragStart={(e) => {
        e.dataTransfer.setData(GALLERY_DND, JSON.stringify({ assetId: it.assetId, name: it.name, video: it.video }));
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onDoubleClick={onOpen}
    >
      {a?.thumb ? (
        <img
          src={a.thumb}
          alt={it.name}
          draggable={false}
          onLoad={(e) =>
            onDims((e.target as HTMLImageElement).naturalWidth, (e.target as HTMLImageElement).naturalHeight)
          }
          style={{
            width: odd ? `${(w / h) * 100}%` : '100%',
            transform: `translate(-50%,-50%) rotate(${it.rot || 0}deg) scaleX(${it.flip ? -1 : 1})`,
          }}
        />
      ) : (
        <span className="galph">…</span>
      )}
      {it.video && <span className="galplay">▶</span>}
      {it.mark && <span className="galstar">★</span>}
      <div className="galhov nodrag">
        <button
          className={it.mark ? 'on' : ''}
          title="Mark this idea"
          onClick={(e) => {
            e.stopPropagation();
            onMark();
          }}
        >
          ★
        </button>
        <button
          title="Open big"
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
        >
          ⤢
        </button>
        <button
          title="More"
          onClick={(e) => {
            e.stopPropagation();
            setMenu(!menu);
          }}
        >
          ⋯
        </button>
      </div>
      {menu && (
        <div className="galmenu nodrag" onClick={(e) => e.stopPropagation()}>
          <button onClick={() => onRot(-90)}>⟲ Rotate left</button>
          <button onClick={() => onRot(90)}>⟳ Rotate right</button>
          <button onClick={onFlip}>⇋ Flip</button>
          <button onClick={onReset}>↺ Reset</button>
          <button
            onClick={() => {
              onCanvas();
              setMenu(false);
            }}
          >
            ↗ Put on canvas
          </button>
          {others.map((o) => (
            <button key={o.id} onClick={() => onMove(o.id)}>
              → Move to {o.name || 'gallery'}
            </button>
          ))}
          <button className="danger" onClick={onRemove}>
            ✕ Remove
          </button>
        </div>
      )}
    </div>
  );
}

function Lightbox({
  items,
  at,
  setAt,
  onMark,
}: {
  items: Item[];
  at: number;
  setAt: (n: number | null) => void;
  onMark: (i: Item) => void;
}) {
  const it = items[at];
  const a = useAsset(it.assetId, true);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAt(null);
      else if (e.key === 'ArrowRight') setAt(Math.min(items.length - 1, at + 1));
      else if (e.key === 'ArrowLeft') setAt(Math.max(0, at - 1));
      else if (e.key.toLowerCase() === 'm') onMark(it);
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });
  const st = { transform: `rotate(${it.rot || 0}deg) scaleX(${it.flip ? -1 : 1})` };
  return createPortal(
    <div className="gallb" onClick={() => setAt(null)}>
      <div className={`gallbin ${full ? 'full' : ''}`} onClick={(e) => e.stopPropagation()}>
        {a?.url ? (
          it.video ? (
            <video src={a.url} autoPlay controls playsInline style={st} />
          ) : (
            <img src={a.url} alt={it.name} style={st} onClick={() => setFull(!full)} />
          )
        ) : a?.thumb ? (
          <img src={a.thumb} alt="" style={st} />
        ) : (
          <span className="galph">Loading…</span>
        )}
      </div>
      <div className="gallbbar" onClick={(e) => e.stopPropagation()}>
        <button disabled={at === 0} onClick={() => setAt(at - 1)}>
          ‹
        </button>
        <span>
          {at + 1} / {items.length} · {it.name}
        </span>
        <button className={it.mark ? 'on' : ''} onClick={() => onMark(it)}>
          ★
        </button>
        <button disabled={at === items.length - 1} onClick={() => setAt(at + 1)}>
          ›
        </button>
      </div>
      <button className="gallbx" aria-label="Close" onClick={() => setAt(null)}>
        ✕
      </button>
    </div>,
    document.body,
  );
}
