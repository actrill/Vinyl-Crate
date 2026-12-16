import { describe, expect, it } from 'vitest';
import { HANDOFF_MOTION } from './ShelfView';

// Regression guard for the shelf "pop-in": the hand-off copy of the centred
// cover must stay invisible in every animation state. A CSS opacity alone is
// not enough, because framer-motion writes an inline opacity when the layoutId
// changes during scrolling (and crossfades shared-layout elements).
describe('shelf hand-off copy', () => {
  it('is held at opacity 0 by framer-motion itself, in every state', () => {
    expect(HANDOFF_MOTION.initial.opacity).toBe(0);
    expect(HANDOFF_MOTION.animate.opacity).toBe(0);
    expect(HANDOFF_MOTION.exit.opacity).toBe(0);
    expect(HANDOFF_MOTION.transition.opacity.duration).toBe(0);
  });
  it('does not crossfade with the record screen cover', () => {
    expect(HANDOFF_MOTION.layoutCrossfade).toBe(false);
  });
});
