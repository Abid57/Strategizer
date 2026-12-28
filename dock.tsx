import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { create } from 'zustand';

export type DockSide = 'left' | 'right' | 'top' | 'bottom';
export type PanelId = 'elements' | 'library' | 'details' | 'schedule';
type PanelState = { dock: DockSide; collapsed: boolean; weight: number };
type Layout = {
  panels: Record<PanelId, PanelState>;
  order: PanelId[];
  sizes: Record<DockSide, number>;
  dragging: PanelId | null;
  setDock: (id: PanelId, d: DockSide) => void;
  toggle: (id: PanelId) => void;
  setSize: (d: DockSide, n: number) => void;
  setWeights: (a: PanelId, b: PanelId, wa: number, wb: number) => void;
  setDragging: (id: PanelId | null) => void;
  reset: () => void;
};

const KEY = 'strategizer.layout.v1';
const phone = typeof window !== 'undefined' && window.innerWidth < 820;
const defaults = () => ({
  panels: {
    elements: { dock: 'left', collapsed: phone, weight: 1 },
    library: { dock: 'right', collapsed: phone, weight: 1 },
    details: { dock: 'right', collapsed: phone, weight: 1.6 },
    schedule: { dock: 'bottom', collapsed: true, weight: 1 },
  } as Record<PanelId, PanelState>,
  order: ['elements', 'library', 'details', 'schedule'] as PanelId[],
  sizes: { left: phone ? 250 : 270, right: phone ? 260 : 320, top: 230, bottom: 290 } as Record<DockSide, number>,
});
const load = () => {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (j?.panels && j?.order && j?.sizes) {
      const d = defaults();
      return {
        panels: { ...d.panels, ...j.panels },
        order: [...j.order, ...d.order.filter((x) => !j.order.includes(x))],
        sizes: { ...d.sizes, ...j.sizes },
      } as ReturnType<typeof defaults>;
    }
  } catch {
    /* ignore */
  }
  return defaults();
};

export const useLayout = create<Layout>((set) => ({
  ...load(),
  dragging: null,
  setDock: (id, dock) =>
    set((s) => ({
      panels: { ...s.panels, [id]: { ...s.panels[id], dock, collapsed: false } },
      order: [...s.order.filter((x) => x !== id), id],
    })),
  toggle: (id) =>
    set((s) => ({ panels: { ...s.panels, [id]: { ...s.panels[id], collapsed: !s.panels[id].collapsed } } })),
  setSize: (d, n) => set((s) => ({ sizes: { ...s.sizes, [d]: n } })),
  setWeights: (a, b, wa, wb) =>
    set((s) => ({ panels: { ...s.panels, [a]: { ...s.panels[a], weight: wa }, [b]: { ...s.panels[b], weight: wb } } })),
  setDragging: (dragging) => set({ dragging }),
  reset: () => set({ ...defaults() }),
}));
useLayout.subscribe((s) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ panels: s.panels, order: s.order, sizes: s.sizes }));
  } catch {
    /* ignore */
  }
});

export const TITLES: Record<PanelId, string> = {
  elements: 'Elements & Strategies',
  library: 'Templates & Platforms',
  details: 'Details',
  schedule: 'Schedule & Timing',
};
const isSide = (d: DockSide) => d === 'left' || d === 'right';

function Resizer({ side }: { side: DockSide }) {
  const onDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const start = isSide(side) ? e.clientX : e.clientY;
    const init = useLayout.getState().sizes[side];
    const move = (ev: PointerEvent) => {
      const d = (isSide(side) ? ev.clientX : ev.clientY) - start;
      const delta = side === 'left' || side === 'top' ? d : -d;
      const [min, max] = isSide(side)
        ? [190, Math.round(window.innerWidth * 0.6)]
        : [110, Math.round(window.innerHeight * 0.6)];
      useLayout.getState().setSize(side, Math.min(max, Math.max(min, init + delta)));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return <div className={`resizer ${side}`} onPointerDown={onDown} title="Drag to resize" />;
}

function Splitter({ a, b, column }: { a: PanelId; b: PanelId; column: boolean }) {
  const onDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const ra = document.querySelector(`[data-panel="${a}"]`)!.getBoundingClientRect();
    const rb = document.querySelector(`[data-panel="${b}"]`)!.getBoundingClientRect();
    const pa = column ? ra.height : ra.width;
    const pb = column ? rb.height : rb.width;
    const start = column ? e.clientY : e.clientX;
    const ps = useLayout.getState().panels;
    const wsum = ps[a].weight + ps[b].weight;
    const move = (ev: PointerEvent) => {
      const d = (column ? ev.clientY : ev.clientX) - start;
      const na = Math.min(pa + pb - 90, Math.max(90, pa + d));
      useLayout.getState().setWeights(a, b, (na / (pa + pb)) * wsum, ((pa + pb - na) / (pa + pb)) * wsum);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return <div className={`split ${column ? 'col' : 'row'}`} onPointerDown={onDown} />;
}

export function Dock({ side, render }: { side: DockSide; render: (id: PanelId) => ReactNode }) {
  const { panels, order, sizes, toggle, setDragging } = useLayout();
  const ids = order.filter((i) => panels[i].dock === side);
  if (!ids.length) return null;
  const column = isSide(side);
  const allCollapsed = ids.every((i) => panels[i].collapsed);
  const thick = allCollapsed ? 34 : sizes[side];
  return (
    <div className={`dock ${side} ${allCollapsed ? 'mini' : ''}`} style={column ? { width: thick } : { height: thick }}>
      {!allCollapsed && <Resizer side={side} />}
      <div className={`dockInner ${column ? 'col' : 'row'}`}>
        {ids.map((id, k) => {
          const p = panels[id];
          const prev = k > 0 ? panels[ids[k - 1]] : null;
          return (
            <Fragment key={id}>
              {prev && !prev.collapsed && !p.collapsed && <Splitter a={ids[k - 1]} b={id} column={column} />}
              <section
                data-panel={id}
                className={`dpanel ${p.collapsed ? 'collapsed' : ''}`}
                style={{ flex: p.collapsed ? '0 0 auto' : `${p.weight} 1 0` }}
              >
                <div
                  className="dhead"
                  draggable
                  title="Drag this bar to the left, right, top or bottom edge to move the panel"
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', id);
                    e.dataTransfer.effectAllowed = 'move';
                    setTimeout(() => setDragging(id), 0);
                  }}
                  onDragEnd={() => setDragging(null)}
                >
                  <b>{TITLES[id]}</b>
                  <button onClick={() => toggle(id)} aria-label={p.collapsed ? 'Expand panel' : 'Collapse panel'}>
                    {p.collapsed ? 'Show' : 'Hide'}
                  </button>
                </div>
                {!p.collapsed && <div className="dbody">{render(id)}</div>}
              </section>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

export function DropZones() {
  const { dragging, setDock, setDragging } = useLayout();
  const [over, setOver] = useState<DockSide | null>(null);
  if (!dragging) return null;
  return (
    <div className="dzs">
      {(['left', 'right', 'top', 'bottom'] as DockSide[]).map((side) => (
        <div
          key={side}
          className={`dz ${side} ${over === side ? 'over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(side);
          }}
          onDragLeave={() => setOver(null)}
          onDrop={(e) => {
            e.preventDefault();
            setDock(dragging, side);
            setDragging(null);
            setOver(null);
          }}
        >
          <span>Dock {side}</span>
        </div>
      ))}
    </div>
  );
}

/** true on phones (and a phone turned sideways): panels become bottom sheets instead of side docks */
export function usePhone(): boolean {
  const q = '(max-width: 820px), (pointer: coarse) and (max-height: 520px)';
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const f = () => setM(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  return m;
}
