// Cover Art Archive images for a release, found through a MusicBrainz match.
//
// Matching tries the most specific clue first: the barcode, then the catalogue
// number (with the label), then artist + title + year. A candidate only counts
// if it really matches on that clue and the archive has artwork for it.
// MusicBrainz is called at most once a second with a descriptive User-Agent
// (see dateSources.getJson). Everything here is read-only.

import type { DiscogsRelease } from './types';
import type { ImageRole } from '../db/db';
import { normalizeTitle } from '../lib/trackMatch';
import { getJson } from './dateSources';

export type MatchTier = 'barcode' | 'catno' | 'title';
export const TIER_LABEL: Record<MatchTier, string> = { barcode: 'barcode', catno: 'catalogue number', title: 'artist, title and year' };

export interface MbRelease {
  id: string;
  score?: number;
  title?: string;
  date?: string;
  barcode?: string | null;
  'label-info'?: Array<{ 'catalog-number'?: string | null; label?: { name?: string } | null }>;
  'artist-credit'?: Array<{ name?: string; joinphrase?: string; artist?: { name?: string } }>;
  'cover-art-archive'?: { artwork?: boolean; count?: number; front?: boolean };
}

export interface CaaImage {
  url: string;
  thumb: string;
  types: string[];
  comment?: string;
}

export interface CoverArtMatch { mbid: string; tier: MatchTier; images: CaaImage[] }

const digits = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '');
/** Catalogue numbers are written many ways: "CL 1355", "CL-1355", "cl1355". */
export const normCatno = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const quote = (s: string) => `"${s.replace(/(["\\])/g, '\\$1')}"`;
const firstArtist = (rel: DiscogsRelease) => (rel.artists?.[0]?.name ?? '').replace(/\s*\(\d+\)$/, '');

export function barcodesOf(rel: DiscogsRelease): string[] {
  const out = (rel.identifiers ?? []).filter((i) => /barcode|upc|ean/i.test(i.type)).map((i) => digits(i.value)).filter((d) => d.length >= 8);
  return [...new Set(out)];
}

export function catnosOf(rel: DiscogsRelease): Array<{ catno: string; label: string }> {
  return (rel.labels ?? []).filter((l) => l.catno && !/^none$/i.test(l.catno)).map((l) => ({ catno: l.catno, label: l.name.replace(/\s*\(\d+\)$/, '') }));
}

/** MusicBrainz search queries, most specific first. */
export function caaQueries(rel: DiscogsRelease): Array<{ tier: MatchTier; query: string }> {
  const q: Array<{ tier: MatchTier; query: string }> = [];
  for (const b of barcodesOf(rel)) q.push({ tier: 'barcode', query: `barcode:${b}` });
  for (const c of catnosOf(rel)) q.push({ tier: 'catno', query: `catno:${quote(c.catno)}${c.label ? ` AND label:${quote(c.label)}` : ''}` });
  const artist = firstArtist(rel);
  if (rel.title) q.push({ tier: 'title', query: [`release:${quote(rel.title)}`, artist && !/^various$/i.test(artist) ? `artist:${quote(artist)}` : '', rel.year ? `date:${rel.year}` : ''].filter(Boolean).join(' AND ') });
  return q;
}

function creditOf(m: MbRelease) {
  return (m['artist-credit'] ?? []).map((c) => `${c.name ?? c.artist?.name ?? ''}${c.joinphrase ?? ''}`).join('');
}

/** Does this MusicBrainz release really match on the clue we searched for? */
export function matchesOn(rel: DiscogsRelease, tier: MatchTier, m: MbRelease): boolean {
  switch (tier) {
    case 'barcode': return !!digits(m.barcode) && barcodesOf(rel).includes(digits(m.barcode));
    case 'catno': {
      const ours = new Set(catnosOf(rel).map((c) => normCatno(c.catno)));
      return (m['label-info'] ?? []).some((li) => ours.has(normCatno(li['catalog-number'])));
    }
    case 'title': {
      if (!m.title || normalizeTitle(m.title) !== normalizeTitle(rel.title)) return false;
      const a = normalizeTitle(firstArtist(rel)), c = normalizeTitle(creditOf(m));
      if (a && !/^various$/.test(a) && !(c.includes(a) || a.includes(c))) return false;
      const y = Number(m.date?.slice(0, 4));
      return !rel.year || !y || Math.abs(y - rel.year) <= 1;
    }
  }
}

/** The best candidate for a tier: it must match and have artwork; then most images, then highest score. */
export function pickMbRelease(rel: DiscogsRelease, tier: MatchTier, list: MbRelease[]): MbRelease | null {
  const ok = list.filter((m) => m['cover-art-archive']?.artwork && matchesOn(rel, tier, m));
  ok.sort((a, b) => (b['cover-art-archive']?.count ?? 0) - (a['cover-art-archive']?.count ?? 0) || (b.score ?? 0) - (a.score ?? 0));
  return ok[0] ?? null;
}

/** Suggested tag for a Cover Art Archive image type. */
export function caaRole(types: string[], family: 'vinyl' | 'cd' | 'other'): ImageRole {
  const t = types.map((x) => x.toLowerCase());
  if (t.includes('front')) return 'front';
  if (t.includes('back')) return 'back';
  if (t.includes('medium')) return family === 'cd' ? 'disc' : 'labelA';
  if (t.some((x) => ['booklet', 'liner', 'poster', 'sticker'].includes(x))) return 'insert';
  return 'other';
}

interface CaaListing { images?: Array<{ image: string; thumbnails?: Record<string, string>; types?: string[]; comment?: string }> }

/** Find this release on MusicBrainz and list its Cover Art Archive images. */
export async function findCoverArt(rel: DiscogsRelease, onStep?: (tier: MatchTier) => void): Promise<CoverArtMatch | null> {
  const tried = new Set<string>();
  for (const { tier, query } of caaQueries(rel)) {
    if (tried.has(query)) continue;
    tried.add(query);
    onStep?.(tier);
    const data = await getJson<{ releases?: MbRelease[] }>(`https://musicbrainz.org/ws/2/release/?query=${encodeURIComponent(query)}&limit=15&fmt=json`);
    const best = pickMbRelease(rel, tier, data?.releases ?? []);
    if (!best) continue;
    const listing = await getJson<CaaListing>(`https://coverartarchive.org/release/${best.id}`);
    const images = (listing?.images ?? []).map((i) => ({
      url: i.thumbnails?.['1200'] ?? i.thumbnails?.large ?? i.image,
      thumb: i.thumbnails?.['250'] ?? i.thumbnails?.small ?? i.image,
      types: i.types ?? [],
      comment: i.comment || undefined,
    }));
    if (images.length) return { mbid: best.id, tier, images };
  }
  return null;
}
