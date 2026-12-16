import { useLiveQuery } from 'dexie-react-hooks';
import { BACKGROUNDS, DESKS, saveBackground, saveDesk } from '../../state/settings';
import { BACKGROUND_LABELS } from '../scene/backgrounds';
import { DESK_LABELS, selectDesk } from '../scene/desks';
import { equipmentSummary } from '../equipment/catalogue';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { clearSyncedData, db } from '../../db/db';
import type { Library } from '../../db/records';
import { clearImageCache, imageCacheSize } from '../../lib/imageCache';
import { relativeTime } from '../../lib/format';
import { syncNow } from '../../state/hooks';
import { clearCredentials, saveReminders, saveSecret, saveSnippet, saveTheme, type Reminders, type SnippetLength } from '../../state/settings';
import { RELEASES_URL } from '../../config/app';
import { checkForUpdate, downloadAndInstall, useUpdates } from '../updates/updater';
import { InstallPermissionSheet, UpdateProgress } from '../updates/UpdateUI';
import { SecretField } from './SecretField';
import { useApp } from '../../state/store';
import { ensureNotificationPermission } from '../anniversaries/notifications';
import './settings.css';

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span />
    </label>
  );
}

export function SettingsScreen({ lib }: { lib: Library }) {
  const settings = useApp((s) => s.settings);
  const sync = useApp((s) => s.sync);
  const navigate = useApp((s) => s.navigate);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const meta = useLiveQuery(async () => ({
    lastSync: (await db.meta.get('lastSync'))?.value as number | undefined,
    summary: (await db.meta.get('lastSyncSummary'))?.value as string | undefined,
  }), []);
  const cache = useLiveQuery(() => imageCacheSize(), [notice]);
  const busy = ['collection', 'details', 'dates', 'prices'].includes(sync.phase);

  async function setReminders(patch: Partial<Reminders>) {
    const next = { ...settings.reminders, ...patch };
    if (patch.enabled) {
      // Ask for Android 13+ notification permission only now, when reminders are switched on.
      const p = await ensureNotificationPermission();
      if (p === 'denied') {
        setNotice('Notifications are turned off for Crate. Allow them in Android Settings → Apps → Crate → Notifications, then try again.');
        return;
      }
      if (p === 'unsupported') setNotice('Reminders are scheduled on your phone. In the browser preview they are saved but not delivered.');
    }
    useApp.getState().setReminders(next);
    await saveReminders(next);
  }

  async function disconnect() {
    await clearCredentials();
    await clearSyncedData(false);
    useApp.getState().disconnect();
  }

  const time = `${String(settings.reminders.hour).padStart(2, '0')}:${String(settings.reminders.minute).padStart(2, '0')}`;

  return (
    <div className="screen settings">
      <header className="screen-header"><h1>Settings</h1></header>

      <h2 className="section-title">Discogs</h2>
      <div className="card stack">
        <div className="row">
          <div className="grow">
            <p>{settings.username}</p>
            <p className="small muted">Connected with a personal access token stored on this phone</p>
          </div>
        </div>
        {!confirmDisconnect
          ? <button className="btn" onClick={() => setConfirmDisconnect(true)}>Disconnect</button>
          : (
            <div className="stack">
              <p className="small">This removes your token and the synced collection from this phone. Your sort names, dates and image choices are kept in case you reconnect. Nothing changes on Discogs.</p>
              <div className="row">
                <button className="btn ghost" onClick={() => setConfirmDisconnect(false)}>Cancel</button>
                <button className="btn primary" onClick={() => void disconnect()}>Disconnect</button>
              </div>
            </div>
          )}
      </div>

      <h2 className="section-title">Sync</h2>
      <div className="card stack">
        <div className="row">
          <div className="grow">
            <p>Last synced {relativeTime(meta?.lastSync)}</p>
            {meta?.summary && <p className="small muted">{meta.summary}</p>}
            <p className="small muted">{lib.records.length} records · Syncs on open when it’s been over a day</p>
          </div>
        </div>
        <button className="btn" disabled={busy} onClick={() => void syncNow()}>{busy ? 'Syncing…' : 'Sync now'}</button>
      </div>

      <h2 className="section-title">Release anniversaries</h2>
      <div className="card">
        <div className="setting-row">
          <div className="grow"><p>Anniversary reminders</p><p className="small muted">A notification on the day an album you own was released</p></div>
          <Switch label="Anniversary reminders" checked={settings.reminders.enabled} onChange={(v) => void setReminders({ enabled: v })} />
        </div>
        <div className="setting-row" aria-disabled={!settings.reminders.enabled}>
          <label htmlFor="remind-time" className="grow">Time</label>
          <input id="remind-time" className="input time-input" type="time" value={time} disabled={!settings.reminders.enabled}
            onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); if (Number.isFinite(h) && Number.isFinite(m)) void setReminders({ hour: h!, minute: m! }); }} />
        </div>
        <div className="setting-row" aria-disabled={!settings.reminders.enabled}>
          <div className="grow"><p>Milestones only</p><p className="small muted">10, 25, 50, 60, 75 and 100 years</p></div>
          <Switch label="Milestones only" checked={settings.reminders.milestonesOnly} onChange={(v) => void setReminders({ milestonesOnly: v })} />
        </div>
        <button className="list-button setting-row" onClick={() => navigate({ name: 'anniversaries' })}>
          <span className="grow">This year’s anniversaries</span><ChevronRight size={20} aria-hidden />
        </button>
      </div>
      {notice && <p className="small notice" role="status">{notice}</p>}

      <h2 className="section-title">Release dates</h2>
      <div className="card">
        <button className="list-button setting-row" onClick={() => navigate({ name: 'dates' })}>
          <span className="grow"><p>Dates needing attention</p><p className="small muted">{lib.records.filter((r) => r.original?.needsReview).length || 'No'} dates to check · records without an exact date</p></span><ChevronRight size={20} aria-hidden />
        </button>
      </div>

      <h2 className="section-title">Shelf</h2>
      <div className="card">
        <button className="list-button setting-row" onClick={() => navigate({ name: 'sortNames' })}>
          <span className="grow"><p>Sort names</p><p className="small muted">Fix how records file on the shelf</p></span><ChevronRight size={20} aria-hidden />
        </button>
        <button className="list-button setting-row" onClick={() => navigate({ name: 'moods' })}>
          <span className="grow"><p>Moods</p><p className="small muted">Which styles count toward each Listening Session mood</p></span><ChevronRight size={20} aria-hidden />
        </button>
      </div>

      <h2 className="section-title">Appearance</h2>
      <div className="card">
        <div className="setting-row">
          <span className="grow">Theme</span>
          <div className="segmented" role="radiogroup" aria-label="Theme">
            {(['dark', 'light'] as const).map((t) => (
              <button key={t} role="radio" aria-checked={settings.theme === t} onClick={() => { useApp.getState().setTheme(t); void saveTheme(t); }}>
                {t === 'dark' ? 'Dark' : 'Light'}
              </button>
            ))}
          </div>
        </div>
        <div className="setting-block">
          <p>Background</p>
          <p className="small muted">A photo behind the record. Each downloads the first time you pick it (about 20 KB).</p>
          <div className="chip-wrap" role="radiogroup" aria-label="Background">
            {BACKGROUNDS.map((b) => (
              <button key={b} className="chip" role="radio" aria-checked={settings.background === b}
                onClick={() => { useApp.getState().patchSettings({ background: b }); void saveBackground(b); }}>{BACKGROUND_LABELS[b]}</button>
            ))}
          </div>
        </div>
        <div className="setting-block">
          <p>Desk</p>
          <p className="small muted">The surface your turntable and CD player sit on.{settings.desk === 'match' ? ` Now: ${selectDesk('match', settings.background).label}.` : ''}</p>
          <div className="chip-wrap" role="radiogroup" aria-label="Desk">
            {DESKS.map((d) => (
              <button key={d} className="chip" role="radio" aria-checked={settings.desk === d}
                onClick={() => { useApp.getState().patchSettings({ desk: d }); void saveDesk(d); }}>{DESK_LABELS[d]}</button>
            ))}
          </div>
        </div>
        <button className="list-button setting-row" onClick={() => navigate({ name: 'equipment' })}>
          <span className="grow"><p>My equipment</p><p className="small muted">{equipmentSummary(settings.turntable, settings.cdPlayer)}</p></span><ChevronRight size={20} aria-hidden />
        </button>
      </div>

      <Previews />

      <h2 className="section-title">Storage</h2>
      <div className="card stack">
        <p className="small muted">{cache ? `${cache.count} cached images, ${(cache.bytes / 1048576).toFixed(1)} MB` : '…'}</p>
        <button className="btn" onClick={() => void clearImageCache().then(() => setNotice('Image cache cleared. Covers will download again as you browse.'))}>Clear image cache</button>
      </div>

      <AppUpdates />

      <div className="card">
        <button className="list-button setting-row" onClick={() => navigate({ name: 'about' })}>
          <span className="grow"><p>About and credits</p><p className="small muted">Version, photo and texture credits, data sources</p></span><ChevronRight size={20} aria-hidden />
        </button>
      </div>

      <p className="small muted about">Crate reads your collection from Discogs and never changes it. Data provided by Discogs.</p>
    </div>
  );
}

function Previews() {
  const settings = useApp((s) => s.settings);
  const opts: Array<[SnippetLength, string]> = [[30, '30 s'], [60, '60 s'], ['full', 'Full']];
  return (
    <>
      <h2 className="section-title">Track previews</h2>
      <div className="card stack">
        <div className="setting-row">
          <span className="grow">Preview length<span className="small muted block">“Full” plays the whole track, YouTube only. iTunes clips are always 30 seconds.</span></span>
          <div className="segmented" role="radiogroup" aria-label="Preview length">
            {opts.map(([v, label]) => (
              <button key={String(v)} role="radio" aria-checked={settings.snippet === v} onClick={() => { useApp.getState().patchSettings({ snippet: v }); void saveSnippet(v); }}>{label}</button>
            ))}
          </div>
        </div>
        <SecretField
          id="youtube-key" label="YouTube API key (optional)" value={settings.youtubeKey} placeholder="AIza…"
          hint={<>Lets Crate search YouTube for tracks that Discogs has no video for (up to 90 searches a day; results are remembered for 30 days). Stored on this phone only. Steps are in the README.</>}
          onSave={async (v) => { await saveSecret('youtubeKey', v); useApp.getState().patchSettings({ youtubeKey: v }); }}
        />
      </div>
    </>
  );
}

function AppUpdates() {
  const token = useApp((s) => s.settings.githubToken);
  const { current, release, phase } = useUpdates();
  const newer = phase.name === 'available' || ['downloading', 'installing', 'waiting-for-android', 'needs-permission'].includes(phase.name);
  return (
    <>
      <h2 className="section-title">App updates</h2>
      <div className="card stack">
        <div>
          <p>Crate {current ?? '…'}</p>
          <p className="small muted">
            {phase.name === 'checking' ? 'Checking GitHub…'
              : newer && release ? `Version ${release.version} is available`
              : phase.name === 'up-to-date' ? 'You have the latest version'
              : 'Checks GitHub for a new version once a day'}
          </p>
        </div>
        <UpdateProgress phase={phase} />
        {newer && phase.name === 'available'
          ? <button className="btn primary" onClick={() => void downloadAndInstall(token)}>Update to {release?.version}</button>
          : <button className="btn" disabled={phase.name === 'checking' || phase.name === 'downloading'} onClick={() => void checkForUpdate(token)}>Check for updates</button>}
        <SecretField
          id="github-token" label="GitHub token (optional)" value={token} placeholder="github_pat_…"
          hint={<>Only needed if the Crate repository is private. Use a fine-grained token with read-only “Contents” access to that one repository. Stored on this phone only. Steps are in the README. Releases: <a href={RELEASES_URL} target="_blank" rel="noopener">GitHub</a>.</>}
          onSave={async (v) => { await saveSecret('githubToken', v); useApp.getState().patchSettings({ githubToken: v }); }}
        />
      </div>
      {phase.name === 'needs-permission' && (
        <InstallPermissionSheet onClose={() => useUpdates.getState().set({ phase: { name: 'available' } })} onAllowed={() => void downloadAndInstall(token)} />
      )}
    </>
  );
}
