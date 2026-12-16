import { Preferences } from '@capacitor/preferences';

// Settings live in Capacitor Preferences (Android SharedPreferences, private to
// the app). The Discogs token is stored here, on the device only. It is never
// logged and never leaves the phone except in the Authorization header to Discogs.

export interface Reminders { enabled: boolean; hour: number; minute: number; milestonesOnly: boolean }
export type Theme = 'dark' | 'light';

export type SnippetLength = 30 | 60 | 'full';

export const BACKGROUNDS = ['none', 'cafe', 'bookstore', 'warehouse', 'livingroom', 'study', 'christmas'] as const;
export type BackgroundId = (typeof BACKGROUNDS)[number];
export const DESKS = ['match', 'oak', 'walnut', 'darkwood', 'reclaimed', 'laminate', 'lacquer', 'marble'] as const;
export type DeskChoice = (typeof DESKS)[number];

/** What you said you own: a catalogue id, or your own words when it isn't in the catalogue. */
export interface Equipment { query: string; id: string | null }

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
  /** Photo behind the record screen ('none' = the plain grey). */
  background: BackgroundId;
  desk: DeskChoice;
  turntable: Equipment | null;
  cdPlayer: Equipment | null;
}

export const DEFAULT_REMINDERS: Reminders = { enabled: false, hour: 9, minute: 0, milestonesOnly: false };

const K = {
  username: 'crate.username', token: 'crate.token', theme: 'crate.theme', reminders: 'crate.reminders', view: 'crate.view',
  githubToken: 'crate.githubToken', youtubeKey: 'crate.youtubeKey', snippet: 'crate.snippet',
  background: 'crate.background', desk: 'crate.desk', turntable: 'crate.turntable', cdPlayer: 'crate.cdPlayer',
};

export async function loadSettings(): Promise<Settings> {
  const [u, t, th, r, v, gh, yk, sn, bg, dk, tt, cdp] = await Promise.all(Object.values(K).map((key) => Preferences.get({ key })));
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
    background: (BACKGROUNDS as readonly string[]).includes(bg?.value ?? '') ? (bg!.value as BackgroundId) : 'none',
    desk: (DESKS as readonly string[]).includes(dk?.value ?? '') ? (dk!.value as DeskChoice) : 'match',
    turntable: parseEquipment(tt?.value),
    cdPlayer: parseEquipment(cdp?.value),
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
export async function saveBackground(v: BackgroundId) { await Preferences.set({ key: K.background, value: v }); }
export async function saveDesk(v: DeskChoice) { await Preferences.set({ key: K.desk, value: v }); }
export async function saveEquipment(kind: 'turntable' | 'cdPlayer', v: Equipment | null) {
  if (v) await Preferences.set({ key: K[kind], value: JSON.stringify(v) });
  else await Preferences.remove({ key: K[kind] });
}

function parseEquipment(raw: string | null | undefined): Equipment | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Equipment;
    return typeof v.query === 'string' ? { query: v.query, id: typeof v.id === 'string' ? v.id : null } : null;
  } catch { return null; }
}

/** Small values that aren't settings (last update check, dismissed version…). */
export async function getPref(key: string): Promise<string | null> { return (await Preferences.get({ key: `crate.${key}` })).value; }
export async function setPref(key: string, value: string | null) {
  if (value === null) await Preferences.remove({ key: `crate.${key}` });
  else await Preferences.set({ key: `crate.${key}`, value });
}
