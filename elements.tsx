import type { ComponentType, ReactNode } from 'react';
import { InlineText, openLink } from './nodes';
import { useStore } from './store';
import { NodeResizer } from '@xyflow/react';
import { NodeExtras, Sides, useMenu } from './nodes';
import { Shell } from './widgets';
import { useEffect, useRef, useState } from 'react';

type P = { id: string; d: any; selected: boolean };
const set = (id: string, p: any) => useStore.getState().updateData(id, p);
const num = (v: any) => {
  const n = parseFloat(String(v ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

/** common card: a coloured shell with its own accent pair */
function Card({
  id,
  d,
  selected,
  cls,
  a,
  b,
  w = 210,
  h = 130,
  children,
}: P & { cls: string; a: string; b?: string; w?: number; h?: number; children: ReactNode }) {
  return (
    <Shell
      id={id}
      d={d}
      cls={`el ${cls}`}
      selected={selected}
      color={a}
      minW={w}
      minH={h}
      style={{ ['--a' as any]: a, ['--b' as any]: b ?? a }}
    >
      <div className="elbody nowheel">{children}</div>
    </Shell>
  );
}
const Head = ({ id, d, icon, def }: { id: string; d: any; icon: string; def?: string }) => (
  <div className="eh">
    <i className="ehi">{icon}</i>
    <InlineText className="et" value={d.label ?? def ?? ''} onSave={(v) => set(id, { label: v })} />
  </div>
);
const Area = ({
  id,
  d,
  k,
  def,
  ph,
  rows = 2,
  cls = '',
}: {
  id: string;
  d: any;
  k: string;
  def?: string;
  ph?: string;
  rows?: number;
  cls?: string;
}) => (
  <textarea
    className={`etx nodrag nowheel ${cls}`}
    rows={rows}
    value={d[k] ?? def ?? ''}
    placeholder={ph}
    onChange={(e) => set(id, { [k]: e.target.value })}
    onKeyDown={(e) => e.stopPropagation()}
  />
);
const Line = ({
  id,
  d,
  k,
  def,
  ph,
  cls = '',
}: {
  id: string;
  d: any;
  k: string;
  def?: string;
  ph?: string;
  cls?: string;
}) => (
  <input
    className={`eln nodrag ${cls}`}
    value={d[k] ?? def ?? ''}
    placeholder={ph}
    onChange={(e) => set(id, { [k]: e.target.value })}
    onKeyDown={(e) => e.stopPropagation()}
  />
);
const Chips = ({ id, d, k, opts, def }: { id: string; d: any; k: string; opts: string[]; def: string }) => (
  <div className="ecp nodrag">
    {opts.map((o) => (
      <button key={o} className={(d[k] ?? def) === o ? 'on' : ''} onClick={() => set(id, { [k]: o })}>
        {o}
      </button>
    ))}
  </div>
);
/** a list of short editable lines with add and remove */
function List({
  id,
  d,
  k,
  def,
  add,
  render,
}: {
  id: string;
  d: any;
  k: string;
  def: string[];
  add: string;
  render?: (t: string, i: number) => ReactNode;
}) {
  const items: string[] = d[k] ?? def;
  const put = (n: string[]) => set(id, { [k]: n });
  return (
    <div className="eli">
      {items.map((t, i) => (
        <div key={i} className="elr">
          {render?.(t, i)}
          <InlineText value={t} placeholder="Type here" onSave={(v) => put(items.map((x, j) => (j === i ? v : x)))} />
          <button className="nodrag elx" title="Remove" onClick={() => put(items.filter((_, j) => j !== i))}>
            ✕
          </button>
        </div>
      ))}
      <button className="nodrag eladd" onClick={() => put([...items, ''])}>
        ＋ {add}
      </button>
    </div>
  );
}

/* message & copy */
function Hook({ id, d, selected }: P) {
  return (
    <Card id={id} d={d} selected={selected} cls="e-hook" a="#ff3d8b" b="#7a5cff" w={230}>
      <Head id={id} d={d} icon="🪝" def="Hook" />
      <div className="ehookrow">
        <div className="ehooktime" title="A hook has about 3 seconds">
          <svg viewBox="0 0 36 36">
            <circle cx="18" cy="18" r="15" />
            <circle className="run" cx="18" cy="18" r="15" />
          </svg>
          <b>3s</b>
        </div>
        <Area
          id={id}
          d={d}
          k="text"
          def={d.sub || 'Stop scrolling. This will change how you sell.'}
          rows={3}
          cls="big"
        />
      </div>
      <Chips id={id} d={d} k="type" def="Bold claim" opts={['Question', 'Bold claim', 'Story', 'Shock', 'Curiosity']} />
    </Card>
  );
}
function Problem({ id, d, selected }: P) {
  const sev = d.sev ?? 3;
  return (
    <Card id={id} d={d} selected={selected} cls="e-problem" a="#ff5a36" b="#ffb020" w={230}>
      <Head id={id} d={d} icon="⚠️" def="Problem" />
      <Area id={id} d={d} k="text" def={d.sub || 'What exactly hurts for your customer?'} rows={3} />
      <div className="esev nodrag">
        <small>Pain</small>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} className={n <= sev ? 'on' : ''} onClick={() => set(id, { sev: n })}>
            🔥
          </button>
        ))}
      </div>
    </Card>
  );
}
function Benefit({ id, d, selected }: P) {
  return (
    <Card id={id} d={d} selected={selected} cls="e-benefit" a="#27c27a" b="#7ae582" w={230}>
      <Head id={id} d={d} icon="✨" def="Benefit" />
      <List
        id={id}
        d={d}
        k="items"
        def={['Save time', 'Save money', 'Feel confident']}
        add="Add benefit"
        render={() => <span className="etick">✓</span>}
      />
    </Card>
  );
}
function Offer({ id, d, selected }: P) {
  const price = num(d.price ?? 97),
    was = num(d.was ?? 197);
  const off = was > price && price > 0 ? Math.round((1 - price / was) * 100) : 0;
  return (
    <Card id={id} d={d} selected={selected} cls="e-offer" a="#ffb400" b="#ff6a3d" w={250}>
      <div className="eticket">
        <div className="estub">
          <span>OFFER</span>
        </div>
        <div className="emain">
          <InlineText className="et" value={d.label ?? 'Offer'} onSave={(v) => set(id, { label: v })} />
          <div className="eprice">
            <Line id={id} d={d} k="price" def="97" cls="p" />
            <span className="ecur">$</span>
            <s>
              <Line id={id} d={d} k="was" def="197" cls="w" />
            </s>
          </div>
          {off > 0 && <b className="esave">SAVE {off}%</b>}
          <Line id={id} d={d} k="bonus" def="" ph="+ Bonus: add what else they get" />
        </div>
      </div>
    </Card>
  );
}
function Proof({ id, d, selected }: P) {
  const stars = d.stars ?? 5;
  const name: string = d.who ?? '';
  return (
    <Card id={id} d={d} selected={selected} cls="e-proof" a="#f5b301" b="#ff8f3d" w={230}>
      <span className="eqm">“</span>
      <Area id={id} d={d} k="text" def={d.sub || 'This changed my business in 30 days.'} rows={3} cls="quote" />
      <div className="estars nodrag">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} className={n <= stars ? 'on' : ''} onClick={() => set(id, { stars: n })}>
            ★
          </button>
        ))}
      </div>
      <div className="ewho">
        <span className="eav">{(name.trim()[0] || '?').toUpperCase()}</span>
        <div>
          <Line id={id} d={d} k="who" def="" ph="Customer name" />
          <Line id={id} d={d} k="role" def="" ph="Title or result" cls="s" />
        </div>
      </div>
    </Card>
  );
}
function Objection({ id, d, selected }: P) {
  return (
    <Card id={id} d={d} selected={selected} cls="e-objection" a="#5e5ce6" b="#0a84ff" w={250}>
      <Head id={id} d={d} icon="🛡️" def="Objection answer" />
      <div className="ebub q">
        <small>Their doubt</small>
        <Area id={id} d={d} k="q" def="“It's too expensive.”" rows={2} />
      </div>
      <div className="ebub a">
        <small>Your answer</small>
        <Area id={id} d={d} k="a" def={d.sub || 'Here is why it pays for itself…'} rows={2} />
      </div>
    </Card>
  );
}
function Cta({ id, d, selected }: P) {
  const st = d.style ?? 'Glow';
  return (
    <Card id={id} d={d} selected={selected} cls={`e-cta s-${st}`} a="#00c2ff" b="#7a5cff" w={210}>
      <InlineText className="et" value={d.label ?? 'Call to action'} onSave={(v) => set(id, { label: v })} />
      <div className="ebtnwrap">
        <div className="ebtn">
          <InlineText value={d.text ?? 'Get started now'} onSave={(v) => set(id, { text: v })} />
          <i>→</i>
        </div>
      </div>
      <Chips id={id} d={d} k="style" def="Glow" opts={['Glow', 'Solid', 'Outline']} />
    </Card>
  );
}

/* journey */
function Awareness({ id, d, selected }: P) {
  return (
    <Card id={id} d={d} selected={selected} cls="e-aware" a="#00b3ff" b="#6c5cff" w={220}>
      <div className="eradar">
        <i />
        <i />
        <i />
        <b>👀</b>
      </div>
      <InlineText className="et c" value={d.label ?? 'Awareness'} onSave={(v) => set(id, { label: v })} />
      <div className="ereach">
        <Line id={id} d={d} k="reach" def="10,000" cls="n" />
        <small>people see you</small>
      </div>
    </Card>
  );
}
function AdPost({ id, d, selected }: P) {
  return (
    <Card id={id} d={d} selected={selected} cls="e-adpost" a="#1877f2" b="#e1306c" w={230}>
      <div className="eadh">
        <span className="eav">A</span>
        <div>
          <b>{d.label ?? 'Ad or post'}</b>
          <small>Sponsored</small>
        </div>
      </div>
      <Area id={id} d={d} k="text" def={d.sub || 'Write the text people read above the image.'} rows={2} />
      <div className="eadimg">
        <span>🖼️</span>
      </div>
      <div className="eadfoot">
        <InlineText value={d.head ?? 'Your headline'} onSave={(v) => set(id, { head: v })} />
        <button className="nodrag">
          <InlineText value={d.btn ?? 'Learn more'} onSave={(v) => set(id, { btn: v })} />
        </button>
      </div>
    </Card>
  );
}
function Landing({ id, d, selected }: P) {
  return (
    <Card id={id} d={d} selected={selected} cls="e-landing" a="#34c759" b="#00c2ff" w={250}>
      <div className="ebar">
        <i />
        <i />
        <i />
        <span className="eurl">
          <InlineText value={d.url ?? ''} placeholder="yoursite.com/offer" onSave={(v) => set(id, { url: v })} />
        </span>
        <button className="nodrag" title="Open this page" disabled={!d.url} onClick={() => openLink(d.url)}>
          ↗
        </button>
      </div>
      <div className="epage">
        <InlineText
          className="ehero"
          value={d.text ?? 'Your big promise goes here'}
          onSave={(v) => set(id, { text: v })}
        />
        <div className="el1" />
        <div className="el1 s" />
        <div className="ebtn sm">
          <InlineText value={d.btn ?? 'Get it now'} onSave={(v) => set(id, { btn: v })} />
        </div>
      </div>
    </Card>
  );
}
function LeadForm({ id, d, selected }: P) {
  const all = ['Name', 'Email', 'Phone', 'Company', 'Budget'];
  const on: string[] = d.fields ?? ['Name', 'Email'];
  const off = all.filter((f) => !on.includes(f));
  return (
    <Card id={id} d={d} selected={selected} cls="e-lead" a="#ff9f0a" b="#ff375f" w={220}>
      <Head id={id} d={d} icon="🧾" def="Lead form" />
      <div className="eform">
        {on.map((f) => (
          <div
            key={f}
            className="efield nodrag"
            title="Click to remove"
            onClick={() => set(id, { fields: on.filter((x) => x !== f) })}
          >
            {f}
            <i>✕</i>
          </div>
        ))}
      </div>
      {off.length > 0 && (
        <div className="ecp nodrag">
          {off.map((f) => (
            <button key={f} onClick={() => set(id, { fields: [...on, f] })}>
              ＋ {f}
            </button>
          ))}
        </div>
      )}
      <div className="ebtn sm">
        <InlineText value={d.btn ?? 'Send me the info'} onSave={(v) => set(id, { btn: v })} />
      </div>
    </Card>
  );
}
function Email({ id, d, selected }: P) {
  return (
    <Card id={id} d={d} selected={selected} cls="e-email" a="#0a84ff" b="#64d2ff" w={250}>
      <div className="eenv">
        <i>✉️</i>
        <div>
          <Line id={id} d={d} k="subject" def="Your next step is inside" ph="Subject line" cls="subj" />
          <small>To: your list · From: you</small>
        </div>
      </div>
      <Area id={id} d={d} k="text" def={d.sub || 'Hi {name},\n\nWrite the email here.'} rows={4} cls="mail" />
    </Card>
  );
}
function Chat({ id, d, selected }: P) {
  const msgs: { me: boolean; t: string }[] = d.msgs ?? [
    { me: false, t: 'Hi, is this still available?' },
    { me: true, t: 'Yes! Here is how it works…' },
    { me: false, t: 'How much is it?' },
  ];
  const put = (m: typeof msgs) => set(id, { msgs: m });
  return (
    <Card id={id} d={d} selected={selected} cls="e-chat" a="#30d158" b="#0a84ff" w={230}>
      <Head id={id} d={d} icon="💬" def="Message or chat" />
      <div className="echat">
        {msgs.map((m, i) => (
          <div key={i} className={`emsg ${m.me ? 'me' : 'you'}`}>
            <InlineText
              value={m.t}
              placeholder="Message"
              onSave={(v) => put(msgs.map((x, j) => (j === i ? { ...x, t: v } : x)))}
            />
            <span
              className="nodrag emsw"
              title="Switch sides"
              onClick={() => put(msgs.map((x, j) => (j === i ? { ...x, me: !x.me } : x)))}
            >
              ⇄
            </span>
            <span className="nodrag emsx" onClick={() => put(msgs.filter((_, j) => j !== i))}>
              ✕
            </span>
          </div>
        ))}
        <div className="etyping">
          <i />
          <i />
          <i />
        </div>
      </div>
      <button
        className="nodrag eladd"
        onClick={() => put([...msgs, { me: msgs.length % 2 === 1 ? false : true, t: '' }])}
      >
        ＋ Add message
      </button>
    </Card>
  );
}
function Application({ id, d, selected }: P) {
  return (
    <Card id={id} d={d} selected={selected} cls="e-app" a="#8e6bff" b="#c36bff" w={230}>
      <div className="eclip" />
      <Head id={id} d={d} icon="📋" def="Application" />
      <List
        id={id}
        d={d}
        k="items"
        def={['Business name', 'Monthly revenue', 'Biggest challenge']}
        add="Add question"
        render={(_, i) => <span className="enum">{i + 1}</span>}
      />
    </Card>
  );
}
function Booking({ id, d, selected }: P) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    times = ['9:00', '11:00', '2:00', '4:00'];
  const day: string = d.day ?? '',
    time: string = d.time ?? '';
  return (
    <Card id={id} d={d} selected={selected} cls="e-book" a="#ff453a" b="#ff9f0a" w={240}>
      <Head id={id} d={d} icon="📅" def="Booking" />
      <div className="ecp nodrag">
        {days.map((x) => (
          <button key={x} className={day === x ? 'on' : ''} onClick={() => set(id, { day: day === x ? '' : x })}>
            {x}
          </button>
        ))}
      </div>
      <div className="ecp nodrag">
        {times.map((x) => (
          <button key={x} className={time === x ? 'on' : ''} onClick={() => set(id, { time: time === x ? '' : x })}>
            {x}
          </button>
        ))}
      </div>
      <small className="econf">{day && time ? `Call booked: ${day} ${time}` : 'Pick a day and a time'}</small>
    </Card>
  );
}
function Checkout({ id, d, selected }: P) {
  const lines: { n: string; p: string }[] = d.lines ?? [
    { n: 'Main product', p: '97' },
    { n: 'Order bump', p: '27' },
  ];
  const put = (l: typeof lines) => set(id, { lines: l });
  const total = lines.reduce((s, l) => s + num(l.p), 0);
  return (
    <Card id={id} d={d} selected={selected} cls="e-check" a="#00c7be" b="#30d158" w={230}>
      <Head id={id} d={d} icon="🛒" def="Checkout" />
      <div className="ecart">
        {lines.map((l, i) => (
          <div key={i} className="ecl">
            <InlineText
              value={l.n}
              placeholder="Item"
              onSave={(v) => put(lines.map((x, j) => (j === i ? { ...x, n: v } : x)))}
            />
            <b>
              <InlineText
                value={l.p}
                placeholder="0"
                onSave={(v) => put(lines.map((x, j) => (j === i ? { ...x, p: v } : x)))}
              />
            </b>
            <button className="nodrag elx" onClick={() => put(lines.filter((_, j) => j !== i))}>
              ✕
            </button>
          </div>
        ))}
      </div>
      <button className="nodrag eladd" onClick={() => put([...lines, { n: '', p: '' }])}>
        ＋ Add item
      </button>
      <div className="etotal">
        <span>Total</span>
        <b>${total.toLocaleString('en', { maximumFractionDigits: 2 })}</b>
      </div>
    </Card>
  );
}
function Payment({ id, d, selected }: P) {
  const paid = !!d.paid;
  return (
    <Card id={id} d={d} selected={selected} cls={`e-pay ${paid ? 'paid' : ''}`} a="#6e5cff" b="#00c2ff" w={240}>
      <div className="ecard">
        <span className="echip" />
        <div className="ecamt">
          <i>$</i>
          <Line id={id} d={d} k="amt" def="97" cls="n" />
        </div>
        <small>{d.method ?? 'Card'} payment</small>
        {paid && <b className="epaid">PAID ✓</b>}
      </div>
      <Chips id={id} d={d} k="method" def="Card" opts={['Card', 'Bank', 'Cash on delivery', 'Wallet']} />
      <button className="nodrag ebtn sm" onClick={() => set(id, { paid: !paid })}>
        {paid ? '↺ Mark unpaid' : '✓ Mark as paid'}
      </button>
    </Card>
  );
}
function Delivery({ id, d, selected }: P) {
  const steps = ['Packed', 'Shipped', 'On the way', 'Delivered'];
  const st = d.step ?? 1;
  return (
    <Card id={id} d={d} selected={selected} cls="e-deliv" a="#ff9f0a" b="#34c759" w={260}>
      <Head id={id} d={d} icon="📦" def="Product delivery" />
      <div className="etrack nodrag">
        <div className="eline">
          <i style={{ width: `${(st / (steps.length - 1)) * 100}%` }} />
        </div>
        <span className="etruck" style={{ left: `${(st / (steps.length - 1)) * 100}%` }}>
          {st === 3 ? '🏠' : '🚚'}
        </span>
        {steps.map((s, i) => (
          <button
            key={s}
            className={i <= st ? 'on' : ''}
            style={{ left: `${(i / (steps.length - 1)) * 100}%` }}
            onClick={() => set(id, { step: i })}
            title={s}
          >
            {i < st ? '✓' : i + 1}
          </button>
        ))}
      </div>
      <div className="esteps">
        {steps.map((s, i) => (
          <span key={s} className={i === st ? 'on' : ''}>
            {s}
          </span>
        ))}
      </div>
    </Card>
  );
}
function FollowUp({ id, d, selected }: P) {
  const days: string[] = d.days ?? ['Day 1', 'Day 3', 'Day 7'];
  const chans = ['Email', 'SMS', 'WhatsApp', 'Call'];
  const ch: string[] = d.chans ?? ['Email'];
  return (
    <Card id={id} d={d} selected={selected} cls="e-follow" a="#bf5af2" b="#ff375f" w={240}>
      <div className="eloop">
        <i>🔁</i>
        <InlineText className="et" value={d.label ?? 'Follow-up'} onSave={(v) => set(id, { label: v })} />
      </div>
      <div className="etl">
        {days.map((x, i) => (
          <div key={i} className="etld">
            <b>{i + 1}</b>
            <InlineText value={x} onSave={(v) => set(id, { days: days.map((y, j) => (j === i ? v : y)) })} />
          </div>
        ))}
        <button className="nodrag eladd s" onClick={() => set(id, { days: [...days, `Day ${(days.length + 1) * 3}`] })}>
          ＋
        </button>
      </div>
      <div className="ecp nodrag">
        {chans.map((c) => (
          <button
            key={c}
            className={ch.includes(c) ? 'on' : ''}
            onClick={() => set(id, { chans: ch.includes(c) ? ch.filter((x) => x !== c) : [...ch, c] })}
          >
            {c}
          </button>
        ))}
      </div>
    </Card>
  );
}

/* audience */
function Audience({ id, d, selected }: P) {
  return (
    <Card id={id} d={d} selected={selected} cls="e-aud" a="#64d2ff" b="#5e5ce6" w={240}>
      <div className="eper">
        <span className="eav big">👤</span>
        <div>
          <InlineText className="et" value={d.label ?? 'Audience'} onSave={(v) => set(id, { label: v })} />
          <div className="emeta">
            <Line id={id} d={d} k="age" def="25–40" cls="s" />
            <Line id={id} d={d} k="loc" def="" ph="Location" cls="s" />
          </div>
        </div>
      </div>
      <small className="elab">Interests</small>
      <List id={id} d={d} k="items" def={['Entrepreneurship', 'Online business']} add="Add interest" />
    </Card>
  );
}
function Segment({ id, d, selected }: P) {
  const pct = d.pct ?? 35;
  return (
    <Card id={id} d={d} selected={selected} cls="e-seg" a="#30d158" b="#0a84ff" w={240}>
      <div className="eseg">
        <div className="edonut" style={{ ['--p' as any]: pct + '%' }}>
          <b>{pct}%</b>
        </div>
        <div>
          <InlineText className="et" value={d.label ?? 'Customer segment'} onSave={(v) => set(id, { label: v })} />
          <Line id={id} d={d} k="size" def="2,400" cls="n s" />
          <small>people</small>
        </div>
      </div>
      <input
        type="range"
        className="nodrag esl"
        min={1}
        max={100}
        value={pct}
        onChange={(e) => set(id, { pct: Number(e.target.value) })}
        aria-label="Share of audience"
      />
      <List id={id} d={d} k="items" def={['Bought before']} add="Add rule" />
    </Card>
  );
}
function Retarget({ id, d, selected }: P) {
  return (
    <Card id={id} d={d} selected={selected} cls="e-ret" a="#ff375f" b="#ff9f0a" w={230}>
      <div className="eret">
        <div className="ebull">
          <i />
          <i />
          <i />
          <b>🎯</b>
        </div>
        <div>
          <InlineText className="et" value={d.label ?? 'Retargeting group'} onSave={(v) => set(id, { label: v })} />
          <Area id={id} d={d} k="text" def={d.sub || 'Visited the page but did not buy'} rows={2} />
        </div>
      </div>
      <Chips id={id} d={d} k="win" def="30 days" opts={['7 days', '14 days', '30 days', '90 days']} />
    </Card>
  );
}
function Influencer({ id, d, selected }: P) {
  return (
    <Card id={id} d={d} selected={selected} cls="e-inf" a="#ff2d92" b="#ffb400" w={240}>
      <div className="eban" />
      <div className="einf">
        <span className="eav big">★</span>
        <div>
          <Line id={id} d={d} k="handle" def="@creator" cls="h" />
          <InlineText
            className="et"
            value={d.label ?? 'Influencer or affiliate'}
            onSave={(v) => set(id, { label: v })}
          />
        </div>
      </div>
      <div className="estat">
        <div>
          <Line id={id} d={d} k="fol" def="120K" cls="n s" />
          <small>followers</small>
        </div>
        <div>
          <Line id={id} d={d} k="fee" def="$300" cls="n s" />
          <small>per post</small>
        </div>
        <div>
          <Line id={id} d={d} k="eng" def="4.2%" cls="n s" />
          <small>engagement</small>
        </div>
      </div>
    </Card>
  );
}

/* goals & metrics */
function TextPost({ id, d, selected }: P) {
  const t: string = d.text ?? d.sub ?? '';
  return (
    <Card id={id} d={d} selected={selected} cls="e-tpost" a="#1d9bf0" b="#7a5cff" w={240}>
      <div className="eadh">
        <span className="eav">T</span>
        <div>
          <InlineText value={d.label ?? 'Text post'} onSave={(v) => set(id, { label: v })} />
          <small>@yourbrand · now</small>
        </div>
      </div>
      <Area
        id={id}
        d={d}
        k="text"
        def={d.sub || 'Write the post exactly as people will read it…'}
        rows={4}
        cls="post"
      />
      <div className="epfoot">
        <span>💬 🔁 ♡ ↗</span>
        <small className={t.length > 280 ? 'over' : ''}>{t.length}/280</small>
      </div>
    </Card>
  );
}
function Poll({ id, d, selected }: P) {
  const opts: { t: string; v: number }[] = d.opts ?? [
    { t: 'Option one', v: 4 },
    { t: 'Option two', v: 2 },
  ];
  const put = (o: typeof opts) => set(id, { opts: o });
  const total = opts.reduce((s, o) => s + o.v, 0) || 1;
  return (
    <Card id={id} d={d} selected={selected} cls="e-poll" a="#5e5ce6" b="#ff375f" w={240}>
      <Head id={id} d={d} icon="📊" def="Poll" />
      <Area id={id} d={d} k="q" def={d.sub || 'Ask your audience a question…'} rows={2} cls="big" />
      {opts.map((o, i) => {
        const p = Math.round((o.v / total) * 100);
        return (
          <div
            key={i}
            className="epo nodrag"
            onClick={() => put(opts.map((x, j) => (j === i ? { ...x, v: x.v + 1 } : x)))}
            title="Click to add a test vote"
          >
            <i style={{ width: p + '%' }} />
            <InlineText
              value={o.t}
              placeholder="Option"
              onSave={(v) => put(opts.map((x, j) => (j === i ? { ...x, t: v } : x)))}
            />
            <b>{p}%</b>
            <button
              className="elx"
              onClick={(e) => {
                e.stopPropagation();
                put(opts.filter((_, j) => j !== i));
              }}
            >
              ✕
            </button>
          </div>
        );
      })}
      {opts.length < 5 && (
        <button className="nodrag eladd" onClick={() => put([...opts, { t: '', v: 1 }])}>
          ＋ Add option
        </button>
      )}
    </Card>
  );
}

/** 56 pale note colours: 14 hues in four soft tints */
export const NOTE_COLORS: string[] = [
  ...[48, 38, 18, 350, 330, 300, 270, 245, 215, 190, 170, 140, 110, 75].flatMap((h) =>
    [
      [92, 88],
      [85, 82],
      [70, 90],
      [55, 94],
    ].map(([sat, l]) => `hsl(${h} ${sat}% ${l}%)`),
  ),
];
export const NOTE_FONTS: [string, string][] = [
  ['Handwriting', '"Segoe Print","Bradley Hand","Comic Sans MS",cursive'],
  ['Ink', '"Ink Free","Segoe Script","Brush Script MT",cursive'],
  ['Marker', '"Segoe Script","Marker Felt","Comic Sans MS",cursive'],
  ['Typewriter', '"Courier New",Courier,monospace'],
  ['Serif', 'Georgia,"Times New Roman",serif'],
  ['Clean', 'system-ui,"Segoe UI",sans-serif'],
  ['Bold', 'Impact,"Arial Black",sans-serif'],
  ['Mono', 'Consolas,"Cascadia Mono",monospace'],
];
export const NOTE_SHAPES: [string, string][] = [
  ['square', 'Square'],
  ['curl', 'Curled corner'],
  ['cut', 'Cut corners'],
  ['torn', 'Torn edge'],
  ['grunge', 'Grunge'],
  ['stack', 'Stack of papers'],
  ['round', 'Round'],
];
function Sticky({ id, d, selected }: P) {
  const [pick, setPick] = useState(false);
  const [edit, setEdit] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const down = useRef<{ x: number; y: number; sel: boolean } | null>(null);
  const col: string = d.nc ?? NOTE_COLORS[0];
  const fs: number = d.fs ?? 15;
  const rot: number = d.rot ?? 0;
  const font = (NOTE_FONTS.find((f) => f[0] === d.font) ?? NOTE_FONTS[0])[1];
  const shape: string = d.shape ?? 'square';
  useEffect(() => {
    if (!selected) {
      setEdit(false);
      setPick(false);
    }
  }, [selected]);
  const startEdit = () => {
    setEdit(true);
    setTimeout(() => {
      const t = ta.current;
      if (t) {
        t.focus();
        t.setSelectionRange(t.value.length, t.value.length);
      }
    }, 0);
  };
  const rotateDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const r = paper.current!.getBoundingClientRect();
    const cx = r.left + r.width / 2,
      cy = r.top + r.height / 2;
    const mv = (ev: PointerEvent) => {
      let a = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
      if (a > 180) a -= 360;
      if (Math.abs(a) < 6) a = 0;
      set(id, { rot: Math.round(a) });
    };
    const up = () => {
      el.removeEventListener('pointermove', mv);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    el.addEventListener('pointermove', mv);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };
  return (
    <div className={`stk sh-${shape} ${selected ? 'sel' : ''}`}>
      <NodeResizer
        isVisible={selected}
        minWidth={110}
        minHeight={90}
        color="#b08900"
        handleClassName="stkgrip"
        lineClassName="stkline"
      />
      <div className="stkwrap" style={{ transform: `rotate(${rot}deg)` }}>
        {shape === 'stack' && (
          <>
            <i className="stkunder u1" style={{ background: col }} />
            <i className="stkunder u2" style={{ background: col }} />
            <i className="stkunder u3" style={{ background: col }} />
          </>
        )}
        <div
          ref={paper}
          className="stkpaper"
          style={{ background: col }}
          onPointerDown={(e) => {
            down.current = { x: e.clientX, y: e.clientY, sel: !!selected };
          }}
          onPointerUp={(e) => {
            const dn = down.current;
            down.current = null;
            if (dn && dn.sel && !edit && Math.hypot(e.clientX - dn.x, e.clientY - dn.y) < 5) startEdit();
          }}
          onDoubleClick={() => {
            if (!edit) startEdit();
          }}
        >
          {shape === 'curl' && <i className="stkfold" />}
          {(shape === 'square' || shape === 'cut' || shape === 'stack') && <i className="stktape" />}
          {shape === 'grunge' && <i className="stkgrain" />}
          <textarea
            ref={ta}
            className={`stktx nowheel ${edit ? 'nodrag' : ''}`}
            readOnly={!edit}
            style={{ fontSize: fs, fontFamily: font, pointerEvents: edit ? 'auto' : 'none' }}
            value={d.text ?? ''}
            placeholder={selected ? 'Tap again to write…' : 'Write a note…'}
            onChange={(e) => set(id, { text: e.target.value })}
            onBlur={() => setEdit(false)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') (e.target as HTMLElement).blur();
            }}
          />
        </div>
        <button
          className="nodrag stkmenu"
          aria-label="Menu"
          onClick={(e) => {
            e.stopPropagation();
            useMenu.getState().open({ id, x: e.clientX, y: e.clientY });
          }}
        >
          ⋯
        </button>
      </div>
      <Sides />
      {selected && (
        <button
          className="nodrag nopan stkrot"
          title="Drag to turn"
          aria-label="Rotate"
          onPointerDown={rotateDown}
          onDoubleClick={(e) => {
            e.stopPropagation();
            set(id, { rot: 0 });
          }}
        >
          ↻
        </button>
      )}
      {selected && (
        <div className="stkbar nodrag nopan">
          <div className="stkrow">
            <button title="Write" onClick={startEdit}>
              ✎
            </button>
            <select title="Font" value={d.font ?? 'Handwriting'} onChange={(e) => set(id, { font: e.target.value })}>
              {NOTE_FONTS.map(([n]) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <button title="Smaller text" onClick={() => set(id, { fs: Math.max(9, fs - 1) })}>
              A−
            </button>
            <button title="Bigger text" onClick={() => set(id, { fs: Math.min(48, fs + 2) })}>
              A+
            </button>
            <button title="Tilt left" onClick={() => set(id, { rot: Math.max(-180, rot - 5) })}>
              ⟲
            </button>
            <button title="Straight" onClick={() => set(id, { rot: 0 })}>
              ▭
            </button>
            <button title="Tilt right" onClick={() => set(id, { rot: Math.min(180, rot + 5) })}>
              ⟳
            </button>
            <button className="sw" title="Colour" style={{ background: col }} onClick={() => setPick(!pick)} />
          </div>
          <div className="stkrow">
            {NOTE_SHAPES.map(([k, t]) => (
              <button
                key={k}
                title={t}
                className={`stkshape ${shape === k ? 'on' : ''}`}
                onClick={() => set(id, { shape: k })}
              >
                <i className={`sp-${k}`} />
              </button>
            ))}
          </div>
        </div>
      )}
      {selected && pick && (
        <div className="stkpal nodrag nopan nowheel">
          {NOTE_COLORS.map((c) => (
            <button
              key={c}
              className={c === col ? 'on' : ''}
              style={{ background: c }}
              onClick={() => set(id, { nc: c })}
            />
          ))}
        </div>
      )}
      <NodeExtras id={id} d={d} />
    </div>
  );
}

export const ELEMENT_UI: Record<string, ComponentType<P>> = {
  hook: Hook,
  problem: Problem,
  benefit: Benefit,
  offer: Offer,
  proof: Proof,
  objection: Objection,
  cta: Cta,
  awareness: Awareness,
  adPost: AdPost,
  landing: Landing,
  leadForm: LeadForm,
  email: Email,
  chat: Chat,
  application: Application,
  booking: Booking,
  checkout: Checkout,
  payment: Payment,
  delivery: Delivery,
  followUp: FollowUp,
  audience: Audience,
  segment: Segment,
  retarget: Retarget,
  influencer: Influencer,
  textPost: TextPost,
  poll: Poll,
  sticky: Sticky,
};
