// What the inspector builds for a release: package, sizes and behaviour (pure, unit-tested).
import type { MediaFormat } from '../../lib/media';
import { CD, VINYL, scaleDisc, type DiscSpec } from './geometry';

export type Packaging = 'jacket' | 'jewel' | 'digipak' | 'digisleeve' | 'card' | 'cassette' | 'case';

export interface RigSpec {
  family: 'vinyl' | 'cd' | 'other';
  packaging: Packaging;
  /** World size of one rig unit (the package width) in LP-jacket units. */
  k: number;
  /** Package height ÷ width. */
  aspect: number;
  /** Package depth in rig units. */
  depth: number;
  /** The disc in rig units (built inside the scaled rig)… */
  disc: DiscSpec;
  /** …and in world units (for the turntable and tonearm). */
  trueDisc: DiscSpec;
  canTakeOut: boolean;
  inches: 12 | 10 | 7 | null;
}

const MM = 1 / 314;
const CD_DISC: DiscSpec = { radius: CD.radius, half: CD.half, hole: CD.hole, label: CD.radius * 0.97, grooveIn: CD.dataInner, grooveOut: CD.dataOuter };

function cdRig(packaging: Packaging, wMm: number, hMm: number, dMm: number): RigSpec {
  const k = wMm * MM;
  return { family: 'cd', packaging, k, aspect: hMm / wMm, depth: (dMm * MM) / k, disc: scaleDisc(CD_DISC, 1 / k), trueDisc: CD_DISC, canTakeOut: true, inches: null };
}

export function rigSpec(fmt: Pick<MediaFormat, 'family' | 'inches' | 'packaging' | 'kind'>): RigSpec {
  if (fmt.family === 'vinyl') {
    const inches = fmt.inches ?? 12;
    const v = VINYL[inches];
    return { family: 'vinyl', packaging: 'jacket', k: v.jacket, aspect: 1, depth: 0.012 / v.jacket, disc: scaleDisc(v.disc, 1 / v.jacket), trueDisc: v.disc, canTakeOut: true, inches };
  }
  if (fmt.family === 'cd') {
    switch (fmt.packaging) {
      case 'digipak': return cdRig('digipak', 139, 125, 8);
      case 'digisleeve': return cdRig('digisleeve', 127, 125, 4);
      case 'card': return cdRig('card', 126, 126, 3);
      default: return cdRig('jewel', 142, 125, 10.4);
    }
  }
  // Cassettes stand upright in their case; anything else gets a generic DVD-style case.
  const none = scaleDisc(CD_DISC, 1);
  if (fmt.kind === 'cassette') {
    const k = 70 * MM;
    return { family: 'other', packaging: 'cassette', k, aspect: 110 / 70, depth: 17 / 70, disc: none, trueDisc: none, canTakeOut: false, inches: null };
  }
  const k = 135 * MM;
  return { family: 'other', packaging: 'case', k, aspect: 190 / 135, depth: 14 / 135, disc: none, trueDisc: none, canTakeOut: false, inches: null };
}

/** World size the camera frames at zoom 1: the package's longer side. */
export function fitSize(spec: RigSpec): number {
  return spec.k * Math.max(1, spec.aspect);
}
