import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { create } from 'zustand';
import { httpGetJson } from '../../api/http';
import { GITHUB_OWNER, GITHUB_REPO } from '../../config/app';
import { CrateUpdater, type InstallStatus } from '../../native/plugins';
import { getPref, setPref } from '../../state/settings';
import { displayVersion, isNewer } from './version';

// In-app updates from GitHub Releases.
//  1. GET /repos/{owner}/{repo}/releases/latest (optionally with a fine-grained token).
//  2. If its tag is newer than this app's versionName, offer the crate.apk asset.
//  3. Download natively with progress, then hand it to Android's package installer.
// The GitHub token is never logged; it is only sent to api.github.com.

const DAY = 24 * 3600 * 1000;
const native = Capacitor.isNativePlatform();

export interface ReleaseInfo {
  tag: string;
  version: string;
  name: string;
  notes: string;
  publishedAt: string;
  apk: { apiUrl: string; downloadUrl: string; size: number; sha256?: string } | null;
}

export type UpdatePhase =
  | { name: 'idle' }
  | { name: 'checking' }
  | { name: 'up-to-date'; checkedAt: number }
  | { name: 'available' }
  | { name: 'needs-permission' }
  | { name: 'downloading'; received: number; total: number }
  | { name: 'installing' }
  | { name: 'waiting-for-android' }
  | { name: 'error'; message: string };

interface UpdateState {
  current: string | null;
  release: ReleaseInfo | null;
  phase: UpdatePhase;
  dismissed: string | null;
  justUpdatedTo: string | null;
  set(p: Partial<Omit<UpdateState, 'set'>>): void;
}

export const useUpdates = create<UpdateState>((set) => ({
  current: null, release: null, phase: { name: 'idle' }, dismissed: null, justUpdatedTo: null,
  set: (p) => set(p),
}));

interface GhAsset { url: string; browser_download_url: string; name: string; size: number; digest?: string | null; content_type?: string }
interface GhRelease { tag_name: string; name: string | null; body: string | null; published_at: string; draft: boolean; prerelease: boolean; assets: GhAsset[] }

function ghHeaders(token: string | null, accept = 'application/vnd.github+json'): Record<string, string> {
  return {
    Accept: accept,
    'X-GitHub-Api-Version': '2026-03-10',
    'User-Agent': 'CrateVinylApp-Updater',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function currentVersion(): Promise<string> {
  if (native) return (await App.getInfo()).version;
  return import.meta.env.VITE_APP_VERSION ?? '0.0.0-dev';
}

export function describeGitHubError(status: number, hasToken: boolean): string {
  if (status === 401) return 'GitHub didn’t accept the token. It may have expired; create a new one (see the README) and paste it in Settings.';
  if (status === 403) return hasToken
    ? 'GitHub refused the request. Check the token has read-only “Contents” access to the Crate repository.'
    : 'GitHub is limiting requests right now. Try again in an hour, or add a GitHub token in Settings.';
  if (status === 404) return hasToken
    ? 'No release found. Check the token can see the Crate repository.'
    : 'No release found. If the Crate repository is private, add a GitHub token in Settings.';
  return `GitHub returned an error (${status}). Try again later.`;
}

export function parseRelease(r: GhRelease): ReleaseInfo {
  const apk = r.assets.find((a) => /\.apk$/i.test(a.name)) ?? null;
  return {
    tag: r.tag_name,
    version: displayVersion(r.tag_name),
    name: r.name || `Crate ${displayVersion(r.tag_name)}`,
    notes: (r.body ?? '').trim(),
    publishedAt: r.published_at,
    apk: apk ? {
      apiUrl: apk.url, downloadUrl: apk.browser_download_url, size: apk.size,
      sha256: apk.digest?.startsWith('sha256:') ? apk.digest.slice(7) : undefined,
    } : null,
  };
}

/** Ask GitHub for the latest release. `auto` checks at most once a day. */
export async function checkForUpdate(token: string | null, auto = false): Promise<void> {
  const st = useUpdates.getState();
  if (st.phase.name === 'checking' || st.phase.name === 'downloading' || st.phase.name === 'installing') return;
  if (auto) {
    const last = Number(await getPref('lastUpdateCheck')) || 0;
    if (Date.now() - last < DAY) return;
  }
  const current = await currentVersion();
  st.set({ current, phase: { name: 'checking' } });
  try {
    const res = await httpGetJson<GhRelease>(`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`, ghHeaders(token));
    if (res.status !== 200) {
      // Quietly give up on automatic checks; explain on a manual one.
      useUpdates.getState().set({ phase: auto ? { name: 'idle' } : { name: 'error', message: describeGitHubError(res.status, !!token) } });
      return;
    }
    await setPref('lastUpdateCheck', String(Date.now()));
    const release = parseRelease(res.data);
    if (isNewer(release.tag, current) && release.apk) {
      useUpdates.getState().set({ release, phase: { name: 'available' }, dismissed: auto ? await getPref('dismissedUpdate') : null });
    } else {
      useUpdates.getState().set({ release, phase: { name: 'up-to-date', checkedAt: Date.now() } });
    }
  } catch {
    useUpdates.getState().set({ phase: auto ? { name: 'idle' } : { name: 'error', message: 'Can’t reach GitHub. Check your connection and try again.' } });
  }
}

export async function dismissUpdate(): Promise<void> {
  const r = useUpdates.getState().release;
  if (r) await setPref('dismissedUpdate', r.tag);
  useUpdates.getState().set({ dismissed: r?.tag ?? null });
}

let listenersReady = false;
function ensureListeners() {
  if (listenersReady || !native) return;
  listenersReady = true;
  void CrateUpdater.addListener('downloadProgress', (p) => {
    if (useUpdates.getState().phase.name === 'downloading') useUpdates.getState().set({ phase: { name: 'downloading', received: p.received, total: p.total } });
  });
  void CrateUpdater.addListener('installStatus', (s: InstallStatus) => {
    const set = useUpdates.getState().set;
    if (s.status === 'pending-user') set({ phase: { name: 'waiting-for-android' } });
    else if (s.status === 'success') set({ phase: { name: 'waiting-for-android' } }); // Android restarts Crate on its own
    else if (s.status === 'cancelled') set({ phase: { name: 'available' } });
    else set({ phase: { name: 'error', message: `${s.message ?? 'Android couldn’t install the update.'} Try again.` } });
  });
}

/** Can Crate install apps? On first use Android asks to allow “Install unknown apps”. */
export async function installAllowed(): Promise<boolean> {
  if (!native) return false;
  return (await CrateUpdater.canInstall()).allowed;
}

export async function openInstallPermission(): Promise<boolean> {
  return (await CrateUpdater.openInstallSettings()).allowed;
}

/** Download the APK (with progress) and hand it to the installer. */
export async function downloadAndInstall(token: string | null): Promise<void> {
  const { release, set } = useUpdates.getState();
  if (!release?.apk) return;
  if (!native) { set({ phase: { name: 'error', message: 'Updates install on the phone. In the browser preview, there is nothing to install.' } }); return; }
  ensureListeners();
  if (!(await installAllowed())) { set({ phase: { name: 'needs-permission' } }); return; }
  set({ phase: { name: 'downloading', received: 0, total: release.apk.size } });
  try {
    // With a token, the API asset URL works for private repos; without one, the public download URL.
    const dl = token
      ? await CrateUpdater.download({ url: release.apk.apiUrl, headers: ghHeaders(token, 'application/octet-stream'), sha256: release.apk.sha256 })
      : await CrateUpdater.download({ url: release.apk.downloadUrl, headers: { Accept: 'application/octet-stream' }, sha256: release.apk.sha256 });
    set({ phase: { name: 'installing' } });
    await CrateUpdater.install({ path: dl.path });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    set({ phase: /cancel/i.test(msg) ? { name: 'available' } : { name: 'error', message: msg } });
  }
}

export async function cancelDownload(): Promise<void> {
  if (native) await CrateUpdater.cancelDownload();
}

/**
 * On launch: remove leftover downloads and, if the version changed since the
 * last run, note it so the app can say “Updated to …”.
 */
export async function afterLaunch(): Promise<void> {
  const current = await currentVersion();
  useUpdates.getState().set({ current });
  if (native) { try { await CrateUpdater.cleanup(); } catch { /* nothing to clean */ } }
  const last = await getPref('lastRunVersion');
  if (last && last !== current && isNewer(current, last)) useUpdates.getState().set({ justUpdatedTo: current });
  await setPref('lastRunVersion', current);
}
