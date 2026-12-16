// What physical thing a release is, read from Discogs format data.
//
// Discogs lists one entry per physical part: e.g.
//   [{ name: 'Vinyl', qty: '2', descriptions: ['LP', 'Album'] }]
//   [{ name: 'CD', qty: '1', descriptions: ['Album'], text: 'Digipak' }]
//   [{ name: 'Box Set', qty: '1' }, { name: 'CD', qty: '4', descriptions: ['Album'] }]
// Box sets and "All Media" are wrappers around the real parts.

import type { DiscogsFormat } from '../api/types';

export type FormatKind = 'lp' | '12in' | '10in' | '7in' | 'cd' | 'cassette' | 'other';
export type Family = 'vinyl' | 'cd' | 'cassette' | 'other';
/** How a CD is packaged (vinyl is always a jacket). */
export type CdPackaging = 'jewel' | 'digipak' | 'digisleeve' | 'card';

export interface MediaPart {
  kind: FormatKind;
  family: Family;
  /** Discogs format name, e.g. "Vinyl", "CD", "Cassette", "DVD". */
  name: string;
  count: number;
}

export interface MediaFormat {
  kind: FormatKind;
  family: Family;
  /** Short label for badges: "Vinyl LP", "Vinyl 7-inch", "CD", "Cassette", "Box set"… */
  badge: string;
  /** Number of physical discs/tapes of the main kind. */
  discs: number;
  boxSet: boolean;
  /** Every physical part, in Discogs order (box set wrapper removed). */
  parts: MediaPart[];
  /** Vinyl diameter in inches (12, 10 or 7); null for other media. */
  inches: 12 | 10 | 7 | null;
  packaging: CdPackaging | null;
}

const WRAPPERS = /^(box set|all media)$/i;
const CD_NAMES = /^(cd|cdr|sacd|hybrid|cdv|minidisc|blu-spec cd|shm-cd|hdcd)$/i;

function words(f: DiscogsFormat): string {
  return [...(f.descriptions ?? []), f.text ?? ''].join(' | ');
}

function kindOf(f: DiscogsFormat): { kind: FormatKind; family: Family } {
  const name = f.name.trim();
  const d = words(f);
  if (/^(vinyl|shellac|lathe cut|acetate|flexi-disc)$/i.test(name)) {
    if (/(^|\W)7"|\b7 ?inch|\b7-inch/i.test(d)) return { kind: '7in', family: 'vinyl' };
    if (/(^|\W)10"|\b10 ?inch|\b10-inch/i.test(d)) return { kind: '10in', family: 'vinyl' };
    if (/\bLP\b/.test(d)) return { kind: 'lp', family: 'vinyl' };
    if (/(^|\W)12"|\b12 ?inch|\b12-inch/i.test(d)) return { kind: '12in', family: 'vinyl' };
    // Flexi discs and shellac without a size are almost always 7" and 10".
    if (/^flexi/i.test(name)) return { kind: '7in', family: 'vinyl' };
    if (/^shellac$/i.test(name)) return { kind: '10in', family: 'vinyl' };
    return { kind: 'lp', family: 'vinyl' };
  }
  if (CD_NAMES.test(name)) return { kind: 'cd', family: 'cd' };
  if (/^cassette$/i.test(name)) return { kind: 'cassette', family: 'cassette' };
  return { kind: 'other', family: 'other' };
}

const BADGE: Record<FormatKind, string> = {
  lp: 'Vinyl LP', '12in': 'Vinyl 12-inch', '10in': 'Vinyl 10-inch', '7in': 'Vinyl 7-inch', cd: 'CD', cassette: 'Cassette', other: 'Other',
};

/** CD packaging from the format note and descriptions. Default: a jewel case. */
export function cdPackaging(formats: DiscogsFormat[]): CdPackaging {
  const all = formats.map(words).join(' | ');
  if (/digi[\s-]?pac?k/i.test(all)) return 'digipak';
  if (/digi[\s-]?sleeve/i.test(all)) return 'digisleeve';
  if (/card(board)?[\s-]?sleeve|cardsleeve|paper[\s-]?sleeve|mini[\s-]?lp|gatefold|card(board)? wallet/i.test(all)) return 'card';
  return 'jewel';
}

export function detectFormat(formats: DiscogsFormat[] | undefined | null): MediaFormat {
  const list = formats ?? [];
  const boxSet = list.some((f) => /^box set$/i.test(f.name.trim())) || list.some((f) => f.descriptions?.some((d) => /^box set$/i.test(d)));
  const parts: MediaPart[] = list
    .filter((f) => !WRAPPERS.test(f.name.trim()))
    .map((f) => ({ ...kindOf(f), name: f.name.trim(), count: Math.max(1, parseInt(f.qty, 10) || 1) }));
  if (parts.length === 0) {
    return { kind: 'other', family: 'other', badge: boxSet ? 'Box set' : 'Other', discs: 1, boxSet, parts, inches: null, packaging: null };
  }
  // The main kind is the one with the most physical units; ties go to the first listed.
  const totals = new Map<FormatKind, number>();
  for (const p of parts) totals.set(p.kind, (totals.get(p.kind) ?? 0) + p.count);
  let main = parts[0]!;
  for (const p of parts) if ((totals.get(p.kind) ?? 0) > (totals.get(main.kind) ?? 0)) main = p;
  const discs = totals.get(main.kind) ?? 1;
  const inches = main.family === 'vinyl' ? (main.kind === '7in' ? 7 : main.kind === '10in' ? 10 : 12) : null;
  let badge = main.kind === 'other' ? main.name : BADGE[main.kind];
  if (boxSet) badge = `Box set · ${discs} × ${main.kind === 'other' ? main.name : BADGE[main.kind].replace(/^Vinyl /, '')}`;
  else if (discs > 1) badge = `${discs} × ${badge.replace(/^Vinyl /, 'Vinyl ')}`;
  return {
    kind: main.kind, family: main.family, badge, discs, boxSet, parts, inches,
    packaging: main.family === 'cd' ? cdPackaging(list) : null,
  };
}

/** The physical units of a box set (or multi-disc release), labelled for a picker. */
export function discList(fmt: MediaFormat): Array<{ index: number; label: string; kind: FormatKind; family: Family }> {
  const out: Array<{ index: number; label: string; kind: FormatKind; family: Family }> = [];
  let n = 0;
  for (const p of fmt.parts) {
    for (let i = 0; i < p.count; i++) {
      n++;
      const what = p.family === 'vinyl' ? (p.kind === 'lp' || p.kind === '12in' ? 'LP' : p.kind === '10in' ? '10-inch' : '7-inch') : p.family === 'cd' ? 'CD' : p.name;
      out.push({ index: n, label: `${what} ${p.count > 1 ? i + 1 : ''}`.trim(), kind: p.kind, family: p.family });
    }
  }
  return out;
}

/** True physical sizes in millimetres, for scaling the 3D objects. */
export const SIZES_MM = {
  jacket: { 12: 314, 10: 260, 7: 184 } as Record<12 | 10 | 7, number>,
  disc: { 12: 302, 10: 250, 7: 175 } as Record<12 | 10 | 7, number>,
  jewel: { w: 142, h: 125, d: 10.4 },
  cdDisc: 120,
  cassette: { w: 110, h: 70, d: 17 },
};

const FORMAT_NAMES = /^(vinyl|shellac|lathe cut|acetate|flexi-disc|cd|cdr|sacd|hybrid|cdv|minidisc|cassette|box set|all media|dvd|dvdr|blu-ray|file|8-track cartridge|reel-to-reel|dat|vhs|memory stick)$/i;

/** Discogs search results flatten formats to strings: ["Box Set", "CD", "Album"] or ["2×Vinyl", "LP"]. */
export function formatsFromSearch(list: string[] | undefined | null): DiscogsFormat[] {
  const out: DiscogsFormat[] = [];
  for (const raw of list ?? []) {
    const m = raw.trim().match(/^(\d+)\s*[×x]\s*(.+)$/);
    const name = m ? m[2]! : raw.trim();
    if (FORMAT_NAMES.test(name)) out.push({ name, qty: m ? m[1]! : '1', descriptions: [] });
    else if (out.length) out[out.length - 1]!.descriptions!.push(raw.trim());
    else out.push({ name: 'Vinyl', qty: '1', descriptions: [raw.trim()] });
  }
  return out;
}
