import { syncBus } from './livesync';
import { useEffect, useState } from 'react';
import {
  driveOn,
  freeLocalSpace,
  optimizeVideos,
  getClientId,
  setClientId,
  DEFAULT_CID,
  signIn,
  signOut,
  syncNow,
} from './drive';

const ago = (t: number) => (!t ? 'never' : Math.max(1, Math.round((Date.now() - t) / 60000)) + ' min ago');
/** quiet background sync: runs when the app opens, when you come back to it, and every few minutes */
export function useAutoSync(onDone?: () => void) {
  useEffect(() => {
    const f = () => onDone?.();
    syncBus.addEventListener('changed', f);
    return () => syncBus.removeEventListener('changed', f);
  }, []); // eslint-disable-line
}

export function DriveButton({ onChange }: { onChange?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn" onClick={() => setOpen(true)} title="Save to Google Drive and use on iPhone">
        ☁ Drive{driveOn() ? ' ✓' : ''}
      </button>
      {open && <DrivePanel onClose={() => setOpen(false)} onChange={onChange} />}
    </>
  );
}

function DrivePanel({ onClose, onChange }: { onClose: () => void; onChange?: () => void }) {
  const [cid, setCid] = useState(getClientId());
  const [msg, setMsg] = useState('');
  const [work, setWork] = useState(false);
  const [on, setOn] = useState(driveOn());
  const [, tick] = useState(0);
  useEffect(() => {
    const i = setInterval(() => tick((x) => x + 1), 5000);
    return () => clearInterval(i);
  }, []);
  const go = async (fn: () => Promise<unknown>) => {
    setWork(true);
    try {
      await fn();
      onChange?.();
    } catch (e: any) {
      setMsg('⚠ ' + (e?.message || e));
    } finally {
      setWork(false);
      setOn(driveOn());
    }
  };
  const origin = location.protocol === 'file:' ? null : location.origin;
  return (
    <div className="modal" onClick={onClose}>
      <div className="modalBox drive" onClick={(e) => e.stopPropagation()}>
        <h3>☁ Google Drive</h3>
        <p className="muted">
          Your campaigns, PDFs, pictures and videos are kept in a folder called <b>Strategizer</b> in your own Google
          Drive, so the PC and the iPhone show the same things.
        </p>
        {origin === null && (
          <p className="warn">
            This copy runs from a file on your PC, so Google sign-in is not possible here. Open the web-address version
            of Strategizer to sign in.
          </p>
        )}
        {!DEFAULT_CID && (
          <label className="f">
            Google client ID
            <input
              value={cid}
              placeholder="123456-abc.apps.googleusercontent.com"
              onChange={(e) => setCid(e.target.value)}
              onBlur={() => setClientId(cid)}
            />
          </label>
        )}
        <div className="drow">
          {!on ? (
            <button
              className="primary"
              disabled={work || !cid || origin === null}
              onClick={() => {
                setClientId(cid);
                go(async () => {
                  await signIn(true);
                  setMsg('Signed in.');
                  await syncNow(setMsg);
                });
              }}
            >
              Sign in with Google
            </button>
          ) : (
            <>
              <button className="primary" disabled={work} onClick={() => go(() => syncNow(setMsg))}>
                {work ? 'Working…' : 'Sync now'}
              </button>
              <button
                className="btn"
                disabled={work}
                onClick={() =>
                  go(async () => {
                    const n = await freeLocalSpace(setMsg);
                    setMsg(`Freed ${n} big file(s) from this device. They stay in Drive.`);
                  })
                }
              >
                Free up space
              </button>
              <button
                className="btn"
                disabled={work}
                onClick={() =>
                  go(async () => {
                    const n = await optimizeVideos(setMsg);
                    setMsg(`Done. ${n} video(s) now have a small, fast copy in Drive for the phone.`);
                  })
                }
              >
                Make videos phone-fast
              </button>
              <button
                className="btn"
                disabled={work}
                onClick={() => {
                  signOut();
                  setOn(false);
                  setMsg('Signed out.');
                }}
              >
                Sign out
              </button>
            </>
          )}
        </div>
        {on && <p className="muted">Last sync: {ago(Number(localStorage.getItem('stz-lastsync') || 0))}</p>}
        {msg && <p className="dmsg">{msg}</p>}
        <div className="drow">
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
