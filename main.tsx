import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { backupAll } from './backup';
import { db } from './db';

// crash guard: if the last start died within seconds (or ?safe is in the address), do not reopen the heavy project
// breadcrumbs: each step is written to storage before it runs, so a crash shows where it happened
(window as any).__mark = (s: string) => mark(s);
export function mark(step: string) {
  try {
    const a: string[] = JSON.parse(localStorage.getItem('stz-trace') || '[]');
    a.push(new Date().toTimeString().slice(0, 8) + ' ' + step);
    localStorage.setItem('stz-trace', JSON.stringify(a.slice(-25)));
  } catch {
    /* ignore */
  }
}
let crashed = false;
try {
  const t = Number(localStorage.getItem('stz-boot') || 0);
  crashed = !!(t && Date.now() - t < 60000);
  if (new URLSearchParams(location.search).has('safe') || crashed) {
    localStorage.removeItem('stz-open');
    (window as any).__stzSafe = true;
  }
  localStorage.setItem('stz-boot', String(Date.now()));
  if (crashed) mark('previous start did not finish');
  else mark('start');
  setTimeout(() => {
    localStorage.removeItem('stz-boot');
    mark('started ok');
  }, 60000);
  addEventListener('pagehide', () => {
    localStorage.removeItem('stz-boot');
  }); // a reload or close is not a crash
} catch {
  /* ignore */
}

async function clearAppCache() {
  for (const k of await caches.keys()) await caches.delete(k);
  for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
}

const restart = () => location.replace(location.pathname + '?v=' + Date.now());

function recovery() {
  const root = document.getElementById('root')!;
  let trace = '';
  let synced = false;
  try {
    trace = (JSON.parse(localStorage.getItem('stz-trace') || '[]') as string[]).slice(-8).join('\n');
    synced = localStorage.getItem('stz-drive') === '1';
  } catch {
    /* storage is blocked */
  }
  root.innerHTML = `
    <div class="crash">
      <h2>Strategizer had a problem</h2>
      <p>It stopped last time it opened. Your campaigns are still saved on this device.</p>
      <pre></pre>
      <button id="r1" class="main">Try again</button>
      <button id="r2">Save a backup file</button>
      ${synced ? '<button id="r3">Clear this device and reload from Google Drive</button>' : ''}
      <p id="rs" role="status"></p>
    </div>`;
  root.querySelector('pre')!.textContent = trace;
  const status = document.getElementById('rs')!;
  document.getElementById('r1')!.onclick = async () => {
    try {
      localStorage.removeItem('stz-boot');
      localStorage.removeItem('stz-open');
      localStorage.setItem('stz-light', '1');
      await clearAppCache();
    } catch {
      /* the restart still works with an old cache */
    }
    restart();
  };
  document.getElementById('r2')!.onclick = async () => {
    status.textContent = 'Saving…';
    try {
      const r = await backupAll();
      status.textContent = `Backup saved to Downloads: ${r.campaigns} campaign(s), ${r.assets} file(s).`;
    } catch (e) {
      status.textContent = 'Could not save a backup: ' + e;
    }
  };
  const clear = document.getElementById('r3');
  if (!clear) return;
  clear.onclick = async () => {
    const ok = confirm(
      'This deletes the campaigns on this device and loads them again from Google Drive. Changes that never reached Drive will be lost. Save a backup file first if you are not sure. Continue?',
    );
    if (!ok) return;
    status.textContent = 'Clearing…';
    const keep = ['stz-gcid', 'stz-drive', 'stz-tok'];
    try {
      for (const k of Object.keys(localStorage))
        if (k.startsWith('stz-') && !keep.includes(k)) localStorage.removeItem(k);
      await db.delete();
      await clearAppCache();
    } catch {
      /* the restart still works with leftovers */
    }
    restart();
  };
}

if (!crashed && localStorage.getItem('stz-light') === '1') {
  const b = document.createElement('div');
  b.className = 'stz-lightbar';
  b.textContent = 'Light mode is on (pictures hidden to keep your phone safe). Tap here to show everything.';
  b.onclick = () => {
    localStorage.removeItem('stz-light');
    location.replace(location.pathname + '?v=' + Date.now());
  };
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(b));
  if (document.readyState !== 'loading') document.body.appendChild(b);
}
if (crashed) recovery();
else
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && location.hostname !== 'localhost')
  navigator.serviceWorker.register('./sw.js').catch(() => undefined);
