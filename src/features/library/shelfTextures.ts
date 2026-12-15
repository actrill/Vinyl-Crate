import * as THREE from 'three';
import { cacheImage, cachedImage } from '../../lib/imageCache';

// Thumbnail textures for the 3D shelf row. Covers are decoded at 256 px (the
// 400 px cached thumbnail, downscaled while decoding) and kept in a small LRU
// so scrolling back and forth doesn't re-decode. Full-size art is only ever
// loaded by the inspector.

const SIZE = 256;
const MAX = 72;

interface Entry { tex: THREE.Texture | null; used: number; pending: boolean }
const entries = new Map<string, Entry>();
let onLoad: (() => void) | null = null;

/** Called whenever a texture finishes loading (the row re-renders once). */
export function setShelfTextureListener(fn: (() => void) | null) { onLoad = fn; }

async function decode(url: string): Promise<THREE.Texture | null> {
  const src = (await cachedImage(url, 'thumb')) ?? (await cacheImage(url, 'thumb')) ?? (url.startsWith('mock://') ? null : url);
  if (!src) return null;
  const res = await fetch(src);
  if (!res.ok) return null;
  const bmp = await createImageBitmap(await res.blob(), { resizeWidth: SIZE, resizeHeight: SIZE, resizeQuality: 'medium', imageOrientation: 'flipY' });
  const tex = new THREE.Texture(bmp as unknown as HTMLImageElement);
  tex.flipY = false; // ImageBitmaps ignore flipY; flipped while decoding instead
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function evict() {
  if (entries.size <= MAX) return;
  const now = performance.now();
  const old = [...entries.entries()].filter(([, e]) => !e.pending && now - e.used > 1500).sort((a, b) => a[1].used - b[1].used);
  for (const [url, e] of old.slice(0, entries.size - MAX)) {
    const img = e.tex?.image as ImageBitmap | undefined;
    e.tex?.dispose();
    img?.close?.();
    entries.delete(url);
  }
}

/** The cover texture for `url`, or null while it loads. */
export function shelfTexture(url: string): THREE.Texture | null {
  if (!url) return null;
  const e = entries.get(url);
  if (e) { e.used = performance.now(); return e.tex; }
  const entry: Entry = { tex: null, used: performance.now(), pending: true };
  entries.set(url, entry);
  void decode(url).catch(() => null).then((tex) => {
    entry.tex = tex;
    entry.pending = false;
    evict();
    onLoad?.();
  });
  return null;
}
