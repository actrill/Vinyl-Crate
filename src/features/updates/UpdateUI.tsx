import { Download, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../state/store';
import { Sheet } from '../../ui/Sheet';
import {
  cancelDownload, dismissUpdate, downloadAndInstall, openInstallPermission, useUpdates, type UpdatePhase,
} from './updater';

function mb(n: number) { return `${(n / 1048576).toFixed(1)} MB`; }

/** Plain text from release notes (GitHub Markdown, kept simple). */
export function plainNotes(md: string): string {
  return md.replace(/^#+\s*/gm, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/^\s*[-*]\s+/gm, '• ').trim();
}

export function UpdateProgress({ phase }: { phase: UpdatePhase }) {
  if (phase.name === 'downloading') {
    const pct = phase.total > 0 ? Math.min(100, Math.round((phase.received / phase.total) * 100)) : 0;
    return (
      <div role="status" aria-live="polite">
        <div className="row small"><span className="grow">Downloading… {mb(phase.received)}{phase.total ? ` of ${mb(phase.total)}` : ''}</span>
          <button className="link-btn small" onClick={() => void cancelDownload()}>Cancel</button></div>
        <div className="progress" aria-hidden><span style={{ width: `${pct}%` }} /></div>
      </div>
    );
  }
  if (phase.name === 'installing') return <p className="small" role="status">Opening Android’s installer…</p>;
  if (phase.name === 'waiting-for-android') return <p className="small" role="status">Tap <strong>Update</strong> in Android’s prompt. Crate will close and reopen on the new version.</p>;
  if (phase.name === 'error') return <p className="small error-text" role="alert">{phase.message}</p>;
  return null;
}

/** Walks through allowing “Install unknown apps” for Crate, the first time only. */
export function InstallPermissionSheet({ onClose, onAllowed }: { onClose: () => void; onAllowed: () => void }) {
  const [denied, setDenied] = useState(false);
  return (
    <Sheet title="Allow Crate to install updates" onClose={onClose}>
      <p>Android needs your OK once before Crate can install its own updates.</p>
      <ol className="steps">
        <li>Tap <strong>Open Android settings</strong> below.</li>
        <li>On the <strong>Install unknown apps</strong> screen, turn on <strong>Allow from this source</strong>.</li>
        <li>Press back to return to Crate. The update continues by itself.</li>
      </ol>
      <p className="small muted">This only lets Crate offer installs. Android still asks you to confirm every update.</p>
      {denied && <p className="small error-text">The switch is still off. Try again, or install the update from the GitHub Releases page instead.</p>}
      <button className="btn primary" onClick={() => void openInstallPermission().then((ok) => { if (ok) onAllowed(); else setDenied(true); })}>Open Android settings</button>
    </Sheet>
  );
}

/** Small banner on the main screens when a newer version is out. */
export function UpdateBanner() {
  const { release, phase, dismissed, justUpdatedTo } = useUpdates();
  const token = useApp((s) => s.settings.githubToken);
  const [notes, setNotes] = useState(false);
  if (justUpdatedTo && !(release && phase.name === 'available')) {
    return (
      <aside className="update-banner" aria-label="App updated">
        <div className="row">
          <p className="grow">Crate is updated to <strong>{justUpdatedTo}</strong></p>
          <button className="icon-btn" onClick={() => useUpdates.getState().set({ justUpdatedTo: null })} aria-label="Close"><X size={18} aria-hidden /></button>
        </div>
      </aside>
    );
  }
  const busy = ['downloading', 'installing', 'waiting-for-android', 'error', 'needs-permission'].includes(phase.name);
  if (!release || !(phase.name === 'available' || busy) || (dismissed === release.tag && !busy)) return null;
  return (
    <>
      <aside className="update-banner" aria-label="App update">
        <div className="row">
          <Download size={20} aria-hidden className="muted" />
          <p className="grow"><strong>Version {release.version}</strong> is available</p>
          {phase.name === 'available' || phase.name === 'error' ? (
            <>
              <button className="btn ghost" onClick={() => setNotes(true)}>What’s new</button>
              <button className="btn primary" onClick={() => void downloadAndInstall(token)}>Update</button>
              <button className="icon-btn" onClick={() => void dismissUpdate()} aria-label="Not now"><X size={18} aria-hidden /></button>
            </>
          ) : null}
        </div>
        <UpdateProgress phase={phase} />
      </aside>
      {notes && (
        <Sheet title={`What’s new in ${release.version}`} onClose={() => setNotes(false)}>
          <p className="release-notes-text">{plainNotes(release.notes) || 'No release notes.'}</p>
          <button className="btn primary" onClick={() => { setNotes(false); void downloadAndInstall(token); }}>Update now</button>
        </Sheet>
      )}
      {phase.name === 'needs-permission' && (
        <InstallPermissionSheet
          onClose={() => useUpdates.getState().set({ phase: { name: 'available' } })}
          onAllowed={() => void downloadAndInstall(token)}
        />
      )}
    </>
  );
}
