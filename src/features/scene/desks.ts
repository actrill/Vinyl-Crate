// The desk under the turntable. By default it follows the background; you can
// also pin one surface. Textured woods and marble are CC0 Poly Haven scans,
// downloaded on first use; laminate, lacquer and the neutral matte are plain materials.

import manifest from '../../../remote-assets/desks/manifest.json';
import type { BackgroundId, DeskChoice } from '../../state/settings';

export type DeskSurface = 'oak' | 'walnut' | 'darkwood' | 'reclaimed' | 'counter' | 'laminate' | 'lacquer' | 'marble' | 'matte';

export interface DeskSpec {
  surface: DeskSurface;
  label: string;
  /** Remote texture set (diffuse, normal, roughness), or null for a plain material. */
  textures: { diff: string; nor: string; rough: string; tileMetres: number } | null;
  color: string;
  roughness: number;
  clearcoat: number;
  /** Christmas: a warmer key light on the desk. */
  warm: boolean;
}

export const DESK_LABELS: Record<DeskChoice, string> = {
  match: 'Match background', oak: 'Light oak', walnut: 'Walnut', darkwood: 'Dark wood', reclaimed: 'Reclaimed wood',
  laminate: 'White laminate', lacquer: 'Black lacquer', marble: 'Marble',
};

const SURFACE_LABELS: Record<DeskSurface, string> = {
  oak: 'Light oak', walnut: 'Walnut', darkwood: 'Dark wood', reclaimed: 'Reclaimed wood', counter: 'Worn counter',
  laminate: 'White laminate', lacquer: 'Black lacquer', marble: 'Marble', matte: 'Neutral matte',
};

/** Which surface each background brings with it. */
export const DESK_FOR_BACKGROUND: Record<BackgroundId, DeskSurface> = {
  none: 'matte', cafe: 'oak', study: 'walnut', livingroom: 'darkwood', warehouse: 'reclaimed', bookstore: 'counter', christmas: 'darkwood',
};

type TexManifest = Record<string, { files: { diff: string; nor: string; rough: string }; tileMetres: number }>;
const TEX = manifest as unknown as TexManifest;

const PLAIN: Partial<Record<DeskSurface, { color: string; roughness: number; clearcoat: number }>> = {
  laminate: { color: '#eceae5', roughness: 0.55, clearcoat: 0.1 },
  lacquer: { color: '#0d0d0f', roughness: 0.18, clearcoat: 1 },
  matte: { color: '#3a3d42', roughness: 0.9, clearcoat: 0 },
};

/** The desk to draw for a Desk setting and background. */
export function selectDesk(choice: DeskChoice, background: BackgroundId): DeskSpec {
  const surface: DeskSurface = choice === 'match' ? DESK_FOR_BACKGROUND[background] : choice;
  const t = TEX[surface];
  const plain = PLAIN[surface];
  return {
    surface,
    label: SURFACE_LABELS[surface],
    textures: t ? { diff: `desks/${t.files.diff}`, nor: `desks/${t.files.nor}`, rough: `desks/${t.files.rough}`, tileMetres: t.tileMetres } : null,
    color: plain?.color ?? '#ffffff',
    roughness: plain?.roughness ?? 1,
    clearcoat: plain?.clearcoat ?? (surface === 'marble' ? 0.6 : surface === 'oak' || surface === 'walnut' ? 0.25 : 0),
    warm: choice === 'match' && background === 'christmas',
  };
}

export function deskCredits() {
  return Object.entries(manifest as Record<string, { name: string; authors: string[]; source: string; license: string }>);
}
