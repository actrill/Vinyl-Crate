// Turntable geometry and tonearm maths (pure, so it can be unit-tested).
// Units match the inspector: 1 = the width of an LP jacket. In platter space
// the record lies in the x/y plane, centred on the origin, facing +z.

export const DECK = {
  plinth: { w: 1.36, h: 1.14, d: 0.07 },
  /** Platter centre relative to the plinth centre. */
  platterOffset: { x: -0.11, y: 0 },
  platterRadius: 0.5,
  platterHeight: 0.028,
  /** Tonearm pivot relative to the platter centre. */
  pivot: { x: 0.6, y: 0.43 },
  armLength: 0.7,
  /** 33⅓ rpm in radians per second. */
  omega: (33 + 1 / 3) / 60 * Math.PI * 2,
};

/** Arm angle (radians, about the pivot) when resting off the record. */
export const ARM_REST = -Math.PI / 2 - 0.08;

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The arm angle that puts the stylus at radius `r` from the spindle. Of the two
 * solutions, the one swinging in from the rest side is used. Returns null when
 * the radius can't be reached.
 */
export function armAngleForRadius(r: number, pivot = DECK.pivot, length = DECK.armLength): number | null {
  const p = Math.hypot(pivot.x, pivot.y);
  const k = (r * r - p * p - length * length) / (2 * length);
  const c = k / p;
  if (c < -1 || c > 1) return null;
  const phi = Math.atan2(pivot.y, pivot.x);
  const a = phi + Math.acos(c);
  const b = phi - Math.acos(c);
  return Math.abs(wrapAngle(a - ARM_REST)) <= Math.abs(wrapAngle(b - ARM_REST)) ? wrapAngle(a) : wrapAngle(b);
}

/** Where the stylus is for an arm angle (platter space). */
export function stylusAt(angle: number, pivot = DECK.pivot, length = DECK.armLength) {
  return { x: pivot.x + length * Math.cos(angle), y: pivot.y + length * Math.sin(angle) };
}
