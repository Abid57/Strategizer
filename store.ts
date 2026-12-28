import { snap } from './history';
import { socialStart } from './socstart';
import { create } from 'zustand';
import {
  addEdge,
  MarkerType,
  reconnectEdge,
  type Connection,
  type Edge,
  type EdgeChangeset,
  type Node,
  type NodeChangeset,
} from '@xyflow/react';
import { db, uid, type Campaign } from './db';
import { SIZES, BRANCH_COLORS, CREATIVE_IDS, ELEMENT_MAP, TEMPLATES } from './catalog';

export type NodeData = Record<string, any>;
type Snap = { nodes: Node[]; edges: Edge[] };

const LETTERS = 'ABCDE';
export const BRANCH_W = 460,
  BRANCH_H = 200,
  CLOSED_H = 52;

export const edgeDefaults = {
  markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
  style: { strokeWidth: 2.5 },
};

type State = {
  campaign: Campaign | null;
  nodes: Node[];
  edges: Edge[];
  dirty: boolean;
  past: Snap[];
  future: Snap[];
  selectedId: string | null;
  open: (c: Campaign) => void;
  close: () => void;
  save: () => Promise<void>;
  rename: (name: string) => void;
  snapshot: () => void;
  undo: () => void;
  redo: () => void;
  onNodesChange: (c: NodeChangeset) => void;
  onEdgesChange: (c: EdgeChangeset) => void;
  onConnect: (c: Connection) => void;
  onReconnect: (old: Edge, c: Connection) => void;
  select: (id: string | null) => void;
  addElement: (type: string, pos: { x: number; y: number }, parentId?: string) => string;
  addTest: (pos: { x: number; y: number }) => string;
  addTemplate: (tid: string, pos: { x: number; y: number }) => void;
  addPlatformNode: (p: string, pos: { x: number; y: number }) => void;
  addStrategyNode: (sid: string, pos: { x: number; y: number }) => void;
  snapStrategy: (nodeId: string, targetId: string) => void;
  updateData: (id: string, patch: NodeData) => void;
  duplicate: (id: string) => void;
  duplicateSelected: () => void;
  removeEdge: (id: string) => void;
  selectAll: (on: boolean) => void;
  remove: (id: string) => void;
  setBranchCount: (testId: string, n: number) => void;
  setBranchClosed: (branchId: string, closed: boolean) => void;
  deleteBranch: (branchId: string) => void;
  reparent: (id: string, absPos: { x: number; y: number }) => void;
  toggleListItem: (id: string, key: 'strategies' | 'platforms', value: string) => void;
};

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const isMedia = (k: string) => CREATIVE_IDS.has(k) && !['textPost', 'poll'].includes(k);
const migrate = (n: Node): Node => {
  if (n.width || n.type === 'branch' || n.type === 'strategy') return n;
  if (n.type === 'abtest') return { ...n, width: 200 };
  if (n.type === 'campaign') {
    const k = n.data.kind as string;
    if (isMedia(k)) return n;
    return k === 'platform' ? { ...n, width: 170, height: 116 } : { ...n, width: 190 };
  }
  return n;
};
let lastKey = '',
  lastTime = 0;

export const children = (nodes: Node[], parentId: string) => nodes.filter((n) => n.parentId === parentId);
export const branchesOf = (nodes: Node[], testId: string) =>
  nodes
    .filter((n) => n.type === 'branch' && n.data.testId === testId)
    .sort((a, b) => (a.data.index as number) - (b.data.index as number));

// parents must come before children for React Flow
const order = (nodes: Node[]) => [...nodes.filter((n) => !n.parentId), ...nodes.filter((n) => n.parentId)];

export const absPos = (nodes: Node[], n: Node) => {
  if (!n.parentId) return n.position;
  const p = nodes.find((x) => x.id === n.parentId);
  return p ? { x: p.position.x + n.position.x, y: p.position.y + n.position.y } : n.position;
};

export const useStore = create<State>((set, get) => {
  const mut = (fn: (s: Snap) => Snap | void, snap = true) => {
    if (snap) get().snapshot();
    const s = { nodes: get().nodes, edges: get().edges };
    const r = fn(s) || s;
    set({ nodes: order(r.nodes), edges: r.edges, dirty: true });
  };

  const makeBranch = (testId: string, index: number, testPos: { x: number; y: number }, total: number): Node => ({
    id: uid(),
    type: 'branch',
    position: { x: testPos.x + 300, y: testPos.y + (index - (total - 1) / 2) * (BRANCH_H + 40) },
    style: { width: BRANCH_W, height: BRANCH_H },
    data: {
      testId,
      index,
      label: LETTERS[index] ?? `Branch ${index + 1}`,
      color: BRANCH_COLORS[index % BRANCH_COLORS.length],
      closed: false,
      hideEdges: true,
    },
  });

  return {
    campaign: null,
    nodes: [],
    edges: [],
    dirty: false,
    past: [],
    future: [],
    selectedId: null,
    open: (c) => {
      try {
        localStorage.setItem('stz-open', c.id);
        (window as any).__mark?.('open campaign ' + c.nodes.length + ' items');
      } catch {
        /* ignore */
      }
      set({
        campaign: c,
        nodes: order(c.nodes.map((n) => migrate({ ...n, selected: false, dragging: false } as Node))),
        edges: c.edges.map((e) => ({
          ...e,
          selected: false,
          sourceHandle: e.sourceHandle ?? 'r',
          targetHandle: e.targetHandle ?? 'l',
          type: e.type === 'smoothstep' ? undefined : e.type,
        })),
        dirty: false,
        past: [],
        future: [],
        selectedId: null,
      });
    },
    close: () => {
      try {
        localStorage.removeItem('stz-open');
      } catch {
        /* ignore */
      }
      set({ campaign: null, nodes: [], edges: [], selectedId: null });
    },
    save: async () => {
      const { campaign, nodes, edges } = get();
      if (!campaign) return;
      const c = {
        ...campaign,
        nodes: clone(nodes).map((n: Node) => ({ ...n, selected: false, dragging: false })),
        edges: clone(edges).map((e: Edge) => ({ ...e, selected: false })),
        updatedAt: Date.now(),
      };
      await db.campaigns.put(c);
      void snap(c, 'while working', false);
      set({ campaign: c, dirty: false });
    },
    rename: (name) => {
      const c = get().campaign;
      if (c) set({ campaign: { ...c, name }, dirty: true });
    },
    snapshot: () =>
      set((s) => ({ past: [...s.past.slice(-60), { nodes: clone(s.nodes), edges: clone(s.edges) }], future: [] })),
    undo: () => {
      const { past, nodes, edges, future } = get();
      if (!past.length) return;
      const p = past[past.length - 1];
      set({
        nodes: p.nodes,
        edges: p.edges,
        past: past.slice(0, -1),
        future: [...future, { nodes: clone(nodes), edges: clone(edges) }],
        dirty: true,
      });
    },
    redo: () => {
      const { past, nodes, edges, future } = get();
      if (!future.length) return;
      const f = future[future.length - 1];
      set({
        nodes: f.nodes,
        edges: f.edges,
        future: future.slice(0, -1),
        past: [...past, { nodes: clone(nodes), edges: clone(edges) }],
        dirty: true,
      });
    },
    onNodesChange: (changes) => {
      const arr = changes.toArray();
      const meaningful = arr.some((c) => c.type === 'position' || (c.type === 'dimensions' && (c as any).resizing));
      const removing = arr.filter((c) => c.type === 'remove');
      removing.forEach((c) => changes.remove(c));
      removing.forEach((c) => get().remove((c as any).id));
      set((s) => ({ nodes: changes.applyTo(s.nodes), dirty: s.dirty || meaningful }));
    },
    onEdgesChange: (changes) => {
      const rm = changes.toArray().some((c) => c.type === 'remove');
      if (rm) get().snapshot();
      set((s) => ({ edges: changes.applyTo(s.edges), dirty: s.dirty || rm }));
    },
    onConnect: (c) => {
      const ns = get().nodes;
      const a = ns.find((n) => n.id === c.source),
        b = ns.find((n) => n.id === c.target);
      if (a && b && a.type === 'strategy' && b.type === 'campaign') {
        get().snapStrategy(a.id, b.id);
        return;
      }
      if (a && b && b.type === 'strategy' && a.type === 'campaign') {
        get().snapStrategy(b.id, a.id);
        return;
      }
      if ((a && a.type === 'strategy') || (b && b.type === 'strategy')) return;
      mut((s) => ({ ...s, edges: addEdge({ ...c, ...edgeDefaults, id: uid() }, s.edges) }));
      // a branch wired into a Close Branch orb collapses into it
      const br = [a, b].find((n) => n?.type === 'branch'),
        orb = [a, b].find((n) => n?.data?.kind === 'closeBranch');
      if (br && orb && !br.data.closed) get().setBranchClosed(br.id, true);
    },
    onReconnect: (old, c) => mut((s) => ({ ...s, edges: reconnectEdge(old, c, s.edges) })),
    select: (id) => {
      if (get().selectedId !== id) set({ selectedId: id });
    },

    addElement: (type, pos, parentId) => {
      if (type === 'abtest') return get().addTest(pos);
      const def = ELEMENT_MAP[type];
      const id = uid();
      mut((s) => {
        let position = pos;
        if (parentId) {
          const p = s.nodes.find((n) => n.id === parentId)!;
          position = { x: Math.max(10, pos.x - p.position.x), y: Math.max(44, pos.y - p.position.y) };
        }
        const node: Node = {
          id,
          type: 'campaign',
          position,
          ...(type === 'sticky' ? { zIndex: 5000 } : {}),
          ...(isMedia(type) ? {} : SIZES[type] ? { width: SIZES[type][0], height: SIZES[type][1] } : { width: 190 }),
          ...(parentId ? { parentId, extent: 'parent' as const } : {}),
          data: {
            ...(type === 'status' ? { status: 'Pending' } : type === 'budget' ? { cur: 'PKR' } : {}),
            ...(type === 'pending' ? { label: 'Pending task', note: '', done: false } : {}),
            ...(type.startsWith('soc_') ? socialStart(type.slice(4)) : {}),
            kind: type,
            label: def?.label ?? type,
            strategies: [],
            platforms: [],
            notes: '',
            timeZone: 'Asia/Karachi',
            format: ['video', 'videoAd', 'livestream', 'funnel'].includes(type)
              ? '16:9'
              : ['reel', 'story'].includes(type)
                ? '9:16'
                : '1:1',
          },
        };
        return { ...s, nodes: [...s.nodes, node] };
      });
      set({ selectedId: id });
      return id;
    },
    addTest: (pos) => {
      const testId = uid();
      mut((s) => {
        const test: Node = {
          id: testId,
          type: 'abtest',
          width: 200,
          position: pos,
          data: { label: 'A/B test', hypothesis: '', notes: '', metric: '', active: true },
        };
        const bs = [0, 1].map((i) => makeBranch(testId, i, pos, 2));
        const es = bs.map((b) => ({
          id: uid(),
          source: testId,
          sourceHandle: 'r',
          target: b.id,
          targetHandle: 'l',
          ...edgeDefaults,
          style: { strokeWidth: 2, stroke: b.data.color as string },
        }));
        return { nodes: [...s.nodes, test, ...bs], edges: [...s.edges, ...es] };
      });
      set({ selectedId: testId });
      return testId;
    },
    addTemplate: (tid, pos) => {
      const t = TEMPLATES.find((x) => x.id === tid);
      if (!t) return;
      mut((s) => {
        const ns: Node[] = t.steps.map((st, i) => ({
          id: uid(),
          type: 'campaign',
          width: 190,
          position: tid === 'persona-matrix'
            ? { x: pos.x + (i % 3) * 310, y: pos.y + Math.floor(i / 3) * 280 }
            : { x: pos.x + i * 250, y: pos.y },
          data: {
            kind: st.type,
            label: st.label,
            strategies: [],
            platforms: [],
            notes: '',
            timeZone: 'Asia/Karachi',
            format: '9:16',
            template: t.name,
          },
        }));
        const es = tid === 'persona-matrix' ? [] : ns.slice(1).map((n, i) => ({
          id: uid(),
          source: ns[i].id,
          sourceHandle: 'r',
          target: n.id,
          targetHandle: 'l',
          ...edgeDefaults,
        }));
        return { nodes: [...s.nodes, ...ns], edges: [...s.edges, ...es] };
      });
    },
    addPlatformNode: (p, pos) =>
      mut((s) => ({
        ...s,
        nodes: [
          ...s.nodes,
          {
            id: uid(),
            type: 'campaign',
            width: 170,
            height: 116,
            position: pos,
            data: {
              kind: 'platform',
              label: p,
              platform: p,
              strategies: [],
              platforms: [p],
              notes: '',
              timeZone: 'Asia/Karachi',
            },
          },
        ],
      })),
    addStrategyNode: (sid, pos) => {
      const id = uid();
      mut((s) => ({ ...s, nodes: [...s.nodes, { id, type: 'strategy', position: pos, data: { strategyId: sid } }] }));
      set({ selectedId: id });
    },
    snapStrategy: (nodeId, targetId) =>
      mut((s) => {
        const free = s.nodes.find((n) => n.id === nodeId);
        const sid = free?.data.strategyId as string;
        return {
          nodes: s.nodes
            .filter((n) => n.id !== nodeId)
            .map((n) =>
              n.id === targetId
                ? {
                    ...n,
                    data: { ...n.data, strategies: [...new Set([...((n.data.strategies as string[]) ?? []), sid])] },
                  }
                : n,
            ),
          edges: s.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
        };
      }),
    updateData: (id, patch) => {
      const key = id + Object.keys(patch).join();
      const now = Date.now();
      const snap = key !== lastKey || now - lastTime > 1000;
      lastKey = key;
      lastTime = now;
      mut(
        (s) => ({ ...s, nodes: s.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)) }),
        snap,
      );
    },
    removeEdge: (id) => mut((s) => ({ ...s, edges: s.edges.filter((e) => e.id !== id) })),
    selectAll: (on) => set((s) => ({ nodes: s.nodes.map((n) => (n.hidden ? n : { ...n, selected: on })) })),
    duplicateSelected: () => {
      const s0 = get();
      const sel = s0.nodes.filter((n) => n.selected && (n.type === 'campaign' || n.type === 'strategy'));
      if (!sel.length) {
        if (s0.selectedId) get().duplicate(s0.selectedId);
        return;
      }
      const map = new Map(sel.map((n) => [n.id, uid()]));
      mut((s) => {
        const copies = sel.map((n) => ({
          ...clone(n),
          id: map.get(n.id)!,
          selected: true,
          position: { x: n.position.x + 40, y: n.position.y + 40 },
        }));
        const es = s.edges
          .filter((e) => map.has(e.source) && map.has(e.target))
          .map((e) => ({ ...clone(e), id: uid(), source: map.get(e.source)!, target: map.get(e.target)! }));
        return {
          nodes: [...s.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)), ...copies],
          edges: [...s.edges, ...es],
        };
      });
    },
    duplicate: (id) => {
      const n = get().nodes.find((x) => x.id === id);
      if (!n) return;
      if (n.type === 'abtest' || n.type === 'branch') {
        alert('To copy a test, add a new A/B test element. Duplicating single nodes is supported.');
        return;
      }
      mut((s) => ({
        ...s,
        nodes: [
          ...s.nodes,
          { ...clone(n), id: uid(), selected: false, position: { x: n.position.x + 30, y: n.position.y + 30 } },
        ],
      }));
    },
    remove: (id) => {
      const n = get().nodes.find((x) => x.id === id);
      if (!n) return;
      if (n.type === 'branch') return get().deleteBranch(id);
      if (n.type === 'abtest') {
        const bs = branchesOf(get().nodes, id);
        const count = bs.reduce((a, b) => a + children(get().nodes, b.id).length, 0);
        if (count && !confirm(`Delete this A/B test, its ${bs.length} branches and ${count} element(s) inside them?`))
          return;
        const ids = new Set([
          id,
          ...bs.map((b) => b.id),
          ...bs.flatMap((b) => children(get().nodes, b.id).map((c) => c.id)),
        ]);
        mut((s) => ({
          nodes: s.nodes.filter((x) => !ids.has(x.id)),
          edges: s.edges.filter((e) => !ids.has(e.source) && !ids.has(e.target)),
        }));
        set({ selectedId: null });
        return;
      }
      mut((s) => ({
        nodes: s.nodes.filter((x) => x.id !== id),
        edges: s.edges.filter((e) => e.source !== id && e.target !== id),
      }));
      if (get().selectedId === id) set({ selectedId: null });
    },
    setBranchCount: (testId, n) => {
      n = Math.max(2, Math.min(5, n));
      const bs = branchesOf(get().nodes, testId);
      const test = get().nodes.find((x) => x.id === testId)!;
      if (n > bs.length) {
        mut((s) => {
          const add: Node[] = [];
          const es: Edge[] = [];
          for (let i = bs.length; i < n; i++) {
            const last = add[add.length - 1] ?? bs[bs.length - 1];
            const b = makeBranch(testId, i, test.position, n);
            if (last)
              b.position = {
                x: last.position.x,
                y: last.position.y + ((last.style?.height as number) ?? BRANCH_H) + 40,
              };
            add.push(b);
            es.push({
              id: uid(),
              source: testId,
              sourceHandle: 'r',
              target: b.id,
              targetHandle: 'l',
              ...edgeDefaults,
              style: { strokeWidth: 2, stroke: b.data.color as string },
            });
          }
          return { nodes: [...s.nodes, ...add], edges: [...s.edges, ...es] };
        });
      } else if (n < bs.length) {
        const toRemove = bs.slice(n);
        const populated = toRemove.filter((b) => children(get().nodes, b.id).length);
        if (
          populated.length &&
          !confirm(
            `Branch ${populated.map((b) => b.data.label).join(', ')} contains campaign elements. Remove the branch and everything inside it?\n\nTip: use "Close branch" instead to keep its contents.`,
          )
        )
          return;
        const ids = new Set(toRemove.flatMap((b) => [b.id, ...children(get().nodes, b.id).map((c) => c.id)]));
        mut((s) => ({
          nodes: s.nodes.filter((x) => !ids.has(x.id)),
          edges: s.edges.filter((e) => !ids.has(e.source) && !ids.has(e.target)),
        }));
      }
    },
    setBranchClosed: (bid, closed) =>
      mut((s) => ({ ...s, nodes: s.nodes.map((n) => (n.id === bid ? { ...n, data: { ...n.data, closed } } : n)) })),
    deleteBranch: (bid) => {
      const b = get().nodes.find((x) => x.id === bid);
      if (!b) return;
      const kids = children(get().nodes, bid);
      const siblings = branchesOf(get().nodes, b.data.testId as string);
      if (siblings.length <= 2) {
        alert('An A/B test needs at least 2 branches. Close the branch instead, or delete the whole test.');
        return;
      }
      if (
        !confirm(
          kids.length
            ? `DELETE branch "${b.data.label}" and its ${kids.length} element(s)? This is not the same as closing it.`
            : `Delete empty branch "${b.data.label}"?`,
        )
      )
        return;
      const ids = new Set([bid, ...kids.map((k) => k.id)]);
      mut((s) => {
        let idx = 0;
        const nodes = s.nodes
          .filter((x) => !ids.has(x.id))
          .map((n) =>
            n.type === 'branch' && n.data.testId === b.data.testId ? { ...n, data: { ...n.data, index: idx++ } } : n,
          );
        return { nodes, edges: s.edges.filter((e) => !ids.has(e.source) && !ids.has(e.target)) };
      });
      set({ selectedId: null });
    },
    reparent: (id, abs) => {
      const s = get();
      const n = s.nodes.find((x) => x.id === id);
      if (!n || n.type !== 'campaign') return;
      const center = { x: abs.x + (n.measured?.width ?? 180) / 2, y: abs.y + (n.measured?.height ?? 60) / 2 };
      const target = s.nodes.find(
        (b) =>
          b.type === 'branch' &&
          !b.data.closed &&
          center.x > b.position.x &&
          center.x < b.position.x + ((b.style?.width as number) ?? BRANCH_W) &&
          center.y > b.position.y &&
          center.y < b.position.y + ((b.style?.height as number) ?? BRANCH_H),
      );
      const newParent = target?.id;
      if (newParent === n.parentId) return;
      set({
        nodes: order(
          s.nodes.map((x) => {
            if (x.id !== id) return x;
            const { parentId, extent, ...rest } = x;
            void parentId;
            void extent;
            if (!target) return { ...rest, position: abs };
            return {
              ...rest,
              parentId: target.id,
              extent: 'parent' as const,
              position: { x: Math.max(8, abs.x - target.position.x), y: Math.max(44, abs.y - target.position.y) },
            };
          }),
        ),
        dirty: true,
      });
    },
    toggleListItem: (id, key, value) => {
      const n = get().nodes.find((x) => x.id === id);
      if (!n) return;
      const list = (n.data[key] as string[]) ?? [];
      get().updateData(id, { [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] });
    },
  };
});
if (typeof window !== 'undefined') (window as any).__stz = useStore;
