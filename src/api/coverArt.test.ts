import { describe, expect, it } from 'vitest';
import type { DiscogsRelease } from './types';
import { caaQueries, caaRole, matchesOn, normCatno, pickMbRelease, type MbRelease } from './coverArt';

const rel = {
  id: 1, title: 'Kind of Blue', year: 1959,
  artists: [{ id: 1, name: 'Miles Davis', anv: '', join: '', role: '', tracks: '' }],
  labels: [{ id: 1, name: 'Columbia', catno: 'CL 1355' }],
  identifiers: [{ type: 'Barcode', value: '0 7464-40579-2 7' }, { type: 'Matrix / Runout', value: 'XLP 47324' }],
} as unknown as DiscogsRelease;

const art = { artwork: true, count: 3, front: true };
const mb = (over: Partial<MbRelease>): MbRelease => ({ id: 'x', score: 100, title: 'Kind of Blue', date: '1959-08-17', 'cover-art-archive': art, ...over });

describe('Cover Art Archive matching priority', () => {
  it('asks by barcode, then catalogue number, then artist/title/year', () => {
    const q = caaQueries(rel);
    expect(q.map((x) => x.tier)).toEqual(['barcode', 'catno', 'title']);
    expect(q[0]!.query).toBe('barcode:074644057927');
    expect(q[1]!.query).toBe('catno:"CL 1355" AND label:"Columbia"');
    expect(q[2]!.query).toBe('release:"Kind of Blue" AND artist:"Miles Davis" AND date:1959');
  });
  it('skips clues the release does not have', () => {
    const bare = { ...rel, identifiers: [], labels: [{ id: 2, name: 'Not On Label', catno: 'none' }] } as unknown as DiscogsRelease;
    expect(caaQueries(bare).map((x) => x.tier)).toEqual(['title']);
  });
  it('a barcode match must be the same digits', () => {
    expect(matchesOn(rel, 'barcode', mb({ barcode: '074644057927' }))).toBe(true);
    expect(matchesOn(rel, 'barcode', mb({ barcode: '074644057928' }))).toBe(false);
  });
  it('catalogue numbers match however they are spaced', () => {
    expect(normCatno('CL-1355')).toBe(normCatno('cl 1355'));
    expect(matchesOn(rel, 'catno', mb({ 'label-info': [{ 'catalog-number': 'CL1355' }] }))).toBe(true);
    expect(matchesOn(rel, 'catno', mb({ 'label-info': [{ 'catalog-number': 'CS 8163' }] }))).toBe(false);
  });
  it('a title match needs the artist and a year within one', () => {
    const credit = [{ name: 'Miles Davis' }];
    expect(matchesOn(rel, 'title', mb({ 'artist-credit': credit }))).toBe(true);
    expect(matchesOn(rel, 'title', mb({ 'artist-credit': credit, date: '1997' }))).toBe(false);
    expect(matchesOn(rel, 'title', mb({ 'artist-credit': [{ name: 'Someone Else' }] }))).toBe(false);
  });
  it('picks a matching candidate that has artwork, most images first', () => {
    const list = [
      mb({ id: 'no-art', barcode: '074644057927', 'cover-art-archive': { artwork: false, count: 0 } }),
      mb({ id: 'wrong', barcode: '1111111111' }),
      mb({ id: 'one', barcode: '074644057927', 'cover-art-archive': { artwork: true, count: 1 } }),
      mb({ id: 'best', barcode: '074644057927', 'cover-art-archive': { artwork: true, count: 6 } }),
    ];
    expect(pickMbRelease(rel, 'barcode', list)?.id).toBe('best');
    expect(pickMbRelease(rel, 'barcode', list.slice(0, 2))).toBeNull();
  });
  it('suggests tags from archive image types', () => {
    expect(caaRole(['Front'], 'vinyl')).toBe('front');
    expect(caaRole(['Medium'], 'cd')).toBe('disc');
    expect(caaRole(['Medium'], 'vinyl')).toBe('labelA');
    expect(caaRole(['Booklet'], 'cd')).toBe('insert');
    expect(caaRole(['Spine'], 'cd')).toBe('other');
  });
});
