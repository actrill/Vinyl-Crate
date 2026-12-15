import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import type { DiscogsSearchResult } from '../../api/types';
import { db } from '../../db/db';
import { browseView } from '../../db/records';
import { ownership, splitTitle } from './BrowseScreen';
import { BROWSE_TTL, browseCached } from './cache';

const res = (p: Partial<DiscogsSearchResult>): DiscogsSearchResult => ({ id: 1, type: 'release', title: 'A - B', ...p });

describe('Browse results', () => {
  it('splits Discogs "Artist - Title"', () => {
    expect(splitTitle('Miles Davis - Kind Of Blue')).toEqual({ artist: 'Miles Davis', title: 'Kind Of Blue' });
    expect(splitTitle('Untitled')).toEqual({ artist: '', title: 'Untitled' });
    expect(splitTitle('Art Blakey - Moanin - Live')).toEqual({ artist: 'Art Blakey', title: 'Moanin - Live' });
  });

  it('marks owned pressings and other pressings of owned albums', () => {
    const rel = new Set([10]), mas = new Set([500]);
    expect(ownership(res({ id: 10, master_id: 500 }), rel, mas)).toBe('this');
    expect(ownership(res({ id: 11, master_id: 500 }), rel, mas)).toBe('other');
    expect(ownership(res({ id: 500, type: 'master' }), rel, mas)).toBe('this');
    expect(ownership(res({ id: 12, master_id: 600 }), rel, mas)).toBeNull();
    expect(ownership(res({ id: 13, master_id: null }), rel, mas)).toBeNull();
  });

  it('builds a record view without shelf, condition or notes', () => {
    const v = browseView({ id: 7, title: 'T', year: 1965, released: '1965', artists: [{ id: 1, name: 'X', anv: '', join: '', role: '', tracks: '' }], images: [] } as never, 1959, '1959-08-17');
    expect(v.browse).toBe(true);
    expect(v.media).toBeUndefined();
    expect(v.original).toEqual({ date: { year: 1959, month: 8, day: 17 }, source: 'master-main' });
  });
});

describe('Browse cache', () => {
  it('reuses responses for a week, then fetches again', async () => {
    await db.browse.clear();
    const f = vi.fn(async () => ({ n: 1 }));
    await browseCached('k', f, 1000);
    await browseCached('k', f, 1000 + BROWSE_TTL - 1);
    expect(f).toHaveBeenCalledTimes(1);
    await browseCached('k', f, 1000 + BROWSE_TTL + 1);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('falls back to the old copy when offline', async () => {
    await db.browse.put({ key: 'old', data: { n: 2 }, fetchedAt: 0 });
    expect(await browseCached('old', async () => { throw new Error('offline'); }, BROWSE_TTL * 3)).toEqual({ n: 2 });
  });
});
