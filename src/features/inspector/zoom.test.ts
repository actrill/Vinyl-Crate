import { describe, expect, it } from 'vitest';
import { focalPan, labelZoom, ZOOM_MAX } from './Inspector';
import { cameraDistance, worldPerPx } from './Scene';

describe('pinch zoom toward the focal point', () => {
  const w = 412, h = 700;
  const wpp = (z: number) => worldPerPx(cameraDistance(w, h, 1) / z, h);
  const worldUnder = (pan: { x: number; y: number }, o: { x: number; y: number }, z: number) => ({ x: pan.x + o.x * wpp(z), y: pan.y - o.y * wpp(z) });

  it('keeps the point under the fingers fixed while zooming', () => {
    const pan0 = { x: 0.1, y: -0.05 };
    const o = { x: 120, y: -80 };
    const before = worldUnder(pan0, o, 1);
    const pan = focalPan(pan0, o, wpp(1), o, wpp(3));
    const after = worldUnder(pan, o, 3);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
  });
  it('pans with the fingers when they move without spreading', () => {
    const pan = focalPan({ x: 0, y: 0 }, { x: 0, y: 0 }, wpp(2), { x: 50, y: 30 }, wpp(2));
    // Content follows the fingers: the camera moves the other way.
    expect(pan.x).toBeCloseTo(-50 * wpp(2), 9);
    expect(pan.y).toBeCloseTo(30 * wpp(2), 9);
  });
  it('a centred pinch does not pan', () => {
    const pan = focalPan({ x: 0, y: 0 }, { x: 0, y: 0 }, wpp(1), { x: 0, y: 0 }, wpp(4));
    expect(pan.x).toBe(0); expect(pan.y).toBe(0);
  });
});

describe('Read label zoom', () => {
  it('fills most of the view with an LP label', () => {
    const z = labelZoom(0.16, 1, 412, 700);
    const px = (2 * 0.16) / worldPerPx(cameraDistance(412, 700, 1) / z, 700);
    expect(px / 412).toBeCloseTo(0.78, 2);
  });
  it('is capped and never zooms out', () => {
    expect(labelZoom(0.001, 1, 412, 700)).toBe(ZOOM_MAX);
    expect(labelZoom(5, 1, 412, 700)).toBe(1);
  });
});
