import { httpGetJson } from '../../api/http';
import type { DiscogsRelease } from '../../api/types';
import { db, getMeta, setMeta, type PreviewResult } from '../../db/db';
import { playableTracks, type PlayableTrack } from '../../lib/groove';
import { matchVideosToTracks, normalizeTitle, titleScore } from '../../lib/trackMatch';

// Where a track preview comes from, in this order (legal sources only):
//  1. YouTube, via the release's own Discogs video links (fuzzy-matched to tracks).
//  2. YouTube Data API search.list (needs your API key; 100 searches/day by default).
//  3. A 30-second iTunes Search API clip (free, no key; may not start at the top).
// Results are cached per track. YouTube API data is refreshed after 30 days, as
// YouTube's developer policies require.

const THIRTY_DAYS = 30 * 24 * 3600 * 1000;
/** Stay under YouTube's default 100 search.list calls per day. */
export const YT_DAILY_LIMIT = 90;

export interface PreviewContext {
  releaseId: number;
  release: DiscogsRelease;
  artist: string;
  album: string;
  youtubeKey: string | null;
  demo: boolean;
}

export function trackKey(releaseId: number, t: PlayableTrack) {
  return `${releaseId}:${t.index}:${normalizeTitle(t.title)}`;
}

/** Day string in YouTube's quota time zone (quotas reset at midnight Pacific). */
export function quotaDay(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

async function takeSearchQuota(): Promise<boolean> {
  const day = quotaDay();
  const q = (await getMeta('youtubeQuota')) ?? { day, count: 0 };
  const count = q.day === day ? q.count : 0;
  if (count >= YT_DAILY_LIMIT) return false;
  await setMeta('youtubeQuota', { day, count: count + 1 });
  return true;
}

interface YtSearch { items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } }> }

/** Decode the HTML entities YouTube puts in snippet titles. */
function decodeEntities(s: string): string {
  return s.replace(/&(#\d+|#x[0-9a-f]+|amp|quot|apos|lt|gt|#39);/gi, (m, e: string) => {
    const k = e.toLowerCase();
    if (k === 'amp') return '&'; if (k === 'quot') return '"'; if (k === 'apos' || k === '#39') return "'";
    if (k === 'lt') return '<'; if (k === 'gt') return '>';
    if (k.startsWith('#x')) return String.fromCodePoint(parseInt(k.slice(2), 16));
    if (k.startsWith('#')) return String.fromCodePoint(Number(k.slice(1)));
    return m;
  });
}

async function youtubeSearch(ctx: PreviewContext, t: PlayableTrack): Promise<PreviewResult | null> {
  if (!ctx.youtubeKey || !(await takeSearchQuota())) return null;
  const q = encodeURIComponent(`${ctx.artist} ${t.title}`);
  const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=5&q=${q}&key=${encodeURIComponent(ctx.youtubeKey)}`;
  const res = await httpGetJson<YtSearch>(url, { Accept: 'application/json' });
  if (res.status !== 200) return null;
  const best = (res.data.items ?? [])
    .map((it) => ({ id: it.id?.videoId, title: decodeEntities(it.snippet?.title ?? ''), score: 0 }))
    .filter((x): x is { id: string; title: string; score: number } => !!x.id)
    .map((x) => ({ ...x, score: titleScore(x.title, t.title, ctx.artist) + (normalizeTitle(x.title).includes(normalizeTitle(ctx.artist)) ? 0.2 : 0) }))
    .sort((a, b) => b.score - a.score)[0];
  if (!best || best.score <= 0.2) return null;
  return { kind: 'youtube', videoId: best.id, title: best.title, via: 'search' };
}

interface ItunesResult { results?: Array<{ trackName?: string; artistName?: string; collectionName?: string; previewUrl?: string; kind?: string }> }

async function itunes(ctx: PreviewContext, t: PlayableTrack): Promise<PreviewResult | null> {
  const term = encodeURIComponent(`${ctx.artist} ${ctx.album} ${t.title}`.slice(0, 200));
  let res = await httpGetJson<ItunesResult>(`https://itunes.apple.com/search?term=${term}&media=music&entity=song&limit=15`);
  let results = res.status === 200 ? res.data.results ?? [] : [];
  if (!results.length) {
    // Album words sometimes confuse the search; try artist + track only.
    res = await httpGetJson<ItunesResult>(`https://itunes.apple.com/search?term=${encodeURIComponent(`${ctx.artist} ${t.title}`)}&media=music&entity=song&limit=15`);
    results = res.status === 200 ? res.data.results ?? [] : [];
  }
  const want = normalizeTitle(t.title);
  const artist = normalizeTitle(ctx.artist);
  const album = normalizeTitle(ctx.album);
  const scored = results
    .filter((r) => r.previewUrl && r.trackName && normalizeTitle(r.trackName) === want)
    .map((r) => ({
      r,
      score: (normalizeTitle(r.artistName ?? '').includes(artist.split(' ')[0] ?? '') ? 1 : 0) + (normalizeTitle(r.collectionName ?? '').includes(album) ? 1 : 0),
    }))
    .filter((x) => x.score >= 1)
    .sort((a, b) => b.score - a.score);
  const hit = scored[0]?.r;
  return hit ? { kind: 'itunes', url: hit.previewUrl!, title: hit.trackName!, collection: hit.collectionName ?? '' } : null;
}

/** Demo account: no network, deterministic answers. */
function demoPreview(ctx: PreviewContext, t: PlayableTrack): PreviewResult {
  return t.index % 2 === 0 ? { kind: 'itunes', url: 'demo:tone', title: t.title, collection: ctx.album } : { kind: 'none' };
}

/** Find (or recall) a preview for one track. Never throws; `none` when nothing legal is found. */
export async function findPreview(ctx: PreviewContext, t: PlayableTrack): Promise<PreviewResult> {
  // 1. The release's own Discogs video links: no network, always fresh.
  const tracks = playableTracks(ctx.release.tracklist);
  const match = matchVideosToTracks(tracks, ctx.release.videos ?? [], { artist: ctx.artist, album: ctx.album }).get(t.index);
  if (match) {
    return match.kind === 'track'
      ? { kind: 'youtube', videoId: match.videoId, title: match.video.title, via: 'discogs' }
      : { kind: 'youtube', videoId: match.videoId, title: match.video.title, via: 'discogs', album: true, startSeconds: match.startSeconds };
  }
  if (ctx.demo) return demoPreview(ctx, t);

  const key = trackKey(ctx.releaseId, t);
  const cached = await db.previews.get(key);
  // A cached "none" is retried once a YouTube key has been added since.
  const stale = !cached || Date.now() - cached.fetchedAt > THIRTY_DAYS || (cached.result.kind === 'none' && !!ctx.youtubeKey && !cached.hadKey);
  if (cached && !stale) return cached.result;

  let result: PreviewResult | null = null;
  try { result = await youtubeSearch(ctx, t); } catch { /* fall through */ }
  if (!result) { try { result = await itunes(ctx, t); } catch { /* fall through */ } }
  result ??= { kind: 'none' };
  await db.previews.put({ key, result, fetchedAt: Date.now(), hadKey: !!ctx.youtubeKey });
  return result;
}

export function youtubeSearchUrl(artist: string, title: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${artist} ${title}`)}`;
}

export function youtubeWatchUrl(videoId: string, start?: number | null): string {
  return `https://www.youtube.com/watch?v=${videoId}${start ? `&t=${Math.floor(start)}s` : ''}`;
}
