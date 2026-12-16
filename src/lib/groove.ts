// Where each track sits in the groove of an LP side.
//
// A side is cut from the outer edge inward, at a roughly constant groove pitch,
// so a track's starting radius is proportional to how much of the side's
// playing time comes before it. This module is pure (no three.js) so it can be
// unit-tested; the inspector turns the 0–1 positions into radii.

import type { DiscogsTrack } from '../api/types';

/** Fraction of the groove band (from the inside) that is smooth run-out. */
export const RUNOUT = 0.2;
/** Fraction (from the inside) where the lead-in ends and music starts. */
export const LEAD_IN = 0.985;

/** Parse "9:22" or "1:02:03" into seconds; 0 when missing or malformed. */
export function durationSeconds(d: string | undefined | null): number {
  if (!d) return 0;
  const parts = d.trim().split(':').map(Number);
  if (!parts.length || parts.some((p) => !Number.isFinite(p) || p < 0)) return 0;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

/**
 * Fill in missing durations: unknown tracks get the average of the known ones,
 * and when none are known every track gets the same length (even spacing).
 */
export function fillDurations(durations: Array<number | null | undefined>): number[] {
  const known = durations.filter((d): d is number => !!d && d > 0);
  const avg = known.length ? known.reduce((s, d) => s + d, 0) / known.length : 1;
  return durations.map((d) => (d && d > 0 ? d : avg));
}

export interface TrackSpan {
  /** 0–1 position in the groove band where the track starts (1 = outer edge). */
  start: number;
  /** Where it ends (closer to the label). */
  end: number;
  /** Seconds before this track on the side, and the track's own length. */
  offset: number;
  length: number;
}

/** Start and end positions for each track on one side. */
export function trackSpans(durations: Array<number | null | undefined>): TrackSpan[] {
  if (!durations.length) return [];
  const d = fillDurations(durations);
  const total = d.reduce((s, x) => s + x, 0);
  const at = (t: number) => LEAD_IN - (t / total) * (LEAD_IN - RUNOUT);
  let acc = 0;
  return d.map((len) => {
    const span = { start: at(acc), end: at(acc + len), offset: acc, length: len };
    acc += len;
    return span;
  });
}

/** Where the quiet bands between tracks fall, as 0–1 positions (for the groove texture). */
export function trackBands(durations: Array<number | null | undefined>): number[] {
  return trackSpans(durations).slice(1).map((s) => Math.max(RUNOUT + 0.01, Math.min(0.98, s.start)));
}

/** Convert a 0–1 groove position to a physical radius between the inner and outer groove. */
export function grooveRadius(u: number, inner: number, outer: number): number {
  return inner + Math.max(0, Math.min(1, u)) * (outer - inner);
}

export interface PlayableTrack {
  /** Index in the flattened tracklist (headings removed, sub-tracks expanded). */
  index: number;
  position: string;
  title: string;
  duration: string;
  seconds: number | null;
  /** Side letter: "A", "B", "C"… (numeric positions are split into A and B). */
  side: string;
  /** The face of a single disc that side lives on: A, C, E… → 'A'; B, D, F… → 'B'. */
  face: 'A' | 'B';
  /** 1-based disc number (sides C/D are disc 2; CD positions "2-1" are disc 2). */
  disc: number;
  /** 1-based track number on its disc (what a CD player shows). */
  trackNo: number;
}

/** The Discogs track objects that can be played, in order (headings removed, index tracks expanded). */
export function flattenTracks(list: DiscogsTrack[] | undefined): DiscogsTrack[] {
  return (list ?? [])
    .flatMap((t) => (t.type_ === 'index' && t.sub_tracks?.length ? t.sub_tracks : [t]))
    .filter((t) => t.type_ !== 'heading' && t.title);
}

/** Flatten a Discogs tracklist into playable tracks with sides. */
export function playableTracks(list: DiscogsTrack[] | undefined, opts: { cd?: boolean } = {}): PlayableTrack[] {
  const flat = flattenTracks(list);
  if (opts.cd) {
    // CDs have one playing face; multi-disc sets number tracks "1-1", "2-3" or "CD2-3".
    const perDisc = new Map<number, number>();
    return flat.map((t, i) => {
      const m = t.position.match(/^(?:CD|Disc\s*)?(\d+)[-.]\d+/i);
      const disc = m ? Number(m[1]) : 1;
      const trackNo = (perDisc.get(disc) ?? 0) + 1;
      perDisc.set(disc, trackNo);
      return { index: i, position: t.position, title: t.title, duration: t.duration, seconds: durationSeconds(t.duration) || null, side: `CD${disc}`, face: 'A', disc, trackNo };
    });
  }
  const lettered = flat.every((t) => /^[A-Za-z]/.test(t.position));
  const half = Math.ceil(flat.length / 2);
  const perSide = new Map<string, number>();
  return flat.map((t, i) => {
    const side = lettered ? t.position.match(/^([A-Za-z])/)![1]!.toUpperCase() : i < half ? 'A' : 'B';
    const n = side.charCodeAt(0) - 65;
    const trackNo = (perSide.get(side) ?? 0) + 1;
    perSide.set(side, trackNo);
    return {
      index: i, position: t.position, title: t.title, duration: t.duration,
      seconds: durationSeconds(t.duration) || null, side,
      face: n % 2 === 0 ? 'A' : 'B', disc: Math.floor(n / 2) + 1, trackNo,
    };
  });
}

/** Tracks grouped by side letter, in order. */
export function sides(tracks: PlayableTrack[]): Map<string, PlayableTrack[]> {
  const out = new Map<string, PlayableTrack[]>();
  for (const t of tracks) {
    if (!out.has(t.side)) out.set(t.side, []);
    out.get(t.side)!.push(t);
  }
  return out;
}

/** The groove span for one track, computed from the durations on its side. */
export function spanForTrack(tracks: PlayableTrack[], index: number): TrackSpan | null {
  const t = tracks.find((x) => x.index === index);
  if (!t) return null;
  const side = tracks.filter((x) => x.side === t.side);
  return trackSpans(side.map((x) => x.seconds))[side.indexOf(t)] ?? null;
}
