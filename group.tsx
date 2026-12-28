import { ViewportPortal, useReactFlow, useViewport, type Node } from '@xyflow/react';
import { absPos, useStore } from './store';
import { CREATIVE_IDS, VIDEO_IDS } from './catalog';
import { mediaSize } from './nodes';

const isMedia = (n: Node) =>
  n.type === 'campaign' &&
  CREATIVE_IDS.has(n.data.kind as string) &&
  !['textPost', 'poll'].includes(n.data.kind as string);
export const sizeOf = (n: Node) => ({
  w: n.measured?.width ?? (n.width as number) ?? parseFloat(String(n.style?.width ?? 0)) ?? 0,
  h: n.measured?.height ?? (n.height as number) ?? parseFloat(String(n.style?.height ?? 0)) ?? 0,
});

const HANDLES = [
  { k: 'nw', x: 0, y: 0, c: 'nwse-resize' },
  { k: 'n', x: 0.5, y: 0, c: 'ns-resize' },
  { k: 'ne', x: 1, y: 0, c: 'nesw-resize' },
  { k: 'e', x: 1, y: 0.5, c: 'ew-resize' },
  { k: 'se', x: 1, y: 1, c: 'nwse-resize' },
  { k: 's', x: 0.5, y: 1, c: 'ns-resize' },
  { k: 'sw', x: 0, y: 1, c: 'nesw-resize' },
  { k: 'w', x: 0, y: 0.5, c: 'ew-resize' },
];

/** one frame with handles around everything that is selected: dragging it resizes the whole selection together */
export function GroupScale() {
  const nodes = useStore((s) => s.nodes);
  const rf = useReactFlow();
  const { zoom } = useViewport();
  const sel = nodes.filter((n) => n.selected && !n.hidden);
  if (sel.length < 2) return null;
  const boxes = sel.map((n) => {
    const a = absPos(nodes, n);
    const z = sizeOf(n);
    return { x: a.x, y: a.y, w: z.w, h: z.h };
  });
  const x0 = Math.min(...boxes.map((b) => b.x)),
    y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w)),
    y1 = Math.max(...boxes.map((b) => b.y + b.h));
  const W = x1 - x0,
    H = y1 - y0;

  const start = (hx: number, hy: number) => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const st = useStore.getState();
    st.snapshot();
    const orig = st.nodes.map((n) => JSON.parse(JSON.stringify({ ...n, measured: n.measured })) as Node);
    const ids = new Set(orig.filter((n) => n.selected && !n.hidden).map((n) => n.id));
    orig.forEach((n) => {
      if (n.parentId && ids.has(n.parentId)) ids.add(n.id);
    });
    orig.forEach((n) => {
      if (n.type === 'branch' && ids.has(n.id)) orig.filter((c) => c.parentId === n.id).forEach((c) => ids.add(c.id));
    });
    const ax = x0 + (1 - hx) * W,
      ay = y0 + (1 - hy) * H;
    const vx = x0 + hx * W - ax,
      vy = y0 + hy * H - ay,
      vl = vx * vx + vy * vy || 1;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const p = rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY });
      const s = Math.max(0.15, Math.min(6, ((p.x - ax) * vx + (p.y - ay) * vy) / vl));
      const next = orig.map((n) => {
        if (!ids.has(n.id)) return n;
        const inGroup = !!n.parentId && ids.has(n.parentId);
        const a = absPos(orig, n);
        let position = { x: n.position.x * s, y: n.position.y * s };
        if (!inGroup) {
          const nx = ax + (a.x - ax) * s,
            ny = ay + (a.y - ay) * s;
          const par = n.parentId ? orig.find((q) => q.id === n.parentId) : undefined;
          const pa = par ? absPos(orig, par) : { x: 0, y: 0 };
          position = { x: nx - pa.x, y: ny - pa.y };
        }
        const out: Node = { ...n, position };
        const z = sizeOf(n);
        if (n.type === 'strategy') out.data = { ...n.data, scale: Math.max(0.3, ((n.data.scale as number) ?? 1) * s) };
        else if (isMedia(n))
          out.data = {
            ...n.data,
            mw: Math.max(60, Math.round(mediaSize(n.data, VIDEO_IDS.has(n.data.kind as string)).width * s)),
          };
        else if (n.type === 'branch')
          out.style = { ...n.style, width: Math.max(120, z.w * s), height: Math.max(80, z.h * s) };
        else {
          out.width = Math.max(90, Math.round(z.w * s));
          if (n.height) out.height = Math.max(50, Math.round(z.h * s));
        }
        return out;
      });
      useStore.setState({ nodes: next, dirty: true });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <ViewportPortal>
      <div
        className="gscale"
        style={{ transform: `translate(${x0}px,${y0}px)`, width: W, height: H, ['--z' as any]: zoom }}
      >
        <span className="gtag">{sel.length} selected · drag a handle to resize all</span>
        {HANDLES.map((h) => (
          <i
            key={h.k}
            className="ghandle nodrag nopan"
            style={{ left: `${h.x * 100}%`, top: `${h.y * 100}%`, cursor: h.c }}
            onPointerDown={start(h.x, h.y)}
          />
        ))}
      </div>
    </ViewportPortal>
  );
}
