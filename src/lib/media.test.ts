import { describe, expect, it } from 'vitest';
import { cdPackaging, detectFormat, discList } from './media';

const f = (name: string, qty = '1', descriptions: string[] = [], text?: string) => ({ name, qty, descriptions, ...(text ? { text } : {}) });

describe('detectFormat', () => {
  it('reads an LP', () => {
    const m = detectFormat([f('Vinyl', '1', ['LP', 'Album', 'Mono'])]);
    expect(m).toMatchObject({ kind: 'lp', family: 'vinyl', badge: 'Vinyl LP', discs: 1, inches: 12, packaging: null, boxSet: false });
  });
  it('reads 7-inch and 10-inch sizes', () => {
    expect(detectFormat([f('Vinyl', '1', ['7"', '45 RPM', 'Single'])])).toMatchObject({ kind: '7in', badge: 'Vinyl 7-inch', inches: 7 });
    expect(detectFormat([f('Vinyl', '1', ['10"', 'LP', 'Mono'])])).toMatchObject({ kind: '10in', badge: 'Vinyl 10-inch', inches: 10 });
    expect(detectFormat([f('Vinyl', '1', ['12"', '33 ⅓ RPM', 'Maxi-Single'])])).toMatchObject({ kind: '12in', badge: 'Vinyl 12-inch', inches: 12 });
  });
  it('counts double albums', () => {
    expect(detectFormat([f('Vinyl', '2', ['LP', 'Album'], 'Gatefold')])).toMatchObject({ kind: 'lp', discs: 2, badge: '2 × Vinyl LP' });
  });
  it('reads a CD and its packaging', () => {
    expect(detectFormat([f('CD', '1', ['Album'])])).toMatchObject({ kind: 'cd', family: 'cd', badge: 'CD', packaging: 'jewel', inches: null });
    expect(detectFormat([f('CD', '1', ['Album'], 'Digipak')]).packaging).toBe('digipak');
    expect(detectFormat([f('CD', '1', ['Album', 'Digipack'])]).packaging).toBe('digipak');
    expect(detectFormat([f('CD', '1', ['Album'], 'Digisleeve')]).packaging).toBe('digisleeve');
    expect(detectFormat([f('CD', '1', ['Album', 'Reissue'], 'Cardboard sleeve')]).packaging).toBe('card');
    expect(detectFormat([f('CD', '1', ['Album', 'Mini-LP sleeve'])]).packaging).toBe('card');
    expect(detectFormat([f('CDr', '1', ['Album'])]).kind).toBe('cd');
    expect(detectFormat([f('SACD', '1', ['Album', 'Hybrid'])]).kind).toBe('cd');
  });
  it('reads a cassette', () => {
    expect(detectFormat([f('Cassette', '1', ['Album'])])).toMatchObject({ kind: 'cassette', badge: 'Cassette' });
  });
  it('unwraps box sets and lists the discs', () => {
    const m = detectFormat([f('Box Set', '1', ['Compilation']), f('CD', '4', ['Album', 'Remastered'])]);
    expect(m).toMatchObject({ kind: 'cd', boxSet: true, discs: 4, badge: 'Box set · 4 × CD' });
    expect(discList(m).map((d) => d.label)).toEqual(['CD 1', 'CD 2', 'CD 3', 'CD 4']);
    const v = detectFormat([f('Box Set', '1'), f('Vinyl', '3', ['LP']), f('Vinyl', '1', ['7"'])]);
    expect(v).toMatchObject({ kind: 'lp', discs: 3, badge: 'Box set · 3 × LP' });
    expect(discList(v).map((d) => d.label)).toEqual(['LP 1', 'LP 2', 'LP 3', '7-inch']);
  });
  it('picks the main kind by unit count for mixed media', () => {
    expect(detectFormat([f('Vinyl', '1', ['LP']), f('CD', '1', ['Album'])]).kind).toBe('lp');
    expect(detectFormat([f('CD', '1'), f('Vinyl', '2', ['LP'])]).kind).toBe('lp');
  });
  it('falls back sensibly', () => {
    expect(detectFormat(undefined)).toMatchObject({ kind: 'other', badge: 'Other' });
    expect(detectFormat([f('DVD', '1', ['NTSC'])])).toMatchObject({ kind: 'other', family: 'other', badge: 'DVD' });
    expect(detectFormat([f('Vinyl', '1', ['Album'])])).toMatchObject({ kind: 'lp', badge: 'Vinyl LP' });
  });
  it('cdPackaging defaults to a jewel case', () => {
    expect(cdPackaging([f('CD', '1', ['Album'], 'Enhanced')])).toBe('jewel');
  });
});

describe('formatsFromSearch', () => {
  it('rebuilds format entries from flat search strings', async () => {
    const { formatsFromSearch } = await import('./media');
    expect(detectFormat(formatsFromSearch(['Vinyl', '7"', '45 RPM', 'Single'])).badge).toBe('Vinyl 7-inch');
    expect(detectFormat(formatsFromSearch(['CD', 'Album', 'Digipak']))).toMatchObject({ badge: 'CD', packaging: 'digipak' });
    expect(detectFormat(formatsFromSearch(['Box Set', 'CD', 'Album'])).boxSet).toBe(true);
    expect(detectFormat(formatsFromSearch(['2×Vinyl', 'LP', 'Album'])).badge).toBe('2 × Vinyl LP');
    expect(detectFormat(formatsFromSearch([])).badge).toBe('Other');
  });
});

describe('playableTracks for CDs', () => {
  it('uses disc-track positions and one face', async () => {
    const { playableTracks } = await import('./groove');
    const t = (position: string) => ({ position, title: position, duration: '3:00', type_: 'track' as const });
    const cd = playableTracks([t('1-1'), t('1-2'), t('2-1'), t('CD3-1')], { cd: true });
    expect(cd.map((x) => [x.disc, x.trackNo, x.face])).toEqual([[1, 1, 'A'], [1, 2, 'A'], [2, 1, 'A'], [3, 1, 'A']]);
    expect(playableTracks([t('1'), t('2'), t('3')], { cd: true }).map((x) => x.trackNo)).toEqual([1, 2, 3]);
  });
});
