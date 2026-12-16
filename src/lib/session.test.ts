import { describe, expect, it } from 'vitest';
import { MOODS } from '../config/moods';
import {
  candidatesFor, effectiveMoods, matchesMood, moodsFor, pickRecords, planSession, recentIds, rerollPick, seededRng,
  type MoodInput,
} from './session';

const mood = (id: string) => MOODS.find((m) => m.id === id)!;
let next = 1;
const rec = (p: Partial<MoodInput>): MoodInput => ({
  instanceId: next++, folderId: 1, folderName: 'Jazz', title: 'Untitled', genres: ['Jazz'], styles: [], formatSummary: 'LP, Album', year: 1960, ...p,
});

describe('mood mapping', () => {
  it('maps styles to moods, and a record can have several', () => {
    const r = rec({ styles: ['Soul-Jazz', 'Hard Bop'] });
    expect(moodsFor(r, MOODS)).toEqual(['upbeat', 'groove']);
  });
  it('matches Classical by genre and Holiday by title', () => {
    expect(matchesMood(rec({ genres: ['Classical'], styles: ['Baroque'] }), mood('classical'))).toBe(true);
    expect(matchesMood(rec({ title: 'A Charlie Brown Christmas' }), mood('holiday'))).toBe(true);
    expect(matchesMood(rec({ title: 'Christmasy' }), mood('holiday'))).toBe(false);
  });
  it('matches vocal groups by folder name', () => {
    expect(matchesMood(rec({ folderName: '06 Vocal & Groups', styles: [] }), mood('vocals'))).toBe(true);
  });
  it('ignores case', () => {
    expect(matchesMood(rec({ styles: ['cool jazz'] }), mood('late-night'))).toBe(true);
  });
  it('applies style overrides from Settings', () => {
    const edited = effectiveMoods(MOODS, { 'late-night': ['Hard Bop'] });
    const lateNight = edited.find((m) => m.id === 'late-night')!;
    expect(matchesMood(rec({ styles: ['Hard Bop'] }), lateNight)).toBe(true);
    expect(matchesMood(rec({ styles: ['Cool Jazz'] }), lateNight)).toBe(false);
  });
});

describe('random selection', () => {
  const pool = Array.from({ length: 20 }, (_, i) => rec({ instanceId: 1000 + i, folderId: i < 10 ? 1 : 2, styles: i % 4 === 0 ? ['Cool Jazz'] : ['Hard Bop'] }));

  it('never picks the same record twice', () => {
    for (let seed = 1; seed < 50; seed++) {
      const picks = pickRecords(pool, 10, { rng: seededRng(seed) });
      expect(new Set(picks.map((p) => p.instanceId)).size).toBe(10);
    }
  });

  it('avoids records from recent sessions when there are enough others', () => {
    const recent = new Set(pool.slice(0, 15).map((r) => r.instanceId));
    for (let seed = 1; seed < 30; seed++) {
      const picks = pickRecords(pool, 5, { recent, rng: seededRng(seed) });
      expect(picks.every((p) => !recent.has(p.instanceId))).toBe(true);
    }
  });

  it('uses recent records only to make up the numbers', () => {
    const recent = new Set(pool.slice(0, 18).map((r) => r.instanceId));
    const picks = pickRecords(pool, 4, { recent, rng: seededRng(3) });
    expect(picks.filter((p) => !recent.has(p.instanceId))).toHaveLength(2);
    expect(picks).toHaveLength(4);
  });

  it('collects the last three sessions', () => {
    const h = [[1, 2], [3], [4], [5]].map((ids) => ({ records: ids.map((instanceId) => ({ instanceId })) }));
    expect([...recentIds(h)]).toEqual([1, 2, 3, 4]);
  });

  it('limits candidates to the scope and mood', () => {
    expect(candidatesFor(pool, 2, null)).toHaveLength(10);
    expect(candidatesFor(pool, 1, mood('late-night')).map((r) => r.instanceId)).toEqual([1000, 1004, 1008]);
  });

  it('reports too few candidates and can fill from the whole scope', () => {
    const plan = planSession(pool, { count: 6, scope: 1, mood: mood('late-night'), rng: seededRng(9) });
    expect(plan.shortfall).toEqual({ available: 3, requested: 6 });
    expect(plan.picks).toHaveLength(3);
    const filled = planSession(pool, { count: 6, scope: 1, mood: mood('late-night'), fillFromScope: true, rng: seededRng(9) });
    expect(filled.picks).toHaveLength(6);
    expect(new Set(filled.picks.map((p) => p.instanceId)).size).toBe(6);
    expect(filled.picks.every((p) => p.folderId === 1)).toBe(true);
  });

  it('has no shortfall with any mood', () => {
    expect(planSession(pool, { count: 10, scope: 0, mood: null, rng: seededRng(1) }).shortfall).toBeNull();
  });

  it('rerolls one pick without creating a duplicate', () => {
    const picks = pickRecords(pool, 4, { rng: seededRng(5) });
    const after = rerollPick(picks, 2, pool, undefined, seededRng(6))!;
    expect(after[2]!.instanceId).not.toBe(picks[2]!.instanceId);
    expect(new Set(after.map((p) => p.instanceId)).size).toBe(4);
    expect(after[0]).toBe(picks[0]);
    expect(rerollPick(pool.slice(0, 2), 0, pool.slice(0, 2))).toBeNull();
  });
});

describe('format filter', () => {
  it('keeps only vinyl or CDs when asked', () => {
    const base = { folderId: 1, folderName: 'x', title: 't', genres: [], styles: [], formatSummary: '', year: 1960 };
    const recs = [{ ...base, instanceId: 1, fmt: { family: 'vinyl' } }, { ...base, instanceId: 2, fmt: { family: 'cd' } }, { ...base, instanceId: 3, fmt: { family: 'other' } }];
    expect(candidatesFor(recs, 0, null).map((r) => r.instanceId)).toEqual([1, 2, 3]);
    expect(candidatesFor(recs, 0, null, 'vinyl').map((r) => r.instanceId)).toEqual([1]);
    expect(candidatesFor(recs, 0, null, 'cd').map((r) => r.instanceId)).toEqual([2]);
  });
});
