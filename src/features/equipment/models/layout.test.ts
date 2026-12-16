import { describe, expect, it } from 'vitest';
import { VINYL } from '../../inspector/geometry';
import { armAngleForRadius } from '../../inspector/turntable';
import { CATALOGUE, resolveEquipment } from '../catalogue';
import { deckLayout, pivotInPlatterPlane } from './layout';

const MM = 314;
const turntables = [...CATALOGUE.filter((m) => m.kind === 'turntable'), ...['Crosley suitcase', 'Dual walnut', 'Pioneer PLX', 'Some deck'].map((q) => resolveEquipment({ query: q, id: null }, 'turntable').model)];

describe('deckLayout', () => {
  it('every turntable arm reaches the whole groove of 12", 10" and 7" records', () => {
    for (const m of turntables) {
      const l = deckLayout(m);
      const pivot = pivotInPlatterPlane(l)!;
      for (const inches of [12, 10, 7] as const) {
        const d = VINYL[inches].disc;
        for (const r of [d.grooveIn, d.grooveOut]) {
          expect(armAngleForRadius(r * MM, pivot, l.arm!.length), `${m.id} ${inches}" r=${r}`).not.toBeNull();
        }
      }
      // The arm rests clear of the platter, to the right.
      expect(pivot.x).toBeGreaterThan(l.platter.r);
    }
  });
  it('the platter fits on the plinth (a suitcase lets LPs overhang, as real ones do)', () => {
    for (const m of turntables) {
      const l = deckLayout(m);
      expect(l.platter.x - l.platter.r).toBeGreaterThanOrEqual(-l.w / 2);
      expect(l.platter.r).toBeLessThanOrEqual(170);
    }
  });
  it('CD players have a loader and no arm', () => {
    for (const m of CATALOGUE.filter((x) => x.kind === 'cd')) {
      const l = deckLayout(m);
      expect(l.arm).toBeNull();
      expect(l.loader).not.toBeNull();
    }
  });
});

describe('desk framing', () => {
  it('puts the jacket in front of the turntable and frames both', async () => {
    const { deskPlacement, deskDistance } = await import('./layout');
    const l = deckLayout(CATALOGUE[0]!);
    const { jacket, box } = deskPlacement(l, { w: 314, h: 314 });
    expect(jacket.z - 157).toBeGreaterThan(l.d / 2);
    const tan = Math.tan((16 * Math.PI) / 180);
    const portrait = deskDistance(box, 0.6, 412, 700, tan);
    const landscape = deskDistance(box, 0.6, 915, 412, tan);
    // A narrow phone screen needs the camera further back.
    expect(portrait).toBeGreaterThan(landscape);
    // At that distance the full width fits.
    expect(portrait * tan * (412 / 700)).toBeGreaterThanOrEqual((box.x1 - box.x0) / 2);
  });
});
