import { db, type Campaign } from './db';

/** one file with everything: campaigns, strategies and all media (disk-backed Blobs, no big memory copies) */
const MAGIC = 'STZBACKUP1';
export async function backupAll(): Promise<{ campaigns: number; assets: number; bytes: number }> {
  const campaigns = await db.campaigns.toArray();
  const strategies = await db.strategies.toArray();
  const assets = await db.assets.toArray();
  const meta = assets.map((a) => ({
    id: a.id,
    name: a.name,
    type: a.type,
    size: a.blob.size,
    thumb: a.thumb,
    mime: a.blob.type,
  }));
  const head = new TextEncoder().encode(JSON.stringify({ campaigns, strategies, assets: meta }));
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, head.length, true);
  const parts: BlobPart[] = [new TextEncoder().encode(MAGIC), len, head, ...assets.map((a) => a.blob)];
  const blob = new Blob(parts, { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Strategizer-backup-' + new Date().toISOString().slice(0, 10) + '.strategizer-backup';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 600000);
  return { campaigns: campaigns.length, assets: assets.length, bytes: blob.size };
}

export async function isBackup(f: File): Promise<boolean> {
  return (await f.slice(0, MAGIC.length).text()) === MAGIC;
}

export async function restoreAll(f: File): Promise<{ campaigns: number; assets: number }> {
  let pos = MAGIC.length;
  const n = new DataView(await f.slice(pos, pos + 4).arrayBuffer()).getUint32(0, true);
  pos += 4;
  const j = JSON.parse(await f.slice(pos, pos + n).text());
  pos += n;
  for (const m of j.assets as {
    id: string;
    name: string;
    type: string;
    size: number;
    thumb?: string;
    mime: string;
  }[]) {
    const blob = f.slice(pos, pos + m.size, m.mime);
    pos += m.size;
    await db.assets.put({
      id: m.id,
      blob: new Blob([blob], { type: m.mime }),
      thumb: m.thumb,
      name: m.name,
      type: m.type,
      size: m.size,
    });
  }
  await db.strategies.bulkPut(j.strategies);
  // if the campaign already exists here, merge both sides
  for (const c of j.campaigns as Campaign[]) {
    const cur = await db.campaigns.get(c.id);
    if (!cur) {
      await db.campaigns.put(c);
      continue;
    }
    const nodeIds = new Set(cur.nodes.map((n) => n.id));
    const edgeIds = new Set(cur.edges.map((e) => e.id));
    const addN = c.nodes.filter((n) => !nodeIds.has(n.id));
    const addE = c.edges.filter((e) => !edgeIds.has(e.id));
    if (addN.length || addE.length)
      await db.campaigns.put({
        ...cur,
        nodes: [...cur.nodes, ...addN],
        edges: [...cur.edges, ...addE],
        updatedAt: Date.now(),
      });
  }
  return { campaigns: j.campaigns.length, assets: j.assets.length };
}
