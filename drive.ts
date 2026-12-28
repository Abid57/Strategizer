import { snap } from './history';
import { PREVIEW_MIN, makePreview } from './preview';
import { db, type AssetRec, type Campaign, type Strategy } from './db';

/** google Drive sync. everything lives in one "Strategizer" folder of the person's own Drive (scope drive.file: the app only sees what it made). */
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3';
const UP = 'https://www.googleapis.com/upload/drive/v3';
export const DEFAULT_CID = '729566294145-gnhgnmh3kaqgtqqmigba4nn090vkpqfu.apps.googleusercontent.com';
export const getClientId = () => localStorage.getItem('stz-gcid') || DEFAULT_CID;
export const setClientId = (v: string) => localStorage.setItem('stz-gcid', v.trim());
export const driveOn = () => localStorage.getItem('stz-drive') === '1';

let token = '';
let expiry = 0;
let tc: any = null;
let folderId = '';
try {
  const o = JSON.parse(localStorage.getItem('stz-tok') || 'null');
  if (o && o.exp > Date.now() + 60000) {
    token = o.t;
    expiry = o.exp;
  }
} catch {
  /* ignore */
}
type Map1 = Record<string, { fileId: string; t: number; rt?: number }>;
const loadMap = (): Map1 => {
  try {
    return JSON.parse(localStorage.getItem('stz-dmap') || '{}');
  } catch {
    return {};
  }
};
const saveMap = (m: Map1) => localStorage.setItem('stz-dmap', JSON.stringify(m));

function gsi(): Promise<void> {
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = () => res();
    s.onerror = () => rej(new Error('Could not reach Google (check internet).'));
    document.head.appendChild(s);
  });
}
/** asks Google for a one-hour access token. the first time it shows the sign-in window. */
export async function signIn(interactive = true): Promise<string> {
  if (token && Date.now() < expiry - 60000) return token;
  const cid = getClientId();
  if (!cid) throw new Error('Paste your Google client ID first.');
  await gsi();
  return new Promise((res, rej) => {
    tc = (window as any).google.accounts.oauth2.initTokenClient({
      client_id: cid,
      scope: SCOPE,
      callback: (r: any) => {
        if (r.error) return rej(new Error(r.error_description || r.error));
        token = r.access_token;
        expiry = Date.now() + (r.expires_in || 3600) * 1000;
        localStorage.setItem('stz-drive', '1');
        localStorage.setItem('stz-tok', JSON.stringify({ t: token, exp: expiry }));
        res(token);
      },
      error_callback: (e: any) => rej(new Error(e?.type || 'Sign-in cancelled')),
    });
    tc.requestAccessToken({ prompt: interactive ? (driveOn() ? '' : 'consent') : '' });
  });
}
export function signOut() {
  localStorage.removeItem('stz-tok');
  token = '';
  expiry = 0;
  folderId = '';
  localStorage.removeItem('stz-drive');
  localStorage.removeItem('stz-dmap');
}

async function api(path: string, init: RequestInit = {}, base = API): Promise<Response> {
  const t = await signIn(false);
  const r = await fetch(base + path, { ...init, headers: { ...(init.headers || {}), Authorization: 'Bearer ' + t } });
  if (!r.ok) throw new Error(`Drive ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return r;
}
async function folder(): Promise<string> {
  if (folderId) return folderId;
  const q = encodeURIComponent(
    "name='Strategizer' and mimeType='application/vnd.google-apps.folder' and trashed=false",
  );
  const j = await (await api(`/files?q=${q}&fields=files(id)`)).json();
  if (j.files?.[0]) return (folderId = j.files[0].id);
  const c = await (
    await api('/files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Strategizer', mimeType: 'application/vnd.google-apps.folder' }),
    })
  ).json();
  return (folderId = c.id);
}
type Remote = { id: string; name: string; modifiedTime: string };
async function listRemote(): Promise<Remote[]> {
  const f = await folder();
  const out: Remote[] = [];
  let page = '';
  do {
    const q = encodeURIComponent(`'${f}' in parents and trashed=false`);
    const j = await (
      await api(
        `/files?q=${q}&pageSize=1000&fields=nextPageToken,files(id,name,modifiedTime)${page ? '&pageToken=' + page : ''}`,
      )
    ).json();
    out.push(...j.files);
    page = j.nextPageToken || '';
  } while (page);
  return out;
}
/** uploads (or replaces) one file. large files go through Google's resumable upload so videos do not fail. */
async function upload(name: string, body: Blob, existing?: string): Promise<string> {
  return (await uploadX(name, body, existing)).id;
}
async function uploadX(name: string, body: Blob, existing?: string): Promise<{ id: string; mt: number }> {
  const f = await folder();
  const t = await signIn(false);
  const meta = existing ? {} : { name, parents: [f] };
  const init = await fetch(`${UP}/files${existing ? '/' + existing : ''}?uploadType=resumable&fields=id,modifiedTime`, {
    method: existing ? 'PATCH' : 'POST',
    headers: {
      Authorization: 'Bearer ' + t,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': body.type || 'application/octet-stream',
    },
    body: JSON.stringify(meta),
  });
  if (!init.ok) throw new Error('Upload start failed ' + init.status);
  const loc = init.headers.get('Location')!;
  const r = await fetch(loc, {
    method: 'PUT',
    body,
    headers: { 'Content-Type': body.type || 'application/octet-stream' },
  });
  if (!r.ok) throw new Error('Upload failed ' + r.status);
  const j = await r.json();
  return { id: j.id, mt: Date.parse(j.modifiedTime) || Date.now() };
}
const json = (v: unknown) => new Blob([JSON.stringify(v)], { type: 'application/json' });

type Base = { n: Record<string, string>; e: Record<string, string> };
const SKIP = new Set(['selected', 'dragging', 'measured', 'resizing', 'positionAbsolute', 'internals']);
const stable = (v: any): string =>
  v === null || typeof v !== 'object'
    ? (JSON.stringify(v) ?? 'null')
    : Array.isArray(v)
      ? '[' + v.map(stable).join(',') + ']'
      : '{' +
        Object.keys(v)
          .filter((k) => !SKIP.has(k))
          .sort()
          .map((k) => JSON.stringify(k) + ':' + stable(v[k]))
          .join(',') +
        '}';
const h = (v: any) => {
  const t = stable(v);
  let a = 5381;
  for (let i = 0; i < t.length; i++) a = ((a << 5) + a + t.charCodeAt(i)) | 0;
  return a.toString(36) + t.length;
};
export const makeBase = (c: Campaign): Base => ({
  n: Object.fromEntries(c.nodes.map((x: any) => [x.id, h(x)])),
  e: Object.fromEntries(c.edges.map((x: any) => [x.id, h(x)])),
});
/**
 * Fair merge, the same result whichever device syncs first. Per item (card or link):
 *  - changed on only one side since the last sync -> that change is kept
 *  - changed on both sides -> the most recent edit wins
 *  - deleted on one side and untouched on the other -> deleted; deleted on one side but edited on the other -> kept
 *  - added on either side -> kept
 */
export function mergeCampaign(l: Campaign, r: Campaign, base?: Base): Campaign {
  const lNewer = l.updatedAt >= r.updatedAt;
  const pickBy = <T extends { id: string }>(a: T[], b: T[], was?: Record<string, string>): T[] => {
    const A = new Map(a.map((x) => [x.id, x])),
      B = new Map(b.map((x) => [x.id, x]));
    const out: T[] = [];
    for (const id of new Set([...A.keys(), ...B.keys()])) {
      const x = A.get(id),
        y = B.get(id);
      const bh = was?.[id];
      if (x && y) {
        const hx = h(x),
          hy = h(y);
        if (hx === hy) out.push(x);
        else if (bh === undefined) out.push(lNewer ? x : y);
        else if (hx === bh) out.push(y);
        else if (hy === bh) out.push(x);
        else out.push(lNewer ? x : y);
      } else {
        const only = (x || y) as T;
        if (bh !== undefined && h(only) === bh) continue; // deleted on the other side, untouched here
        out.push(only);
      }
    }
    return out;
  };
  const nodes = pickBy(l.nodes, r.nodes, base?.n);
  const ids = new Set(nodes.map((n) => n.id));
  const edges = pickBy(l.edges, r.edges, base?.e).filter((e) => ids.has(e.source) && ids.has(e.target));
  return { ...(lNewer ? l : r), nodes, edges, updatedAt: Math.max(l.updatedAt, r.updatedAt) + 1 };
}

export type Progress = (msg: string) => void;
/** two-way sync: newer campaigns win, files missing on this device are fetched when needed */
export async function syncNow(say: Progress = () => undefined, only?: string): Promise<void> {
  say('Connecting to Google Drive…');
  await signIn(false);
  const map = loadMap();
  // quick mode asks Drive about just the one file (instant and always current); the folder list can lag a few seconds
  let remote: Remote[] = [];
  if (only && map[`campaign_${only}.json`]) {
    try {
      const f = await (
        await api(`/files/${map[`campaign_${only}.json`].fileId}?fields=id,name,modifiedTime,trashed`)
      ).json();
      if (!f.trashed) remote = [f];
    } catch {
      remote = await listRemote();
    }
  } else remote = await listRemote();
  const byName = new Map(remote.map((r) => [r.name, r]));
  // 1. campaigns: if both sides changed, the two versions are merged and items added on either side are kept.
  const locals = await db.campaigns.toArray();
  let up = 0,
    down = 0;
  const getBase = (id: string): Base | undefined => {
    try {
      return JSON.parse(localStorage.getItem('stz-base2-' + id) || '');
    } catch {
      return undefined;
    }
  };
  const setBase = (c: Campaign) => localStorage.setItem('stz-base2-' + c.id, JSON.stringify(makeBase(c)));
  const fetchC = async (id: string) => (await (await api(`/files/${id}?alt=media`)).json()) as Campaign;
  for (const c of locals) {
    if (only && c.id !== only) continue;
    const name = `campaign_${c.id}.json`;
    const r = byName.get(name);
    const m = map[name];
    if (m && !r && c.updatedAt <= m.t) {
      await snap(c, 'before sync removed it');
      await db.campaigns.delete(c.id);
      localStorage.removeItem('stz-base2-' + c.id);
      delete map[name];
      down++;
      continue;
    } // deleted on another device
    if (!r) {
      say(`Uploading ${c.name}…`);
      const u = await uploadX(name, json(c));
      map[name] = { fileId: u.id, t: c.updatedAt, rt: u.mt };
      setBase(c);
      up++;
      continue;
    }
    const remoteChanged = !m || Date.parse(r.modifiedTime) > (m.rt || 0) + 1500;
    const localChanged = !m || c.updatedAt > m.t;
    if (!remoteChanged && !localChanged) continue;
    if (!remoteChanged) {
      say(`Saving ${c.name}…`);
      const u = await uploadX(name, json(c), r.id);
      map[name] = { fileId: r.id, t: c.updatedAt, rt: u.mt };
      setBase(c);
      up++;
      continue;
    }
    say(`Getting ${c.name}…`);
    const rc = await fetchC(r.id);
    await snap(c, 'before sync');
    if (!localChanged) {
      await db.campaigns.put(rc);
      map[name] = { fileId: r.id, t: rc.updatedAt, rt: Date.parse(r.modifiedTime) };
      setBase(rc);
      down++;
      continue;
    }
    const merged = mergeCampaign(c, rc, getBase(c.id));
    await db.campaigns.put(merged);
    const u = await uploadX(name, json(merged), r.id);
    map[name] = { fileId: r.id, t: merged.updatedAt, rt: u.mt };
    setBase(merged);
    up++;
    down++;
  }
  const dels: string[] = (() => {
    try {
      return JSON.parse(localStorage.getItem('stz-del') || '[]');
    } catch {
      return [];
    }
  })();
  for (const id of only ? [] : dels) {
    const r = byName.get(`campaign_${id}.json`);
    if (r)
      await api(`/files/${r.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: '{"trashed":true}',
      });
    delete map[`campaign_${id}.json`];
  }
  if (dels.length && !only) localStorage.removeItem('stz-del');
  if (only) {
    saveMap(map);
    return;
  } // quick sync of the open project only
  for (const r of remote.filter((x) => x.name.startsWith('campaign_'))) {
    if (locals.some((c) => `campaign_${c.id}.json` === r.name) || dels.some((id) => `campaign_${id}.json` === r.name))
      continue;
    say('Getting ' + r.name + '…');
    const c = await fetchC(r.id);
    await db.campaigns.put(c);
    map[r.name] = { fileId: r.id, t: c.updatedAt, rt: Date.parse(r.modifiedTime) };
    setBase(c);
    down++;
  }
  // 2. strategies
  const sr = byName.get('strategies.json');
  const ls = await db.strategies.toArray();
  if (sr) {
    const rs = (await (await api(`/files/${sr.id}?alt=media`)).json()) as Strategy[];
    for (const s of rs) if (!(await db.strategies.get(s.id))) await db.strategies.put(s);
  }
  const all = await db.strategies.toArray();
  const sh = JSON.stringify(all);
  if (!sr || localStorage.getItem('stz-strat-hash') !== sh) {
    await upload('strategies.json', json(all), sr?.id);
    localStorage.setItem('stz-strat-hash', sh);
  }
  void ls;
  // 3. files (pdf, images, videos): upload what Drive does not have yet
  const keys = (await db.assets.toCollection().primaryKeys()) as string[];
  let n = 0;
  for (const id of keys) {
    const bn = `asset_${id}`;
    if (byName.has(bn)) continue;
    const a = (await db.assets.get(id)) as AssetRec | undefined;
    if (!a || !a.blob || !a.blob.size) continue;
    if (a.type === 'video' && a.blob.size >= PREVIEW_MIN && !a.preview && a.pv !== 'fail') continue; // its small phone copy is being made; uploaded right after
    const body = a.preview || a.blob;
    say(`Uploading file ${++n}: ${a.name}`);
    await upload(bn, body);
    if (a.preview) await db.assets.put({ ...a, pup: true });
    await upload(
      `meta_${id}.json`,
      json({ id, name: a.name, type: a.type, size: body.size, thumb: a.thumb, mime: body.type || a.blob.type }),
    );
  }
  // 4. file cards (thumbnail only) for files made on another device
  const metas = remote.filter((r) => r.name.startsWith('meta_'));
  for (const m of metas) {
    const id = m.name.slice(5, -5);
    if (await db.assets.get(id)) continue;
    const j = await (await api(`/files/${m.id}?alt=media`)).json();
    await db.assets.put({
      id,
      blob: new Blob([], { type: j.mime }),
      thumb: j.thumb,
      name: j.name,
      type: j.type,
      size: 0,
    });
    localStorage.setItem('stz-remote-' + id, '1');
  }
  saveMap(map);
  localStorage.setItem('stz-lastsync', String(Date.now()));
  say(`Done. ${up} sent, ${down} received.`);
}
/** downloads the real file when an item only has its preview on this device (used for videos and PDFs on the phone) */
export async function fetchAsset(id: string): Promise<boolean> {
  const rec = await db.assets.get(id);
  if (rec?.blob?.size) return true;
  const remote = await listRemote();
  const r = remote.find((x) => x.name === `asset_${id}`);
  if (!r) return false;
  const res = await api(`/files/${r.id}?alt=media`);
  const blob = await res.blob();
  const mime = rec?.blob?.type || blob.type;
  await db.assets.put({ ...(rec as AssetRec), blob: new Blob([blob], { type: mime }), size: blob.size });
  localStorage.removeItem('stz-remote-' + id);
  return true;
}
/** frees device space: removes the local copy of big files that are safely stored in Drive (their preview stays) */
export async function freeLocalSpace(say: Progress = () => undefined): Promise<number> {
  const remote = new Set((await listRemote()).map((r) => r.name));
  let n = 0;
  for (const id of (await db.assets.toCollection().primaryKeys()) as string[]) {
    const a = await db.assets.get(id);
    if (!a || !a.blob.size || a.type === 'image') continue;
    if (!remote.has(`asset_${id}`)) continue;
    await db.assets.put({ ...a, blob: new Blob([], { type: a.blob.type }) });
    localStorage.setItem('stz-remote-' + id, '1');
    n++;
    say(`Freed ${n}…`);
  }
  return n;
}

/** makes small phone-friendly copies of big videos already on this computer and puts them in Drive in place of the big ones */
export async function optimizeVideos(say: Progress = () => undefined): Promise<number> {
  const remote = new Map((await listRemote()).map((r) => [r.name, r]));
  let n = 0;
  for (const id of (await db.assets.toCollection().primaryKeys()) as string[]) {
    let a = await db.assets.get(id);
    if (!a || a.type !== 'video' || !a.blob.size || a.blob.size < PREVIEW_MIN || a.pup) continue;
    if (!a.preview && a.pv !== 'fail') {
      const nm = a.name;
      say(`Making a small copy: ${nm}…`);
      const p = await makePreview(a.blob, (x) => say(`Making a small copy: ${nm} ${Math.round(x * 100)}%`));
      a = { ...a, preview: p && p.size < a.blob.size ? p : undefined, pv: p && p.size < a.blob.size ? 'ok' : 'fail' };
      await db.assets.put(a);
    }
    if (!a.preview) continue;
    say(`Uploading small copy: ${a.name}…`);
    await upload(`asset_${id}`, a.preview, remote.get(`asset_${id}`)?.id);
    await upload(
      `meta_${id}.json`,
      json({ id, name: a.name, type: a.type, size: a.preview.size, thumb: a.thumb, mime: a.preview.type }),
      remote.get(`meta_${id}.json`)?.id,
    );
    await db.assets.put({ ...a, pup: true });
    n++;
  }
  return n;
}

/** remember a deleted project so the next sync removes it from Drive too (and it does not come back from another device) */
export function markCampaignDeleted(id: string) {
  try {
    const a: string[] = JSON.parse(localStorage.getItem('stz-del') || '[]');
    a.push(id);
    localStorage.setItem('stz-del', JSON.stringify(a));
  } catch {
    /* ignore */
  }
  localStorage.removeItem('stz-base2-' + id);
  window.dispatchEvent(new Event('stz-sync'));
}

export const hasToken = () => !!token && Date.now() < expiry - 60000;
/** very small check (one request): changes whenever any project file in Drive changes */
export async function remoteStamp(openId?: string): Promise<string> {
  const fid = openId ? loadMap()[`campaign_${openId}.json`]?.fileId : '';
  if (fid) {
    const f = await (await api(`/files/${fid}?fields=modifiedTime,trashed`)).json();
    return f.modifiedTime + (f.trashed ? 't' : '');
  }
  const f = await folder();
  const q = encodeURIComponent(`'${f}' in parents and trashed=false and name contains 'campaign_'`);
  const j = await (await api(`/files?q=${q}&pageSize=200&fields=files(name,modifiedTime)`)).json();
  return (j.files as { name: string; modifiedTime: string }[])
    .map((x) => x.name + x.modifiedTime)
    .sort()
    .join('|');
}
