// Choosing an original release date from outside sources when Discogs only
// has a year. Rules:
//  - Only full dates (year, month and day) count. Never invent a day.
//  - The year must match the Discogs original year. One year off is accepted
//    but flagged for review; anything further is rejected.
//  - Exact-year matches win over one-year-off ones; within each, MusicBrainz
//    comes before Wikidata, and the earliest date wins within a source.

import { isFullDate, parseDiscogsDate, type PartialDate } from './anniversary';

export type ExternalSource = 'musicbrainz' | 'wikidata';
export const SOURCE_PRIORITY: ExternalSource[] = ['musicbrainz', 'wikidata'];

export interface DateCandidate { source: ExternalSource; date: string }

export type DateResolution =
  | { status: 'resolved'; date: Required<PartialDate>; source: ExternalSource; needsReview: boolean }
  | { status: 'unresolved'; reason: 'no-candidates' | 'no-full-date' | 'year-mismatch' };

export function resolveExternalDate(discogsYear: number | null, candidates: DateCandidate[]): DateResolution {
  if (!candidates.length) return { status: 'unresolved', reason: 'no-candidates' };
  const full = candidates
    .map((c) => ({ ...c, parsed: parseDiscogsDate(c.date) }))
    .filter((c): c is DateCandidate & { parsed: Required<PartialDate> } => isFullDate(c.parsed));
  if (!full.length) return { status: 'unresolved', reason: 'no-full-date' };
  if (!discogsYear) return { status: 'unresolved', reason: 'year-mismatch' }; // nothing to check against

  const rank = (c: { source: ExternalSource; parsed: Required<PartialDate> }) => {
    const off = Math.abs(c.parsed.year - discogsYear);
    return [off, SOURCE_PRIORITY.indexOf(c.source), c.parsed.year * 10000 + c.parsed.month * 100 + c.parsed.day];
  };
  const usable = full.filter((c) => Math.abs(c.parsed.year - discogsYear) <= 1)
    .sort((a, b) => { const x = rank(a), y = rank(b); return x[0]! - y[0]! || x[1]! - y[1]! || x[2]! - y[2]!; });
  const best = usable[0];
  if (!best) return { status: 'unresolved', reason: 'year-mismatch' };
  return { status: 'resolved', date: best.parsed, source: best.source, needsReview: best.parsed.year !== discogsYear };
}

/**
 * Wikidata time values look like "+1959-08-17T00:00:00Z" with a precision
 * (11 = day, 10 = month, 9 = year). Only day precision becomes a full date.
 */
export function wikidataTimeToDate(time: string | undefined, precision: number | undefined): string | null {
  if (!time || precision !== 11) return null;
  const m = time.match(/^\+?(\d{4})-(\d{2})-(\d{2})T/);
  if (!m || m[2] === '00' || m[3] === '00') return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}
