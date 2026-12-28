import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NodeResizer } from '@xyflow/react';
import { NodeExtras, Sides, useMenu } from './nodes';
import { useStore } from './store';
import { AYAH_MS, AYAT, ayahIndex, type Ayah } from './ayat';

const words = (t: string, base: number, step: number) =>
  t.split(' ').map((w, i) => (
    <span key={i} className="aw" style={{ animationDelay: `${base + i * step}ms` }}>
      {w}&nbsp;
    </span>
  ));

/** a living ayah card: it changes every five minutes, each word fades in out of golden light, and a thin line shows the time left */
export function AyahNode({ id, d, selected }: { id: string; d: any; selected: boolean }) {
  const [now, setNow] = useState(Date.now());
  const [edit, setEdit] = useState(false);
  const slot = Math.floor(now / AYAH_MS);
  useEffect(() => {
    const t = setTimeout(() => setNow(Date.now()), AYAH_MS - (Date.now() % AYAH_MS) + 50);
    return () => clearTimeout(t);
  }, [slot]);
  const set = (p: any) => useStore.getState().updateData(id, p);
  const shift = d.shift ?? 0;
  const idx = ayahIndex(now, shift);
  const pinned: Ayah | undefined = d.custom;
  const a: Ayah = pinned ?? AYAT[idx];
  const key = pinned ? 'pin' + (pinned.ar || '').length : idx + ':' + slot;
  const [draft, setDraft] = useState<Ayah>(a);
  const elapsed = (now % AYAH_MS) / 1000;
  const v = d.variant ?? 0,
    shape = d.shape ?? 'card';
  const box = useRef<HTMLDivElement>(null),
    body = useRef<HTMLDivElement>(null);
  // shrink the text a little when the card is made small or very wide, so it always fits
  useLayoutEffect(() => {
    const fit = () => {
      const b = body.current,
        c = box.current;
      if (!b || !c) return;
      b.style.setProperty('--fit', '1');
      const k = Math.min(
        2.2,
        (c.clientHeight * 0.86) / Math.max(1, b.offsetHeight),
        (c.clientWidth * 0.9) / Math.max(1, b.offsetWidth),
      );
      b.style.setProperty('--fit', String(Math.max(0.35, k)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (box.current) ro.observe(box.current);
    const t = setTimeout(fit, 2600);
    return () => {
      ro.disconnect();
      clearTimeout(t);
    };
  }, [key, edit]);
  const step = (n: number) => {
    setNow(Date.now());
    set({ shift: shift + 7 * n, custom: undefined });
  };
  return (
    <div className={`ayw ${selected ? 'sel' : ''}`}>
      <NodeResizer
        isVisible={selected}
        minWidth={170}
        minHeight={120}
        color="#e6c35c"
        lineClassName="aygrip"
        handleClassName="aycorner"
      />
      <Sides />
      <NodeExtras id={id} d={d} />
      <div ref={box} className={`ayah v${v} sh-${shape}`}>
        {v === 0 && (
          <div className="aystars" aria-hidden>
            <svg viewBox="-50 -50 100 100" className="ays a1">
              <g fill="none" stroke="currentColor" strokeWidth=".5">
                <rect x="-30" y="-30" width="60" height="60" />
                <rect x="-30" y="-30" width="60" height="60" transform="rotate(45)" />
                <circle r="42" />
                <circle r="22" />
              </g>
            </svg>
            <svg viewBox="-50 -50 100 100" className="ays a2">
              <g fill="none" stroke="currentColor" strokeWidth=".4">
                <rect x="-24" y="-24" width="48" height="48" transform="rotate(22.5)" />
                <rect x="-24" y="-24" width="48" height="48" transform="rotate(67.5)" />
              </g>
            </svg>
          </div>
        )}
        <div className="aymotes" aria-hidden>
          {Array.from({ length: 14 }, (_, i) => (
            <i
              key={i}
              style={{
                ['--i' as any]: i,
                ...(v === 1 ? { left: `${(i * 37 + 11) % 96}%`, top: `${(i * 53 + 7) % 88}%` } : {}),
              }}
            />
          ))}
        </div>
        {v === 1 && (
          <>
            <svg className="aymoon" viewBox="0 0 24 24" aria-hidden>
              <path fill="currentColor" d="M20 14.5A8.5 8.5 0 119.5 4a7 7 0 0010.5 10.5z" />
            </svg>
            <i className="ayshoot" />
            <i className="ayshoot b" />
          </>
        )}
        {v === 2 && (
          <>
            <i className="aycor tl" />
            <i className="aycor tr" />
            <i className="aycor bl" />
            <i className="aycor br" />
            <i className="ayframe" />
          </>
        )}
        {v === 3 && (
          <>
            <svg className="ayrose" viewBox="-50 -50 100 100" aria-hidden>
              <g fill="none" stroke="currentColor" strokeWidth=".6">
                {[0, 22.5, 45, 67.5].map((r) => (
                  <rect key={r} x="-26" y="-26" width="52" height="52" transform={`rotate(${r})`} />
                ))}
                <circle r="34" />
                <circle r="20" />
              </g>
            </svg>
            <i className="ayframe" />
            <i className="ayframe in" />
          </>
        )}
        {v === 4 && (
          <>
            <i className="aysun" />
            <svg className="aycity" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden>
              <path
                fill="currentColor"
                d="M0 60V46h14V30l3-8 3 8v16h10v-9c0-9 8-14 14-20 6 6 14 11 14 20v9h12V20l3-14 3 14v26h14V44c0-14 12-20 18-30 6 10 18 16 18 30v2h8V30l3-8 3 8v16h10V28l3-9 3 9v18h14V40c0-8 7-12 11-18 4 6 11 10 11 18v6h6V60z"
              />
            </svg>
          </>
        )}
        <div className="aydots nodrag">
          {[0, 1, 2, 3, 4].map((i) => (
            <button
              key={i}
              className={i === v ? 'on' : ''}
              title={['Emerald mihrab', 'Night sky', 'Manuscript', 'Royal gold', 'Sunset mosque'][i]}
              aria-label={`Style ${i + 1}`}
              onClick={() => set({ variant: i })}
            />
          ))}
        </div>
        <button
          className="nodrag kebab aymenu"
          aria-label="Menu"
          onClick={(e) => {
            e.stopPropagation();
            useMenu.getState().open({ id, x: e.clientX, y: e.clientY });
          }}
        >
          ⋯
        </button>
        {edit ? (
          <div className="ayin">
            <div className="ayedit nodrag nowheel">
              <textarea
                dir="rtl"
                className="ar"
                rows={2}
                value={draft.ar}
                placeholder="Arabic"
                onChange={(e) => setDraft({ ...draft, ar: e.target.value })}
                onKeyDown={(e) => e.stopPropagation()}
              />
              <textarea
                dir="rtl"
                className="ur"
                rows={2}
                value={draft.ur}
                placeholder="Urdu translation"
                onChange={(e) => setDraft({ ...draft, ur: e.target.value })}
                onKeyDown={(e) => e.stopPropagation()}
              />
              <textarea
                rows={2}
                value={draft.en}
                placeholder="English translation"
                onChange={(e) => setDraft({ ...draft, en: e.target.value })}
                onKeyDown={(e) => e.stopPropagation()}
              />
              <input
                value={draft.ref}
                placeholder="Reference, e.g. Ash-Sharh 94:6"
                onChange={(e) => setDraft({ ...draft, ref: e.target.value })}
                onKeyDown={(e) => e.stopPropagation()}
              />
              <div className="ayrow">
                <button
                  onClick={() => {
                    set({ custom: draft });
                    setEdit(false);
                  }}
                >
                  Pin this ayah
                </button>
                <button onClick={() => setEdit(false)}>Cancel</button>
              </div>
            </div>
          </div>
        ) : (
          <div className="ayin">
            <div className="aybody" key={key} ref={body}>
              <div className="ayar" dir="rtl" lang="ar">
                {words(a.ar, 150, 170)}
              </div>
              <div className="aydiv">
                <i />
                <b>✦</b>
                <i />
              </div>
              <div className="ayur" dir="rtl" lang="ur">
                {words(a.ur, 900, 90)}
              </div>
              <div className="ayen">{words(a.en, 1400, 55)}</div>
              <div className="ayref">{a.ref}</div>
            </div>
          </div>
        )}
        {!edit && (
          <div className="aytools nodrag">
            <button title="Previous ayah" onClick={() => step(-1)}>
              ‹
            </button>
            <button
              title="Edit or write your own ayah"
              onClick={() => {
                setDraft(a);
                setEdit(true);
              }}
            >
              ✎
            </button>
            {pinned && (
              <button title="Back to the changing ayat" onClick={() => set({ custom: undefined })}>
                ↺
              </button>
            )}
            <button title="Next ayah" onClick={() => step(1)}>
              ›
            </button>
            <span className="sp" />
            {(
              [
                ['card', '▭', 'Rounded card'],
                ['arch', '⛩', 'Mihrab arch'],
                ['circle', '◯', 'Circle'],
                ['pill', '⬭', 'Pill'],
                ['sharp', '▢', 'Sharp corners'],
              ] as const
            ).map(([k, ic, t]) => (
              <button key={k} className={shape === k ? 'on' : ''} title={t} onClick={() => set({ shape: k })}>
                {ic}
              </button>
            ))}
          </div>
        )}
        {!pinned && (
          <div className="aytime" key={'t' + slot}>
            <i style={{ animationDuration: `${AYAH_MS / 1000}s`, animationDelay: `-${elapsed}s` }} />
          </div>
        )}
      </div>
    </div>
  );
}
