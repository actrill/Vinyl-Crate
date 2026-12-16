import { describe, expect, it } from 'vitest';
import { insertSheets, sheetLabel } from './inserts';

describe('inserts', () => {
  it('pairs consecutive images as the front and back of each sheet', () => {
    expect(insertSheets(['a', 'b', 'c'])).toEqual([{ front: 'a', back: 'b' }, { front: 'c', back: null }]);
    expect(insertSheets([])).toEqual([]);
  });
  it('labels sheets and booklet pages', () => {
    const s = insertSheets(['a', 'b', 'c', 'd', 'e']);
    expect(sheetLabel(1, s, false)).toBe('Insert 2 of 3');
    expect(sheetLabel(0, insertSheets(['a']), false)).toBe('Insert');
    expect(sheetLabel(0, s, true)).toBe('Pages 1–2 of 5');
    expect(sheetLabel(2, s, true)).toBe('Page 5 of 5');
  });
});
