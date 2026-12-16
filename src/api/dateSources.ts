// Read-only lookups of original release dates on MusicBrainz and Wikidata.
//
// MusicBrainz allows one request per second per client and wants a descriptive
// User-Agent; Wikidata asks for the same and answers 429 when busy. Both are
// called one at a time through a small per-host queue, and a 503/429 is
// retried after the Retry-After delay.

import { LOOKUP_USER_AGENT } from '../config/app';
import type { DateCandidate } from '../lib/dateResolve';
import { wikidataTimeToDate } from '../lib/dateResolve';
import { normalizeTitle } from '../lib/trackMatch';
import { httpGetJson } from './http';

const GAP_MS = 1100;
const last = new Map<string, number>();
const chain = new Map<string, Promise<unknown>>();

/** Run `fn` no sooner than GAP_MS after the previous call to the same host. */
function throttled<T>(host: string, fn: () => Promise<T>): Promise<T> {
  const prev = chain.get(host) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(async () => {
    const wait = (last.get(host) ?? 0) + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    try { return await fn(); } finally { last.set(host, Date.now()); }
  });
  chain.set(host, next);
  return next;
}

export async function getJson<T>(url: string): Promise<T | null> {
  const host = new URL(url).host;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await throttled(host, () => httpGetJson<T>(url, { 'User-Agent': LOOKUP_USER_AGENT, Accept: 'application/json' }));
    if (res.status === 200) return res.data;
    if (res.status === 503 || res.status === 429) {
      const after = Number(res.headers['retry-after']);
      await new Promise((r) => setTimeout(r, Math.min(30, Number.isFinite(after) && after > 0 ? after : 2 * (attempt + 1)) * 1000));
      continue;
    }
    return null; // 404 and friends: nothing to find
  }
  return null;
}

export interface LookupQuery { title: string; artist: string | null }

const quote = (s: string) => `"${s.replace(/(["\\])/g, '\\$1')}"`;
const same = (a: string, b: string) => normalizeTitle(a) === normalizeTitle(b);
const artistMatches = (credit: string, artist: string | null) => {
  if (!artist) return true;
  const a = normalizeTitle(artist), c = normalizeTitle(credit);
  return !!a && !!c && (c.includes(a) || a.includes(c));
};

interface MbSearch {
  'release-groups'?: Array<{
    score?: number; title?: string; 'first-release-date'?: string; 'primary-type'?: string; 'secondary-types'?: string[];
    'artist-credit'?: Array<{ name?: string; joinphrase?: string; artist?: { name?: string } }>;
  }>;
}

/** First-release dates of matching MusicBrainz release groups (albums, not compilations). */
export async function musicBrainzCandidates(q: LookupQuery): Promise<DateCandidate[]> {
  const parts = [`releasegroup:${quote(q.title)}`, 'primarytype:album'];
  if (q.artist) parts.push(`artist:${quote(q.artist)}`);
  const url = `https://musicbrainz.org/ws/2/release-group/?query=${encodeURIComponent(parts.join(' AND '))}&limit=10&fmt=json`;
  const data = await getJson<MbSearch>(url);
  return (data?.['release-groups'] ?? [])
    .filter((g) => (g.score ?? 0) >= 85 && g.title && same(g.title, q.title))
    .filter((g) => !(g['secondary-types'] ?? []).some((t) => /compilation/i.test(t)))
    .filter((g) => artistMatches((g['artist-credit'] ?? []).map((c) => `${c.name ?? c.artist?.name ?? ''}${c.joinphrase ?? ''}`).join(''), q.artist))
    .flatMap((g) => (g['first-release-date'] ? [{ source: 'musicbrainz' as const, date: g['first-release-date'] }] : []));
}

interface WdSearch { search?: Array<{ id: string; label?: string; description?: string }> }
interface WdEntities {
  entities?: Record<string, { claims?: Record<string, Array<{ mainsnak?: { datavalue?: { value?: { id?: string; time?: string; precision?: number } } } }>> }>;
}
/** album, studio album, live album, soundtrack album */
const ALBUM_TYPES = new Set(['Q482994', 'Q208569', 'Q209939', 'Q4176708']);

/** Publication dates (P577, day precision only) of matching Wikidata albums. */
export async function wikidataCandidates(q: LookupQuery): Promise<DateCandidate[]> {
  const search = await getJson<WdSearch>(
    `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(q.title)}&language=en&type=item&limit=10&format=json&origin=*`,
  );
  // The short description names the artist ("1959 studio album by Miles Davis").
  const hits = (search?.search ?? []).filter((h) => h.label && same(h.label, q.title) && /album/i.test(h.description ?? '') && artistMatches(h.description ?? '', q.artist));
  if (!hits.length) return [];
  const ents = await getJson<WdEntities>(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${hits.slice(0, 5).map((h) => h.id).join('|')}&props=claims&format=json&origin=*`,
  );
  const out: DateCandidate[] = [];
  for (const e of Object.values(ents?.entities ?? {})) {
    const types = (e.claims?.P31 ?? []).map((c) => c.mainsnak?.datavalue?.value?.id);
    if (!types.some((t) => t && ALBUM_TYPES.has(t))) continue;
    for (const c of e.claims?.P577 ?? []) {
      const v = c.mainsnak?.datavalue?.value;
      const d = wikidataTimeToDate(v?.time, v?.precision);
      if (d) out.push({ source: 'wikidata', date: d });
    }
  }
  return out;
}
