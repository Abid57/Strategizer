import { useEffect, useState } from 'react';
import { db } from './db';
import { useStore } from './store';
import { driveOn, signIn, syncNow, hasToken, remoteStamp, mergeCampaign, makeBase } from './drive';
import { IReload } from './phoneicons';

/** keeps every device up to date: pushes a few seconds after each save, pulls every 45 s and whenever the app is opened or refocused */
export const syncBus = new EventTarget();
let cur: Promise<void> | null = null,
  again = false,
  againFast = true;
async function doSync(fast = false) {
  const st0 = useStore.getState();
  if (st0.dirty) {
    try {
      await st0.save();
    } catch {
      /* ignore */
    }
  }
  const snap = useStore.getState().campaign; // what was saved just now
  try {
    const op = useStore.getState().campaign?.id;
    await syncNow(undefined, fast ? op : undefined);
    const st = useStore.getState();
    if (st.campaign) {
      const d = await db.campaigns.get(st.campaign.id);
      if (d && d.updatedAt > st.campaign.updatedAt) {
        if (!st.dirty) st.open(d);
        else if (snap) {
          const merged = mergeCampaign(
            { ...st.campaign, nodes: st.nodes as any, edges: st.edges as any },
            d,
            makeBase(snap),
          );
          st.open(merged);
          useStore.setState({ dirty: true });
        }
      }
    }
    localStorage.setItem('stz-lastsync', String(Date.now()));
    syncBus.dispatchEvent(new CustomEvent('state', { detail: 'ok' }));
    syncBus.dispatchEvent(new Event('changed'));
  } catch (e: any) {
    const m = String(e?.message || e);
    syncBus.dispatchEvent(
      new CustomEvent('state', {
        detail: /401|popup|Sign-in|token|interaction|consent|login|auth/i.test(m) ? 'paused' : 'error',
      }),
    );
  }
}
/** runs a sync now (or right after the one already running). the returned promise ends when this sync is finished. */
const recent: number[] = [];
export function liveSync(fast = false): Promise<void> {
  (window as any).__mark?.(fast ? 'quick sync' : 'full sync');
  if (!driveOn() || !navigator.onLine) return Promise.resolve();

  if (cur) {
    again = true;
    againFast = againFast && fast;
    return cur;
  }
  const now = Date.now();
  while (recent.length && now - recent[0] > 10000) recent.shift();
  if (recent.length >= 20) return Promise.resolve(); // runaway guard: never more than 20 syncs in 10 seconds
  recent.push(now);
  const useFast = fast && !!useStore.getState().campaign;
  cur = doSync(useFast).finally(() => {
    cur = null;
    if (again) {
      const f = againFast;
      again = false;
      againFast = true;
      setTimeout(() => {
        void liveSync(f);
      }, 100);
    }
  });
  return cur;
}

export function useLiveSync() {
  useAutoReconnect();
  useFullHeight();
  useEffect(() => {
    const run = () => {
      void liveSync();
    };
    const quick = () => {
      void liveSync(true);
    };
    if ((window as any).__stzSafe) setTimeout(run, 4000);
    else run();
    const i = setInterval(run, 60000);
    // quick check every 3 s: one tiny request; a full sync only when Drive really changed
    let stamp = '',
      chk = false;
    const poll = setInterval(async () => {
      if (chk || document.visibilityState !== 'visible' || !driveOn() || !navigator.onLine || !hasToken()) return;
      chk = true;
      try {
        const oc = useStore.getState().campaign?.id;
        const x = await remoteStamp(oc);
        if (stamp && x !== stamp) quick();
        stamp = x;
      } catch {
        /* ignore */
      }
      chk = false;
    }, 1000);
    const v = () => {
      if (document.visibilityState === 'visible') run();
    };
    document.addEventListener('visibilitychange', v);
    window.addEventListener('online', run);
    window.addEventListener('focus', run);
    let t: any;
    let last = useStore.getState().campaign?.updatedAt;
    window.addEventListener('stz-sync', run);
    const unsub = useStore.subscribe((s) => {
      const u = s.campaign?.updatedAt;
      if (u !== last) {
        last = u;
        clearTimeout(t);
        t = setTimeout(quick, 100);
      }
    });
    return () => {
      clearInterval(i);
      clearInterval(poll);
      clearTimeout(t);
      unsub();
      document.removeEventListener('visibilitychange', v);
      window.removeEventListener('online', run);
      window.removeEventListener('focus', run);
      window.removeEventListener('stz-sync', run);
    };
  }, []);
}

/** small notice only when Google needs a tap to continue (the sign-in lasts one hour) or the network failed */
export function SyncBanner() {
  const [s, setS] = useState('ok');
  useEffect(() => {
    const f = (e: Event) => setS((e as CustomEvent).detail);
    syncBus.addEventListener('state', f);
    return () => syncBus.removeEventListener('state', f);
  }, []);
  if (!driveOn() || s === 'ok') return null;
  return (
    <button
      className="syncBanner"
      onClick={() => {
        signIn(true)
          .then(() => liveSync())
          .catch(() => undefined);
      }}
    >
      {s === 'paused' ? '☁ Drive paused — tap to reconnect' : '☁ Could not sync — tap to retry'}
    </button>
  );
}

/** saves, syncs, then loads the newest version of the app. your data stays (it lives in the browser database and Drive). */
export async function smartReload() {
  try {
    await useStore.getState().save();
  } catch {
    /* ignore */
  }
  try {
    await Promise.race([
      (async () => {
        await liveSync();
        await liveSync();
      })(),
      new Promise((r) => setTimeout(r, 8000)),
    ]);
  } catch {
    /* ignore */
  }
  try {
    localStorage.removeItem('stz-boot');
  } catch {
    /* ignore */
  }
  try {
    const rs = await navigator.serviceWorker?.getRegistrations();
    if (rs) await Promise.all(rs.map((r) => r.unregister()));
    const ks = await caches?.keys();
    if (ks) await Promise.all(ks.map((k) => caches.delete(k)));
  } catch {
    /* ignore */
  }
  const u = new URL(location.href);
  u.searchParams.set('v', String(Date.now()));
  try {
    sessionStorage.setItem('stz-reloading', '1');
  } catch {
    /* ignore */
  }
  location.replace(u.toString());
}
export function ReloadButton({ className = 'btn' }: { className?: string }) {
  const [spin, setSpin] = useState(false);
  return (
    <button
      className={className + (spin ? ' spin' : '')}
      title="Reload (saves and syncs first)"
      aria-label="Reload"
      onClick={() => {
        setSpin(true);
        void smartReload();
      }}
    >
      {className === 'btn' ? '⟳' : <IReload />}
    </button>
  );
}

/** when Google wants a tap, the next tap anywhere on the page reconnects silently (no extra button press) */
export function useAutoReconnect() {
  useEffect(() => {
    let paused = false;
    const f = (e: Event) => {
      paused = (e as CustomEvent).detail === 'paused';
    };
    syncBus.addEventListener('state', f);
    const tap = () => {
      if (paused && driveOn()) {
        paused = false;
        signIn(true)
          .then(() => liveSync())
          .catch(() => {
            paused = true;
          });
      }
    };
    window.addEventListener('pointerdown', tap, true);
    return () => {
      syncBus.removeEventListener('state', f);
      window.removeEventListener('pointerdown', tap, true);
    };
  }, []);
}

/** iPhone home-screen apps can report a viewport shorter than the screen (empty strip at the bottom). use the real screen height there. */
export function useFullHeight() {
  useEffect(() => {
    const st = (navigator as any).standalone || matchMedia('(display-mode: standalone)').matches;
    const set = () => {
      const r = document.documentElement;
      if (!st || innerWidth > 820) {
        r.style.removeProperty('--sh');
        return;
      }
      const sh =
        innerWidth > innerHeight ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
      r.style.setProperty('--sh', Math.max(innerHeight, sh) + 'px');
    };
    set();
    addEventListener('resize', set);
    addEventListener('orientationchange', set);
    return () => {
      removeEventListener('resize', set);
      removeEventListener('orientationchange', set);
    };
  }, []);
}
