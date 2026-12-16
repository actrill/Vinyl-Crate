// Mood matching and random picks for Listening Sessions. Pure functions so
// they can be unit-tested with a seeded random number generator.

import type { MoodDefinition, MoodStyleOverrides } from '../config/moods';

export interface MoodInput {
  instanceId: number;
  folderId: number;
  folderName: string;
  title: string;
  genres: string[];
  styles: string[];
  formatSummary: string;
  year: number | null;
  /** Physical format family, for the Session format filter. */
  fmt?: { family: string };
}

export type MediaFilter = 'all' | 'vinyl' | 'cd';

const lc = (s: string) => s.toLowerCase();
const words = (s: string, keys: string[] | undefined) => !!keys?.some((k) => new RegExp(`\\b${k.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(lc(s)));

/** Mood definitions with any style lists the user edited in Settings. */
export function effectiveMoods(moods: MoodDefinition[], overrides: MoodStyleOverrides | undefined): MoodDefinition[] {
  return moods.map((m) => (overrides?.[m.id] ? { ...m, styles: overrides[m.id]! } : m));
}

export function matchesMood(r: MoodInput, mood: MoodDefinition): boolean {
  const styles = new Set(r.styles.map(lc));
  const genres = new Set(r.genres.map(lc));
  if (mood.styles.some((s) => styles.has(lc(s)))) return true;
  if (mood.genres?.some((g) => genres.has(lc(g)))) return true;
  if (words(r.folderName, mood.folderKeywords)) return true;
  if (words(r.title, mood.titleKeywords)) return true;
  if (words(r.formatSummary, mood.formatKeywords)) return true;
  if (mood.years && r.year !== null && r.year >= mood.years[0] && r.year <= mood.years[1]) return true;
  return false;
}

export function moodsFor(r: MoodInput, moods: MoodDefinition[]): string[] {
  return moods.filter((m) => matchesMood(r, m)).map((m) => m.id);
}

/** Candidates for a session: scope 0 = all folders; mood null = any mood. */
export function candidatesFor<T extends MoodInput>(records: T[], scope: number, mood: MoodDefinition | null, media: MediaFilter = 'all'): T[] {
  return records.filter((r) => (scope === 0 || r.folderId === scope) && (media === 'all' || r.fmt?.family === media) && (!mood || matchesMood(r, mood)));
}

export type Rng = () => number;

/** Small seeded generator (mulberry32) for repeatable tests. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(list: T[], rng: Rng): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * Pick `count` distinct records. Records from recent sessions are avoided
 * while there are enough others; they're used only to make up the numbers.
 */
export function pickRecords<T extends { instanceId: number }>(
  pool: T[], count: number, opts: { exclude?: Set<number>; recent?: Set<number>; rng?: Rng } = {},
): T[] {
  const rng = opts.rng ?? Math.random;
  const avail = pool.filter((r) => !opts.exclude?.has(r.instanceId));
  const fresh = avail.filter((r) => !opts.recent?.has(r.instanceId));
  const stale = avail.filter((r) => opts.recent?.has(r.instanceId));
  return [...shuffled(fresh, rng), ...shuffled(stale, rng)].slice(0, Math.max(0, count));
}

export interface SessionPlan<T> {
  picks: T[];
  /** Set when the mood + scope has fewer records than asked for. */
  shortfall: { available: number; requested: number } | null;
}

/**
 * Plan a session. When a mood leaves too few candidates, the plan says so; with
 * `fillFromScope` the rest are drawn from the whole scope, ignoring mood.
 */
export function planSession<T extends MoodInput>(
  records: T[],
  opts: { count: number; scope: number; mood: MoodDefinition | null; media?: MediaFilter; recent?: Set<number>; fillFromScope?: boolean; rng?: Rng },
): SessionPlan<T> {
  const pool = candidatesFor(records, opts.scope, opts.mood, opts.media);
  const picks = pickRecords(pool, opts.count, { recent: opts.recent, rng: opts.rng });
  const shortfall = opts.mood && pool.length < opts.count ? { available: pool.length, requested: opts.count } : null;
  if (shortfall && opts.fillFromScope) {
    const rest = candidatesFor(records, opts.scope, null, opts.media);
    picks.push(...pickRecords(rest, opts.count - picks.length, { exclude: new Set(picks.map((p) => p.instanceId)), recent: opts.recent, rng: opts.rng }));
  }
  return { picks, shortfall };
}

/** Replace the pick at `index` with another record from the pool (never one already in the session). */
export function rerollPick<T extends { instanceId: number }>(picks: T[], index: number, pool: T[], recent?: Set<number>, rng?: Rng): T[] | null {
  const [next] = pickRecords(pool, 1, { exclude: new Set(picks.map((p) => p.instanceId)), recent, rng });
  if (!next) return null;
  return picks.map((p, i) => (i === index ? next : p));
}

/** Instance ids from the most recent `n` sessions (newest first in `history`). */
export function recentIds(history: Array<{ records: Array<{ instanceId: number }> }>, n = 3): Set<number> {
  return new Set(history.slice(0, n).flatMap((s) => s.records.map((r) => r.instanceId)));
}

export function shuffleOrder<T>(list: T[], rng: Rng = Math.random): T[] {
  return shuffled(list, rng);
}
