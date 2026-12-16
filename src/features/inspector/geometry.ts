import * as THREE from 'three';

// Units: 1 = 12.375 in, the width of an LP jacket.
export const JACKET = { size: 1, depth: 0.012, corner: 0.006 };
export const SLEEVE = { size: 0.965, hole: 0.15 };
export const DISC = { radius: 0.485, half: 0.0036, hole: 0.0115, label: 0.16, grooveIn: 0.165, grooveOut: 0.478 };
export type DiscSpec = typeof DISC;

const MM = 1 / 314; // one millimetre in jacket units

/**
 * Real record sizes. `jacket` is the sleeve width in LP-jacket units; the disc
 * values are true sizes in the same units (so a 7" sits correctly on a 12" platter).
 */
export const VINYL: Record<12 | 10 | 7, { jacket: number; disc: DiscSpec }> = {
  12: { jacket: 1, disc: DISC },
  10: { jacket: 260 * MM, disc: { radius: 125 * MM, half: 0.0034, hole: 0.0115, label: 45 * MM, grooveIn: 48 * MM, grooveOut: 121 * MM } },
  7: { jacket: 184 * MM, disc: { radius: 87.5 * MM, half: 0.0032, hole: 0.0115, label: 44 * MM, grooveIn: 46 * MM, grooveOut: 84 * MM } },
};

/** A CD and its jewel case, true size in jacket units. */
export const CD = {
  radius: 60 * MM, hole: 7.5 * MM, half: 0.6 * MM, clampOuter: 17 * MM, printInner: 11 * MM, dataInner: 23 * MM, dataOuter: 58.5 * MM,
  jewel: { w: 142 * MM, h: 125 * MM, d: 10.4 * MM },
  booklet: 120 * MM,
};

/** Divide every length in a disc spec (to build it inside a rig that is scaled up). */
export function scaleDisc(d: DiscSpec, k: number): DiscSpec {
  return { radius: d.radius * k, half: d.half, hole: d.hole * k, label: d.label * k, grooveIn: d.grooveIn * k, grooveOut: d.grooveOut * k };
}

function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** ShapeGeometry with UVs remapped to 0–1 across the shape's bounds. */
function withUnitUVs(g: THREE.ShapeGeometry, w: number, h: number): THREE.ShapeGeometry {
  const pos = g.attributes.position!;
  const uv = g.attributes.uv!;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  uv.needsUpdate = true;
  return g;
}

export function jacketFaceGeometry(): THREE.ShapeGeometry {
  const { size, corner } = JACKET;
  return withUnitUVs(new THREE.ShapeGeometry(roundedRectShape(size, size, corner), 6), size, size);
}

export function rectGeometry(w: number, h: number, r: number): THREE.ShapeGeometry {
  return withUnitUVs(new THREE.ShapeGeometry(roundedRectShape(w, h, r), 6), w, h);
}

export function sleeveGeometry(holeR = SLEEVE.hole): THREE.ShapeGeometry {
  const shape = roundedRectShape(SLEEVE.size, SLEEVE.size, 0.004);
  const hole = new THREE.Path();
  hole.absarc(0, 0, holeR, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return withUnitUVs(new THREE.ShapeGeometry(shape, 48), SLEEVE.size, SLEEVE.size);
}

/** The vinyl body: a lathed cross-section with the centre hole and a rounded edge bead. */
export function discBodyGeometry(d: DiscSpec = DISC): THREE.LatheGeometry {
  const { radius: R, half: h, hole } = d;
  const pts = [
    new THREE.Vector2(hole, -h),
    new THREE.Vector2(d.label + 0.004, -h),
    new THREE.Vector2(d.grooveIn, -h * 0.82),
    new THREE.Vector2(R - 0.012, -h * 0.82),
    new THREE.Vector2(R - 0.004, -h * 1.05),
    new THREE.Vector2(R, -h * 0.4),
    new THREE.Vector2(R, h * 0.4),
    new THREE.Vector2(R - 0.004, h * 1.05),
    new THREE.Vector2(R - 0.012, h * 0.82),
    new THREE.Vector2(d.grooveIn, h * 0.82),
    new THREE.Vector2(d.label + 0.004, h),
    new THREE.Vector2(hole, h),
    new THREE.Vector2(hole, -h),
  ];
  const g = new THREE.LatheGeometry(pts, 128);
  g.rotateX(Math.PI / 2); // lathe axis Y -> Z, so the record faces the camera
  return g;
}

/** A CD: flat polycarbonate with a centre hole and a slightly rounded rim. */
export function cdBodyGeometry(k = 1): THREE.LatheGeometry {
  const R = CD.radius * k, h = CD.half, hole = CD.hole * k;
  const pts = [
    new THREE.Vector2(hole, -h), new THREE.Vector2(R - 0.001, -h), new THREE.Vector2(R, -h * 0.4),
    new THREE.Vector2(R, h * 0.4), new THREE.Vector2(R - 0.001, h), new THREE.Vector2(hole, h), new THREE.Vector2(hole, -h),
  ];
  const g = new THREE.LatheGeometry(pts, 128);
  g.rotateX(Math.PI / 2);
  return g;
}

/** A flat ring with UVs mapped to the square that bounds the outer circle (for printed faces). */
export function ringGeometry(inner: number, outer: number, segments = 128): THREE.RingGeometry {
  const g = new THREE.RingGeometry(inner, outer, segments, 1);
  const pos = g.attributes.position!;
  const uv = g.attributes.uv!;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (2 * outer) + 0.5, pos.getY(i) / (2 * outer) + 0.5);
  uv.needsUpdate = true;
  return g;
}
