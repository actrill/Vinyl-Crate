import { describe, expect, it } from 'vitest';
import { compareVersions, displayVersion, isNewer, parseVersion } from './version';

describe('update version comparison', () => {
  it('parses tags and version names', () => {
    expect(parseVersion('v1.1.3')).toEqual([1, 1, 3]);
    expect(parseVersion('1.0')).toEqual([1, 0]);
    expect(parseVersion('V2.0.1-beta')).toEqual([2, 0, 1]);
    expect(parseVersion('latest')).toBeNull();
  });
  it('compares numerically, not as text', () => {
    expect(compareVersions('1.1.10', '1.1.9')).toBe(1);
    expect(compareVersions('1.10.0', '1.9.99')).toBe(1);
    expect(compareVersions('2.0', '10.0')).toBe(-1);
  });
  it('treats missing parts as zero', () => {
    expect(compareVersions('1.1', '1.1.0')).toBe(0);
    expect(isNewer('v1.1.0', '1.1')).toBe(false);
  });
  it('only reports a strictly newer release', () => {
    expect(isNewer('v1.1.4', '1.1.3')).toBe(true);
    expect(isNewer('v1.1.3', '1.1.3')).toBe(false);
    expect(isNewer('v1.0.9', '1.1.3')).toBe(false);
    expect(isNewer('v1.1.3', '1.0')).toBe(true); // the 1.0 build installed by hand
  });
  it('never offers an update when either side is unreadable', () => {
    expect(isNewer('nightly', '1.0')).toBe(false);
    expect(isNewer('v1.2', null)).toBe(false);
  });
  it('formats for display', () => {
    expect(displayVersion('v1.1.3')).toBe('1.1.3');
  });
});
