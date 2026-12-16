// Background photos for the record screen. The images are CC0 photographs from
// Poly Haven (see CREDITS.md), blurred and darkened, downloaded on first use.
// The manifest is small and ships in the app; the images don't.

import { useEffect, useState } from 'react';
import * as THREE from 'three';
import manifest from '../../../remote-assets/backgrounds/manifest.json';
import { remoteAsset } from '../../lib/remoteAssets';
import type { BackgroundId } from '../../state/settings';
import type { SceneLight } from '../inspector/types';

export interface BackgroundPhoto {
  id: string; file: string; env: string; tint: string; name: string; authors: string[]; source: string; license: string;
}

export const BACKGROUND_LABELS: Record<BackgroundId, string> = {
  none: 'None', cafe: 'Café', bookstore: 'Bookstore', warehouse: 'Warehouse', livingroom: 'Living room', study: 'Study', christmas: 'Christmas',
};

const PHOTOS = manifest as unknown as Record<Exclude<BackgroundId, 'none'>, BackgroundPhoto[]>;

/** Which candidate photo each scene uses (index into the manifest list). */
let variant: Partial<Record<BackgroundId, number>> = {};
/** For side-by-side review of the candidate photos (dev builds). */
export function setBackgroundVariant(id: BackgroundId, i: number) { variant = { ...variant, [id]: i }; }

export function backgroundPhoto(id: BackgroundId): BackgroundPhoto | null {
  if (id === 'none') return null;
  const list = PHOTOS[id] ?? [];
  return list[variant[id] ?? 0] ?? list[0] ?? null;
}

export function allBackgroundPhotos(): Array<{ scene: BackgroundId; photo: BackgroundPhoto }> {
  return (Object.keys(PHOTOS) as Array<Exclude<BackgroundId, 'none'>>).flatMap((scene) => PHOTOS[scene].map((photo) => ({ scene, photo })));
}

/** Per-scene light: Christmas and the café run warm, the warehouse cool; everything takes the photo's own colour. */
const MOOD: Record<Exclude<BackgroundId, 'none'>, { warmth: number; key: number; ambient: number }> = {
  cafe: { warmth: 0.25, key: 0.95, ambient: 1.05 },
  bookstore: { warmth: 0.15, key: 0.95, ambient: 1 },
  warehouse: { warmth: -0.2, key: 1.05, ambient: 0.95 },
  livingroom: { warmth: 0.2, key: 0.9, ambient: 1.05 },
  study: { warmth: 0.1, key: 1, ambient: 1 },
  christmas: { warmth: 0.35, key: 0.85, ambient: 1.1 },
};

const WARM = new THREE.Color('#ffd2a0');
const COOL = new THREE.Color('#cfe0ff');

export function sceneLightColors(id: Exclude<BackgroundId, 'none'>, tint: string) {
  const m = MOOD[id];
  // Normalise the photo's average colour to full brightness, then lean it warm or cool.
  const c = new THREE.Color(tint);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(0.5, hsl.s * 1.6), 0.82);
  const key = c.clone().lerp(m.warmth >= 0 ? WARM : COOL, Math.abs(m.warmth));
  return { tint: `#${c.getHexString()}`, keyColor: `#${key.getHexString()}`, key: m.key, ambient: m.ambient };
}

/** The background image URL and matching light for a scene, loaded on demand. */
export function useBackground(id: BackgroundId): { url: string | null; light: SceneLight | null } {
  const [state, setState] = useState<{ id: string; url: string | null; light: SceneLight | null }>({ id: 'none', url: null, light: null });
  const photo = backgroundPhoto(id);
  useEffect(() => {
    if (id === 'none' || !photo) { setState({ id: 'none', url: null, light: null }); return; }
    let alive = true;
    let env: THREE.Texture | null = null;
    void (async () => {
      const [url, envUrl] = await Promise.all([remoteAsset(`backgrounds/${photo.file}`), remoteAsset(`backgrounds/${photo.env}`)]);
      if (envUrl) {
        env = await new THREE.TextureLoader().loadAsync(envUrl).catch(() => null);
        if (env) { env.mapping = THREE.EquirectangularReflectionMapping; env.colorSpace = THREE.SRGBColorSpace; }
      }
      if (!alive) { env?.dispose(); return; }
      setState({ id: photo.id, url, light: { ...sceneLightColors(id, photo.tint), env } });
    })();
    return () => { alive = false; env?.dispose(); };
  }, [id, photo?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return state.id === (photo?.id ?? 'none') ? { url: state.url, light: state.light } : { url: null, light: null };
}
