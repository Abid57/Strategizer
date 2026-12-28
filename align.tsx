import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { db, uid, type Campaign } from './db';
import { snap } from './history';
import type { Node } from '@xyflow/react';
import { absPos, useStore } from './store';
import { sizeOf } from './group';

type Box = { n: Node; x: number; y: number; w: number; h: number };

const ic = (d: string) => (
  <svg
    viewBox="0 0 20 20"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);
const I = {
  left: ic('M3 2v16M6 5h10v4H6zM6 11h6v4H6z'),
  hc: ic('M10 2v16M4 5h12v4H4zM6 11h8v4H6z'),
  right: ic('M17 2v16M4 5h10v4H4zM8 11h6v4H8z'),
  top: ic('M2 3h16M5 6v10h4V6zM11 6v6h4V6z'),
  vc: ic('M2 10h16M5 4v12h4V4zM11 6v8h4V6z'),
  bottom: ic('M2 17h16M5 4v10h4V4zM11 8v6h4V8z'),
  dh: ic('M2 2v16M18 2v16M7 5v10h2V5zM11 5v10h2V5z'),
  dv: ic('M2 2h16M2 18h16M5 7h10v2H5zM5 11h10v2H5z'),
};

/** illustrator-style align and spacing tools for whatever is selected */
export function AlignBar() {
  const nodes = useStore((s) => s.nodes);
  const [gap, setGap] = useState(40);
  const sel = nodes.filter(
    (n) => n.selected && !n.hidden && !(n.parentId && nodes.find((p) => p.id === n.parentId)?.selected),
  );
  if (sel.length < 2) return null;

  const run = (fn: (b: Box[]) => Map<string, { x: number; y: number }>) => {
    const st = useStore.getState();
    st.snapshot();
    const boxes: Box[] = sel.map((n) => {
      const a = absPos(st.nodes, n);
      const z = sizeOf(n);
      return { n, x: a.x, y: a.y, w: z.w, h: z.h };
    });
    const out = fn(boxes);
    useStore.setState((s) => ({
      dirty: true,
      nodes: s.nodes.map((n) => {
        const to = out.get(n.id);
        if (!to) return n;
        const par = n.parentId ? s.nodes.find((p) => p.id === n.parentId) : undefined;
        const pa = par ? absPos(s.nodes, par) : { x: 0, y: 0 };
        return { ...n, position: { x: Math.round(to.x - pa.x), y: Math.round(to.y - pa.y) } };
      }),
    }));
  };
  const align = (axis: 'x' | 'y', mode: 'start' | 'mid' | 'end') =>
    run((b) => {
      const lo = Math.min(...b.map((o) => (axis === 'x' ? o.x : o.y))),
        hi = Math.max(...b.map((o) => (axis === 'x' ? o.x + o.w : o.y + o.h)));
      return new Map(
        b.map((o) => {
          const len = axis === 'x' ? o.w : o.h;
          const v = mode === 'start' ? lo : mode === 'end' ? hi - len : (lo + hi) / 2 - len / 2;
          return [o.n.id, axis === 'x' ? { x: v, y: o.y } : { x: o.x, y: v }];
        }),
      );
    });
  const spread = (axis: 'x' | 'y', exact?: number) =>
    run((b) => {
      const k = axis === 'x' ? 'x' : 'y',
        l = axis === 'x' ? 'w' : 'h';
      const s = [...b].sort((p, q) => p[k] - q[k]);
      const total = s[s.length - 1][k] + s[s.length - 1][l] - s[0][k];
      const g = exact ?? (s.length > 1 ? (total - s.reduce((a, o) => a + o[l], 0)) / (s.length - 1) : 0);
      let cur = s[0][k];
      const m = new Map<string, { x: number; y: number }>();
      s.forEach((o) => {
        m.set(o.n.id, axis === 'x' ? { x: cur, y: o.y } : { x: o.x, y: cur });
        cur += o[l] + g;
      });
      return m;
    });
  const B = ({ t, ch, on }: { t: string; ch: React.ReactNode; on: () => void }) => (
    <button className="abtn" title={t} aria-label={t} onClick={on}>
      {ch}
    </button>
  );

  return (
    <div className="alignbar" onPointerDown={(e) => e.stopPropagation()}>
      <B t="Align left" ch={I.left} on={() => align('x', 'start')} />
      <B t="Align horizontal centers" ch={I.hc} on={() => align('x', 'mid')} />
      <B t="Align right" ch={I.right} on={() => align('x', 'end')} />
      <i className="asep" />
      <B t="Align top" ch={I.top} on={() => align('y', 'start')} />
      <B t="Align vertical centers" ch={I.vc} on={() => align('y', 'mid')} />
      <B t="Align bottom" ch={I.bottom} on={() => align('y', 'end')} />
      <i className="asep" />
      <B t="Distribute horizontally (equal gaps)" ch={I.dh} on={() => spread('x')} />
      <B t="Distribute vertically (equal gaps)" ch={I.dv} on={() => spread('y')} />
      <i className="asep" />
      <label className="agap" title="Exact space between items">
        Gap
        <input type="number" value={gap} min={0} onChange={(e) => setGap(Math.max(0, Number(e.target.value) || 0))} />
        px
      </label>
      <button className="abtn wide" title="Place side by side with this gap" onClick={() => spread('x', gap)}>
        Space ↔
      </button>
      <button className="abtn wide" title="Stack with this gap" onClick={() => spread('y', gap)}>
        Space ↕
      </button>
    </div>
  );
}

export const NODE_COLORS = ['#ff453a', '#ff9f0a', '#30d158', '#64d2ff', '#0a84ff', '#bf5af2', '#ff2d92'];
/** pick one of the bright theme colours for everything that is selected: items and connector lines */
export function ColorBar() {
  const nodes = useStore((s) => s.nodes);
  const edges = useStore((s) => s.edges);
  const [withLines, setWithLines] = useState(false);
  const [send, setSend] = useState(false);
  const sel = nodes.filter((n) => n.selected && !n.hidden);
  const selE = edges.filter((e) => e.selected);
  if (!sel.length && !selE.length) return null;
  const first = sel.length ? (sel[0].data as any).color : (selE[0].style as any)?.stroke;
  const cur = sel.length
    ? sel.every((n) => (n.data as any).color === first)
      ? first
      : undefined
    : selE.every((e) => (e.style as any)?.stroke === first)
      ? first
      : undefined;
  const set = (c: string) => {
    const st = useStore.getState();
    st.snapshot();
    sel.forEach((n) => st.updateData(n.id, { color: c }));
    const ids = new Set(selE.map((e) => e.id));
    if (withLines) {
      const ns = new Set(sel.map((n) => n.id));
      st.edges.forEach((e) => {
        if (ns.has(e.source) || ns.has(e.target)) ids.add(e.id);
      });
    }
    if (ids.size)
      useStore.setState((s) => ({
        dirty: true,
        edges: s.edges.map((e) => {
          if (!ids.has(e.id)) return e;
          const style: any = { ...(e.style || {}) };
          if (c) {
            style.stroke = c;
            style.strokeWidth = 3;
          } else {
            delete style.stroke;
            delete style.strokeWidth;
          }
          const me: any = e.markerEnd;
          return {
            ...e,
            style,
            ...(me && typeof me === 'object' ? { markerEnd: { ...me, color: c || undefined } } : {}),
          };
        }),
      }));
  };
  return (
    <div className="colorbar" style={{ top: sel.length > 1 ? 64 : 14 }} onPointerDown={(e) => e.stopPropagation()}>
      <span className="cblabel">{sel.length ? 'Color' : 'Line color'}</span>
      {NODE_COLORS.map((c) => (
        <button
          key={c}
          className={`ncdot ${cur === c ? 'on' : ''}`}
          style={{ background: c }}
          aria-label={`Color ${c}`}
          onClick={() => set(c)}
        />
      ))}
      <button className="ncdot none" title="No color" aria-label="No color" onClick={() => set('')}>
        ✕
      </button>
      {sel.length > 0 && (
        <button
          className="lineschip send"
          onClick={() => setSend(true)}
          title="Copy or move the selected items into another campaign"
        >
          Send to… ↗
        </button>
      )}
      {send && <SendDialog sel={sel} onClose={() => setSend(false)} />}
      {sel.length > 0 && (
        <button
          className={`lineschip ${withLines ? 'on' : ''}`}
          onClick={() => setWithLines(!withLines)}
          title="Also color the lines connected to the selected items"
        >
          ＋ lines
        </button>
      )}
    </div>
  );
}

/** copies (or moves) the selected items, with the lines between them, into another campaign, placed to the right of what is already there */
function SendDialog({ sel, onClose }: { sel: Node[]; onClose: () => void }) {
  const cur = useStore((s) => s.campaign);
  const [list, setList] = useState<Campaign[]>([]);
  const [move, setMove] = useState(false);
  const [done, setDone] = useState('');
  useEffect(() => {
    db.campaigns.toArray().then((l) => setList(l.filter((c) => c.id !== cur?.id)));
  }, [cur?.id]);
  const go = async (dest: Campaign | null) => {
    const st = useStore.getState();
    await st.save();
    const all = useStore.getState().nodes;
    const ids = new Set(sel.map((n) => n.id));
    for (let again = true; again;) {
      again = false;
      all.forEach((n) => {
        if (n.parentId && ids.has(n.parentId) && !ids.has(n.id)) {
          ids.add(n.id);
          again = true;
        }
      });
    } // a selected branch brings what is inside it
    const picked = all.filter((n) => ids.has(n.id));
    const boxes = picked.map((n) => {
      const p = absPos(all, n);
      const z = sizeOf(n);
      return { x: p.x, y: p.y, w: z.w, h: z.h };
    });
    const sx = Math.min(...boxes.map((b) => b.x)),
      sy = Math.min(...boxes.map((b) => b.y));
    let target = dest;
    if (!target) {
      const name = prompt('Name of the new campaign', (cur?.name || 'Campaign') + ' (sent)');
      if (!name) return;
      target = { id: uid(), name, nodes: [], edges: [], createdAt: Date.now(), updatedAt: Date.now() };
    }
    await snap(
      target.id === dest?.id ? ((await db.campaigns.get(target.id)) ?? undefined) : undefined,
      'before receiving items',
    );
    const fresh = (await db.campaigns.get(target.id)) ?? target;
    const top = fresh.nodes.filter((n) => !n.parentId);
    const dx = top.length ? Math.max(...top.map((n) => n.position.x + sizeOf(n).w)) + 140 - sx : 0;
    const dy = top.length ? Math.min(...top.map((n) => n.position.y)) - sy : 0;
    const map = new Map<string, string>(picked.map((n) => [n.id, uid()]));
    const nodes = picked.map((n) => {
      const c: any = structuredClone({ ...n, selected: false, dragging: false });
      const inside = !!(n.parentId && ids.has(n.parentId));
      const p = absPos(all, n);
      c.id = map.get(n.id);
      c.selected = false;
      if (inside) {
        c.parentId = map.get(n.parentId!);
      } else {
        delete c.parentId;
        delete c.extent;
        c.position = { x: Math.round(p.x + dx), y: Math.round(p.y + dy) };
      }
      return c as Node;
    });
    const edges = useStore
      .getState()
      .edges.filter((e) => ids.has(e.source) && ids.has(e.target))
      .map((e) => ({
        ...structuredClone({ ...e, selected: false }),
        id: uid(),
        source: map.get(e.source)!,
        target: map.get(e.target)!,
      }));
    await db.campaigns.put({
      ...fresh,
      nodes: [...fresh.nodes, ...nodes],
      edges: [...fresh.edges, ...edges],
      updatedAt: Date.now(),
    });
    if (move) [...ids].forEach((id) => useStore.getState().remove(id));
    setDone(`✓ ${move ? 'Moved' : 'Copied'} ${nodes.length} item${nodes.length > 1 ? 's' : ''} to "${fresh.name}".`);
  };
  return createPortal(
    <div className="histback" onClick={onClose} onPointerDown={(e) => e.stopPropagation()}>
      <div className="histbox" onClick={(e) => e.stopPropagation()}>
        <div className="histhead">
          <b>
            Send {sel.length} selected item{sel.length > 1 ? 's' : ''} to…
          </b>
          <button className="btn" onClick={onClose}>
            {done ? 'Done' : 'Close'}
          </button>
        </div>
        {done ? (
          <p>
            <b>{done}</b>
          </p>
        ) : (
          <>
            <div className="seg">
              <button className={!move ? 'on' : ''} onClick={() => setMove(false)}>
                Copy (keep here too)
              </button>
              <button className={move ? 'on' : ''} onClick={() => setMove(true)}>
                Move (remove from here)
              </button>
            </div>
            <p className="muted">They land on the right side of the other campaign, so nothing is covered.</p>
            <div className="histlist">
              <button className="histrow" onClick={() => go(null)}>
                <b>＋ New campaign</b>
                <span>Start a new one with these items</span>
              </button>
              {list.map((c) => (
                <button key={c.id} className="histrow" onClick={() => go(c)}>
                  <b>{c.name}</b>
                  <span>{c.nodes.length} items</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
