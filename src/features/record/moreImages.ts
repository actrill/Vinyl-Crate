// Images beyond Discogs: Cover Art Archive matches and your own photos,
// plus tagging that keeps each tag on one image across all sources.
import { caaRole, findCoverArt, TIER_LABEL, type MatchTier } from '../../api/coverArt';
import { db, updateLocal, type ExtraImage, type ImageRole } from '../../db/db';
import { allImages, type RecordView } from '../../db/records';
import { deleteLocalPhoto, saveLocalPhoto } from '../../lib/imageCache';

/** Tags that only one image can have. */
export const UNIQUE_ROLES: ImageRole[] = ['front', 'back', 'labelA', 'labelB', 'disc', 'gatefoldLeft', 'gatefoldRight', 'gatefoldSpread'];

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Tag one image (key `d<index>` for Discogs, `x<id>` for added ones), moving a unique tag off any other image. */
export async function setImageRole(r: RecordView, key: string, role: ImageRole): Promise<void> {
  const local = (await db.local.get(r.releaseId)) ?? r.local;
  const current = allImages(r.release, local);
  const clash: ImageRole[] = role === 'gatefoldSpread' ? ['gatefoldLeft', 'gatefoldRight'] : role === 'gatefoldLeft' || role === 'gatefoldRight' ? ['gatefoldSpread'] : [];
  const roles: Record<number, ImageRole> = {};
  current.filter((i) => i.source === 'discogs').forEach((i) => { roles[Number(i.key.slice(1))] = i.role; });
  const extras = (local?.extraImages ?? []).map((x) => ({ ...x }));
  const free = (r0: ImageRole) => (UNIQUE_ROLES.includes(role) && r0 === role) || clash.includes(r0);
  for (const k of Object.keys(roles)) if (free(roles[Number(k)]!)) roles[Number(k)] = 'other';
  for (const x of extras) if (free(x.role)) x.role = 'other';
  if (key.startsWith('d')) roles[Number(key.slice(1))] = role;
  else { const x = extras.find((e) => `x${e.id}` === key); if (x) x.role = role; }
  await updateLocal(r.releaseId, { imageRoles: roles, extraImages: extras });
}

export async function addExtraImages(r: RecordView, add: Array<Omit<ExtraImage, 'id' | 'addedAt'>>): Promise<void> {
  const local = await db.local.get(r.releaseId);
  const have = new Set((local?.extraImages ?? []).map((x) => x.url));
  const fresh = add.filter((a) => !have.has(a.url)).map((a) => ({ ...a, id: newId(), addedAt: Date.now() }));
  await updateLocal(r.releaseId, { extraImages: [...(local?.extraImages ?? []), ...fresh] });
}

export async function removeExtraImage(r: RecordView, id: string): Promise<void> {
  const local = await db.local.get(r.releaseId);
  const x = local?.extraImages?.find((e) => e.id === id);
  if (x?.source === 'photo') await deleteLocalPhoto(x.url);
  await updateLocal(r.releaseId, { extraImages: (local?.extraImages ?? []).filter((e) => e.id !== id) });
}

/** Keep a cropped photo on the phone and add it with a tag. */
export async function addPhoto(r: RecordView, blob: Blob, role: ImageRole): Promise<void> {
  const url = await saveLocalPhoto(blob);
  await addExtraImages(r, [{ url, source: 'photo', role: 'other' }]);
  const local = await db.local.get(r.releaseId);
  const x = local?.extraImages?.find((e) => e.url === url);
  if (x && role !== 'other') await setImageRole({ ...r, local }, `x${x.id}`, role);
}

export interface FoundArt { tier: MatchTier; images: Array<{ url: string; thumb: string; role: ImageRole; types: string[]; note: string }> }

/**
 * Look the release up on MusicBrainz and the Cover Art Archive. Suggested tags
 * only fill tags no image has yet. The demo account gets canned results.
 */
export async function lookUpCoverArt(r: RecordView, demo: boolean, onStep?: (tier: MatchTier) => void): Promise<FoundArt | null> {
  if (!r.release) return null;
  let found: { tier: MatchTier; images: Array<{ url: string; thumb: string; types: string[]; comment?: string }> } | null;
  if (demo) {
    onStep?.('barcode');
    await new Promise((res) => setTimeout(res, 700));
    const u = (k: string) => `mock://img/${r.releaseId}/caa_${k}`;
    found = { tier: 'catno', images: [
      { url: u('front'), thumb: u('front'), types: ['Front'] },
      { url: u('back'), thumb: u('back'), types: ['Back'] },
      { url: u('labelA'), thumb: u('labelA'), types: ['Medium'] },
      { url: u('insert1'), thumb: u('insert1'), types: ['Booklet'], comment: 'Insert, side 1' },
      { url: u('insert2'), thumb: u('insert2'), types: ['Booklet'], comment: 'Insert, side 2' },
    ] };
  } else found = await findCoverArt(r.release, onStep);
  if (!found) return null;
  const taken = new Set(allImages(r.release, r.local).map((i) => i.role));
  const family = r.fmt.family === 'vinyl' || r.fmt.family === 'cd' ? r.fmt.family : 'other';
  return {
    tier: found.tier,
    images: found.images.map((i) => {
      const s = caaRole(i.types, family);
      const role = s === 'insert' || !taken.has(s) ? s : 'other';
      if (UNIQUE_ROLES.includes(role)) taken.add(role);
      return { url: i.url, thumb: i.thumb, role, types: i.types, note: [`Matched by ${TIER_LABEL[found.tier]}`, i.types.join(', '), i.comment].filter(Boolean).join(' · ') };
    }),
  };
}
