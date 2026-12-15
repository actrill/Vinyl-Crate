import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { RecordView } from '../../db/records';
import { imageForRole } from '../../db/records';
import { isGatefold } from '../../lib/gatefold';
import { cacheImage, cachedImage } from '../../lib/imageCache';
import type { InspectorTextures } from '../inspector/Inspector';
import { DISC } from '../inspector/geometry';
import { playableTracks, trackBands } from '../../lib/groove';
import {
  cardboardBump, coverTexture, grooveTextures, insideTexture, labelTexture, loadBitmap, plainBackTexture,
} from '../inspector/textures';

async function localSrc(url: string | undefined): Promise<string | null> {
  if (!url) return null;
  return (await cachedImage(url, 'full')) ?? (await cacheImage(url, 'full')) ?? (url.startsWith('mock://') ? null : url);
}

function shade(hex: string, f: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return `#${c.getHexString()}`;
}

/** Track durations on each face of one disc (A, C, E… face up; B, D, F… face down). Unknown = null. */
export function faceDurations(r: Pick<RecordView, 'release'>, disc = 1): { A: Array<number | null>; B: Array<number | null> } {
  const tracks = playableTracks(r.release?.tracklist).filter((t) => t.disc === disc);
  return { A: tracks.filter((t) => t.face === 'A').map((t) => t.seconds), B: tracks.filter((t) => t.face === 'B').map((t) => t.seconds) };
}

/** Builds (and disposes) every texture the inspector needs for one record. */
export function useRecordTextures(r: RecordView | undefined, baseColor: string | null, disc = 1): InspectorTextures | null {
  const [tex, setTex] = useState<InspectorTextures | null>(null);
  const roleKey = JSON.stringify(r?.local?.imageRoles ?? {});
  const releaseKey = r?.release ? r.releaseId : 0;

  useEffect(() => {
    if (!r) return;
    let alive = true;
    let made: InspectorTextures | null = null;
    void (async () => {
      await document.fonts.ready;
      const color = baseColor ?? '#5A3E2B';
      const urls = {
        front: imageForRole(r.release, r.local, 'front') ?? r.coverUrl,
        back: imageForRole(r.release, r.local, 'back'),
        labelA: imageForRole(r.release, r.local, 'labelA'),
        labelB: imageForRole(r.release, r.local, 'labelB'),
      };
      const [front = null, back = null, labelA = null, labelB = null] = await Promise.all(
        [urls.front, urls.back, urls.labelA, urls.labelB].map(async (u) => loadBitmap(await localSrc(u))),
      );
      if (!alive) { for (const b of [front, back, labelA, labelB]) b?.close(); return; }
      const sides = faceDurations(r, 1);
      const innerFrac = DISC.grooveIn / DISC.grooveOut;
      const info = { label: r.label || 'Crate', catno: r.catno, title: r.title, artist: r.artist, color: shade(color, 0.9) };
      made = {
        front: coverTexture(front, { seed: r.releaseId, fallbackTitle: r.title, fallbackArtist: r.artist, color, maxAniso: 8 }),
        back: back ? coverTexture(back, { seed: r.releaseId + 1, fallbackTitle: '', fallbackArtist: '', color, maxAniso: 8 }) : null,
        labelA: labelTexture(labelA, { ...info, side: 'A' }, 8),
        labelB: labelTexture(labelB, { ...info, side: 'B' }, 8),
        groovesA: grooveTextures(trackBands(sides.A), innerFrac, r.releaseId),
        groovesB: grooveTextures(trackBands(sides.B), innerFrac, r.releaseId + 7),
        bump: cardboardBump(r.releaseId),
        edgeColor: shade(color, 0.75),
        backColor: '#E4DCCB',
      };
      if (!back) made.back = plainBackTexture('#E4DCCB', 8, r.releaseId);
      for (const b of [front, back, labelA, labelB]) b?.close();
      // Gatefold inside, only for gatefold releases with an inside image (cached like the covers).
      if (isGatefold(r.release?.formats, r.release?.notes)) {
        const [left = null, right = null, spread = null] = await Promise.all(
          (['gatefoldLeft', 'gatefoldRight', 'gatefoldSpread'] as const).map(async (role) => loadBitmap(await localSrc(imageForRole(r.release, r.local, role)))),
        );
        if (alive) {
          made.gateLeft = left ? insideTexture(left, null, r.releaseId + 3, 8) : spread ? insideTexture(spread, 'left', r.releaseId + 3, 8) : null;
          made.gateRight = right ? insideTexture(right, null, r.releaseId + 4, 8) : spread ? insideTexture(spread, 'right', r.releaseId + 4, 8) : null;
        }
        for (const b of [left, right, spread]) b?.close();
        if (!alive) return;
      }
      setTex(made);
    })();
    return () => {
      alive = false;
      if (made) {
        for (const t of [made.front, made.back, made.gateLeft, made.gateRight, made.labelA, made.labelB, made.groovesA.normal, made.groovesA.aniso, made.groovesB.normal, made.groovesB.aniso, made.bump]) t?.dispose();
      }
      setTex(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r?.instanceId, releaseKey, roleKey, baseColor]);

  // Grooves for another disc of a multi-disc set, built when a track on it plays.
  const [grooves, setGrooves] = useState<{ disc: number; A: InspectorTextures['groovesA']; B: InspectorTextures['groovesB'] } | null>(null);
  useEffect(() => {
    if (!r || disc === 1) { setGrooves(null); return; }
    const sides = faceDurations(r, disc);
    const innerFrac = DISC.grooveIn / DISC.grooveOut;
    const made = { disc, A: grooveTextures(trackBands(sides.A), innerFrac, r.releaseId + disc * 13), B: grooveTextures(trackBands(sides.B), innerFrac, r.releaseId + disc * 17) };
    setGrooves(made);
    return () => { for (const t of [made.A.normal, made.A.aniso, made.B.normal, made.B.aniso]) t.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r?.instanceId, releaseKey, disc]);

  return useMemo(() => (tex && grooves && grooves.disc === disc ? { ...tex, groovesA: grooves.A, groovesB: grooves.B } : tex), [tex, grooves, disc]);
}
