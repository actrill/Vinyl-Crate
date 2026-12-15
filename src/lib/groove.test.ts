import { describe, expect, it } from 'vitest';
import type { DiscogsTrack } from '../api/types';
import { ARM_REST, DECK, armAngleForRadius, stylusAt } from '../features/inspector/turntable';
import {
  durationSeconds, fillDurations, grooveRadius, LEAD_IN, playableTracks, RUNOUT, spanForTrack, trackBands, trackSpans,
} from './groove';

const t = (position: string, title: string, duration = '', type_ = 'track'): DiscogsTrack => ({ position, title, duration, type_ });

describe('durationSeconds', () => {
  it('parses m:ss and h:mm:ss', () => {
    expect(durationSeconds('9:22')).toBe(562);
    expect(durationSeconds('1:02:03')).toBe(3723);
  });
  it('treats missing or malformed as 0', () => {
    expect(durationSeconds('')).toBe(0);
    expect(durationSeconds(undefined)).toBe(0);
    expect(durationSeconds('abc')).toBe(0);
  });
});

describe('trackSpans', () => {
  it('places tracks by cumulative time from the outer edge inward', () => {
    const spans = trackSpans([600, 300, 300]); // 20 minutes
    expect(spans[0]!.start).toBeCloseTo(LEAD_IN);
    const band = LEAD_IN - RUNOUT;
    expect(spans[1]!.start).toBeCloseTo(LEAD_IN - band * 0.5);
    expect(spans[2]!.start).toBeCloseTo(LEAD_IN - band * 0.75);
    expect(spans[2]!.end).toBeCloseTo(RUNOUT);
    expect(spans.map((s) => s.offset)).toEqual([0, 600, 900]);
  });

  it('spaces tracks evenly when no durations are known', () => {
    const spans = trackSpans([null, null, null, null]);
    const steps = spans.map((s) => s.start - s.end);
    for (const s of steps) expect(s).toBeCloseTo((LEAD_IN - RUNOUT) / 4);
  });

  it('fills a missing duration with the average of the known ones', () => {
    expect(fillDurations([200, null, 400])).toEqual([200, 300, 400]);
    const spans = trackSpans([200, 0, 400]);
    expect(spans[1]!.length).toBe(300);
  });

  it('gives a single-track side the whole groove', () => {
    const [only] = trackSpans([1260]);
    expect(only!.start).toBeCloseTo(LEAD_IN);
    expect(only!.end).toBeCloseTo(RUNOUT);
    expect(trackBands([1260])).toEqual([]);
  });

  it('returns nothing for an empty side', () => {
    expect(trackSpans([])).toEqual([]);
  });

  it('puts a quiet band at every track boundary', () => {
    expect(trackBands([300, 300, 300])).toHaveLength(2);
  });
});

describe('grooveRadius', () => {
  it('maps 0–1 onto the groove and clamps', () => {
    expect(grooveRadius(0, 0.165, 0.478)).toBeCloseTo(0.165);
    expect(grooveRadius(1, 0.165, 0.478)).toBeCloseTo(0.478);
    expect(grooveRadius(2, 0.165, 0.478)).toBeCloseTo(0.478);
  });
});

describe('playableTracks', () => {
  it('reads sides from A1/B2 positions and maps C/D to the second disc', () => {
    const tracks = playableTracks([
      t('', 'Side one', '', 'heading'), t('A1', 'So What', '9:22'), t('A2', 'Freddie Freeloader', '9:46'),
      t('B1', 'Blue in Green', '5:37'), t('C1', 'Extra', '3:00'), t('D1', 'More', ''),
    ]);
    expect(tracks.map((x) => x.side)).toEqual(['A', 'A', 'B', 'C', 'D']);
    expect(tracks.map((x) => x.face)).toEqual(['A', 'A', 'B', 'A', 'B']);
    expect(tracks.map((x) => x.disc)).toEqual([1, 1, 1, 2, 2]);
    expect(tracks[4]!.seconds).toBeNull();
  });

  it('splits numeric positions into two halves', () => {
    const tracks = playableTracks([t('1', 'a'), t('2', 'b'), t('3', 'c')]);
    expect(tracks.map((x) => x.side)).toEqual(['A', 'A', 'B']);
  });

  it('expands index tracks into their sub-tracks', () => {
    const tracks = playableTracks([{ ...t('A1', 'Suite', '', 'index'), sub_tracks: [t('A1a', 'Part 1', '4:00'), t('A1b', 'Part 2', '5:00')] }]);
    expect(tracks.map((x) => x.title)).toEqual(['Part 1', 'Part 2']);
  });

  it('computes a span from the durations on the same side only', () => {
    const tracks = playableTracks([t('A1', 'a', '10:00'), t('A2', 'b', '10:00'), t('B1', 'c', '5:00')]);
    expect(spanForTrack(tracks, 1)!.start).toBeCloseTo(LEAD_IN - (LEAD_IN - RUNOUT) / 2);
    expect(spanForTrack(tracks, 2)!.start).toBeCloseTo(LEAD_IN);
  });
});

describe('tonearm', () => {
  it('puts the stylus at the requested radius', () => {
    for (const r of [0.165, 0.3, 0.478]) {
      const a = armAngleForRadius(r)!;
      const s = stylusAt(a);
      expect(Math.hypot(s.x, s.y)).toBeCloseTo(r, 6);
    }
  });
  it('rests off the record', () => {
    const s = stylusAt(ARM_REST);
    expect(Math.hypot(s.x, s.y)).toBeGreaterThan(DECK.platterRadius);
  });
  it('moves inward monotonically as the radius shrinks', () => {
    const outer = armAngleForRadius(0.47)!, inner = armAngleForRadius(0.2)!;
    expect(Math.abs(outer - ARM_REST)).toBeLessThan(Math.abs(inner - ARM_REST));
  });
  it('returns null for unreachable radii', () => {
    expect(armAngleForRadius(5)).toBeNull();
  });
});
