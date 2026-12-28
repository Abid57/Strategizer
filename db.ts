import Dexie, { type Table } from 'dexie';
import type { Edge, Node } from '@xyflow/react';

export type Campaign = { id: string; name: string; nodes: Node[]; edges: Edge[]; updatedAt: number; createdAt: number };
export type Snap = { id?: number; cid: string; name: string; t: number; n: number; why: string; data: Campaign };
export type Strategy = { id: string; name: string; description: string; color: string; sample?: boolean };

/** a picked video/image lives here as a real file (disk-backed), never inside the campaign JSON */
export type AssetRec = {
  id: string;
  blob: Blob;
  thumb?: string;
  name: string;
  type: string;
  size: number;
  preview?: Blob;
  pv?: 'ok' | 'fail';
  pup?: boolean;
};

class StrategizerDB extends Dexie {
  campaigns!: Table<Campaign, string>;
  strategies!: Table<Strategy, string>;
  assets!: Table<AssetRec, string>;
  history!: Table<Snap, number>;
  constructor(name = 'strategizer2') {
    super(name);
    this.version(1).stores({ campaigns: 'id, name, updatedAt', strategies: 'id, name', assets: 'id' });
    this.version(2).stores({
      campaigns: 'id, name, updatedAt',
      strategies: 'id, name',
      assets: 'id',
      history: '++id, cid, t',
    });
  }
}
export const db = new StrategizerDB();
/** reads the older database, which kept videos as text inside campaigns */
export const legacyExists = () => Dexie.exists('strategizer');
export async function recoverLegacy(): Promise<number> {
  const old = new Dexie('strategizer');
  old.version(1).stores({ campaigns: 'id, name, updatedAt', strategies: 'id, name' });
  let n = 0;
  try {
    const strat = await old.table('strategies').toArray();
    for (const x of strat) if (!(await db.strategies.get(x.id))) await db.strategies.put(x);
    const ids = (await old.table('campaigns').toCollection().primaryKeys()) as string[];
    for (const id of ids) {
      if (await db.campaigns.get(id)) continue;
      const c = (await old.table('campaigns').get(id)) as Campaign;
      for (const nd of c.nodes) {
        const a = nd.data?.asset as string | undefined;
        if (a && a.startsWith('data:')) {
          const blob = await (await fetch(a)).blob();
          const rec = await putAsset(new File([blob], (nd.data.assetName as string) || 'media', { type: blob.type }));
          nd.data = { ...nd.data, ...rec, asset: '' };
        }
      }
      await db.campaigns.put(c);
      n++;
    }
  } finally {
    old.close();
  }
  return n;
}
import { putAsset } from './assets';

export async function ensureSampleStrategies() {
  if ((await db.strategies.count()) > 0) return;
  await db.strategies.bulkPut([
    {
      id: 's1',
      name: 'Sample: Scarcity',
      description: 'Sample entry — replace with your own strategy.',
      color: '#ef4444',
      sample: true,
    },
    {
      id: 's2',
      name: 'Sample: Social proof',
      description: 'Sample entry — replace with your own strategy.',
      color: '#10b981',
      sample: true,
    },
    {
      id: 's3',
      name: 'Sample: Reciprocity',
      description: 'Sample entry — replace with your own strategy.',
      color: '#3b82f6',
      sample: true,
    },
  ]);
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
