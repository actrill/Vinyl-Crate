import { Preferences } from '@capacitor/preferences';

// Settings live in Capacitor Preferences (Android SharedPreferences, private to
// the app). The Discogs token is stored here, on the device only. It is never
// logged and never leaves the phone except in the Authorization header to Discogs.

export interface Reminders { enabled: boolean; hour: number; minute: number; milestonesOnly: boolean }
export type Theme = 'dark' | 'light';

export type SnippetLength = 30 | 60 | 'full';

export interface Settings {
  username: string | null;
  token: string | null;
  theme: Theme;
  reminders: Reminders;
  view: 'grid' | 'shelf';
  /** Optional GitHub fine-grained token (read-only Contents on the Crate repo), for updates from a private repo. */
  githubToken: string | null;
  /** Optional YouTube Data API key, for preview searches when Discogs has no video. */
  youtubeKey: string | null;
  snippet: SnippetLength;
}

export const DEFAULT_REMINDERS: Reminders = { enabled: false, hour: 9, minute: 0, milestonesOnly: false };

const K = {
  username: 'crate.username', token: 'crate.token', theme: 'crate.theme', reminders: 'crate.reminders', view: 'crate.view',
  githubToken: 'crate.githubToken', youtubeKey: 'crate.youtubeKey', snippet: 'crate.snippet',
};

export async function loadSettings(): Promise<Settings> {
  const [u, t, th, r, v, gh, yk, sn] = await Promise.all(Object.values(K).map((key) => Preferences.get({ key })));
  let reminders = DEFAULT_REMINDERS;
  try { if (r?.value) reminders = { ...DEFAULT_REMINDERS, ...JSON.parse(r.value) }; } catch { /* default */ }
  return {
    username: u?.value ?? null,
    token: t?.value ?? null,
    theme: th?.value === 'light' ? 'light' : 'dark',
    reminders,
    view: v?.value === 'shelf' ? 'shelf' : 'grid',
    githubToken: gh?.value || null,
    youtubeKey: yk?.value || null,
    snippet: sn?.value === '30' ? 30 : sn?.value === 'full' ? 'full' : 60,
  };
}

export async function saveCredentials(username: string, token: string): Promise<void> {
  await Preferences.set({ key: K.username, value: username });
  await Preferences.set({ key: K.token, value: token });
}

export async function clearCredentials(): Promise<void> {
  await Preferences.remove({ key: K.username });
  await Preferences.remove({ key: K.token });
}

export async function saveTheme(theme: Theme) { await Preferences.set({ key: K.theme, value: theme }); }
export async function saveReminders(r: Reminders) { await Preferences.set({ key: K.reminders, value: JSON.stringify(r) }); }
export async function saveView(v: 'grid' | 'shelf') { await Preferences.set({ key: K.view, value: v }); }

/** Secrets (tokens, keys) are stored like the Discogs token: on this phone only, never logged. */
export async function saveSecret(name: 'githubToken' | 'youtubeKey', value: string | null) {
  if (value) await Preferences.set({ key: K[name], value });
  else await Preferences.remove({ key: K[name] });
}
export async function saveSnippet(v: SnippetLength) { await Preferences.set({ key: K.snippet, value: String(v) }); }

/** Small values that aren't settings (last update check, dismissed version…). */
export async function getPref(key: string): Promise<string | null> { return (await Preferences.get({ key: `crate.${key}` })).value; }
export async function setPref(key: string, value: string | null) {
  if (value === null) await Preferences.remove({ key: `crate.${key}` });
  else await Preferences.set({ key: `crate.${key}`, value });
}
