import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { db, type Campaign, type Snap } from './db';
import { uid } from './db';

/** safety copies: a campaign is copied here before any sync can replace it, and every few minutes while you work */
export async function snap(c: Campaign | undefined, why: string, force = true) {
  if (!c) return;
  try {
    const last = await db.history.where('cid').equals(c.id).last();
    if (last && last.data.updatedAt === c.updatedAt && last.n === c.nodes.length) return;
    if (!force && last && Date.now() - last.t < 180000) return;
    await db.history.add({ cid: c.id, name: c.name, t: Date.now(), n: c.nodes.length, why, data: structuredClone(c) });
    const ids = (await db.history.where('cid').equals(c.id).primaryKeys()) as number[];
    if (ids.length > 40) await db.history.bulkDelete(ids.slice(0, ids.length - 40));
  } catch {
    /* safety copies must never break saving */
  }
}

export function HistoryButton({ onChange }: { onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Snap[]>([]);
  useEffect(() => {
    if (open)
      db.history
        .orderBy('t')
        .reverse()
        .limit(120)
        .toArray()
        .then(setRows)
        .catch(() => setRows([]));
  }, [open]);
  const restore = async (r: Snap) => {
    const c: Campaign = {
      ...structuredClone(r.data),
      id: uid(),
      name: `${r.name} (restored ${format(r.t, 'd MMM HH:mm')})`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await db.campaigns.put(c);
    onChange();
    setOpen(false);
    alert('Done. A new copy was added to your list: "' + c.name + '". Your other campaigns were not touched.');
  };
  return (
    <>
      <button className="btn" title="Bring back an earlier version of a campaign" onClick={() => setOpen(true)}>
        History
      </button>
      {open && (
        <div className="histback" onClick={() => setOpen(false)}>
          <div className="histbox" onClick={(e) => e.stopPropagation()}>
            <div className="histhead">
              <b>Earlier versions</b>
              <button className="btn" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
            <p className="muted">
              Saved automatically while you work and before every sync. Tap one to get it back as a new copy (nothing is
              overwritten).
            </p>
            <div className="histlist">
              {rows.length === 0 && <p className="muted">Nothing saved yet. It starts filling as you work.</p>}
              {rows.map((r) => (
                <button key={r.id} className="histrow" onClick={() => restore(r)}>
                  <b>{r.name}</b>
                  <span>
                    {format(r.t, 'd MMM, HH:mm')} · {r.n} items · {r.why}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
