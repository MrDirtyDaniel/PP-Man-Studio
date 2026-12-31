import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpCircle, ExternalLink, X } from 'lucide-react';

const repo = 'MrDirtyDaniel/PP-Man-Studio';
const revision = (import.meta as any).env.VITE_PP_REVISION as string | undefined;
const interval = 60 * 60 * 1000;

export function UpdateNotice({ expanded }: { expanded: boolean }) {
  const [count, setCount] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!revision || !/^[a-f0-9]{40}$/.test(revision)) return;
    let active = true;
    const check = async () => {
      if (document.hidden) return;
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 9000);
      try {
        const response = await fetch(
          'https://api.github.com/repos/' + repo + '/compare/' + revision + '...main?per_page=1',
          { credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal }
        );
        if (!response.ok) return;
        const data = await response.json();
        if (active) setCount(data.status === 'ahead' && Number.isInteger(data.ahead_by) ? data.ahead_by : 0);
      } catch {
        // Offline use is supported. A failed check should never block the workspace.
      } finally {
        window.clearTimeout(timer);
      }
    };
    void check();
    const id = window.setInterval(check, interval);
    return () => { active = false; window.clearInterval(id); };
  }, []);

  if (!count) return null;
  return <>
    <button type="button" className="pp-update" title="Update available" aria-label="Update available"
      onClick={() => dialog.current?.showModal()}>
      <ArrowUpCircle size={19} />{expanded && 'Update available'}
    </button>
    <dialog className="st st-window pp-update-info" ref={dialog} aria-label="PP Man Studio update">
      <div className="st-row">
        <small>PP Man Studio</small>
        <button aria-label="Close" onClick={() => dialog.current?.close()}><X /></button>
      </div>
      <h2>Update available</h2>
      <p>Finish your work and close the Studio terminal window. Open the PP Man Studio folder and double-click <strong>CLICK ME TO UPDATE.bat</strong></p>
      <p>When it finishes, double-click <b>RUN ME TO START.bat</b> to reopen Studio.</p>
      <a className="st-btn" href={'https://github.com/' + repo + '/compare/' + revision + '...main'}
        target="_blank" rel="noopener noreferrer">See changes on GitHub <ExternalLink /></a>
    </dialog>
  </>;
}
