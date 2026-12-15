import { create } from 'zustand';
import { musicBrainzCandidates, wikidataCandidates } from '../../api/dateSources';
import { db, type DateLookupRow } from '../../db/db';
import type { RecordView } from '../../db/records';
import { resolveExternalDate, type DateCandidate } from '../../lib/dateResolve';
import { stripDisambiguation } from '../../lib/sortName';

// Fills in missing original release dates in the background after a sync.
// Only records whose Discogs date has no day are looked up, one at a time
// (the clients keep to one request a second per service). Nothing is ever
// guessed: a date is used only when a source has the full date and its year
// matches the Discogs year (one year off is used but flagged for review).

const RETRY_UNRESOLVED_MS = 30 * 24 * 3600 * 1000;

export const useDateLookups = create<{ running: boolean; done: number; total: number }>(() => ({ running: false, done: 0, total: 0 }));

/** The Discogs year a lookup for this record should be checked against. */
export function discogsYearFor(r: RecordView, row?: DateLookupRow): number | null {
  if (!r.original || r.original.source === 'manual') return null;
  if (r.original.source === 'musicbrainz' || r.original.source === 'wikidata') return row?.discogsYear ?? null;
  return r.original.date.day ? null : r.original.date.year;
}

export function needsLookup(r: RecordView, row: DateLookupRow | undefined, now = Date.now()): boolean {
  const year = discogsYearFor(r, row);
  if (!year || !r.release) return false;
  if (!row || row.discogsYear !== year) return true;
  return row.status === 'unresolved' && now - row.checkedAt > RETRY_UNRESOLVED_MS;
}

function queryFor(r: RecordView) {
  const artists = r.release?.artists ?? [];
  const first = artists[0] ? stripDisambiguation(artists[0].name) : null;
  return { title: r.title, artist: first && !/^various$/i.test(first) ? first : null };
}

/**
 * Demo account only: canned answers so the feature can be tried offline.
 * The demo collection's dates are illustrative, and so are these.
 */
function demoCandidates(r: RecordView, year: number): DateCandidate[] {
  const m = String((r.releaseId % 9) + 1).padStart(2, '0'), d = String((r.releaseId % 27) + 1).padStart(2, '0');
  if (r.releaseId % 3 === 0) return [{ source: 'musicbrainz', date: `${year}-${m}-${d}` }];
  if (r.releaseId % 3 === 1) return [{ source: 'wikidata', date: `${year + 1}-${m}-${d}` }];
  return [{ source: 'musicbrainz', date: String(year) }]; // year only: never becomes a date
}

let running = false;

export async function runDateLookups(records: RecordView[], demo: boolean): Promise<void> {
  if (running) return;
  running = true;
  try {
    const rows = new Map((await db.dateLookups.toArray()).map((x) => [x.releaseId, x]));
    const seen = new Set<number>();
    const todo = records.filter((r) => {
      if (seen.has(r.releaseId)) return false;
      seen.add(r.releaseId);
      return needsLookup(r, rows.get(r.releaseId));
    });
    if (!todo.length) return;
    useDateLookups.setState({ running: true, done: 0, total: todo.length });
    for (const [i, r] of todo.entries()) {
      const year = discogsYearFor(r, rows.get(r.releaseId))!;
      let candidates: DateCandidate[] = [];
      try {
        if (demo) { await new Promise((ok) => setTimeout(ok, 120)); candidates = demoCandidates(r, year); }
        else {
          const q = queryFor(r);
          candidates = await musicBrainzCandidates(q);
          // Wikidata only when MusicBrainz has no full date in the right year range.
          if (resolveExternalDate(year, candidates).status !== 'resolved') candidates = [...candidates, ...(await wikidataCandidates(q))];
        }
      } catch {
        useDateLookups.setState({ done: i + 1 });
        continue; // offline or the service is down: try again after the next sync
      }
      const res = resolveExternalDate(year, candidates);
      const prev = rows.get(r.releaseId);
      const row: DateLookupRow = res.status === 'resolved'
        ? {
          releaseId: r.releaseId, discogsYear: year, status: 'resolved', date: `${res.date.year}-${String(res.date.month).padStart(2, '0')}-${String(res.date.day).padStart(2, '0')}`,
          source: res.source, needsReview: res.needsReview, checkedAt: Date.now(),
        }
        : { releaseId: r.releaseId, discogsYear: year, status: 'unresolved', needsReview: false, checkedAt: Date.now() };
      // Keep your confirmation if the answer didn't change.
      if (prev?.confirmed && prev.date === row.date && prev.source === row.source) row.confirmed = true;
      await db.dateLookups.put(row);
      useDateLookups.setState({ done: i + 1 });
    }
  } finally {
    running = false;
    useDateLookups.setState({ running: false });
  }
}

export async function confirmLookup(releaseId: number) {
  await db.dateLookups.update(releaseId, { confirmed: true });
}
