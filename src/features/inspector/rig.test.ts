import { describe, expect, it } from 'vitest';
import { detectFormat } from '../../lib/media';
import { DISC } from './geometry';
import { fitSize, rigSpec } from './rig';

const fmt = (name: string, descriptions: string[], text?: string) => detectFormat([{ name, qty: '1', descriptions, ...(text ? { text } : {}) }]);

describe('rigSpec', () => {
  it('builds LPs at full size', () => {
    const r = rigSpec(fmt('Vinyl', ['LP']));
    expect(r).toMatchObject({ family: 'vinyl', packaging: 'jacket', k: 1, aspect: 1, canTakeOut: true, inches: 12 });
    expect(r.trueDisc).toEqual(DISC);
  });
  it('builds 7-inch and 10-inch records at true size', () => {
    const s7 = rigSpec(fmt('Vinyl', ['7"']));
    const s10 = rigSpec(fmt('Vinyl', ['10"']));
    expect(s7.k).toBeCloseTo(184 / 314, 3);
    expect(s10.k).toBeCloseTo(260 / 314, 3);
    expect(s7.trueDisc.radius * 2 * 314).toBeCloseTo(175, 0);
    // The disc fits inside its own sleeve in rig units.
    expect(s7.disc.radius * 2).toBeLessThan(1);
    expect(s7.disc.radius * s7.k).toBeCloseTo(s7.trueDisc.radius, 6);
  });
  it('builds CDs by packaging, at real size relative to an LP', () => {
    const jewel = rigSpec(fmt('CD', ['Album']));
    expect(jewel).toMatchObject({ family: 'cd', packaging: 'jewel' });
    expect(jewel.k * 314).toBeCloseTo(142, 0);
    expect(jewel.aspect * jewel.k * 314).toBeCloseTo(125, 0);
    expect(jewel.trueDisc.radius * 2 * 314).toBeCloseTo(120, 0);
    expect(rigSpec(fmt('CD', ['Album'], 'Digipak')).packaging).toBe('digipak');
    expect(rigSpec(fmt('CD', ['Album'], 'Digisleeve')).packaging).toBe('digisleeve');
    expect(rigSpec(fmt('CD', ['Album'], 'Cardboard Sleeve')).packaging).toBe('card');
  });
  it('gives cassettes and other media a case you can look at but not open', () => {
    const c = rigSpec(fmt('Cassette', ['Album']));
    expect(c).toMatchObject({ packaging: 'cassette', canTakeOut: false });
    expect(fitSize(c)).toBeCloseTo(110 / 314, 3);
    expect(rigSpec(fmt('DVD', [])).packaging).toBe('case');
  });
});
