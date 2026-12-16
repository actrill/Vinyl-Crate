import { guessImage, isSpread } from '../db/records';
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

describe('gatefold image guess', () => {
  const sq = (type: string, n: number) => ({ type, width: 600, height: 600, n });
  const wide = { type: 'secondary', width: 1200, height: 590, n: 9 };

  it('treats a roughly 2:1 photo as the inside spread', () => {
    expect(isSpread(wide)).toBe(true);
    expect(isSpread({ width: 600, height: 600 })).toBe(false);
    expect(isSpread({ width: 1500, height: 600 })).toBe(false); // 2.5:1 is something else
    expect(isSpread({ width: 0, height: 0 })).toBe(false);
  });

  it('never guesses a spread as the back cover or a label', () => {
    const imgs = [sq('primary', 0), wide, sq('secondary', 1), sq('secondary', 2)];
    expect(guessImage(imgs, 'gatefoldSpread')).toBe(wide);
    expect(guessImage(imgs, 'back')?.n).toBe(1);
    expect(guessImage(imgs, 'labelA')?.n).toBe(2);
  });

  it('finds no spread when every image is square', () => {
    expect(guessImage([sq('primary', 0), sq('secondary', 1)], 'gatefoldSpread')).toBeUndefined();
  });
});

describe('gatefold eligibility', () => {
  it('follows Discogs, or a tagged inside image', async () => {
    const { gatefoldState } = await import('./gatefold');
    expect(gatefoldState(true, undefined, true)).toEqual({ eligible: true, canOpen: true, needsImage: false });
    expect(gatefoldState(true, undefined, false)).toEqual({ eligible: true, canOpen: false, needsImage: true });
    expect(gatefoldState(false, undefined, true)).toEqual({ eligible: true, canOpen: true, needsImage: false });
    expect(gatefoldState(false, undefined, false)).toEqual({ eligible: false, canOpen: false, needsImage: false });
  });
  it('your own mark wins either way', async () => {
    const { gatefoldState } = await import('./gatefold');
    expect(gatefoldState(false, true, false)).toEqual({ eligible: true, canOpen: false, needsImage: true });
    expect(gatefoldState(true, false, true).eligible).toBe(false);
  });
});
