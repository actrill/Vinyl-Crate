// Turntables and CD players you can pick in Settings → My equipment.
//
// Each entry names a model *style* (a procedural 3D model file in ./models)
// plus its real dimensions and finish. Adding a model is one entry here, and
// a new model file only when none of the existing styles fits.

import type { Equipment } from '../../state/settings';

export type TurntableStyle = 'dj-direct' | 'belt-minimal' | 'suitcase' | 'vintage-wood';
export type CdStyle = 'front-loader' | 'slim' | 'top-loader' | 'portable';

export interface Finish {
  /** Plinth or case colour. */
  body: string;
  /** Top plate / fascia / trim. */
  accent: string;
  /** Metal parts: platter rim, tonearm, buttons. */
  metal: string;
  /** Glossy (lacquer, acrylic) or matte. */
  gloss: number;
}

export interface EquipmentModel {
  id: string;
  kind: 'turntable' | 'cd';
  brand: string;
  model: string;
  /** Other ways people write it (model codes, colour variants, nicknames). */
  aliases: string[];
  style: TurntableStyle | CdStyle;
  /** Published outside dimensions in millimetres: width, depth, height. */
  mm: { w: number; d: number; h: number };
  finish: Finish;
  /** Model-specific details the style can draw (pitch slider, strobe, 45 rpm buttons…). */
  features?: { pitchSlider?: boolean; strobe?: boolean; speedButtons?: boolean; sTonearm?: boolean; dustCover?: boolean; display?: 'vfd' | 'lcd' };
}

const BLACK: Finish = { body: '#17171a', accent: '#232327', metal: '#c9c9cc', gloss: 0.25 };

export const CATALOGUE: EquipmentModel[] = [
  {
    id: 'at-lp120x-usb', kind: 'turntable', brand: 'Audio-Technica', model: 'AT-LP120X USB',
    aliases: ['AT-LP120XUSB', 'AT-LP120X-USB', 'AT-LP120XUSB-BK', 'AT-LP120XUSB-SV', 'LP120X', 'LP120', 'LP120XUSB', 'AT-LP120'],
    style: 'dj-direct', mm: { w: 452, d: 352, h: 157 },
    finish: { body: '#141416', accent: '#1d1d20', metal: '#bfc0c3', gloss: 0.2 },
    features: { pitchSlider: true, strobe: true, speedButtons: true, sTonearm: true, dustCover: true },
  },
  {
    id: 'at-lp60x', kind: 'turntable', brand: 'Audio-Technica', model: 'AT-LP60X',
    aliases: ['AT-LP60XBT', 'AT-LP60X-BK', 'LP60X', 'LP60', 'AT-LP60'],
    style: 'belt-minimal', mm: { w: 360, d: 373, h: 98 },
    finish: { body: '#16161a', accent: '#1c1c20', metal: '#9a9a9e', gloss: 0.35 },
    features: { dustCover: true },
  },
  {
    id: 'technics-sl-1200', kind: 'turntable', brand: 'Technics', model: 'SL-1200 series',
    aliases: ['SL-1200', 'SL1200', '1200', 'SL-1200MK2', 'SL-1200MK7', 'SL-1200GR', 'SL-1200G', 'SL-1210', '1210', 'MK2', 'MK7'],
    style: 'dj-direct', mm: { w: 453, d: 353, h: 169 },
    finish: { body: '#9fa1a4', accent: '#a7a9ac', metal: '#d8d9db', gloss: 0.3 },
    features: { pitchSlider: true, strobe: true, speedButtons: true, sTonearm: true, dustCover: true },
  },
  {
    id: 'pro-ject-debut-carbon', kind: 'turntable', brand: 'Pro-Ject', model: 'Debut Carbon',
    aliases: ['Project', 'Debut Carbon EVO', 'Debut Carbon DC', 'Debut', 'Carbon EVO'],
    style: 'belt-minimal', mm: { w: 415, d: 320, h: 118 },
    finish: { body: '#0e0e10', accent: '#0e0e10', metal: '#cfcfd2', gloss: 0.8 },
    features: { dustCover: true },
  },
  {
    id: 'rega-planar-1', kind: 'turntable', brand: 'Rega', model: 'Planar 1',
    aliases: ['P1', 'Planar1', 'Planar 1 Plus'],
    style: 'belt-minimal', mm: { w: 447, d: 360, h: 117 },
    finish: { body: '#f2f1ee', accent: '#f2f1ee', metal: '#1c1c1e', gloss: 0.7 },
    features: { dustCover: true },
  },
  {
    id: 'rega-planar-3', kind: 'turntable', brand: 'Rega', model: 'Planar 3',
    aliases: ['P3', 'Planar3', 'RP3'],
    style: 'belt-minimal', mm: { w: 447, d: 360, h: 117 },
    finish: { body: '#121214', accent: '#121214', metal: '#d0d0d2', gloss: 0.85 },
    features: { dustCover: true },
  },
  {
    id: 'fluance-rt81', kind: 'turntable', brand: 'Fluance', model: 'RT81',
    aliases: ['RT81', 'RT-81', 'RT81+'],
    style: 'vintage-wood', mm: { w: 419, d: 356, h: 140 },
    finish: { body: '#5b3a22', accent: '#5b3a22', metal: '#c7c7ca', gloss: 0.4 },
    features: { dustCover: true },
  },
  {
    id: 'fluance-rt85', kind: 'turntable', brand: 'Fluance', model: 'RT85',
    aliases: ['RT85', 'RT-85', 'RT85N'],
    style: 'vintage-wood', mm: { w: 419, d: 356, h: 140 },
    finish: { body: '#3e2617', accent: '#3e2617', metal: '#d2d2d5', gloss: 0.55 },
    features: { dustCover: true },
  },
  {
    id: 'u-turn-orbit', kind: 'turntable', brand: 'U-Turn', model: 'Orbit',
    aliases: ['UTurn', 'Orbit Basic', 'Orbit Plus', 'Orbit Special', 'Orbit Theory'],
    style: 'belt-minimal', mm: { w: 425, d: 330, h: 110 },
    finish: { body: '#ecebe6', accent: '#ecebe6', metal: '#2a2a2c', gloss: 0.5 },
    features: { dustCover: true },
  },
  {
    id: 'marantz-cd6007', kind: 'cd', brand: 'Marantz', model: 'CD6007',
    aliases: ['CD 6007', 'CD6006', 'CD6005', 'CD-6007'],
    style: 'front-loader', mm: { w: 440, d: 358, h: 106 },
    finish: { body: '#1a1a1c', accent: '#2a2a2d', metal: '#c8c4bb', gloss: 0.3 },
    features: { display: 'vfd' },
  },
  {
    id: 'yamaha-cd-s303', kind: 'cd', brand: 'Yamaha', model: 'CD-S303',
    aliases: ['CDS303', 'CD S303', 'CD-S300'],
    style: 'front-loader', mm: { w: 435, d: 279, h: 86 },
    finish: { body: '#b9bbbe', accent: '#c4c6c9', metal: '#dcdde0', gloss: 0.3 },
    features: { display: 'vfd' },
  },
  {
    id: 'teac-pd-301', kind: 'cd', brand: 'TEAC', model: 'PD-301',
    aliases: ['PD301', 'PD-301DAB', 'PD-301DAB-X', 'Reference 301'],
    style: 'slim', mm: { w: 215, d: 249, h: 61 },
    finish: { body: '#c2c3c5', accent: '#cfd0d2', metal: '#e1e2e4', gloss: 0.35 },
    features: { display: 'lcd' },
  },
  {
    id: 'sony-d-ne20', kind: 'cd', brand: 'Sony', model: 'Walkman D-NE20',
    aliases: ['D-NE20', 'DNE20', 'Discman', 'CD Walkman', 'Walkman CD'],
    style: 'portable', mm: { w: 136, d: 138, h: 22 },
    finish: { body: '#b8babd', accent: '#c6c8cb', metal: '#d9dadc', gloss: 0.5 },
    features: { display: 'lcd' },
  },
];

const BRAND_ALIASES: Record<string, string[]> = {
  'Audio-Technica': ['audiotechnica', 'audio technica', 'at', 'a-t'],
  'Pro-Ject': ['project', 'pro ject'],
  'U-Turn': ['uturn', 'u turn'],
  Technics: ['technic'],
};

const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
/** Words, also splitting letters from digits so "lp120x" and "lp 120 x" agree. */
const tokens = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

function bigrams(s: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
}
/** Dice similarity of two short strings (0–1), for typos like "techinca". */
function dice(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const A = bigrams(a), B = bigrams(b);
  const pool = [...B];
  let hit = 0;
  for (const g of A) { const i = pool.indexOf(g); if (i >= 0) { hit++; pool.splice(i, 1); } }
  return (2 * hit) / (A.length + B.length);
}

interface Index { model: EquipmentModel; blob: string; codes: string[]; words: string[] }
const INDEX: Index[] = CATALOGUE.map((model) => {
  const names = [model.brand, ...(BRAND_ALIASES[model.brand] ?? []), model.model, ...model.aliases];
  const codes = [model.model, ...model.aliases].map(compact);
  return { model, blob: names.map(compact).join('|'), codes, words: [...new Set(names.flatMap(tokens))] };
});

export interface Match { model: EquipmentModel; score: number }

/**
 * Catalogue entries matching what you typed, best first. Model codes match
 * with or without spaces and dashes ("AT-LP120XUSB" = "at lp120x usb"), a
 * partial code still matches ("lp120"), and small typos are forgiven.
 */
export function matchEquipment(query: string, kind: 'turntable' | 'cd'): Match[] {
  const q = compact(query);
  if (q.length < 2) return [];
  const qt = tokens(query);
  const out: Match[] = [];
  for (const ix of INDEX) {
    if (ix.model.kind !== kind) continue;
    let score = 0;
    // The whole query (spaces removed) inside a model code, or a code inside the query.
    for (const code of ix.codes) {
      if (code.length >= 3 && (q.includes(code) || code.includes(q))) score = Math.max(score, 10 + Math.min(code.length, q.length));
    }
    // Then word by word: exact pieces, pieces of codes, then near misses.
    let matched = 0;
    for (const t of qt) {
      if (ix.blob.includes(t)) { score += t.length >= 3 ? t.length : 1; matched++; continue; }
      // "lp" + "120" + "x" typed apart: rejoin neighbours.
      const best = Math.max(...ix.words.map((w) => dice(t, w)));
      if (t.length >= 4 && best >= 0.6) { score += t.length * best * 0.8; matched++; }
    }
    // Joined neighbouring tokens ("lp 120 x" → "lp120x").
    for (let i = 0; i < qt.length - 1; i++) {
      const joined = qt[i]! + qt[i + 1]! + (qt[i + 2] ?? '');
      if (ix.codes.some((c) => c.includes(qt[i]! + qt[i + 1]!) || c.includes(joined))) score += 4;
    }
    const coverage = qt.length ? matched / qt.length : 0;
    if (score >= 4 && coverage >= 0.5) out.push({ model: ix.model, score: score * (0.6 + 0.4 * coverage) });
  }
  return out.sort((a, b) => b.score - a.score);
}

export function modelById(id: string | null | undefined): EquipmentModel | null {
  return CATALOGUE.find((m) => m.id === id) ?? null;
}

const FINISH_WORDS: Array<[RegExp, Partial<Finish>]> = [
  [/\bwhite\b/i, { body: '#ecebe6', accent: '#ecebe6' }],
  [/\bsilver\b/i, { body: '#a9abae', accent: '#b4b6b9' }],
  [/\bred\b/i, { body: '#8e1f1f', accent: '#8e1f1f' }],
  [/\bblue\b/i, { body: '#1f3a6b', accent: '#1f3a6b' }],
  [/\b(walnut|wood|wooden|teak|oak)\b/i, { body: '#5b3a22', accent: '#5b3a22' }],
  [/\bblack\b/i, { body: '#141416', accent: '#1d1d20' }],
];

function guessTurntableStyle(q: string): TurntableStyle {
  if (/\b(dj|direct|1200|1210|plx|reloop|stanton|numark|ttx|scratch)\b/i.test(q)) return 'dj-direct';
  if (/\b(suitcase|crosley|victrola|cruiser|briefcase|portable)\b/i.test(q)) return 'suitcase';
  if (/\b(vintage|wood|wooden|walnut|teak|dual|thorens|garrard|lenco|marantz|pioneer pl|sansui|kenwood)\b/i.test(q)) return 'vintage-wood';
  return 'belt-minimal';
}

function guessCdStyle(q: string): CdStyle {
  if (/\b(discman|walkman|portable|personal)\b/i.test(q)) return 'portable';
  if (/\b(top[\s-]?load(ing|er)?|toploader)\b/i.test(q)) return 'top-loader';
  if (/\b(slim|compact|mini|micro)\b/i.test(q)) return 'slim';
  return 'front-loader';
}

const STYLE_BASE: Record<TurntableStyle | CdStyle, Omit<EquipmentModel, 'id' | 'brand' | 'model' | 'aliases'>> = {
  'dj-direct': { kind: 'turntable', style: 'dj-direct', mm: { w: 452, d: 352, h: 157 }, finish: BLACK, features: { pitchSlider: true, strobe: true, speedButtons: true, sTonearm: true, dustCover: true } },
  'belt-minimal': { kind: 'turntable', style: 'belt-minimal', mm: { w: 420, d: 340, h: 115 }, finish: { ...BLACK, gloss: 0.6 }, features: { dustCover: true } },
  suitcase: { kind: 'turntable', style: 'suitcase', mm: { w: 350, d: 260, h: 120 }, finish: { body: '#6b3f2a', accent: '#efe6d4', metal: '#c9c2b2', gloss: 0.3 } },
  'vintage-wood': { kind: 'turntable', style: 'vintage-wood', mm: { w: 440, d: 360, h: 140 }, finish: { body: '#5b3a22', accent: '#5b3a22', metal: '#cdcdd0', gloss: 0.45 }, features: { dustCover: true } },
  'front-loader': { kind: 'cd', style: 'front-loader', mm: { w: 435, d: 300, h: 90 }, finish: BLACK, features: { display: 'vfd' } },
  slim: { kind: 'cd', style: 'slim', mm: { w: 215, d: 250, h: 60 }, finish: { body: '#c2c3c5', accent: '#cfd0d2', metal: '#e1e2e4', gloss: 0.35 }, features: { display: 'lcd' } },
  'top-loader': { kind: 'cd', style: 'top-loader', mm: { w: 435, d: 330, h: 90 }, finish: BLACK, features: { display: 'vfd' } },
  portable: { kind: 'cd', style: 'portable', mm: { w: 136, d: 138, h: 22 }, finish: { body: '#b8babd', accent: '#c6c8cb', metal: '#d9dadc', gloss: 0.5 }, features: { display: 'lcd' } },
};

const STYLE_WORDS: Record<TurntableStyle | CdStyle, string> = {
  'dj-direct': 'direct-drive DJ turntable', 'belt-minimal': 'belt-drive turntable', suitcase: 'suitcase turntable', 'vintage-wood': 'vintage wooden turntable',
  'front-loader': 'front-loading CD player', slim: 'slim CD player', 'top-loader': 'top-loading CD player', portable: 'portable CD player',
};

export interface Resolved { model: EquipmentModel; standIn: boolean; note: string | null }

/** The model to draw for your setting: the catalogue entry, or the closest style as a labelled stand-in. */
export function resolveEquipment(eq: Equipment | null, kind: 'turntable' | 'cd'): Resolved {
  const picked = modelById(eq?.id);
  if (picked && picked.kind === kind) return { model: picked, standIn: false, note: null };
  const query = eq?.query.trim() ?? '';
  if (query) {
    const [best] = matchEquipment(query, kind);
    if (best && best.score >= 14) return { model: best.model, standIn: false, note: null };
    const style = kind === 'turntable' ? guessTurntableStyle(query) : guessCdStyle(query);
    const base = STYLE_BASE[style];
    let finish = base.finish;
    for (const [re, f] of FINISH_WORDS) if (re.test(query)) { finish = { ...finish, ...f }; break; }
    return {
      model: { ...base, finish, id: `standin-${style}`, brand: '', model: query, aliases: [] },
      standIn: true,
      note: `${query} isn't in the catalogue yet, so this is a stand-in: a ${STYLE_WORDS[style]}${finish !== base.finish ? ' in your colour' : ''}.`,
    };
  }
  const style: TurntableStyle | CdStyle = kind === 'turntable' ? 'belt-minimal' : 'front-loader';
  return {
    model: { ...STYLE_BASE[style], id: `standin-${style}`, brand: '', model: kind === 'turntable' ? 'Turntable' : 'CD player', aliases: [] },
    standIn: true,
    note: `A stand-in ${STYLE_WORDS[style]}. Set yours in Settings → My equipment.`,
  };
}

export function displayName(m: EquipmentModel): string {
  return m.brand ? `${m.brand} ${m.model}` : m.model;
}

export function equipmentSummary(tt: Equipment | null, cd: Equipment | null): string {
  const name = (e: Equipment | null, kind: 'turntable' | 'cd') => {
    if (!e) return null;
    const r = resolveEquipment(e, kind);
    return r.standIn ? e.query : displayName(r.model);
  };
  const parts = [name(tt, 'turntable'), name(cd, 'cd')].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Your turntable and CD player, shown on a desk when you play a record';
}
