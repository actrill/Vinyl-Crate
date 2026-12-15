import { describe, expect, it } from 'vitest';
import { isGatefold } from './gatefold';

const fmt = (descriptions: string[] = [], text?: string) => [{ name: 'Vinyl', qty: '1', descriptions, text }];

describe('isGatefold', () => {
  it('finds it in the free-text format note', () => {
    expect(isGatefold(fmt(['LP', 'Album'], 'Gatefold'))).toBe(true);
    expect(isGatefold(fmt(['LP'], '180 Gram, Gatefold Sleeve'))).toBe(true);
    expect(isGatefold(fmt(['LP'], 'Gate-fold'))).toBe(true);
  });
  it('finds it in format descriptions', () => {
    expect(isGatefold(fmt(['LP', 'Album', 'Gatefold']))).toBe(true);
  });
  it('finds it in the release notes', () => {
    expect(isGatefold(fmt(['LP']), 'Housed in a gatefold sleeve with booklet.')).toBe(true);
  });
  it('ignores negated mentions', () => {
    expect(isGatefold(fmt(['LP'], 'Non-Gatefold'))).toBe(false);
    expect(isGatefold(fmt(['LP'], 'Single sleeve, not a gatefold'))).toBe(false);
    expect(isGatefold(fmt(['LP']), 'Unlike the original gatefold issue, this has a single sleeve.')).toBe(false);
    expect(isGatefold(fmt(['LP']), 'The original pressing came in a gatefold.')).toBe(false);
  });
  it('is false with no mention or no data', () => {
    expect(isGatefold(fmt(['LP', 'Album', 'Mono']))).toBe(false);
    expect(isGatefold(undefined)).toBe(false);
    expect(isGatefold([{ name: 'Vinyl', qty: '2', descriptions: ['LP'] }, { name: 'All Media', qty: '1', text: 'Gatefold' }])).toBe(true);
  });
});
