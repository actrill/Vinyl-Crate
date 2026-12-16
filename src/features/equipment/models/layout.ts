// Where the working parts of each equipment style are, in millimetres (pure, unit-tested).
// Model space: origin at the centre of the base on the desk, +y up, +z toward you, +x right.

import type { EquipmentModel } from '../catalogue';

export interface DeckLayout {
  kind: 'turntable' | 'cd';
  w: number; d: number; h: number;
  /** Turntables: platter centre and top (the record sits on this). */
  platter: { x: number; z: number; r: number; top: number; thick: number };
  /** Tonearm pivot (y = arm height) and effective length; null for CD players. */
  arm: { x: number; z: number; y: number; length: number } | null;
  /** CD players: the tray or lid. `seat` is where the disc's centre goes, relative to the moving part. */
  loader: { kind: 'tray' | 'lid' | 'clamshell'; travel: number; seat: { x: number; y: number; z: number }; at: { x: number; y: number; z: number } } | null;
}

export function deckLayout(m: EquipmentModel): DeckLayout {
  const { w, d, h } = m.mm;
  switch (m.style) {
    case 'dj-direct': {
      const top = 106;
      // SL-1200 geometry: 332 mm platter, spindle-to-pivot 215 mm, effective length 230 mm.
      const platter = { x: -w / 2 + 196, z: 8, r: 166, top: top + 24, thick: 24 };
      return { kind: 'turntable', w, d, h, platter, arm: { x: platter.x + 186, z: platter.z - 108, y: top + 46, length: 230 }, loader: null };
    }
    case 'belt-minimal': {
      const top = 50;
      const platter = { x: -w / 2 + 170, z: 4, r: 150, top: top + 18, thick: 18 };
      return { kind: 'turntable', w, d, h, platter, arm: { x: platter.x + 166, z: platter.z - 112, y: top + 42, length: 218.5 }, loader: null };
    }
    case 'vintage-wood': {
      const top = 88;
      const platter = { x: -w / 2 + 175, z: 6, r: 150, top: top + 18, thick: 18 };
      return { kind: 'turntable', w, d, h, platter, arm: { x: platter.x + 166, z: platter.z - 112, y: top + 44, length: 218.5 }, loader: null };
    }
    case 'suitcase': {
      const top = 92;
      const platter = { x: -w / 2 + 145, z: 18, r: 128, top: top + 10, thick: 10 };
      return { kind: 'turntable', w, d, h, platter, arm: { x: platter.x + 150, z: platter.z - 90, y: top + 30, length: 190 }, loader: null };
    }
    case 'front-loader':
    case 'slim': {
      // Tray: slides 140 mm out of the front at about 60% of the height; the disc sits in its recess.
      const trayY = m.style === 'slim' ? h - 17 : Math.min(h * 0.62, h - 18);
      const at = { x: m.style === 'slim' ? 0 : -w / 2 + 120, y: trayY, z: d / 2 - 70 };
      return { kind: 'cd', w, d, h, platter: { x: at.x, z: at.z, r: 60, top: trayY, thick: 0 }, arm: null, loader: { kind: 'tray', travel: 140, seat: { x: 0, y: 3, z: 0 }, at } };
    }
    case 'top-loader': {
      const at = { x: -w / 2 + 110, y: h, z: -20 };
      return { kind: 'cd', w, d, h, platter: { x: at.x, z: at.z, r: 60, top: h, thick: 0 }, arm: null, loader: { kind: 'lid', travel: 150, seat: { x: 0, y: 2, z: 0 }, at } };
    }
    case 'portable':
    default: {
      const at = { x: 0, y: h - 4, z: 0 };
      return { kind: 'cd', w, d, h, platter: { x: 0, z: 0, r: 60, top: h - 4, thick: 0 }, arm: null, loader: { kind: 'clamshell', travel: 1.8, seat: { x: 0, y: 1, z: 0 }, at } };
    }
  }
}

/** The tonearm pivot in the platter's own plane (x right, y away from you), for armAngleForRadius. */
export function pivotInPlatterPlane(l: DeckLayout): { x: number; y: number } | null {
  return l.arm ? { x: l.arm.x - l.platter.x, y: -(l.arm.z - l.platter.z) } : null;
}

/** Where the jacket or case lies on the desk (in front of the equipment, a little turned), and the area to frame. */
export function deskPlacement(l: DeckLayout, pkg: { w: number; h: number }) {
  const gap = 36;
  const jacket = { x: -l.w * 0.08, z: l.d / 2 + gap + pkg.h / 2, yaw: 0.1 };
  // The turned jacket's footprint.
  const hw = (pkg.w * Math.cos(jacket.yaw) + pkg.h * Math.sin(jacket.yaw)) / 2;
  const hd = (pkg.h * Math.cos(jacket.yaw) + pkg.w * Math.sin(jacket.yaw)) / 2;
  const x0 = Math.min(-l.w / 2, jacket.x - hw), x1 = Math.max(l.w / 2, jacket.x + hw);
  const z0 = -l.d / 2, z1 = jacket.z + hd;
  return { jacket, box: { x0, x1, z0, z1, h: l.h }, centre: { x: (x0 + x1) / 2, y: l.h * 0.35, z: (z0 + z1) / 2 } };
}

/**
 * Camera distance (mm) that fits the desk area on screen when looking down at
 * `el` radians, with a little margin. `tanHalf` is tan(vertical FOV / 2).
 */
export function deskDistance(box: { x0: number; x1: number; z0: number; z1: number; h: number }, el: number, viewW: number, viewH: number, tanHalf: number): number {
  const halfW = ((box.x1 - box.x0) / 2) * 1.12;
  const halfH = (((box.z1 - box.z0) * Math.sin(el) + box.h * Math.cos(el)) / 2) * 1.15;
  const aspect = viewW / viewH;
  const dist = Math.max(halfW / (tanHalf * aspect), halfH / tanHalf);
  // The near edge is closer to the camera, so it looks bigger: step back by half the depth toward us.
  return dist + ((box.z1 - box.z0) / 2) * Math.cos(el) * 0.6;
}
