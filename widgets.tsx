import { useEffect, useState, type ReactNode } from 'react';
import { NodeResizer } from '@xyflow/react';
import { InlineText, NodeExtras, Sides, useMenu } from './nodes';
import { useStore } from './store';

const upd = (id: string, p: any) => useStore.getState().updateData(id, p);

export function Shell({
  id,
  d,
  cls,
  selected,
  children,
  minW = 200,
  minH = 130,
  color = '#0a84ff',
  style,
}: {
  id: string;
  d?: any;
  cls: string;
  selected: boolean;
  children: ReactNode;
  minW?: number;
  minH?: number;
  color?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`wg ${cls} ${selected ? 'sel' : ''}`} style={style}>
      <NodeResizer isVisible={selected} minWidth={minW} minHeight={minH} color={color} />
      <Sides />
      <button
        className="nodrag wgk"
        aria-label="Menu"
        onClick={(e) => {
          e.stopPropagation();
          useMenu.getState().open({ id, x: e.clientX, y: e.clientY });
        }}
      >
        ⋯
      </button>
      {children}
      {d && <NodeExtras id={id} d={d} />}
    </div>
  );
}

/* status */
export const STATUSES: [string, string, string, number][] = [
  ['Not started', '#8e8e93', '◌', 0],
  ['Planned', '#7d7aff', '◔', 15],
  ['In progress', '#0a84ff', '◐', 55],
  ['Pending', '#ff9f0a', '⏳', 40],
  ['Blocked', '#ff453a', '⛔', 30],
  ['Done', '#30d158', '✓', 100],
  ['Not done', '#ff375f', '✕', 0],
];
export function StatusNode({ id, d, selected }: { id: string; d: any; selected: boolean }) {
  const cur = STATUSES.find((s) => s[0] === d.status) ?? STATUSES[3];
  const [name, col, icon, pct] = cur;
  const r = 15,
    c = 2 * Math.PI * r;
  return (
    <Shell
      id={id}
      d={d}
      cls="wst"
      selected={selected}
      color={col}
      minW={210}
      minH={150}
      style={{ ['--c' as any]: col }}
    >
      <InlineText className="wgt" value={d.label} onSave={(v) => upd(id, { label: v })} />
      <div className="wstbig" key={name}>
        <svg viewBox="0 0 40 40" className="wsring">
          <circle cx="20" cy="20" r={r} className="b" />
          <circle cx="20" cy="20" r={r} className="p" strokeDasharray={`${(pct / 100) * c} ${c}`} />
        </svg>
        <span className="wsic">{icon}</span>
        <div>
          <b>{name}</b>
          <small>{pct}% of the way</small>
        </div>
      </div>
      <div className="wschips nodrag">
        {STATUSES.map(([n, k, ic]) => (
          <button
            key={n}
            className={n === name ? 'on' : ''}
            style={{ ['--k' as any]: k }}
            title={n}
            onClick={() => upd(id, { status: n })}
          >
            <i>{ic}</i>
            <span>{n}</span>
          </button>
        ))}
      </div>
    </Shell>
  );
}

/* budget */
const CURS = ['PKR', 'USD', 'AED', 'SAR', 'OMR', 'GBP', 'EUR'];
/** units of each currency per 1 USD. fallback values are approximate; live rates replace them when the computer is online. */
const RATES: Record<string, number> = { USD: 1, PKR: 279.5, AED: 3.6725, SAR: 3.75, OMR: 0.3845, GBP: 0.79, EUR: 0.92 };
let ratesLive = '';
try {
  const c = JSON.parse(localStorage.getItem('stz-rates') || 'null');
  if (c?.r) {
    Object.assign(RATES, c.r);
    ratesLive = c.t;
  }
} catch {
  /* ignore */
}
const refreshRates = () => {
  if (ratesLive && Date.now() - Date.parse(ratesLive) < 6 * 3600e3) return;
  fetch('https://open.er-api.com/v6/latest/USD')
    .then((r) => r.json())
    .then((j) => {
      if (j?.rates) {
        for (const c of CURS) if (j.rates[c]) RATES[c] = j.rates[c];
        ratesLive = new Date().toISOString();
        localStorage.setItem('stz-rates', JSON.stringify({ t: ratesLive, r: RATES }));
      }
    })
    .catch(() => undefined);
};
const conv = (v: any, from: string, to: string) => {
  const n = num(v);
  if (!n) return '';
  const x = (n / RATES[from]) * RATES[to];
  return String(x >= 100 ? Math.round(x) : Math.round(x * 100) / 100);
};
const num = (v: any) => {
  const n = parseFloat(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const money = (n: number) => n.toLocaleString('en', { maximumFractionDigits: 0 });
export function BudgetNode({ id, d, selected }: { id: string; d: any; selected: boolean }) {
  useEffect(refreshRates, []);
  const amount = num(d.amount),
    spent = num(d.spent),
    cur = d.cur ?? 'PKR';
  const pct = amount ? Math.min(100, (spent / amount) * 100) : 0;
  const over = amount > 0 && spent > amount;
  const tone = over || pct >= 90 ? '#ff453a' : pct >= 70 ? '#ff9f0a' : '#30d158';
  return (
    <Shell
      id={id}
      d={d}
      cls="wbu"
      selected={selected}
      color="#30d158"
      minW={230}
      minH={170}
      style={{ ['--c' as any]: tone }}
    >
      <InlineText className="wgt" value={d.label} onSave={(v) => upd(id, { label: v })} />
      <div className="wbcur nodrag">
        {CURS.map((c) => (
          <button
            key={c}
            className={c === cur ? 'on' : ''}
            onClick={() =>
              c !== cur && upd(id, { cur: c, amount: conv(d.amount, cur, c), spent: conv(d.spent, cur, c) })
            }
          >
            {c}
          </button>
        ))}
      </div>
      {amount > 0 && (
        <small className="wbnote">
          {ratesLive ? 'Converted at today\u2019s rate' : 'Converted at an approximate rate'}
        </small>
      )}
      <div className="wbamt nodrag">
        <span>{cur}</span>
        <input
          inputMode="decimal"
          value={d.amount ?? ''}
          placeholder="0"
          onChange={(e) => upd(id, { amount: e.target.value.replace(/[^\d.,]/g, '') })}
          onKeyDown={(e) => e.stopPropagation()}
          aria-label="Budget amount"
        />
      </div>
      {!amount ? (
        <div className="wbpre nodrag">
          <small>Pick a starting amount</small>
          {[500, 1000, 5000, 10000, 50000, 100000].map((v) => (
            <button key={v} onClick={() => upd(id, { amount: String(v) })}>
              {v >= 1000 ? v / 1000 + 'K' : v}
            </button>
          ))}
        </div>
      ) : (
        <>
          <div className="wbbar">
            <i style={{ width: pct + '%' }} />
          </div>
          <div className="wbrow nodrag">
            <label>
              Spent
              <input
                inputMode="decimal"
                value={d.spent ?? ''}
                placeholder="0"
                onChange={(e) => upd(id, { spent: e.target.value.replace(/[^\d.,]/g, '') })}
                onKeyDown={(e) => e.stopPropagation()}
              />
            </label>
            <b className={over ? 'bad' : ''}>
              {over ? `Over by ${money(spent - amount)}` : `${money(amount - spent)} left`}
            </b>
          </div>
          <input
            className="wbsl nodrag"
            type="range"
            min={0}
            max={amount}
            step={Math.max(1, Math.round(amount / 100))}
            value={Math.min(spent, amount)}
            onChange={(e) => upd(id, { spent: e.target.value })}
            aria-label="Spent so far"
          />
        </>
      )}
    </Shell>
  );
}

/* owner */
const ROLES = ['Strategist', 'Designer', 'Editor', 'Copywriter', 'Ads manager', 'Client'];
const hue = (s: string) => {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
};
export function OwnerNode({ id, d, selected }: { id: string; d: any; selected: boolean }) {
  const nodes = useStore((s) => s.nodes);
  const name: string = d.owner ?? '';
  const initials =
    name
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || '?';
  const h = hue(name || 'x');
  const known = [
    ...new Set(nodes.filter((n) => n.data.kind === 'owner' && n.data.owner).map((n) => String(n.data.owner))),
  ].filter((x) => x !== name);
  return (
    <Shell
      id={id}
      d={d}
      cls="wow"
      selected={selected}
      color={`hsl(${h} 80% 60%)`}
      minW={220}
      minH={140}
      style={{ ['--h' as any]: h }}
    >
      <InlineText className="wgt" value={d.label} onSave={(v) => upd(id, { label: v })} />
      <div className="wowrow">
        <div
          className="wav"
          style={{
            background: name ? `linear-gradient(135deg,hsl(${h} 85% 62%),hsl(${(h + 50) % 360} 80% 45%))` : undefined,
          }}
        >
          {initials}
        </div>
        <div className="wown">
          <input
            className="nodrag"
            value={name}
            placeholder="Who owns this?"
            onChange={(e) => upd(id, { owner: e.target.value })}
            onKeyDown={(e) => e.stopPropagation()}
            aria-label="Owner name"
          />
          <small>{d.role || 'Choose a role'}</small>
        </div>
      </div>
      <div className="wchips2 nodrag">
        {ROLES.map((r) => (
          <button key={r} className={d.role === r ? 'on' : ''} onClick={() => upd(id, { role: d.role === r ? '' : r })}>
            {r}
          </button>
        ))}
      </div>
      {known.length > 0 && (
        <div className="wchips2 nodrag known">
          <small>Recent</small>
          {known.slice(0, 4).map((k) => (
            <button key={k} onClick={() => upd(id, { owner: k })}>
              {k}
            </button>
          ))}
        </div>
      )}
    </Shell>
  );
}

/* notes */
const NOTE_COLORS = ['#ffe36e', '#ff9ec4', '#8ed1ff', '#9df0b0', '#c9b3ff'];
export function NotesNode({ id, d, selected }: { id: string; d: any; selected: boolean }) {
  const col = NOTE_COLORS[d.nc ?? 0] ?? NOTE_COLORS[0];
  const text: string = d.notes ?? '';
  return (
    <Shell
      id={id}
      d={d}
      cls="wno"
      selected={selected}
      color="#ffcc00"
      minW={170}
      minH={130}
      style={{ ['--n' as any]: col }}
    >
      <i className="wnpin" />
      <InlineText className="wgt" value={d.label} onSave={(v) => upd(id, { label: v })} />
      <textarea
        className="wnt nodrag nowheel"
        value={text}
        placeholder="Write anything here…"
        onChange={(e) => upd(id, { notes: e.target.value })}
        onKeyDown={(e) => e.stopPropagation()}
      />
      <div className="wnfoot nodrag">
        <span className="wnsw">
          {NOTE_COLORS.map((c, i) => (
            <button
              key={c}
              style={{ background: c }}
              className={i === (d.nc ?? 0) ? 'on' : ''}
              aria-label={`Note colour ${i + 1}`}
              onClick={() => upd(id, { nc: i })}
            />
          ))}
        </span>
        <small>{text.trim() ? text.trim().split(/\s+/).length : 0} words</small>
      </div>
    </Shell>
  );
}

/* date and time */
const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (t: Date) =>
  `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}T${pad(t.getHours())}:${pad(t.getMinutes())}`;
export function DateNode({ id, d, selected }: { id: string; d: any; selected: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const t = d.plannedAt ? new Date(d.plannedAt) : null;
  const ok = t && !isNaN(t.getTime());
  const diff = ok ? t!.getTime() - now : 0;
  const days = Math.floor(Math.abs(diff) / 86400000),
    hrs = Math.floor((Math.abs(diff) % 86400000) / 3600000);
  const rel = !ok
    ? 'Pick a date'
    : diff < 0
      ? `${days ? days + 'd ' : ''}${hrs}h ago`
      : days
        ? `in ${days}d ${hrs}h`
        : `in ${hrs}h ${Math.floor((diff % 3600000) / 60000)}m`;
  const quick = (add: number) => {
    const x = new Date();
    x.setDate(x.getDate() + add);
    x.setHours(10, 0, 0, 0);
    upd(id, { plannedAt: toIso(x) });
  };
  return (
    <Shell
      id={id}
      d={d}
      cls="wda"
      selected={selected}
      color="#ff453a"
      minW={200}
      minH={150}
      style={{ ['--c' as any]: ok && diff < 0 ? '#8e8e93' : '#ff453a' }}
    >
      <InlineText className="wgt" value={d.label} onSave={(v) => upd(id, { label: v })} />
      <div className="wcal">
        <div className="wleaf">
          <span>{ok ? t!.toLocaleString('en', { month: 'short' }) : '---'}</span>
          <b>{ok ? t!.getDate() : '--'}</b>
          <em>{ok ? t!.toLocaleString('en', { weekday: 'long' }) : 'No date'}</em>
        </div>
        <div className="wtime">
          <b>{ok ? t!.toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' }) : '--:--'}</b>
          <small className={ok && diff < 0 ? 'past' : ''}>{rel}</small>
          <small>{d.timeZone || 'Asia/Karachi'}</small>
        </div>
      </div>
      <div className="wdq nodrag">
        <button onClick={() => quick(0)}>Today</button>
        <button onClick={() => quick(1)}>Tomorrow</button>
        <button onClick={() => quick(7)}>Next week</button>
        <input
          type="datetime-local"
          value={d.plannedAt ?? ''}
          onChange={(e) => upd(id, { plannedAt: e.target.value })}
          aria-label="Date and time"
          onKeyDown={(e) => e.stopPropagation()}
        />
      </div>
    </Shell>
  );
}
