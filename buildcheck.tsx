import { useEffect, useState } from 'react';
import { smartReload } from './livesync';

declare const __BUILD__: string;
const mine = __BUILD__;
const stamp = (n: string) => {
  const d = new Date(Number(n));
  return isNaN(+d) ? n : d.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

/** shows which version is running, and offers a one-tap update when a newer file is online (skips any cache) */
export function BuildBadge() {
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (!/^https?:/.test(location.protocol)) return;
    const check = async () => {
      try {
        const r = await fetch(location.pathname + '?nocache=' + Date.now(), { cache: 'no-store' });
        const m = /name="stz-build" content="(\d+)"/.exec(await r.text());
        if (m && Number(m[1]) > Number(mine)) setFresh(true);
      } catch {
        /* offline */
      }
    };
    void check();
    const t = setInterval(check, 120000);
    return () => clearInterval(t);
  }, []);
  return (
    <>
      {fresh && (
        <button className="primary buildnew" onClick={() => void smartReload()}>
          New version is ready — tap to update
        </button>
      )}
      <span className="buildtag" title="The version of the app you are running">
        version {stamp(mine)}
      </span>
    </>
  );
}
