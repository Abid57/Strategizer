import { useState } from 'react';
import { NodeResizer } from '@xyflow/react';
import { useStore } from './store';

type L = { id: string; url: string; title?: string };
const uid = () => Math.random().toString(36).slice(2, 9);
export const fixUrl = (u: string) => {
  const t = u.trim();
  if (!t) return '';
  if (/^(https?:|mailto:|tel:)/i.test(t)) return t;
  return 'https://' + t.replace(/^\/+/, '');
};
const host = (u: string) => {
  try {
    return new URL(fixUrl(u)).hostname.replace(/^www\./, '');
  } catch {
    return u;
  }
};

/** link card: paste links, then tap one to open it in a new tab. works the same on phone and laptop. */
export function LinkNode({ id, d, selected }: { id: string; d: any; selected: boolean }) {
  const links: L[] = d.links ?? [];
  const [txt, setTxt] = useState(''),
    [edit, setEdit] = useState<string | null>(null);
  const set = (l: L[]) => useStore.getState().updateData(id, { links: l });
  const cur = (): L[] => (useStore.getState().nodes.find((n) => n.id === id)?.data as any)?.links ?? [];
  const add = () => {
    const parts = txt.split(/[\s,]+/).filter(Boolean);
    if (!parts.length) return;
    set([...cur(), ...parts.map((u) => ({ id: uid(), url: fixUrl(u) }))]);
    setTxt('');
  };
  return (
    <div className={`lnk ${selected ? 'sel' : ''}`}>
      <NodeResizer isVisible={selected} minWidth={240} minHeight={140} color="#0a84ff" />
      <div className="lnkh">
        🔗 <b>{d.label || 'Links'}</b>
        <span>{links.length}</span>
      </div>
      <div className="lnkl nodrag nowheel">
        {links.map((l) => (
          <div className="lnkr" key={l.id}>
            {edit === l.id ? (
              <div className="lnke">
                <input
                  value={l.title ?? ''}
                  placeholder="Name (optional)"
                  onChange={(e) => set(cur().map((x) => (x.id === l.id ? { ...x, title: e.target.value } : x)))}
                />
                <input
                  value={l.url}
                  placeholder="https://…"
                  onChange={(e) => set(cur().map((x) => (x.id === l.id ? { ...x, url: e.target.value } : x)))}
                  onBlur={() => set(cur().map((x) => (x.id === l.id ? { ...x, url: fixUrl(x.url) } : x)))}
                />
                <button onClick={() => setEdit(null)}>Done</button>
              </div>
            ) : (
              <>
                <a
                  className="lnka"
                  href={fixUrl(l.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  title={fixUrl(l.url)}
                >
                  <img
                    src={`https://www.google.com/s2/favicons?domain=${host(l.url)}&sz=64`}
                    alt=""
                    onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')}
                  />
                  <span>
                    <b>{l.title || host(l.url)}</b>
                    <i>{host(l.url)}</i>
                  </span>
                  <em>↗</em>
                </a>
                <button className="lnkb" title="Edit" onClick={() => setEdit(l.id)}>
                  ✎
                </button>
                <button className="lnkb" title="Remove" onClick={() => set(cur().filter((x) => x.id !== l.id))}>
                  ✕
                </button>
              </>
            )}
          </div>
        ))}
      </div>
      <div className="lnkadd nodrag">
        <input
          value={txt}
          placeholder="Paste a link…"
          onChange={(e) => setTxt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') add();
          }}
          onPaste={() => setTimeout(() => undefined, 0)}
        />
        <button onClick={add}>Add</button>
      </div>
    </div>
  );
}
