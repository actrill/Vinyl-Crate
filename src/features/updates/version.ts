// Comparing app versions with GitHub release tags.
// Tags look like "v1.1.3"; installed versions like "1.1.3" (versionName).

/** "v1.2.10-beta" → [1, 2, 10]; null if there is no leading number. */
export function parseVersion(s: string | null | undefined): number[] | null {
  const m = String(s ?? '').trim().match(/^v?(\d+(?:\.\d+)*)/i);
  return m ? m[1]!.split('.').map(Number) : null;
}

/** -1, 0 or 1. Missing parts count as 0, so 1.1 == 1.1.0. */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

/** True only when `latest` parses and is strictly newer than `current`. */
export function isNewer(latest: string | null | undefined, current: string | null | undefined): boolean {
  if (!parseVersion(latest) || !parseVersion(current)) return false;
  return compareVersions(latest!, current!) > 0;
}

/** "v1.1.3" → "1.1.3" for display. */
export function displayVersion(tag: string): string {
  return tag.replace(/^v/i, '');
}
