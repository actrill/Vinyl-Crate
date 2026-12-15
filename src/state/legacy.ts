import { Capacitor } from '@capacitor/core';
import { db, type LocalRow } from '../db/db';
import { LegacyData } from '../native/plugins';

/**
 * Crate 1.1 moved to a new web origin (see LegacyDataPlugin.java). On the first
 * launch, bring over sort names, manual dates and image tags from 1.0. Rows
 * already present (edited since) win. Never throws.
 */
export async function importLegacyLocalData(): Promise<number> {
  if (!Capacitor.isNativePlatform()) return 0;
  try {
    const res = await Promise.race([
      LegacyData.get(),
      new Promise<{ rows: null }>((r) => setTimeout(() => r({ rows: null }), 12000)),
    ]);
    if (!res.rows) return 0;
    const rows = (JSON.parse(res.rows) as LocalRow[]).filter((r) => r && typeof r.releaseId === 'number');
    let n = 0;
    await db.transaction('rw', db.local, async () => {
      for (const r of rows) {
        const cur = await db.local.get(r.releaseId);
        await db.local.put({ ...r, ...cur });
        n++;
      }
    });
    await LegacyData.clear();
    return n;
  } catch {
    return 0;
  }
}
