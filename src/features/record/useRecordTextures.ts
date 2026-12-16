import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { RecordView } from '../../db/records';
import { imageForRole } from '../../db/records';
import { gatefoldState, isGatefold } from '../../lib/gatefold';
import { cacheImage, cachedImage } from '../../lib/imageCache';
import type { InspectorTextures } from '../inspector/Inspector';
import { CD } from '../inspector/geometry';
import { rigSpec, type RigSpec } from '../inspector/rig';
import { playableTracks, trackBands } from '../../lib/groove';
import {
  aspectCoverTexture, cardboardBump, cdPrintTexture, coverTexture, grooveTextures, insideTexture, labelTexture, loadBitmap, plainBackTexture,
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
export function faceDurations(r: Pick<RecordView, 'release'>, disc = 1, cd = false): { A: Array<number | null>; B: Array<number | null> } {
  const tracks = playableTracks(r.release?.tracklist, { cd }).filter((t) => t.disc === disc);
  return { A: tracks.filter((t) => t.face === 'A').map((t) => t.seconds), B: tracks.filter((t) => t.face === 'B').map((t) => t.seconds) };
}

function labelInfo(r: RecordView, color: string) {
  return { label: r.label || 'Crate', catno: r.catno, title: r.title, artist: r.artist, color: shade(color, 0.9) };
}

/** The printed face a disc shows: the label photo for vinyl, the disc photo for a CD. */
async function faceImages(r: RecordView, cd: boolean) {
  const [a = null, b = null] = await Promise.all(
    (cd ? [imageForRole(r.release, r.local, 'disc') ?? imageForRole(r.release, r.local, 'labelA'), undefined] : [imageForRole(r.release, r.local, 'labelA'), imageForRole(r.release, r.local, 'labelB')])
      .map(async (u) => loadBitmap(await localSrc(u))),
  );
  return { a, b };
}

function faceTextures(r: RecordView, rig: RigSpec, imgs: { a: ImageBitmap | null; b: ImageBitmap | null }, color: string, size: number, disc: number) {
  const info = labelInfo(r, color);
  if (rig.family === 'cd') {
    const print = cdPrintTexture(imgs.a, { ...info, disc, discs: r.fmt.discs }, 8, CD.clampOuter / CD.radius, size);
    return { labelA: print, labelB: print, print };
  }
  const holeFrac = rig.disc.hole / rig.disc.label;
  const ls = Math.round(size / 2);
  return {
    labelA: labelTexture(imgs.a, { ...info, side: 'A' }, 8, ls, holeFrac),
    labelB: labelTexture(imgs.b, { ...info, side: 'B' }, 8, ls, holeFrac),
    print: null,
  };
}

/**
 * Builds (and disposes) every texture the inspector needs for one record.
 * With `detail`, sharper label/print and cover textures replace the normal
 * ones (built from the full-size cached images) for close-up zoom.
 */
export function useRecordTextures(r: RecordView | undefined, baseColor: string | null, disc = 1, detail = false): InspectorTextures | null {
  const [tex, setTex] = useState<InspectorTextures | null>(null);
  const roleKey = JSON.stringify([r?.local?.imageRoles ?? {}, (r?.local?.extraImages ?? []).map((x) => [x.url, x.role])]);
  const releaseKey = r?.release ? r.releaseId : 0;
  const fmtKey = r ? `${r.fmt.kind}-${r.fmt.packaging}` : '';

  useEffect(() => {
    if (!r) return;
    let alive = true;
    let made: InspectorTextures | null = null;
    void (async () => {
      await document.fonts.ready;
      const color = baseColor ?? '#5A3E2B';
      const rig = rigSpec(r.fmt);
      const cd = rig.family === 'cd';
      const [front = null, back = null] = await Promise.all(
        [imageForRole(r.release, r.local, 'front') ?? r.coverUrl, imageForRole(r.release, r.local, 'back')].map(async (u) => loadBitmap(await localSrc(u))),
      );
      const faces = await faceImages(r, cd);
      if (!alive) { for (const b of [front, back, faces.a, faces.b]) b?.close(); return; }
      const sides = faceDurations(r, 1, cd);
      const innerFrac = rig.disc.grooveIn / rig.disc.grooveOut;
      const m: InspectorTextures = {
        rig,
        front: coverTexture(front, { seed: r.releaseId, fallbackTitle: r.title, fallbackArtist: r.artist, color, maxAniso: 8 }),
        back: back ? coverTexture(back, { seed: r.releaseId + 1, fallbackTitle: '', fallbackArtist: '', color, maxAniso: 8 }) : plainBackTexture('#E4DCCB', 8, r.releaseId),
        ...faceTextures(r, rig, faces, color, 1024, disc),
        groovesA: grooveTextures(trackBands(sides.A), innerFrac, r.releaseId, rig.family === 'vinyl' ? 1024 : 4),
        groovesB: grooveTextures(trackBands(sides.B), innerFrac, r.releaseId + 7, rig.family === 'vinyl' ? 1024 : 4),
        bump: cardboardBump(r.releaseId),
        edgeColor: shade(color, 0.75),
        backColor: '#E4DCCB',
        caseCover: rig.packaging === 'cassette' || rig.packaging === 'case' ? aspectCoverTexture(front, 1 / rig.aspect, { title: r.title, artist: r.artist, color }, 8) : null,
      };
      made = m;
      for (const b of [front, back, faces.a, faces.b]) b?.close();
      // Inside panels: a gatefold LP, or the inside of a CD booklet or digipak (cached like the covers).
      const tagged = (['gatefoldLeft', 'gatefoldRight', 'gatefoldSpread'] as const).some((role) => !!imageForRole(r.release, r.local, role));
      const inside = rig.packaging === 'jewel' || rig.packaging === 'digipak' || (rig.packaging === 'jacket' && gatefoldState(isGatefold(r.release?.formats, r.release?.notes), r.local?.gatefold, tagged).canOpen);
      if (inside) {
        const [left = null, right = null, spread = null] = await Promise.all(
          (['gatefoldLeft', 'gatefoldRight', 'gatefoldSpread'] as const).map(async (role) => loadBitmap(await localSrc(imageForRole(r.release, r.local, role)))),
        );
        if (alive) {
          m.gateLeft = left ? insideTexture(left, null, r.releaseId + 3, 8) : spread ? insideTexture(spread, 'left', r.releaseId + 3, 8) : null;
          m.gateRight = right ? insideTexture(right, null, r.releaseId + 4, 8) : spread ? insideTexture(spread, 'right', r.releaseId + 4, 8) : null;
        }
        for (const b of [left, right, spread]) b?.close();
        if (!alive) return;
      }
      setTex(m);
    })();
    return () => {
      alive = false;
      if (made) {
        for (const t of new Set([made.front, made.back, made.gateLeft, made.gateRight, made.labelA, made.labelB, made.print, made.caseCover, made.groovesA.normal, made.groovesA.aniso, made.groovesB.normal, made.groovesB.aniso, made.bump])) t?.dispose();
      }
      setTex(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r?.instanceId, releaseKey, roleKey, baseColor, fmtKey, r?.local?.gatefold]);

  // Grooves (or the printed face) for another disc of a multi-disc set.
  const [grooves, setGrooves] = useState<{ disc: number; A: InspectorTextures['groovesA']; B: InspectorTextures['groovesB'] } | null>(null);
  useEffect(() => {
    if (!r || disc === 1 || r.fmt.family !== 'vinyl') { setGrooves(null); return; }
    const rig = rigSpec(r.fmt);
    const sides = faceDurations(r, disc);
    const innerFrac = rig.disc.grooveIn / rig.disc.grooveOut;
    const made = { disc, A: grooveTextures(trackBands(sides.A), innerFrac, r.releaseId + disc * 13), B: grooveTextures(trackBands(sides.B), innerFrac, r.releaseId + disc * 17) };
    setGrooves(made);
    return () => { for (const t of [made.A.normal, made.A.aniso, made.B.normal, made.B.aniso]) t.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r?.instanceId, releaseKey, disc]);

  // Close-up textures, built on demand and kept while this record is open.
  const [sharp, setSharp] = useState<{ disc: number; labelA: THREE.Texture; labelB: THREE.Texture; print: THREE.Texture | null; front: THREE.Texture } | null>(null);
  const wantSharp = detail || (r?.fmt.family === 'cd' && disc > 1);
  useEffect(() => {
    if (!r || !tex || !wantSharp) return;
    let alive = true;
    let made: typeof sharp = null;
    void (async () => {
      const color = baseColor ?? '#5A3E2B';
      const faces = await faceImages(r, tex.rig.family === 'cd');
      const front = detail ? await loadBitmap(await localSrc(imageForRole(r.release, r.local, 'front') ?? r.coverUrl)) : null;
      if (!alive) { for (const b of [faces.a, faces.b, front]) b?.close(); return; }
      const size = detail ? 2048 : 1024;
      made = {
        disc,
        ...faceTextures(r, tex.rig, faces, color, size, disc),
        front: detail ? coverTexture(front, { seed: r.releaseId, fallbackTitle: r.title, fallbackArtist: r.artist, color, maxAniso: 16, size: 2048 }) : tex.front,
      };
      for (const b of [faces.a, faces.b, front]) b?.close();
      setSharp(made);
    })();
    return () => {
      alive = false;
      if (made) for (const t of new Set([made.labelA, made.labelB, made.print, made.front !== tex.front ? made.front : null])) t?.dispose();
      setSharp(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tex, wantSharp, detail, disc]);

  return useMemo(() => {
    if (!tex) return null;
    let out = tex;
    if (grooves && grooves.disc === disc) out = { ...out, groovesA: grooves.A, groovesB: grooves.B };
    if (sharp && sharp.disc === disc) out = { ...out, labelA: sharp.labelA, labelB: sharp.labelB, print: sharp.print ?? out.print, front: sharp.front };
    return out;
  }, [tex, grooves, sharp, disc]);
}

/** Textures for one insert sheet (front and back), or null while loading or when there is none. */
export function useInsertTextures(sheet: { front: string; back: string | null } | null, seed: number): { front: THREE.Texture; back: THREE.Texture } | null {
  const [tex, setTex] = useState<{ front: THREE.Texture; back: THREE.Texture } | null>(null);
  useEffect(() => {
    if (!sheet) { setTex(null); return; }
    let alive = true;
    let made: { front: THREE.Texture; back: THREE.Texture } | null = null;
    void (async () => {
      const [f = null, b = null] = await Promise.all([sheet.front, sheet.back].map(async (u) => loadBitmap(await localSrc(u ?? undefined))));
      if (!alive) { f?.close(); b?.close(); return; }
      const paper = '#F1EBDD';
      made = {
        front: coverTexture(f, { seed, fallbackTitle: '', fallbackArtist: '', color: paper, maxAniso: 8 }),
        back: b ? coverTexture(b, { seed: seed + 1, fallbackTitle: '', fallbackArtist: '', color: paper, maxAniso: 8 }) : plainBackTexture(paper, 8, seed + 2),
      };
      f?.close(); b?.close();
      setTex(made);
    })();
    return () => { alive = false; if (made) { made.front.dispose(); made.back.dispose(); } };
  }, [sheet?.front, sheet?.back, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  return tex;
}
