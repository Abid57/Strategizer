import { HistoryButton } from './history';
import { BuildBadge } from './buildcheck';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Background,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  SelectionMode,
  ReactFlowProvider,
  useReactFlow,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { TZDate } from '@date-fns/tz';
import { db, ensureSampleStrategies, legacyExists, recoverLegacy, uid, type Campaign, type Strategy } from './db';
import {
  OWN_UI,
  BRANDS,
  CREATIVE_IDS,
  ELEMENT_MAP,
  ELEMENTS,
  GOAL_IDS,
  PLATFORMS,
  STRATEGY_COLORS,
  TEMPLATES,
  TIMEZONES,
  VIDEO_IDS,
} from './catalog';
import { absPos, branchesOf, children, CLOSED_H, useStore } from './store';
import {
  useFar,
  loadPdf,
  formatPlanned,
  openLink,
  captureScreen,
  saveFunnelShot,
  loadAsset,
  VIDEO_ACCEPT,
  nodeTypes,
  PlatformBadge,
  pickLogo,
  useLogos,
  useMenu,
  usePreview,
  useStrategies,
} from './nodes';
import { Dock, DropZones, TITLES, usePhone, useLayout, type PanelId } from './dock';
import { THEMES, currentTheme, useTheme } from './theme';
import { GroupScale } from './group';
import { AlignBar, ColorBar } from './align';
import { isVideoFile, isPdfFile, useAsset } from './assets';
import './App.css';
import './apple.css';

const DND = 'application/strategizer';
const loadStrategies = async () => useStrategies.getState().set(await db.strategies.toArray());
const download = (name: string, text: string, type = 'application/json') => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
};

/* home: campaign list */
import { DriveButton, useAutoSync } from './DrivePanel';
import { markCampaignDeleted, signIn } from './drive';
import { SyncBanner, useLiveSync, ReloadButton, liveSync } from './livesync';
import { IBack, IUndo, IShare, IDots, IStack, ITempl, ICal, IClip, ICompose, IDup, ITrash, IPen } from './phoneicons';
import { backupAll, isBackup, restoreAll } from './backup';
function Home() {
  const [list, setList] = useState<Campaign[]>([]);
  const refresh = () => db.campaigns.orderBy('updatedAt').reverse().toArray().then(setList);
  const [legacy, setLegacy] = useState(false);
  useAutoSync(() => refresh());
  useEffect(() => {
    refresh();
    legacyExists()
      .then(setLegacy)
      .catch(() => {});
  }, []);
  const create = async () => {
    const name = prompt('Campaign name', 'New campaign');
    if (!name) return;
    const c: Campaign = { id: uid(), name, nodes: [], edges: [], createdAt: Date.now(), updatedAt: Date.now() };
    await db.campaigns.put(c);
    useStore.getState().open(c);
  };
  const openSample = async () => {
    const c: Campaign = {
      id: uid(),
      name: 'Sample campaign',
      nodes: [],
      edges: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await db.campaigns.put(c);
    const st = useStore.getState();
    st.open(c);
    st.addTemplate('t2', { x: 0, y: 0 });
    st.addTest({ x: 0, y: 420 });
    st.selectAll(false);
    await st.save();
  };
  const importJson = async (f: File) => {
    if (await isBackup(f)) {
      try {
        const r = await restoreAll(f);
        alert('Restored ' + r.campaigns + ' campaign(s) and ' + r.assets + ' file(s).');
        refresh();
      } catch (e) {
        alert('Could not restore: ' + e);
      }
      return;
    }
    return f.text().then(async (t) => {
      try {
        const j = JSON.parse(t);
        if (!Array.isArray(j.nodes) || !Array.isArray(j.edges)) throw new Error('not a campaign');
        const c: Campaign = {
          id: uid(),
          name: (j.name || 'Imported') + '',
          nodes: j.nodes,
          edges: j.edges,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        await db.campaigns.put(c);
        refresh();
      } catch {
        alert('That file is not a Strategizer export.');
      }
    });
  };
  return (
    <div className="home">
      <header>
        <h1>Strategizer</h1>
        <p>Turn scattered campaign ideas into an organized visual plan.</p>
      </header>
      <div className="homeActions">
        <button className="primary" onClick={create}>
          New campaign
        </button>
        {legacy && (
          <button
            className="btn"
            onClick={async () => {
              try {
                const n = await recoverLegacy();
                alert(n + ' campaign(s) recovered.');
                refresh();
              } catch (e) {
                alert('Could not recover: ' + e);
              }
            }}
          >
            Recover old campaigns
          </button>
        )}
        <DriveButton onChange={refresh} />
        <ReloadButton />
        <HistoryButton onChange={refresh} />
        <BuildBadge />
        <button
          className="btn"
          title="Save everything (campaigns + pictures, PDFs, videos) into one file"
          onClick={async () => {
            try {
              const r = await backupAll();
              alert(
                'Backup saved to Downloads: ' +
                  r.campaigns +
                  ' campaign(s), ' +
                  r.assets +
                  ' file(s), ' +
                  Math.round(r.bytes / 1048576) +
                  ' MB.',
              );
            } catch (e) {
              alert('Backup failed: ' + e);
            }
          }}
        >
          Backup
        </button>
        <label className="btn">
          Import
          <input
            type="file"
            accept=".json,.strategizer-backup"
            hidden
            onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])}
          />
        </label>
      </div>
      {list.length === 0 ? (
        <div className="empty">
          <div className="emptyArt" aria-hidden />
          <h2>No campaigns yet</h2>
          <p>Start with an empty canvas, or open a ready-made sample to see how it works. No account is needed.</p>
          <div className="emptyActions">
            <button className="primary" onClick={create}>
              New campaign
            </button>
            <button className="btn" onClick={openSample}>
              Open a sample
            </button>
          </div>
          <button
            className="link"
            onClick={async () => {
              try {
                await signIn(true);
                await liveSync();
                await liveSync();
                refresh();
              } catch (e) {
                alert('Could not connect to Google Drive: ' + e);
              }
            }}
          >
            Already use Google Drive sync? Load my campaigns
          </button>
        </div>
      ) : (
        <div className="grid">
          {list.map((c) => (
            <div key={c.id} className="card">
              <button className="cardMain" onClick={() => useStore.getState().open(c)}>
                <b>{c.name}</b>
                <span>
                  {c.nodes.filter((n) => n.type === 'campaign').length} elements ·{' '}
                  {c.nodes.filter((n) => n.type === 'abtest').length} tests
                </span>
                <span>Updated {format(c.updatedAt, 'd MMM yyyy, HH:mm')}</span>
              </button>
              <div className="cardActions">
                <button
                  onClick={async () => {
                    const n = prompt('Rename campaign', c.name);
                    if (n) {
                      await db.campaigns.update(c.id, { name: n, updatedAt: Date.now() });
                      refresh();
                    }
                  }}
                >
                  Rename
                </button>
                <button
                  onClick={async () => {
                    await db.campaigns.put({
                      ...structuredClone(c),
                      id: uid(),
                      name: c.name + ' (copy)',
                      updatedAt: Date.now(),
                    });
                    refresh();
                  }}
                >
                  Duplicate
                </button>
                <button
                  className="danger"
                  onClick={async () => {
                    if (confirm(`Delete campaign "${c.name}"? This cannot be undone.`)) {
                      await db.campaigns.delete(c.id);
                      markCampaignDeleted(c.id);
                      refresh();
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* side panels */
function DraggableItem({
  payload,
  label,
  desc,
  onAdd,
  color,
  badge,
}: {
  payload: object;
  icon?: string;
  label: string;
  desc?: string;
  onAdd: () => void;
  color?: string;
  badge?: ReactNode;
}) {
  const phone = usePhone();
  return (
    <div
      className="item"
      tabIndex={0}
      draggable={!phone}
      onClick={phone ? onAdd : undefined}
      title={desc ? `${desc}\nDrag onto the canvas or double-click to add.` : 'Drag or double-click to add'}
      onDragStart={(e) => {
        e.dataTransfer.setData(DND, JSON.stringify(payload));
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onDoubleClick={onAdd}
      onKeyDown={(e) => e.key === 'Enter' && onAdd()}
    >
      {badge ?? (color ? <span className="swatch" style={{ background: color }} /> : null)}
      <span className="itext">
        <b>{label}</b>
        {desc && <small>{desc}</small>}
      </span>
    </div>
  );
}

function LeftPanel({ addAtCenter }: { addAtCenter: (p: any) => void }) {
  const [tab, setTab] = useState<'el' | 'st'>('el');
  const [q, setQ] = useState('');
  const strategies = useStrategies((s) => s.list);
  const cats = [...new Set(ELEMENTS.map((e) => e.category))];
  const ql = q.toLowerCase();
  const addStrategy = async () => {
    const name = prompt('Strategy name');
    if (!name) return;
    const description = prompt('Short description (optional)') || '';
    await db.strategies.put({
      id: uid(),
      name,
      description,
      color: STRATEGY_COLORS[strategies.length % STRATEGY_COLORS.length],
    });
    loadStrategies();
  };
  const editStrategy = async (s: Strategy) => {
    const name = prompt('Strategy name', s.name);
    if (name === null) return;
    if (!name) {
      if (confirm(`Delete strategy "${s.name}"?`)) {
        await db.strategies.delete(s.id);
        loadStrategies();
      }
      return;
    }
    const description = prompt('Description', s.description) ?? s.description;
    await db.strategies.put({ ...s, name, description, sample: false });
    loadStrategies();
  };
  return (
    <div className="pcontent">
      <div className="tabs" role="tablist">
        <button className={tab === 'el' ? 'on' : ''} onClick={() => setTab('el')}>
          Campaign Elements
        </button>
        <button className={tab === 'st' ? 'on' : ''} onClick={() => setTab('st')}>
          Strategies
        </button>
      </div>
      <input className="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="plist">
        {tab === 'el' ? (
          cats.map((c) => {
            const items = ELEMENTS.filter(
              (e) =>
                e.category === c &&
                (e.label.toLowerCase().includes(ql) ||
                  e.desc.toLowerCase().includes(ql) ||
                  c.toLowerCase().includes(ql)),
            );
            if (!items.length) return null;
            return (
              <details
                key={c}
                open={!items[0].brand || !!ql}
                className={items[0].brand ? 'brandcat' : ''}
                style={items[0].brand ? ({ ['--b1' as any]: BRANDS[items[0].brand].c1 } as any) : undefined}
              >
                <summary>
                  {items[0].brand && <PlatformBadge p={BRANDS[items[0].brand].logo} size={18} />}
                  {c}
                </summary>
                {items.map((e) => (
                  <DraggableItem
                    key={e.id}
                    payload={{ kind: 'element', id: e.id }}
                    icon={e.icon}
                    badge={
                      e.logo ? (
                        <PlatformBadge p={e.logo} size={26} />
                      ) : e.brand ? (
                        <span className="ibadge" style={{ ['--b1' as any]: BRANDS[e.brand].c1 }}>
                          {e.icon}
                        </span>
                      ) : undefined
                    }
                    label={e.label}
                    desc={e.desc}
                    onAdd={() => addAtCenter({ kind: 'element', id: e.id })}
                  />
                ))}
              </details>
            );
          })
        ) : (
          <>
            <p className="hint">
              Drag a strategy onto a node to tag it, or select a node and tick strategies in the Details panel.
              Double-click to edit.
            </p>
            {strategies
              .filter((s) => s.name.toLowerCase().includes(ql))
              .map((s) => (
                <DraggableItem
                  key={s.id}
                  payload={{ kind: 'strategy', id: s.id }}
                  color={s.color}
                  label={s.name}
                  desc={s.description}
                  onAdd={() => editStrategy(s)}
                />
              ))}
            <button className="btn full" onClick={addStrategy}>
              ＋ Add strategy
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function RightPanel({ addAtCenter }: { addAtCenter: (p: any) => void }) {
  const [tab, setTab] = useState<'tp' | 'pl'>('tp');
  return (
    <div className="pcontent">
      <div className="tabs">
        <button className={tab === 'tp' ? 'on' : ''} onClick={() => setTab('tp')}>
          Templates
        </button>
        <button className={tab === 'pl' ? 'on' : ''} onClick={() => setTab('pl')}>
          Platforms
        </button>
      </div>
      <div className="plist">
        {tab === 'tp' ? (
          TEMPLATES.map((t) => (
            <DraggableItem
              key={t.id}
              payload={{ kind: 'template', id: t.id }}
              label={t.name}
              desc={t.steps.map((s) => s.label).join(' → ')}
              onAdd={() => addAtCenter({ kind: 'template', id: t.id })}
            />
          ))
        ) : (
          <>
            <p className="hint">
              Drop a platform on a node to label it, or on empty canvas to place it. Planning only — nothing is
              published.
            </p>
            {PLATFORMS.map((p) => (
              <DraggableItem
                key={p.id}
                payload={{ kind: 'platform', id: p.id }}
                badge={<PlatformBadge p={p.id} size={26} />}
                label={p.id}
                desc="Drop on canvas or on an element"
                onAdd={() => addAtCenter({ kind: 'platform', id: p.id })}
              />
            ))}
            <p className="hint">
              Own logo? Right-click a platform card on the canvas, or open it (double-click) and press "Add logo".
            </p>
          </>
        )}
      </div>
    </div>
  );
}

/* details panel */
function Details() {
  const { selectedId, nodes, updateData, setBranchCount, setBranchClosed, deleteBranch, toggleListItem, remove } =
    useStore();
  const strategies = useStrategies((s) => s.list);
  const n = nodes.find((x) => x.id === selectedId);
  if (!n) return <div className="details muted">Select an item on the canvas to see its settings.</div>;
  const d = n.data as any;
  if (n.type === 'strategy') {
    const st = strategies.find((x) => x.id === d.strategyId);
    return (
      <div className="details">
        <h3>
          <span className="swatch" style={{ background: st?.color }} /> {st?.name ?? 'Strategy'}
        </h3>
        <p className="muted">{st?.description || 'No description yet.'}</p>
        <p className="muted">Drag it onto any element to snap it on, or press Ctrl+D to duplicate it.</p>
        <button className="danger full" onClick={() => remove(n.id)}>
          Delete
        </button>
      </div>
    );
  }
  const field = (label: string, key: string, type = 'text') => (
    <label className="f">
      {label}
      <input type={type} value={d[key] ?? ''} onChange={(e) => updateData(n.id, { [key]: e.target.value })} />
    </label>
  );
  if (n.type === 'abtest') {
    const bs = branchesOf(nodes, n.id);
    return (
      <div className="details">
        <h3>A/B test</h3>
        {field('Test name', 'label')}
        <label className="f">
          Test variable or hypothesis
          <textarea value={d.hypothesis ?? ''} onChange={(e) => updateData(n.id, { hypothesis: e.target.value })} />
        </label>
        <label className="f">
          Number of branches
          <div className="stepper">
            <button onClick={() => setBranchCount(n.id, bs.length - 1)} disabled={bs.length <= 2}>
              −
            </button>
            <b>{bs.length}</b>
            <button onClick={() => setBranchCount(n.id, bs.length + 1)} disabled={bs.length >= 5}>
              ＋
            </button>
          </div>
        </label>
        <div className="f">
          Branch labels
          {bs.map((b) => (
            <div key={b.id} className="brow">
              <span className="swatch" style={{ background: b.data.color as string }} />
              <input value={b.data.label as string} onChange={(e) => updateData(b.id, { label: e.target.value })} />
              <button onClick={() => setBranchClosed(b.id, !b.data.closed)}>
                {b.data.closed ? '↺ Reopen' : 'Close'}
              </button>
            </div>
          ))}
        </div>
        {field('Success metric (optional)', 'metric')}
        <label className="f check">
          <input
            type="checkbox"
            checked={!!d.active}
            onChange={(e) => updateData(n.id, { active: e.target.checked })}
          />{' '}
          Test is active
        </label>
        <label className="f">
          Notes
          <textarea value={d.notes ?? ''} onChange={(e) => updateData(n.id, { notes: e.target.value })} />
        </label>
        <button className="danger full" onClick={() => remove(n.id)}>
          Delete test
        </button>
      </div>
    );
  }
  if (n.type === 'branch') {
    const kids = children(nodes, n.id);
    return (
      <div className="details">
        <h3>
          <span className="swatch" style={{ background: d.color }} /> Branch {d.label}
        </h3>
        {field('Branch label', 'label')}
        <p className="muted">{kids.length} element(s) inside.</p>
        <div className="closeBox">
          <b>Close (keeps everything)</b>
          <p>Closing mutes and collapses the branch. All nodes, assets, tags and connections are kept.</p>
          <button className="btn full" onClick={() => setBranchClosed(n.id, !d.closed)}>
            {d.closed ? '↺ Reopen branch' : 'Close branch'}
          </button>
          <label className="f check">
            <input
              type="checkbox"
              checked={!d.hideEdges}
              onChange={(e) => updateData(n.id, { hideEdges: !e.target.checked })}
            />{' '}
            Keep connections visible while closed
          </label>
        </div>
        <div className="deleteBox">
          <b>Delete (removes everything)</b>
          <p>Permanently removes the branch and its elements.</p>
          <button className="danger full" onClick={() => deleteBranch(n.id)}>
            Delete branch
          </button>
        </div>
      </div>
    );
  }
  const isFunnel = d.kind === 'funnel';
  const isCreative = CREATIVE_IDS.has(d.kind) && !isFunnel;
  const isVideo = VIDEO_IDS.has(d.kind);
  const onFile = (f: File) => {
    loadAsset(n.id, f);
  };
  return (
    <div className="details">
      <h3>{ELEMENT_MAP[d.kind]?.label ?? 'Platform'}</h3>
      {d.kind === 'closeBranch' && (
        <p className="muted">
          A glowing end point with no name. Drag lines into it from any side, from branches or from any element. A
          branch you connect to it collapses into it (reopen it from its menu).
        </p>
      )}
      {d.social && (
        <p className="muted">
          Demo profile for {d.platform}. Edit the name, bio, picture and numbers right on the card. Click a box to
          choose an image or video, drop files on it, or press Upload several. Scroll inside the card for more posts.
        </p>
      )}
      {d.kind !== 'closeBranch' && field('Label', 'label')}
      {n.type === 'campaign' && d.kind !== 'closeBranch' && (
        <div className="f">
          <span>Tag</span>
          <div className="seg tagseg">
            {(
              [
                ['', 'Normal'],
                ['selected', '● Selected'],
                ['maybe', '● Maybe'],
              ] as const
            ).map(([v, t]) => (
              <button
                key={v || 'n'}
                className={`${(d.tag ?? '') === v ? 'on' : ''} ${v}`}
                onClick={() => updateData(n.id, { tag: v })}
              >
                {t}
              </button>
            ))}
          </div>
          {(d.tag === 'selected' || d.tag === 'maybe') && (
            <label className="f">
              Glow size · {d.tagGlow ?? 40}%
              <input
                type="range"
                min={0}
                max={100}
                value={d.tagGlow ?? 40}
                onChange={(e) => updateData(n.id, { tagGlow: Number(e.target.value) })}
              />
            </label>
          )}
        </div>
      )}
      {n.type === 'campaign' && !OWN_UI.has(d.kind) && !d.social && field('Subtext', 'sub')}
      {n.type === 'campaign' && !OWN_UI.has(d.kind) && !d.social && (
        <fieldset>
          <legend>Text</legend>
          <label className="f">
            Font size {d.fs ? `· ${d.fs}px` : '· Auto (follows the box size)'}
            <input
              type="range"
              min={9}
              max={120}
              value={d.fs ?? 14}
              onChange={(e) => updateData(n.id, { fs: Number(e.target.value) })}
            />
          </label>
          <div className="seg">
            {(['left', 'center', 'right'] as const).map((a) => (
              <button
                key={a}
                className={(d.align ?? (CREATIVE_IDS.has(d.kind) ? 'center' : 'left')) === a ? 'on' : ''}
                onClick={() => updateData(n.id, { align: a })}
              >
                {a[0].toUpperCase() + a.slice(1)}
              </button>
            ))}
          </div>
          {!CREATIVE_IDS.has(d.kind) && (
            <div className="seg" aria-label="Vertical position">
              {(
                [
                  ['top', 'Top'],
                  ['mid', 'Middle'],
                  ['bottom', 'Bottom'],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={v}
                  className={(d.valign ?? 'top') === v ? 'on' : ''}
                  onClick={() => updateData(n.id, { valign: v })}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          {d.fs && (
            <button className="link" onClick={() => updateData(n.id, { fs: undefined })}>
              Back to Auto size
            </button>
          )}
        </fieldset>
      )}
      {isFunnel && (
        <fieldset>
          <legend>Funnel</legend>
          <label className="f">
            Funnel link
            <input
              value={d.url ?? ''}
              placeholder="https://my-funnel.com/page"
              onChange={(e) => updateData(n.id, { url: e.target.value })}
            />
          </label>
          {d.url && (
            <button className="primary full" onClick={() => openLink(d.url)}>
              Open funnel
            </button>
          )}
          <div className="shotrow">
            <button
              className="btn"
              onClick={async () => {
                if (d.url) openLink(d.url);
                const f = await captureScreen();
                if (f) saveFunnelShot(n.id, f);
              }}
              title="Opens your funnel, then lets you pick that window or tab to photograph"
            >
              Take screenshot
            </button>
            <label className="btn">
              Upload screenshot
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => e.target.files?.[0] && saveFunnelShot(n.id, e.target.files[0])}
              />
            </label>
          </div>
          <p className="muted">
            Take screenshot: your funnel opens, then choose its window or tab (a Chrome Tab gives the cleanest picture)
            and press Share.
          </p>
          {d.shotId && (
            <button className="link" onClick={() => updateData(n.id, { shotId: '' })}>
              Remove screenshot (use live preview)
            </button>
          )}
          <label className="f check">
            <input
              type="checkbox"
              checked={!d.noPreview}
              onChange={(e) => updateData(n.id, { noPreview: !e.target.checked })}
            />{' '}
            Show live preview on the canvas
          </label>
          <p className="muted">
            If the preview stays blank, your funnel blocks embedding. The link still opens normally.
          </p>
          <label className="f">
            Shape
            <select value={d.format ?? '16:9'} onChange={(e) => updateData(n.id, { format: e.target.value })}>
              <option value="16:9">Desktop 16:9</option>
              <option value="9:16">Mobile 9:16</option>
              <option value="1:1">Square 1:1</option>
            </select>
          </label>
        </fieldset>
      )}
      {isCreative && (
        <fieldset>
          <legend>Creative</legend>
          <label className="f">
            Upload {isVideo ? 'video' : 'image'} (stays on this computer)
            <input
              type="file"
              accept={isVideo ? VIDEO_ACCEPT : 'image/*'}
              onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
            />
          </label>
          <label className="f">
            …or asset URL
            <input
              value={d.asset ?? ''}
              placeholder={d.assetName ? `Uploaded: ${d.assetName}` : 'https://…'}
              onChange={(e) =>
                updateData(n.id, {
                  asset: e.target.value,
                  assetId: '',
                  assetType: isVideo ? 'video' : 'image',
                  assetName: '',
                })
              }
            />
          </label>
          {(d.asset || d.assetId) && (
            <button className="btn full" onClick={() => usePreview.getState().show(n.id)}>
              Open large preview
            </button>
          )}
          <div className="f">
            <span>Round the corners</span>
            <div className="seg">
              {['Sharp', 'Soft', 'Round', 'Extra'].map((t, i) => (
                <button
                  key={t}
                  className={(d.round ?? 1) === i ? 'on' : ''}
                  onClick={() => updateData(n.id, { round: i })}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <label className="f">
            Tag on top (how many)
            <div className="cntrow">
              <input
                type="number"
                min={0}
                value={d.count ?? ''}
                placeholder="30"
                onChange={(e) => updateData(n.id, { count: e.target.value })}
              />
              <select value={d.countUnit ?? 'videos'} onChange={(e) => updateData(n.id, { countUnit: e.target.value })}>
                {['videos', 'images', 'reels', 'posts', 'ideas', 'ads'].map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </div>
          </label>
          {field('Destination link', 'link', 'url')}
          <label className="f">
            Format
            <select
              value={d.format ?? (isVideo ? '16:9' : '1:1')}
              onChange={(e) => updateData(n.id, { format: e.target.value })}
            >
              <option value="orig">Original (same as the picture)</option>
              <option value="9:16">Vertical 9:16</option>
              <option value="1:1">Square 1:1</option>
              <option value="16:9">Landscape 16:9</option>
              <option value="custom">Custom dimensions</option>
            </select>
          </label>
          {d.format === 'custom' && (
            <div className="row2">
              {field('Width px', 'customW', 'number')}
              {field('Height px', 'customH', 'number')}
            </div>
          )}
        </fieldset>
      )}
      <fieldset>
        <legend>Planned time</legend>
        <label className="f">
          Date and time
          <input
            type="datetime-local"
            value={d.plannedAt ?? ''}
            onChange={(e) => updateData(n.id, { plannedAt: e.target.value })}
          />
        </label>
        <label className="f">
          Time zone
          <select value={d.timeZone ?? 'Asia/Karachi'} onChange={(e) => updateData(n.id, { timeZone: e.target.value })}>
            {TIMEZONES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        {d.plannedAt && (
          <button className="link" onClick={() => updateData(n.id, { plannedAt: '' })}>
            Clear time
          </button>
        )}
      </fieldset>
      <fieldset>
        <legend>Strategy tags</legend>
        {strategies.length === 0 && <p className="muted">Add strategies in the Strategies tab.</p>}
        <div className="chips">
          {strategies.map((s) => (
            <button
              key={s.id}
              className={`chip ${d.strategies?.includes(s.id) ? 'on' : ''}`}
              style={{ '--c': s.color } as any}
              title={s.description}
              onClick={() => toggleListItem(n.id, 'strategies', s.id)}
            >
              {s.name}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Platforms</legend>
        <div className="chips">
          {PLATFORMS.map((p) => (
            <button
              key={p.id}
              className={`chip ${d.platforms?.includes(p.id) ? 'on' : ''}`}
              style={{ '--c': p.color } as any}
              onClick={() => toggleListItem(n.id, 'platforms', p.id)}
            >
              {p.id}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Planning</legend>
        <div className="row2">
          {field('Budget', 'budget')}
          {field('Owner', 'owner')}
        </div>
        <label className="f">
          Status
          <select value={d.status ?? ''} onChange={(e) => updateData(n.id, { status: e.target.value })}>
            <option value="">—</option>
            <option>Idea</option>
            <option>Planned</option>
            <option>In progress</option>
            <option>Ready</option>
            <option>Done</option>
          </select>
        </label>
        <label className="f">
          Notes
          <textarea value={d.notes ?? ''} onChange={(e) => updateData(n.id, { notes: e.target.value })} />
        </label>
      </fieldset>
      <button className="danger full" onClick={() => remove(n.id)}>
        Delete element
      </button>
    </div>
  );
}

/* validation */
function useWarnings() {
  const { nodes, edges } = useStore();
  return useMemo(() => {
    const out: { id: string; text: string }[] = [];
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const reachesGoal = (start: string[]) => {
      const seen = new Set<string>();
      const q = [...start];
      while (q.length) {
        const id = q.shift()!;
        if (seen.has(id)) continue;
        seen.add(id);
        const n = byId.get(id);
        if (n && GOAL_IDS.has(n.data.kind as string)) return true;
        edges.filter((e) => e.source === id).forEach((e) => q.push(e.target));
      }
      return false;
    };
    nodes
      .filter((n) => n.type === 'abtest')
      .forEach((t) => {
        const bs = branchesOf(nodes, t.id);
        const labels = bs.map((b) => String(b.data.label).trim().toLowerCase());
        if (new Set(labels).size !== labels.length)
          out.push({ id: t.id, text: `"${t.data.label}": branch labels are duplicated.` });
        bs.forEach((b) => {
          const name = `"${t.data.label}" › Branch ${b.data.label}`;
          if (b.data.closed && t.data.active)
            out.push({ id: b.id, text: `${name} is closed while the test is still marked active.` });
          if (b.data.closed) return;
          const kids = children(nodes, b.id).map((k) => k.id);
          if (!kids.length) {
            out.push({ id: b.id, text: `${name} is empty.` });
            return;
          }
          const kidSet = new Set(kids);
          const exits = edges.some((e) => (kidSet.has(e.source) && !kidSet.has(e.target)) || e.source === b.id);
          if (!exits) out.push({ id: b.id, text: `${name} has no clear next step after it.` });
          if (!reachesGoal([...kids, ...edges.filter((e) => e.source === b.id).map((e) => e.target)]))
            out.push({ id: b.id, text: `${name} doesn't reach a shared goal or conversion point.` });
        });
      });
    return out;
  }, [nodes, edges]);
}

/* calendar */
const CAT_COLORS: Record<string, string> = {
  Creative: '#0a84ff',
  Message: '#f59e0b',
  Journey: '#10b981',
  'Audience & measurement': '#ec4899',
  Planning: '#64748b',
  Platform: '#0ea5e9',
};
const catColor = (d: any) =>
  d.kind === 'platform' ? CAT_COLORS.Platform : (CAT_COLORS[ELEMENT_MAP[d.kind]?.category] ?? '#64748b');
const durText = (m: number) =>
  !m ? '' : m >= 1440 ? ` · ${m / 1440} day` : m >= 60 ? ` · ${m / 60} h` : ` · ${m} min`;

function SchedulePanel() {
  const rf = useReactFlow();
  const { nodes, selectedId, updateData, select } = useStore();
  const [tab, setTab] = useState<'line' | 'month'>('line');
  const sel = nodes.find((n) => n.id === selectedId && n.type === 'campaign');
  const d: any = sel?.data ?? {};
  const tz = d.timeZone || 'Asia/Karachi';
  const planned = nodes
    .filter((n) => n.type === 'campaign' && n.data.plannedAt)
    .sort((a, b) => String(a.data.plannedAt).localeCompare(String(b.data.plannedAt)));
  const days = [...new Set(planned.map((n) => String(n.data.plannedAt).slice(0, 10)))];
  const quick = (add: number) => {
    const t = new TZDate(Date.now(), tz);
    t.setDate(t.getDate() + add);
    t.setHours(10, 0, 0, 0);
    updateData(sel!.id, { plannedAt: format(t, "yyyy-MM-dd'T'HH:mm") });
  };
  return (
    <div className="pcontent">
      <div className="tabs">
        <button className={tab === 'line' ? 'on' : ''} onClick={() => setTab('line')}>
          Timeline
        </button>
        <button className={tab === 'month' ? 'on' : ''} onClick={() => setTab('month')}>
          Month
        </button>
      </div>
      {tab === 'month' ? (
        <CalendarView />
      ) : (
        <div className="sched">
          <div className="tedit">
            {sel ? (
              <>
                <div className="tsel">
                  <i style={{ background: catColor(d) }} />
                  <b>{d.label}</b>
                </div>
                <label>
                  Date and time
                  <input
                    type="datetime-local"
                    value={d.plannedAt ?? ''}
                    onChange={(e) => updateData(sel.id, { plannedAt: e.target.value })}
                  />
                </label>
                <label>
                  Time zone
                  <select value={tz} onChange={(e) => updateData(sel.id, { timeZone: e.target.value })}>
                    {TIMEZONES.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Duration
                  <select
                    value={d.durationMin ?? 0}
                    onChange={(e) => updateData(sel.id, { durationMin: Number(e.target.value) })}
                  >
                    <option value={0}>Just a moment</option>
                    <option value={15}>15 min</option>
                    <option value={30}>30 min</option>
                    <option value={60}>1 hour</option>
                    <option value={120}>2 hours</option>
                    <option value={1440}>1 day</option>
                    <option value={10080}>1 week</option>
                  </select>
                </label>
                <div className="quick">
                  <button onClick={() => quick(0)}>Today 10:00</button>
                  <button onClick={() => quick(1)}>Tomorrow</button>
                  <button onClick={() => quick(7)}>Next week</button>
                  <button onClick={() => updateData(sel.id, { plannedAt: '' })}>Clear</button>
                </div>
                <small className="muted">
                  Now in {tz}: {format(new TZDate(Date.now(), tz), 'EEE d MMM, HH:mm')}
                </small>
              </>
            ) : (
              <p className="muted">
                Select an element on the canvas to choose its date, time and time zone. Planning only; nothing is
                published.
              </p>
            )}
          </div>
          <div className="tline">
            {days.length === 0 && (
              <div className="tempty">
                Nothing planned yet.
                <br />
                Pick an element, then set a time. It will appear here.
              </div>
            )}
            {days.map((day) => {
              const dt = new Date(day + 'T00:00');
              return (
                <div key={day} className="tday">
                  <div className="tdh">
                    <b>{format(dt, 'EEE')}</b>
                    <span>{format(dt, 'd MMM')}</span>
                  </div>
                  {planned
                    .filter((n) => String(n.data.plannedAt).startsWith(day))
                    .map((n) => (
                      <button
                        key={n.id}
                        className={`tcard ${n.id === selectedId ? 'on' : ''}`}
                        style={{ '--c': catColor(n.data) } as any}
                        onClick={() => {
                          select(n.id);
                          const a = absPos(nodes, n);
                          rf.setCenter(a.x + 100, a.y + 40, { zoom: 1, duration: 300 });
                        }}
                      >
                        <span className="tt">{String(n.data.plannedAt).slice(11, 16)}</span>
                        <span className="tl">{n.data.label as string}</span>
                        <small>
                          {(n.data.timeZone as string) || 'Asia/Karachi'}
                          {durText(Number(n.data.durationMin) || 0)}
                        </small>
                      </button>
                    ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function CalendarView() {
  const nodes = useStore((s) => s.nodes);
  const [month, setMonth] = useState(() => startOfMonth(new TZDate(Date.now(), 'Asia/Karachi')));
  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(month)), end: endOfWeek(endOfMonth(month)) });
  const planned = nodes.filter((n) => n.data.plannedAt);
  return (
    <div className="calendar">
      <div className="calHead">
        <button className="btn" onClick={() => setMonth(addMonths(month, -1))}>
          ‹ Prev
        </button>
        <h2>{format(month, 'MMMM yyyy')}</h2>
        <button className="btn" onClick={() => setMonth(addMonths(month, 1))}>
          Next ›
        </button>
        <span className="muted">
          Times are shown in each element's own time zone. Planning only — nothing is scheduled or published.
        </span>
      </div>
      <div className="calGrid">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d} className="dow">
            {d}
          </div>
        ))}
        {days.map((day) => {
          const key = format(day, 'yyyy-MM-dd');
          const items = planned
            .filter((n) => String(n.data.plannedAt).startsWith(key))
            .sort((a, b) => String(a.data.plannedAt).localeCompare(String(b.data.plannedAt)));
          return (
            <div key={key} className={`day ${isSameMonth(day, month) ? '' : 'out'}`}>
              <span className="dnum">{format(day, 'd')}</span>
              {items.map((n) => (
                <button
                  key={n.id}
                  className="calItem"
                  onClick={() => useStore.getState().select(n.id)}
                  title={formatPlanned(n.data)}
                >
                  {String(n.data.plannedAt).slice(11)} {n.data.label as string}
                  <small>{n.data.timeZone as string}</small>
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* plan export */
function printPlan() {
  const { campaign, nodes, edges } = useStore.getState();
  const strategies = useStrategies.getState().list;
  const name = (id: string) => nodes.find((n) => n.id === id)?.data.label ?? '?';
  const esc = (s: any) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
  const row = (n: Node) => {
    const d = n.data as any;
    return `<tr><td>${esc(d.label)}</td><td>${esc(ELEMENT_MAP[d.kind]?.category ?? 'Platform')}</td><td>${esc(formatPlanned(d))}</td><td>${esc(
      (d.strategies || [])
        .map((s: string) => strategies.find((x) => x.id === s)?.name)
        .filter(Boolean)
        .join(', '),
    )}</td><td>${esc((d.platforms || []).join(', '))}</td><td>${esc(d.status)}</td><td>${esc(d.notes)}</td></tr>`;
  };
  const head =
    '<tr><th>Element</th><th>Type</th><th>Planned</th><th>Strategies</th><th>Platforms</th><th>Status</th><th>Notes</th></tr>';
  let html = `<h1>${esc(campaign?.name)}</h1><p>Campaign plan · exported ${format(Date.now(), 'd MMM yyyy HH:mm')}</p>`;
  html += `<h2>Main flow</h2><table>${head}${nodes
    .filter((n) => n.type === 'campaign' && !n.parentId)
    .map(row)
    .join('')}</table>`;
  nodes
    .filter((n) => n.type === 'abtest')
    .forEach((t) => {
      html += `<h2>${esc(t.data.label)}</h2><p><b>Hypothesis:</b> ${esc(t.data.hypothesis) || '—'} · <b>Metric:</b> ${esc(t.data.metric) || '—'} · ${t.data.active ? 'Active' : 'Not active'}</p>`;
      branchesOf(nodes, t.id).forEach((b) => {
        html += `<h3>Branch ${esc(b.data.label)}${b.data.closed ? ' (Closed)' : ''}</h3><table>${head}${children(nodes, b.id).map(row).join('') || '<tr><td colspan=7>Empty</td></tr>'}</table>`;
      });
    });
  html += `<h2>Connections</h2><ul>${edges.map((e) => `<li>${esc(name(e.source))} → ${esc(name(e.target))}</li>`).join('')}</ul>`;
  const w = window.open('', '_blank');
  if (!w) {
    download(`${campaign?.name}-plan.html`, html, 'text/html');
    return;
  }
  w.document.write(
    `<html><head><title>${esc(campaign?.name)} plan</title><style>body{font-family:Segoe UI,sans-serif;padding:24px;color:#1e293b}table{border-collapse:collapse;width:100%;margin-bottom:12px}td,th{border:1px solid #cbd5e1;padding:6px;font-size:13px;text-align:left}th{background:#f1f5f9}</style></head><body>${html}<script>setTimeout(()=>print(),300)</script></body></html>`,
  );
  w.document.close();
}

/** hold Alt and drag across nodes or lines to cut them (like a knife tool) */
function SlashLayer() {
  const [pts, setPts] = useState<{ x: number; y: number }[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const down = useRef(false);
  const rel = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, cx: e.clientX, cy: e.clientY };
  };
  const all = useRef<{ x: number; y: number }[]>([]);
  const dist = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  };
  const finish = () => {
    const P = all.current;
    if (!P.length) return;
    const segs = P.length === 1 ? [[P[0], P[0]]] : P.slice(1).map((q, i) => [P[i], q]);
    const near = (p: { x: number; y: number }, r = 6) => segs.some(([a, b]) => dist(p, a, b) < r);
    const hitRect = (r: DOMRect) =>
      segs.some(([a, b]) => {
        for (let i = 0; i <= 12; i++) {
          const x = a.x + ((b.x - a.x) * i) / 12,
            y = a.y + ((b.y - a.y) * i) / 12;
          if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return true;
        }
        return false;
      });
    const stNodes = useStore.getState().nodes;
    const nodeIds: string[] = [],
      edgeIds: string[] = [];
    document.querySelectorAll<HTMLElement>('.react-flow__node').forEach((el) => {
      const id = el.dataset.id!;
      const n = stNodes.find((x) => x.id === id);
      if (!n) return;
      const r = (n.type === 'branch' ? (el.querySelector('.bhead') ?? el) : el).getBoundingClientRect();
      if (hitRect(r)) nodeIds.push(id);
    });
    document.querySelectorAll<SVGGElement>('.react-flow__edge').forEach((el) => {
      const path = el.querySelector<SVGPathElement>('path.react-flow__edge-path');
      const m = path?.getScreenCTM();
      if (!path || !m) return;
      const len = path.getTotalLength();
      for (let l = 0; l <= len; l += 6) {
        const q = path.getPointAtLength(l).matrixTransform(m);
        if (near({ x: q.x, y: q.y }, 7)) {
          edgeIds.push(el.dataset.id!);
          return;
        }
      }
    });
    const s = useStore.getState();
    edgeIds.forEach((id) => s.removeEdge(id));
    nodeIds.forEach((id) => useStore.getState().remove(id));
  };
  return (
    <div
      ref={box}
      className="slash"
      onPointerDown={(e) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        down.current = true;
        const p = rel(e);
        all.current = [{ x: p.cx, y: p.cy }];
        setPts([{ x: p.x, y: p.y }]);
      }}
      onPointerMove={(e) => {
        if (!down.current) return;
        const p = rel(e);
        all.current.push({ x: p.cx, y: p.cy });
        setPts((a) => [...a, { x: p.x, y: p.y }]);
      }}
      onPointerUp={() => {
        if (!down.current) return;
        down.current = false;
        finish();
        all.current = [];
        setPts([]);
      }}
    >
      <svg>{pts.length > 0 && <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} />}</svg>
    </div>
  );
}

function PreviewMedia({ d }: { d: any }) {
  const a = useAsset(d.assetId, true);
  const src = a?.url ?? d.asset;
  if (!d.assetId && !d.asset)
    return <p className="muted">No asset yet. Select the node and upload one in the Details panel.</p>;
  if (!src) return <p className="muted">Loading…</p>;
  return d.assetType === 'video' || (VIDEO_IDS.has(d.kind) && d.assetType !== 'image') ? (
    <video src={src} controls autoPlay />
  ) : (
    <img src={src} alt="" />
  );
}

function PlatformBoard({ node }: { node: Node }) {
  const nodes = useStore((s) => s.nodes);
  const logos = useLogos((s) => s.logos);
  const pid = node.data.platform as string;
  const pl = PLATFORMS.find((p) => p.id === pid)!;
  const items = nodes.filter(
    (n) =>
      n.type === 'campaign' && n.data.kind !== 'platform' && (n.data.platforms as string[] | undefined)?.includes(pid),
  );
  return (
    <div className="modal" onClick={() => usePreview.getState().show(null)}>
      <div className="pboard" onClick={(e) => e.stopPropagation()} style={{ '--brand': pl.color } as any}>
        <div className="pbhead" style={{ background: pl.grad }}>
          <PlatformBadge p={pid} size={64} />
          <div>
            <h2>{pid}</h2>
            <span>Platform page · planning only</span>
          </div>
          <span className="grow" />
          <button onClick={() => pickLogo(pid)}>Add logo</button>
          {logos[pid] && <button onClick={() => useLogos.getState().setLogo(pid, null)}>Remove logo</button>}
          <button onClick={() => usePreview.getState().show(null)}>Close</button>
        </div>
        <div className="pbbody">
          <h3>Planned for {pid}</h3>
          {items.length === 0 && (
            <p className="muted">
              Nothing is assigned yet. Drop {pid} on an element, or tick it in that element's Details, and it shows up
              here.
            </p>
          )}
          {items.map((n) => (
            <button
              key={n.id}
              className="pbrow"
              onClick={() => {
                useStore.getState().select(n.id);
                usePreview.getState().show(null);
              }}
            >
              <b>{n.data.label as string}</b>
              <span>{ELEMENT_MAP[n.data.kind as string]?.category}</span>
              <span>{n.data.plannedAt ? formatPlanned(n.data) : 'No time yet'}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* editor */
function Editor() {
  const st = useStore();
  const rf = useReactFlow();
  // bring the content into view when a campaign opens
  const cid = st.campaign?.id;
  useEffect(() => {
    if (!cid) return;
    const f = () => {
      try {
        if (useStore.getState().nodes.length) {
          rf.fitView({ padding: 0.15 });
          useFar.setState({ far: rf.getZoom() < 0.3 });
        }
      } catch {
        /* ignore */
      }
    };
    const a = setTimeout(f, 200),
      b = setTimeout(f, 900);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [cid]);
  const wrap = useRef<HTMLDivElement>(null);
  const [altDown, setAltDown] = useState(false);
  const [grabbing, setGrabbing] = useState(false);
  const mouse = useRef({ x: 0, y: 0 });
  const grab = useRef<{
    ids: string[];
    origs: Map<string, { x: number; y: number }>;
    base: { x: number; y: number };
  } | null>(null);
  const [colorOpen, setColorOpen] = useState(false);
  const [paneMenu, setPaneMenu] = useState<{ x: number; y: number } | null>(null);
  const themeId = useTheme((t) => t.id);
  const theme = currentTheme(themeId);
  const [showWarn, setShowWarn] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const warnings = useWarnings();
  const menu = useMenu((s) => s.menu);
  const previewId = usePreview((s) => s.id);

  // autosave
  useEffect(() => {
    if (!st.dirty) return;
    const t = setTimeout(() => useStore.getState().save(), 250);
    return () => clearTimeout(t);
  }, [st.nodes, st.edges, st.campaign?.name, st.dirty]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        useStore.getState().save();
      }
      if (typing) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? useStore.getState().redo() : useStore.getState().undo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        useStore.getState().redo();
      }
      if (e.shiftKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (e.repeat) return;
        const before = useStore.getState();
        const hadSel = before.nodes.some((n) => n.selected);
        const known = new Set(before.nodes.map((n) => n.id));
        before.duplicateSelected();
        const off = hadSel ? 40 : 30;
        const fresh = useStore.getState().nodes.filter((n) => !known.has(n.id));
        if (fresh.length) {
          const origs = new Map(fresh.map((n) => [n.id, { x: n.position.x - off, y: n.position.y - off }]));
          useStore.setState((s) => ({
            nodes: s.nodes.map((n) =>
              origs.has(n.id)
                ? { ...n, position: origs.get(n.id)!, selected: true }
                : n.selected
                  ? { ...n, selected: false }
                  : n,
            ),
          }));
          grab.current = { ids: fresh.map((n) => n.id), origs, base: rf.screenToFlowPosition(mouse.current) };
          setGrabbing(true);
        }
        return;
      }
      if (e.key === 'Escape' && grab.current) {
        grab.current = null;
        setGrabbing(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (e.repeat) return;
        const id = useStore.getState().selectedId;
        useStore.getState().duplicateSelected();
        void id;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        printPlan();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        useStore.getState().selectAll(true);
      }
      if (e.key === 'Escape') {
        useMenu.getState().open(null);
        usePreview.getState().show(null);
        useStore.getState().selectAll(false);
      }
    };
    const alt = (down: boolean) => (e: KeyboardEvent) => {
      if (e.key === 'Alt') {
        e.preventDefault();
        setAltDown(down);
      }
    };
    const altD = alt(true),
      altU = alt(false),
      blur = () => setAltDown(false);
    window.addEventListener('keydown', altD);
    window.addEventListener('keyup', altU);
    window.addEventListener('blur', blur);
    window.addEventListener('keydown', k);
    const mv = (e: PointerEvent) => {
      mouse.current = { x: e.clientX, y: e.clientY };
      const g = grab.current;
      if (!g) return;
      const p = rf.screenToFlowPosition(mouse.current);
      const dx = p.x - g.base.x,
        dy = p.y - g.base.y;
      useStore.setState((s) => ({
        nodes: s.nodes.map((n) => {
          const o = g.origs.get(n.id);
          return o
            ? { ...n, position: { x: Math.round((o.x + dx) / 10) * 10, y: Math.round((o.y + dy) / 10) * 10 } }
            : n;
        }),
        dirty: true,
      }));
    };
    // the copy follows the mouse; pressing and dragging keeps carrying it, and it drops when the button is released
    const press = (e: PointerEvent) => {
      if (!grab.current) return;
      mouse.current = { x: e.clientX, y: e.clientY };
      e.stopPropagation();
      e.preventDefault();
    };
    const drop = () => {
      if (!grab.current) return;
      grab.current = null;
      setGrabbing(false);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', drop);
    const unload = (e: BeforeUnloadEvent) => {
      if (useStore.getState().dirty) {
        useStore.getState().save();
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', unload);
    return () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointerup', drop);
      window.removeEventListener('keydown', altD);
      window.removeEventListener('keyup', altU);
      window.removeEventListener('blur', blur);
      window.removeEventListener('keydown', k);
      window.removeEventListener('beforeunload', unload);
    };
  }, []);

  const place = useCallback((payload: any, pos: { x: number; y: number }, targetId?: string) => {
    const s = useStore.getState();
    const target = targetId ? s.nodes.find((n) => n.id === targetId) : undefined;
    if (payload.kind === 'element') {
      if (payload.id === 'closeBranch') {
        s.addElement('closeBranch', pos);
        return;
      }
      const branch =
        target?.type === 'branch' && !target.data.closed
          ? target
          : target?.parentId
            ? s.nodes.find((n) => n.id === target.parentId)
            : undefined;
      if (branch && payload.id !== 'abtest') s.addElement(payload.id, pos, branch.id);
      else s.addElement(payload.id, pos);
    } else if (payload.kind === 'template') s.addTemplate(payload.id, pos);
    else if (payload.kind === 'platform') {
      if (target?.type === 'campaign') s.toggleListItem(target.id, 'platforms', payload.id);
      else s.addPlatformNode(payload.id, pos);
    } else if (payload.kind === 'strategy') {
      if (target?.type === 'campaign') s.toggleListItem(target.id, 'strategies', payload.id);
      else s.addStrategyNode(payload.id, pos);
    }
  }, []);

  const addAtCenter = (payload: any) => {
    const r = wrap.current!.getBoundingClientRect();
    const sel = useStore.getState().nodes.find((n) => n.id === useStore.getState().selectedId);
    if ((payload.kind === 'strategy' || payload.kind === 'platform') && sel?.type === 'campaign')
      return place(payload, sel.position, sel.id);
    const k = useStore.getState().nodes.length;
    const small = window.innerWidth <= 820;
    const p = small
      ? rf.screenToFlowPosition({
          x: r.left + r.width / 2 - 110 * rf.getZoom() + (k % 5) * 14,
          y: r.top + r.height / 2 - 105 * rf.getZoom() + (k % 5) * 14,
        })
      : rf.screenToFlowPosition({ x: r.left + 90 + (k % 3) * 250, y: r.top + 90 + (Math.floor(k / 3) % 4) * 130 });
    place(payload, p, sel?.type === 'branch' ? sel.id : undefined);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const pdfs = [...e.dataTransfer.files].filter((f) => /pdf/i.test(f.type) || /\.pdf$/i.test(f.name));
    if (pdfs.length) {
      const base = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      pdfs.forEach((f, i) => {
        const id = useStore.getState().addElement('pdf', { x: base.x + i * 280, y: base.y });
        loadPdf(id, f);
        useStore.getState().updateData(id, { label: f.name.replace(/\.[^.]+$/, '') });
      });
      return;
    }
    const files = [...e.dataTransfer.files].filter((f) => isVideoFile(f) || f.type.startsWith('image'));
    if (files.length) {
      const base = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      files.forEach((f, i) => {
        const id = useStore.getState().addElement(isVideoFile(f) ? 'video' : 'image', {
          x: base.x + (i % 8) * 300,
          y: base.y + Math.floor(i / 8) * 220,
        });
        loadAsset(id, f);
        useStore.getState().updateData(id, { label: f.name.replace(/\.[^.]+$/, '') });
      });
      return;
    }
    const gr = e.dataTransfer.getData('application/stz-gallery');
    if (gr) {
      const it = JSON.parse(gr);
      const base = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const nid = useStore.getState().addElement(it.video ? 'video' : 'image', base);
      useStore.getState().updateData(nid, {
        assetId: it.assetId,
        assetType: it.video ? 'video' : 'image',
        assetName: it.name,
        label: String(it.name).replace(/\.[^.]+$/, ''),
      });
      return;
    }
    const raw = e.dataTransfer.getData(DND);
    if (!raw) return;
    const ids = [
      ...new Set(
        document
          .elementsFromPoint(e.clientX, e.clientY)
          .map((x) => x.closest('.react-flow__node')?.getAttribute('data-id'))
          .filter(Boolean) as string[],
      ),
    ];
    const payload = JSON.parse(raw);
    const ns = useStore.getState().nodes;
    let target = ids[0];
    if (payload.kind === 'element') {
      // prefer a branch (or a node inside a branch) anywhere under the cursor
      const b = ids.map((id) => ns.find((n) => n.id === id)).find((n) => n && (n.type === 'branch' || n.parentId));
      if (b) target = b.id;
    }
    place(payload, rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }), target);
  };

  // derived view: collapse closed branches
  const closed = new Map(st.nodes.filter((n) => n.type === 'branch' && n.data.closed).map((n) => [n.id, n]));
  const viewNodes = st.nodes.map((n) => {
    if (n.parentId && closed.has(n.parentId)) return { ...n, hidden: true };
    if (closed.has(n.id)) return { ...n, style: { ...n.style, height: CLOSED_H } };
    return n;
  });
  const hiddenIds = new Set(
    st.nodes
      .filter((n) => n.parentId && closed.has(n.parentId) && closed.get(n.parentId)!.data.hideEdges)
      .map((n) => n.id),
  );
  const viewEdges = st.edges.map((e) => {
    const inClosed = (id: string) => {
      const n = st.nodes.find((x) => x.id === id);
      return n?.parentId && closed.has(n.parentId);
    };
    if (hiddenIds.has(e.source) || hiddenIds.has(e.target)) return { ...e, hidden: true };
    if (inClosed(e.source) || inClosed(e.target)) {
      // reroute visually to branch header
      const s = st.nodes.find((x) => x.id === e.source)!;
      const t = st.nodes.find((x) => x.id === e.target)!;
      return {
        ...e,
        source: s?.parentId && closed.has(s.parentId) ? s.parentId : e.source,
        target: t?.parentId && closed.has(t.parentId) ? t.parentId : e.target,
        style: { ...e.style, strokeDasharray: '6 4', opacity: 0.5 },
        deletable: false,
        reconnectable: false,
      };
    }
    return e;
  });

  const menuNode = menu ? st.nodes.find((n) => n.id === menu.id) : null;
  const previewNode = previewId ? st.nodes.find((n) => n.id === previewId) : null;

  const phone = usePhone();
  const [sheet, setSheet] = useState<PanelId | null>(null);
  const addPhone = (p: any) => {
    addAtCenter(p);
    if (phone) setSheet(null);
  };
  const renderPanel = (id: PanelId) =>
    id === 'elements' ? (
      <LeftPanel addAtCenter={addPhone} />
    ) : id === 'library' ? (
      <RightPanel addAtCenter={addPhone} />
    ) : id === 'schedule' ? (
      <SchedulePanel />
    ) : (
      <Details />
    );

  const [moreOpen, setMoreOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const addSticky = () => {
    addAtCenter({ kind: 'element', id: 'sticky' });
    setSheet(null);
  };
  const onPick = (fs: FileList | null) => {
    if (!fs || !wrap.current) return;
    const r = wrap.current.getBoundingClientRect();
    const base = rf.screenToFlowPosition({
      x: r.left + r.width / 2 - 110 * rf.getZoom(),
      y: r.top + r.height / 2 - 90 * rf.getZoom(),
    });
    [...fs].forEach((f, i) => {
      const pos = { x: base.x + i * 36, y: base.y + i * 36 };
      if (isPdfFile(f)) {
        const id = useStore.getState().addElement('pdf', pos);
        loadPdf(id, f);
        useStore.getState().updateData(id, { label: f.name.replace(/\.[^.]+$/, '') });
      } else if (isVideoFile(f) || f.type.startsWith('image')) {
        const id = useStore.getState().addElement(isVideoFile(f) ? 'video' : 'image', pos);
        loadAsset(id, f);
        useStore.getState().updateData(id, { label: f.name.replace(/\.[^.]+$/, '') });
      }
    });
    setSheet(null);
  };
  // press and hold an element = the same menu as right-click on a computer (duplicate, delete, …)
  useEffect(() => {
    if (!phone) return;
    const el = wrap.current;
    if (!el) return;
    let t: any;
    let sx = 0,
      sy = 0;
    const cancel = () => clearTimeout(t);
    const ts = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        cancel();
        return;
      }
      const tg = e.target as HTMLElement;
      if (tg.closest('input,textarea,[contenteditable="true"],select')) return;
      const nd = tg.closest('.react-flow__node') as HTMLElement | null;
      if (!nd) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      t = setTimeout(() => {
        const id = nd.getAttribute('data-id');
        if (!id) return;
        navigator.vibrate?.(12);
        useStore.getState().select(id);
        useMenu.getState().open({
          id,
          x: Math.max(8, Math.min(sx, window.innerWidth - 220)),
          y: Math.max(60, Math.min(sy, window.innerHeight - 330)),
        });
      }, 520);
    };
    const tm = (e: TouchEvent) => {
      const q = e.touches[0];
      if (q && Math.hypot(q.clientX - sx, q.clientY - sy) > 10) cancel();
    };
    el.addEventListener('touchstart', ts, { passive: true });
    el.addEventListener('touchmove', tm, { passive: true });
    el.addEventListener('touchend', cancel);
    el.addEventListener('touchcancel', cancel);
    return () => {
      cancel();
      el.removeEventListener('touchstart', ts);
      el.removeEventListener('touchmove', tm);
      el.removeEventListener('touchend', cancel);
      el.removeEventListener('touchcancel', cancel);
    };
  }, [phone]); // eslint-disable-line
  // phone: press and hold on empty canvas, then slide your finger: everything the box touches gets selected
  useEffect(() => {
    if (!phone) return;
    const el = wrap.current;
    if (!el) return;
    let t: any = 0,
      on = false,
      sx = 0,
      sy = 0,
      box: HTMLDivElement | null = null;
    const end = () => {
      clearTimeout(t);
      if (on) {
        on = false;
        box?.remove();
        box = null;
      }
    };
    const ts = (e: TouchEvent) => {
      end();
      if (e.touches.length !== 1) return;
      const tg = e.target as HTMLElement;
      if (!tg.closest('.react-flow__pane') || tg.closest('.react-flow__node')) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      t = setTimeout(() => {
        on = true;
        navigator.vibrate?.(12);
        box = document.createElement('div');
        box.className = 'touchsel';
        document.body.appendChild(box);
        draw(sx, sy);
      }, 380);
    };
    const draw = (x: number, y: number) => {
      if (!box) return;
      const l = Math.min(sx, x),
        tp = Math.min(sy, y),
        w = Math.abs(x - sx),
        h = Math.abs(y - sy);
      Object.assign(box.style, { left: l + 'px', top: tp + 'px', width: w + 'px', height: h + 'px' });
      const a = rf.screenToFlowPosition({ x: l, y: tp }),
        b = rf.screenToFlowPosition({ x: l + w, y: tp + h });
      const st = useStore.getState();
      useStore.setState({
        nodes: st.nodes.map((n) => {
          const nw = n.measured?.width ?? n.width ?? 0,
            nh = n.measured?.height ?? n.height ?? 0;
          const hit =
            w > 4 && n.position.x < b.x && n.position.x + nw > a.x && n.position.y < b.y && n.position.y + nh > a.y;
          return n.selected === hit ? n : { ...n, selected: hit };
        }),
      });
    };
    const tm = (e: TouchEvent) => {
      const q = e.touches[0];
      if (!q) return;
      if (!on) {
        if (Math.hypot(q.clientX - sx, q.clientY - sy) > 10) clearTimeout(t);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      draw(q.clientX, q.clientY); // stop the canvas from moving while selecting
    };
    el.addEventListener('touchstart', ts, { passive: true, capture: true });
    el.addEventListener('touchmove', tm, { passive: false, capture: true });
    el.addEventListener('touchend', end, true);
    el.addEventListener('touchcancel', end, true);
    return () => {
      end();
      el.removeEventListener('touchstart', ts, true);
      el.removeEventListener('touchmove', tm, true);
      el.removeEventListener('touchend', end, true);
      el.removeEventListener('touchcancel', end, true);
    };
  }, [phone]); // eslint-disable-line

  return (
    <div className={`app ${presenting ? 'presenting' : ''} ${phone ? 'ph' : ''}`}>
      <header className="topbar">
        <button
          className="btn"
          onClick={async () => {
            await st.save();
            st.close();
          }}
          title="Back to all campaigns"
        >
          ‹ Campaigns
        </button>
        <input
          className="cname"
          value={st.campaign!.name}
          onChange={(e) => st.rename(e.target.value)}
          aria-label="Campaign name"
        />
        <span className={`status ${st.dirty ? 'unsaved' : ''}`}>{st.dirty ? 'Saving…' : 'Saved'}</span>
        <span className="grow" />
        <DriveButton />
        <ReloadButton />
        <button
          className="btn"
          onClick={() => {
            setPresenting(true);
            setTimeout(() => rf.fitView({ padding: 0.1 }), 50);
          }}
        >
          Preview
        </button>
        <div className="colorWrap">
          <button className="btn" onClick={() => setColorOpen(!colorOpen)} aria-expanded={colorOpen}>
            <span className="cdot" style={{ background: theme.bg }} /> Color
          </button>
          {colorOpen && (
            <div className="colorMenu" onMouseLeave={() => setColorOpen(false)}>
              <b>Canvas color</b>
              <div className="cgrid">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    className={`cbtn ${t.id === themeId ? 'on' : ''}`}
                    onClick={() => {
                      useTheme.getState().set(t.id);
                      setColorOpen(false);
                    }}
                  >
                    <span style={{ background: t.bg, borderColor: t.dot }} />
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </header>
      {presenting && (
        <button className="exitPreview primary" onClick={() => setPresenting(false)}>
          Exit preview
        </button>
      )}
      {phone && !presenting && (
        <>
          {sheet && (
            <div className="sheetBack" onClick={() => setSheet(null)}>
              <div className="sheet" onClick={(e) => e.stopPropagation()}>
                <div className="sheetHead">
                  <i className="grip" />
                  <b>{TITLES[sheet]}</b>
                  <button className="btn" onClick={() => setSheet(null)}>
                    Done
                  </button>
                </div>
                <div className="sheetBody">{renderPanel(sheet)}</div>
              </div>
            </div>
          )}
          <button
            className="fbtn fTL"
            onClick={async () => {
              await st.save();
              st.close();
            }}
            aria-label="Back to campaigns"
          >
            <IBack />
          </button>
          <div className="fpill fTR">
            <button onClick={() => st.undo()} aria-label="Undo">
              <IUndo />
            </button>
            <ReloadButton className="" />
            <button onClick={() => printPlan()} aria-label="Share plan">
              <IShare />
            </button>
            <button onClick={() => setMoreOpen(true)} aria-label="More">
              <IDots />
            </button>
          </div>
          <button
            className="fTitle"
            onClick={() => {
              const n = prompt('Campaign name', st.campaign!.name);
              if (n) st.rename(n);
            }}
          >
            {st.campaign!.name}
            <small>{st.dirty ? 'Saving…' : 'Saved'}</small>
          </button>
          {st.selectedId && !sheet && (
            <div className="fpill fSel">
              <button onClick={() => st.duplicate(st.selectedId!)}>
                <IDup />
                <span>Duplicate</span>
              </button>
              <button onClick={() => setSheet('details')}>
                <IPen />
                <span>Edit</span>
              </button>
              <button className="danger" onClick={() => st.remove(st.selectedId!)}>
                <ITrash />
                <span>Delete</span>
              </button>
            </div>
          )}
          <button
            className={`fbtn fBL ${sheet === 'elements' ? 'on' : ''}`}
            onClick={() => setSheet(sheet === 'elements' ? null : 'elements')}
            aria-label="Add elements"
          >
            <IStack />
          </button>
          <div className="fpill fBC">
            <button
              className={sheet === 'library' ? 'on' : ''}
              onClick={() => setSheet(sheet === 'library' ? null : 'library')}
              aria-label="Templates"
            >
              <ITempl />
            </button>
            <button
              className={sheet === 'schedule' ? 'on' : ''}
              onClick={() => setSheet(sheet === 'schedule' ? null : 'schedule')}
              aria-label="Schedule"
            >
              <ICal />
            </button>
            <button onClick={() => fileRef.current?.click()} aria-label="Attach picture, video or PDF">
              <IClip />
            </button>
          </div>
          <button className="fbtn fBR" onClick={addSticky} aria-label="New sticky note">
            <ICompose />
          </button>
          <input
            ref={fileRef}
            type="file"
            hidden
            multiple
            accept={`image/*,application/pdf,${VIDEO_ACCEPT}`}
            onChange={(e) => {
              onPick(e.target.files);
              e.target.value = '';
            }}
          />
          {moreOpen && (
            <div className="sheetBack" onClick={() => setMoreOpen(false)}>
              <div className="moreBox" onClick={(e) => e.stopPropagation()}>
                <div className="sheetHead">
                  <i className="grip" />
                  <b>{st.campaign!.name}</b>
                  <button className="btn" onClick={() => setMoreOpen(false)}>
                    Done
                  </button>
                </div>
                <div className="moreList">
                  <button
                    onClick={() => {
                      setMoreOpen(false);
                      setPresenting(true);
                      setTimeout(() => rf.fitView({ padding: 0.1 }), 50);
                    }}
                  >
                    Preview
                  </button>
                  <button
                    onClick={() => {
                      rf.fitView({ padding: 0.15, duration: 300 });
                      setMoreOpen(false);
                    }}
                  >
                    Fit everything on screen
                  </button>
                  <button
                    onClick={() => {
                      st.redo();
                      setMoreOpen(false);
                    }}
                  >
                    Redo
                  </button>
                  <button
                    onClick={() => {
                      printPlan();
                      setMoreOpen(false);
                    }}
                  >
                    Share / print plan
                  </button>
                  <button
                    onClick={() => {
                      download(
                        `${st.campaign!.name}.strategizer.json`,
                        JSON.stringify(
                          {
                            app: 'Strategizer',
                            version: 1,
                            name: st.campaign!.name,
                            nodes: st.nodes,
                            edges: st.edges,
                            strategies: useStrategies.getState().list,
                          },
                          null,
                          2,
                        ),
                      );
                      setMoreOpen(false);
                    }}
                  >
                    Export JSON
                  </button>
                  <div className="moreRow">
                    <DriveButton />
                  </div>
                  <b className="moreH">Canvas colour</b>
                  <div className="cgrid">
                    {THEMES.map((t) => (
                      <button
                        key={t.id}
                        className={`cbtn ${t.id === themeId ? 'on' : ''}`}
                        onClick={() => useTheme.getState().set(t.id)}
                      >
                        <span style={{ background: t.bg, borderColor: t.dot }} />
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
      <div className="body">
        {!presenting && !phone && <Dock side="top" render={renderPanel} />}
        <div className="mid">
          {!presenting && !phone && <Dock side="left" render={renderPanel} />}
          <main
            className={`center ${altDown ? 'altmode' : ''} ${grabbing ? 'grabbing' : ''}`}
            ref={wrap}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }}
            onDrop={onDrop}
          >
            {altDown && !presenting && <SlashLayer />}
            {!presenting && !grabbing && <AlignBar />}
            {!presenting && !grabbing && <ColorBar />}
            {grabbing && <div className="grabchip">Move the copy · release or click to drop · Esc keeps it here</div>}
            {
              <ReactFlow
                nodes={viewNodes}
                edges={viewEdges}
                nodeTypes={nodeTypes}
                onlyRenderVisibleElements={phone}
                onMoveEnd={(_, vp) => useFar.setState({ far: vp.zoom < 0.3 })}
                onInit={(i) => useFar.setState({ far: i.getZoom() < 0.3 })}
                onNodesChange={st.onNodesChange}
                onEdgesChange={st.onEdgesChange}
                onConnect={st.onConnect}
                onReconnect={st.onReconnect}
                onNodeClick={(e, n) => {
                  if (e.altKey) {
                    const sel = useStore.getState().nodes.filter((x) => x.selected);
                    (n.selected && sel.length > 1 ? sel.map((x) => x.id) : [n.id]).forEach((id) =>
                      useStore.getState().remove(id),
                    );
                    return;
                  }
                  st.select(n.id);
                }}
                onEdgeClick={(e, edge) => {
                  if (e.altKey) st.removeEdge(edge.id);
                }}
                selectionOnDrag={!phone}
                panOnDrag={phone ? true : [1]}
                zoomOnPinch
                panActivationKeyCode="Space"
                selectionMode={SelectionMode.Full}
                onSelectionStart={(e: any) => {
                  if (!(e?.shiftKey || e?.ctrlKey || e?.metaKey))
                    useStore.setState((x) => ({
                      nodes: x.nodes.some((n) => n.selected)
                        ? x.nodes.map((n) => (n.selected ? { ...n, selected: false } : n))
                        : x.nodes,
                      edges: x.edges.some((n) => n.selected)
                        ? x.edges.map((n) => (n.selected ? { ...n, selected: false } : n))
                        : x.edges,
                    }));
                }}
                multiSelectionKeyCode={['Shift', 'Control']}
                onPaneClick={() => {
                  st.select(null);
                  useMenu.getState().open(null);
                  setPaneMenu(null);
                }}
                onNodeContextMenu={(e, n) => {
                  e.preventDefault();
                  st.select(n.id);
                  useMenu.getState().open({ id: n.id, x: e.clientX, y: e.clientY });
                }}
                onNodeDragStart={() => st.snapshot()}
                onNodeDragStop={(_, n) => {
                  const all = useStore.getState().nodes;
                  const real = all.find((x) => x.id === n.id);
                  if (!real) return;
                  if (real.type === 'strategy') {
                    const k = (real.data.scale as number) ?? 1;
                    const c = { x: real.position.x + 55 * k, y: real.position.y + 20 * k };
                    const hit = all.find((t) => {
                      if (t.type !== 'campaign' || t.hidden) return false;
                      const a = absPos(all, t);
                      const w = t.measured?.width ?? 190,
                        h = t.measured?.height ?? 70;
                      return c.x > a.x - 90 && c.x < a.x + w + 90 && c.y > a.y - 90 && c.y < a.y + h + 90;
                    });
                    if (hit) st.snapStrategy(real.id, hit.id);
                    return;
                  }
                  st.reparent(n.id, absPos(all, real));
                }}
                snapToGrid
                snapGrid={[10, 10]}
                fitView
                minZoom={0.04}
                maxZoom={2.5}
                deleteKeyCode={presenting ? null : ['Delete', 'Backspace']}
                nodesDraggable={!presenting}
                nodesConnectable={!presenting}
                edgesReconnectable={!presenting}
                defaultEdgeOptions={{ type: 'default' }}
                connectionMode={ConnectionMode.Loose}
                connectionRadius={60}
                isValidConnection={(c) => c.source !== c.target}
                forceColorMode={theme.mode}
                style={{ background: theme.bg }}
                onPaneContextMenu={(e) => {
                  e.preventDefault();
                  setPaneMenu({ x: (e as any).clientX, y: (e as any).clientY });
                }}
                proOptions={{ hideAttribution: true }}
              >
                <Background gap={20} color={theme.dot} />
                {!presenting && <GroupScale />}
                <Controls showInteractive={false} />
                <MiniMap
                  style={{ width: 180, height: 120 }}
                  pannable
                  zoomable
                  nodeColor={(n) =>
                    n.type === 'branch' ? (n.data.color as string) : n.type === 'abtest' ? '#7c3aed' : '#94a3b8'
                  }
                />
                {st.nodes.length === 0 && (
                  <div className="canvasEmpty">
                    <h2>Start your campaign</h2>
                    <p>
                      Drag an element from the left, a template from the right, or double-click any item to add it.
                      <br />
                      Try an <b>A/B test</b> — it creates two branches automatically.
                    </p>
                  </div>
                )}
              </ReactFlow>
            }
            <div className="keyhint">
              Drag = select · Shift+click = add · Alt+drag = slash through anything to delete it · Space+drag or middle
              mouse = move view
            </div>
            {warnings.length > 0 && (
              <button className="warnchip" onClick={() => setShowWarn(!showWarn)}>
                {warnings.length} suggestion{warnings.length === 1 ? '' : 's'}
              </button>
            )}
            {showWarn && (
              <div className="warnings">
                <div className="whead">
                  <b>Branch guidance</b>
                  <button onClick={() => setShowWarn(false)}>✕</button>
                </div>
                {warnings.length === 0 ? (
                  <p>No issues.</p>
                ) : (
                  warnings.map((w, i) => (
                    <button
                      key={i}
                      className="witem"
                      onClick={() => {
                        st.select(w.id);
                        const n = st.nodes.find((x) => x.id === w.id);
                        if (n) rf.setCenter(n.position.x + 200, n.position.y + 80, { zoom: 1, duration: 300 });
                      }}
                    >
                      {w.text}
                    </button>
                  ))
                )}
              </div>
            )}
          </main>
          {!presenting && !phone && <Dock side="right" render={renderPanel} />}
        </div>
        {!presenting && !phone && <Dock side="bottom" render={renderPanel} />}
        <DropZones />
      </div>

      {paneMenu && (
        <div className="ctxmenu" style={{ left: paneMenu.x, top: paneMenu.y }} onMouseLeave={() => setPaneMenu(null)}>
          {[
            ['Fit to view', () => rf.fitView({ padding: 0.15, duration: 300 })],
            ['Undo  (Ctrl+Z)', () => st.undo()],
            ['Redo  (Ctrl+Y)', () => st.redo()],
            ['Save now  (Ctrl+S)', () => st.save()],
            [
              'Export JSON',
              () =>
                download(
                  `${st.campaign!.name}.strategizer.json`,
                  JSON.stringify(
                    {
                      app: 'Strategizer',
                      version: 1,
                      name: st.campaign!.name,
                      nodes: st.nodes,
                      edges: st.edges,
                      strategies: useStrategies.getState().list,
                    },
                    null,
                    2,
                  ),
                ),
            ],
            ['Print plan  (Ctrl+P)', () => printPlan()],
            ['Reset panel layout', () => useLayout.getState().reset()],
          ].map(([label, fn]) => (
            <button
              key={label as string}
              onClick={() => {
                (fn as () => void)();
                setPaneMenu(null);
              }}
            >
              {label as string}
            </button>
          ))}
        </div>
      )}

      {phone && menu && menuNode && <div className="ctxBack" onClick={() => useMenu.getState().open(null)} />}
      {menu && menuNode && (
        <div
          className="ctxmenu"
          style={{ left: menu.x, top: menu.y }}
          onMouseLeave={() => useMenu.getState().open(null)}
        >
          {(() => {
            const close = () => useMenu.getState().open(null);
            const it = (label: string, fn: () => void, cls = '') => (
              <button
                className={cls}
                onClick={() => {
                  fn();
                  close();
                }}
              >
                {label}
              </button>
            );
            if (menuNode.type === 'branch')
              return (
                <>
                  {it('Settings', () => st.select(menuNode.id))}
                  {menuNode.data.closed
                    ? it('↺ Reopen branch', () => st.setBranchClosed(menuNode.id, false))
                    : it('Close branch', () => st.setBranchClosed(menuNode.id, true))}
                  {it('＋ Add branch', () =>
                    st.setBranchCount(
                      menuNode.data.testId as string,
                      branchesOf(st.nodes, menuNode.data.testId as string).length + 1,
                    ))}
                  <hr />
                  {it('Delete branch…', () => st.deleteBranch(menuNode.id), 'danger')}
                </>
              );
            if (menuNode.type === 'abtest')
              return (
                <>
                  {it('Settings', () => st.select(menuNode.id))}
                  {it('＋ Add branch', () =>
                    st.setBranchCount(menuNode.id, branchesOf(st.nodes, menuNode.id).length + 1))}
                  <hr />
                  {it('Delete test…', () => st.remove(menuNode.id), 'danger')}
                </>
              );
            const parent = menuNode.parentId ? st.nodes.find((n) => n.id === menuNode.parentId) : null;
            return (
              <>
                {it('Settings', () => st.select(menuNode.id))}
                {menuNode.data.kind === 'platform' &&
                  it('Open platform page', () => usePreview.getState().show(menuNode.id))}
                {menuNode.data.kind === 'platform' && it('Add logo…', () => pickLogo(menuNode.data.platform as string))}
                {it('Duplicate  (Ctrl+D)', () => st.duplicate(menuNode.id))}
                {CREATIVE_IDS.has(menuNode.data.kind as string) &&
                  it('Large preview', () => usePreview.getState().show(menuNode.id))}
                {it('Add A/B test after this', () => {
                  const id = st.addTest({ x: absPos(st.nodes, menuNode).x + 260, y: absPos(st.nodes, menuNode).y });
                  st.onConnect({ source: menuNode.id, target: id, sourceHandle: 'r', targetHandle: 'l' });
                })}
                {parent && it(`Close branch ${parent.data.label}`, () => st.setBranchClosed(parent.id, true))}
                <hr />
                {it('Delete', () => st.remove(menuNode.id), 'danger')}
              </>
            );
          })()}
        </div>
      )}

      {previewNode && previewNode.data.kind === 'platform' && <PlatformBoard node={previewNode} />}
      {previewNode && previewNode.data.kind !== 'platform' && (
        <div className="modal" onClick={() => usePreview.getState().show(null)}>
          <div className="modalBox" onClick={(e) => e.stopPropagation()}>
            <div className="whead">
              <b>{previewNode.data.label as string}</b>
              <span className="muted">
                {previewNode.data.format === 'custom'
                  ? `${previewNode.data.customW}×${previewNode.data.customH}`
                  : (previewNode.data.format as string)}
              </span>
              <button onClick={() => usePreview.getState().show(null)}>✕ Close</button>
            </div>
            <PreviewMedia d={previewNode.data} />
            {!!previewNode.data.link && (
              <p>
                Destination:{' '}
                <a
                  href={previewNode.data.link as string}
                  onClick={(e) => {
                    e.preventDefault();
                    openLink(previewNode.data.link as string);
                  }}
                >
                  {previewNode.data.link as string}
                </a>
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const campaign = useStore((s) => s.campaign);
  useLiveSync();
  useEffect(() => {
    ensureSampleStrategies().then(loadStrategies);
  }, []);
  // after a reload, go back into the campaign that was open
  // phones start on the home screen to save memory; the reload button reopens the campaign
  useEffect(() => {
    let re = false;
    try {
      re = sessionStorage.getItem('stz-reloading') === '1';
      sessionStorage.removeItem('stz-reloading');
    } catch {
      /* ignore */
    }
    const id = localStorage.getItem('stz-open');
    if (id && (innerWidth > 820 || re) && !useStore.getState().campaign)
      db.campaigns.get(id).then((c) => {
        if (c && !useStore.getState().campaign) useStore.getState().open(c);
      });
  }, []);
  return (
    <>
      {campaign ? (
        <ReactFlowProvider>
          <Editor />
        </ReactFlowProvider>
      ) : (
        <Home />
      )}
      <SyncBanner />
    </>
  );
}
