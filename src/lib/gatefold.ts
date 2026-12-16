// Gatefold detection from Discogs format data.
//
// Discogs has no fixed "Gatefold" format description, so it shows up in the
// free-text format note (formats[].text, e.g. "Gatefold" or "Gatefold, 180g"),
// sometimes in formats[].descriptions, and sometimes only in the release notes.
// Phrases that say the opposite ("non-gatefold", "not a gatefold", "single
// sleeve") don't count.

import type { DiscogsFormat } from '../api/types';

const GATEFOLD = /\bgate[\s-]?fold(?:ed)?\b/i;
const NEGATED = /\b(?:non|no|not(?:\s+an?)?|without|instead\s+of|rather\s+than|unlike(?:\s+the)?)[\s-]+(?:\w+[\s-]+)?gate[\s-]?fold/i;

function mentionsGatefold(s: string | undefined | null): boolean {
  if (!s) return false;
  // Look sentence by sentence, so one negated mention doesn't hide a real one.
  return s.split(/[.;\n]/).some((part) => GATEFOLD.test(part) && !NEGATED.test(part));
}

export function isGatefold(formats: DiscogsFormat[] | undefined, notes?: string | null): boolean {
  for (const f of formats ?? []) {
    if (f.descriptions?.some((d) => mentionsGatefold(d))) return true;
    if (mentionsGatefold(f.text)) return true;
  }
  // Notes often describe the original or other pressings ("the original had a
  // gatefold"), so only a plain statement about this release counts.
  if (notes && mentionsGatefold(notes) && !/\b(original|first|other|earlier|later)\b[^.]*gate[\s-]?fold/i.test(notes)) return true;
  return false;
}

/**
 * Whether the 3D jacket is a gatefold. It is when Discogs says so, when you
 * tagged an inside image, or when you marked it yourself (which also lets you
 * say it isn't). It opens only once there's an inside image; until then the
 * record screen quietly offers to find one or add a photo.
 */
export function gatefoldState(discogs: boolean, manual: boolean | undefined, hasInsideImage: boolean) {
  const eligible = manual ?? (discogs || hasInsideImage);
  return { eligible, canOpen: eligible && hasInsideImage, needsImage: eligible && !hasInsideImage };
}
