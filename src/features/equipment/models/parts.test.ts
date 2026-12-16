import { describe, expect, it } from 'vitest';
import { displayText } from './parts';

describe('CD player display', () => {
  it('shows the track number and elapsed time while playing', () => {
    expect(displayText({ active: true, spinning: true, track: 3, elapsed: 67.8, loaded: true })).toEqual({ text: '03  1:07', sub: '▶ PLAY' });
    expect(displayText({ active: true, spinning: false, track: 12, elapsed: 5, loaded: true }).sub).toBe('❚❚ PAUSE');
  });
  it('is blank when off, OPEN while the tray is out, READY with a disc in', () => {
    expect(displayText({ active: false, spinning: false, loaded: false }).text).toBe('');
    expect(displayText({ active: true, spinning: false, loaded: false }).text).toBe('OPEN');
    expect(displayText({ active: true, spinning: false, loaded: true }).text).toBe('READY');
  });
});
