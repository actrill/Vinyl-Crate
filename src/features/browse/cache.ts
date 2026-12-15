import { db } from '../../db/db';
import { evictTransientImages } from '../../lib/imageCache';

// Browse responses (searches, releases, masters) are kept for 7 days so going
// back and forth doesn't re-query Discogs. Nothing here touches your account.

export const BROWSE_TTL = 7 * 24 * 3600 * 1000;

export async function browseCached<T>(key: string, fetch: () => Promise<T>, now = Date.now()): Promise<T> {
  const row = await db.browse.get(key);
  if (row && now - row.fetchedAt < BROWSE_TTL) return row.data as T;
  try {
    const data = await fetch();
    await db.browse.put({ key, data, fetchedAt: now });
    return data;
  } catch (e) {
    if (row) return row.data as T; // offline: an older copy beats nothing
    throw e;
  }
}

/** Drop week-old Browse data, images and prices for records you don't own. */
export async function evictBrowseCache(): Promise<void> {
  const cutoff = Date.now() - BROWSE_TTL;
  await db.browse.where('fetchedAt').below(cutoff).delete();
  await evictTransientImages(BROWSE_TTL);
  const owned = new Set((await db.items.toArray()).map((i) => i.releaseId));
  await db.prices.filter((p) => !owned.has(p.releaseId) && p.fetchedAt < cutoff).delete();
}
