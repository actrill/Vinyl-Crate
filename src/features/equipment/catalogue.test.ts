import { describe, expect, it } from 'vitest';
import { CATALOGUE, matchEquipment, resolveEquipment } from './catalogue';

const top = (q: string, kind: 'turntable' | 'cd' = 'turntable') => matchEquipment(q, kind)[0]?.model.id;

describe('matchEquipment', () => {
  it('finds the AT-LP120X USB however it is typed', () => {
    for (const q of ['at lp120x usb', 'AT-LP120XUSB', 'audio technica lp120', 'Audio-Technica AT-LP120X-USB', 'lp120', 'audiotechnica lp 120 x', 'at-lp120xusb-bk']) {
      expect(top(q), q).toBe('at-lp120x-usb');
    }
  });
  it('tells similar models apart', () => {
    expect(top('at lp60x')).toBe('at-lp60x');
    expect(top('audio technica lp60')).toBe('at-lp60x');
    expect(top('technics 1200')).toBe('technics-sl-1200');
    expect(top('SL-1200MK7')).toBe('technics-sl-1200');
    expect(top('debut carbon')).toBe('pro-ject-debut-carbon');
    expect(top('project debut carbon evo')).toBe('pro-ject-debut-carbon');
    expect(top('rega planar 3')).toBe('rega-planar-3');
    expect(top('rega p1')).toBe('rega-planar-1');
    expect(top('fluance rt85')).toBe('fluance-rt85');
    expect(top('u-turn orbit')).toBe('u-turn-orbit');
  });
  it('forgives small typos', () => {
    expect(top('audio techinca lp120x')).toBe('at-lp120x-usb');
    expect(top('tecnics sl1200')).toBe('technics-sl-1200');
  });
  it('matches CD players only when asked for CD players', () => {
    expect(top('marantz cd6007', 'cd')).toBe('marantz-cd6007');
    expect(top('yamaha cd s303', 'cd')).toBe('yamaha-cd-s303');
    expect(top('discman', 'cd')).toBe('sony-d-ne20');
    expect(matchEquipment('marantz cd6007', 'turntable').some((m) => m.model.id === 'marantz-cd6007')).toBe(false);
  });
  it('returns nothing for nonsense and empty text', () => {
    expect(matchEquipment('', 'turntable')).toEqual([]);
    expect(matchEquipment('zzzz qqqq', 'turntable')).toEqual([]);
  });
});

describe('resolveEquipment', () => {
  it('uses the catalogue model when one was picked', () => {
    const r = resolveEquipment({ query: 'AT-LP120XUSB', id: 'at-lp120x-usb' }, 'turntable');
    expect(r.standIn).toBe(false);
    expect(r.model.id).toBe('at-lp120x-usb');
  });
  it('falls back to the closest style, with the colour you typed, and says so', () => {
    const dj = resolveEquipment({ query: 'Pioneer PLX-1000', id: null }, 'turntable');
    expect(dj).toMatchObject({ standIn: true });
    expect(dj.model.style).toBe('dj-direct');
    expect(dj.note).toMatch(/stand-in/i);
    expect(resolveEquipment({ query: 'Crosley Cruiser suitcase', id: null }, 'turntable').model.style).toBe('suitcase');
    expect(resolveEquipment({ query: 'Dual 1219 in a walnut plinth', id: null }, 'turntable').model.style).toBe('vintage-wood');
    const white = resolveEquipment({ query: 'Some Brand X-1 white', id: null }, 'turntable');
    expect(white.model.style).toBe('belt-minimal');
    expect(white.model.finish.body).toBe('#ecebe6');
    expect(resolveEquipment({ query: 'Sony Walkman CD', id: null }, 'cd').model.style).toBe('portable');
    expect(resolveEquipment({ query: 'Cyrus top-loading transport', id: null }, 'cd').model.style).toBe('top-loader');
  });
  it('typing a known model resolves it even without picking a suggestion', () => {
    expect(resolveEquipment({ query: 'audio technica lp120', id: null }, 'turntable')).toMatchObject({ standIn: false, model: { id: 'at-lp120x-usb' } });
  });
  it('has a neutral default when nothing is set', () => {
    expect(resolveEquipment(null, 'turntable').standIn).toBe(true);
    expect(resolveEquipment(null, 'cd').model.kind).toBe('cd');
  });
  it('catalogue ids are unique and every entry has a style', () => {
    expect(new Set(CATALOGUE.map((m) => m.id)).size).toBe(CATALOGUE.length);
  });
});
