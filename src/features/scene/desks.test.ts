import { describe, expect, it } from 'vitest';
import { BACKGROUNDS, DESKS } from '../../state/settings';
import { DESK_FOR_BACKGROUND, selectDesk } from './desks';

describe('selectDesk', () => {
  it('follows the background by default', () => {
    expect(selectDesk('match', 'cafe').surface).toBe('oak');
    expect(selectDesk('match', 'study').surface).toBe('walnut');
    expect(selectDesk('match', 'livingroom').surface).toBe('darkwood');
    expect(selectDesk('match', 'warehouse').surface).toBe('reclaimed');
    expect(selectDesk('match', 'bookstore').surface).toBe('counter');
    expect(selectDesk('match', 'none').surface).toBe('matte');
  });
  it('gives Christmas dark wood under warm light', () => {
    const d = selectDesk('match', 'christmas');
    expect(d.surface).toBe('darkwood');
    expect(d.warm).toBe(true);
  });
  it('a fixed desk ignores the background', () => {
    for (const bg of BACKGROUNDS) {
      expect(selectDesk('marble', bg).surface).toBe('marble');
      expect(selectDesk('walnut', bg).warm).toBe(false);
    }
  });
  it('every surface is either textured or a plain material', () => {
    for (const choice of DESKS) for (const bg of BACKGROUNDS) {
      const d = selectDesk(choice, bg);
      expect(d.textures !== null || d.color !== '#ffffff').toBe(true);
    }
    expect(selectDesk('laminate', 'none').textures).toBeNull();
    expect(selectDesk('oak', 'none').textures?.diff).toBe('desks/oak-diff.webp');
  });
  it('covers every background', () => {
    for (const bg of BACKGROUNDS) expect(DESK_FOR_BACKGROUND[bg]).toBeTruthy();
  });
});
