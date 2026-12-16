// Large optional assets (background photos, desk textures) are not in the APK.
// They live in the public repo under remote-assets/ and are downloaded the
// first time you pick them, then kept in Cache Storage on the phone. File names
// never change once published, so a cached copy is always current.

import { GITHUB_OWNER, GITHUB_REPO } from '../config/app';

export const REMOTE_BASE = import.meta.env.DEV
  ? '/remote-assets/'
  : `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/main/remote-assets/`;
const CACHE = 'crate-remote-assets-v1';

const urls = new Map<string, Promise<string | null>>();

async function fetchCached(path: string): Promise<Blob | null> {
  const url = REMOTE_BASE + path;
  const store = typeof caches !== 'undefined' ? await caches.open(CACHE).catch(() => null) : null;
  const hit = await store?.match(url);
  if (hit) return hit.blob();
  const res = await fetch(url);
  if (!res.ok) return null;
  await store?.put(url, res.clone()).catch(() => undefined);
  return res.blob();
}

/** An object URL for a remote asset, downloading it once. Null when offline and not cached. */
export function remoteAsset(path: string): Promise<string | null> {
  let p = urls.get(path);
  if (!p) {
    p = fetchCached(path).then((b) => (b ? URL.createObjectURL(b) : null)).catch(() => null);
    p.then((u) => { if (!u) urls.delete(path); }).catch(() => undefined);
    urls.set(path, p);
  }
  return p;
}

/** Bytes of remote assets kept on the phone. */
export async function remoteAssetBytes(): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  const store = await caches.open(CACHE);
  let total = 0;
  for (const req of await store.keys()) total += (await (await store.match(req))?.blob())?.size ?? 0;
  return total;
}

export async function clearRemoteAssets(): Promise<void> {
  urls.clear();
  if (typeof caches !== 'undefined') await caches.delete(CACHE);
}
