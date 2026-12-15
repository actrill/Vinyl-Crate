// Matching Discogs's community-submitted YouTube links to tracks.
//
// Discogs releases often carry a `videos` array (uri, title, description,
// duration in seconds). Titles look like "Miles Davis - So What (Remastered)"
// or "Blue In Green", so we compare normalized titles: case, accents,
// punctuation and anything in brackets are ignored.

import type { PlayableTrack } from './groove';

export interface VideoRef {
  uri: string;
  title: string;
  description?: string;
  /** Seconds (Discogs). */
  duration?: number;
}

export type VideoMatch =
  | { kind: 'track'; video: VideoRef; videoId: string; score: number }
  | { kind: 'album'; video: VideoRef; videoId: string; startSeconds: number | null };

/** Lower-case, strip accents, bracketed text, "feat." credits and punctuation. */
export function normalizeTitle(s: string): string {
  return s
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g, ' ')
    .replace(/\b(feat|ft|featuring)\b\.?.*$/, ' ')
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** YouTube id from any of the usual URL shapes; null if it isn't a YouTube link. */
export function youtubeId(uri: string): string | null {
  const m = uri.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m?.[1] ?? null;
}

function containsPhrase(hay: string, needle: string): boolean {
  if (!needle) return false;
  return ` ${hay} `.includes(` ${needle} `);
}

/** Remove the artist's name from a video title so it doesn't count toward the match. */
function withoutArtist(title: string, artist: string): string {
  const a = normalizeTitle(artist);
  let t = normalizeTitle(title);
  if (a && containsPhrase(t, a)) t = ` ${t} `.replace(` ${a} `, ' ').trim();
  // Also drop a leading "the" variant and common upload noise.
  return t.replace(/\b(official|audio|video|hq|hd|remaster(ed)?|stereo|mono|lyrics?|full|track|version|\d{4})\b/g, ' ').replace(/\s+/g, ' ').trim();
}

/** How well a video title matches a track title: 0 (no) to about 1.5 (exact, right length). */
export function titleScore(videoTitle: string, trackTitle: string, artist: string, videoSeconds?: number, trackSeconds?: number | null): number {
  const t = normalizeTitle(trackTitle);
  if (!t) return 0;
  const v = withoutArtist(videoTitle, artist);
  if (!containsPhrase(normalizeTitle(videoTitle), t) && !containsPhrase(v, t)) return 0;
  // Share of the cleaned video title explained by the track title.
  let score = t.length / Math.max(t.length, v.length);
  if (videoSeconds && trackSeconds) {
    const diff = Math.abs(videoSeconds - trackSeconds);
    if (diff <= 15) score += 0.5;
    else if (diff <= 60) score += 0.2;
    else if (videoSeconds > trackSeconds * 2.2) score -= 0.6; // probably a longer compilation
  }
  return score;
}

const ALBUM_WORDS = /\b(full album|complete album|full lp|whole album|album completo|lp completo|side a|side b|side 1|side 2)\b/;

/** Is this video the whole album (or a whole side)? */
export function isAlbumVideo(video: VideoRef, album: string, albumSeconds: number): boolean {
  const v = normalizeTitle(video.title);
  const a = normalizeTitle(album);
  if (ALBUM_WORDS.test(v)) return true;
  const long = (video.duration ?? 0) >= Math.max(15 * 60, albumSeconds * 0.6);
  return long && !!a && containsPhrase(v, a);
}

/**
 * Timestamps such as "0:00 So What", "9:22 - Freddie Freeloader" or
 * "2. Blue in Green (18:30)" in a video description.
 */
export function parseTimestamps(description: string | undefined): Array<{ seconds: number; title: string }> {
  if (!description) return [];
  const out: Array<{ seconds: number; title: string }> = [];
  for (const line of description.split(/\r?\n/)) {
    const m = line.match(/(?:^|\s|\()((?:\d{1,2}:)?\d{1,2}:\d{2})(?:\)|\s|$)/);
    if (!m) continue;
    const parts = m[1]!.split(':').map(Number);
    const seconds = parts.reduce((acc, p) => acc * 60 + p, 0);
    const title = line.replace(m[0], ' ').replace(/^[\s\d.)\-–—:|]+|[\s\-–—:|]+$/g, '').trim();
    if (title) out.push({ seconds, title });
  }
  return out;
}

/**
 * Best video for each track. A video is used for at most one track, so
 * "Blue" doesn't steal "Blue in Green". Tracks without their own video fall
 * back to a full-album video, starting at the track if we can work out where.
 */
export function matchVideosToTracks(
  tracks: PlayableTrack[], videos: VideoRef[], opts: { artist: string; album: string },
): Map<number, VideoMatch> {
  const usable = videos.map((v) => ({ v, id: youtubeId(v.uri) })).filter((x): x is { v: VideoRef; id: string } => !!x.id);
  const albumSeconds = tracks.reduce((s, t) => s + (t.seconds ?? 0), 0);
  const albumVideos = usable.filter((x) => isAlbumVideo(x.v, opts.album, albumSeconds));
  const single = usable.filter((x) => !albumVideos.includes(x));

  const pairs: Array<{ track: PlayableTrack; vid: { v: VideoRef; id: string }; score: number }> = [];
  for (const track of tracks) {
    for (const vid of single) {
      const s = titleScore(vid.v.title, track.title, opts.artist, vid.v.duration, track.seconds);
      if (s > 0.25) pairs.push({ track, vid, score: s });
    }
  }
  // Greedy by score, longer track titles first on ties: each track and video used once.
  pairs.sort((a, b) => b.score - a.score || b.track.title.length - a.track.title.length);
  const out = new Map<number, VideoMatch>();
  const usedVideos = new Set<string>();
  for (const p of pairs) {
    if (out.has(p.track.index) || usedVideos.has(p.vid.id)) continue;
    // If a longer track title also matches this video, it belongs to that one.
    const vt = normalizeTitle(p.vid.v.title);
    const longer = tracks.find((o) => o !== p.track && normalizeTitle(o.title).length > normalizeTitle(p.track.title).length
      && containsPhrase(vt, normalizeTitle(o.title)) && containsPhrase(normalizeTitle(o.title), normalizeTitle(p.track.title)));
    if (longer) continue;
    out.set(p.track.index, { kind: 'track', video: p.vid.v, videoId: p.vid.id, score: p.score });
    usedVideos.add(p.vid.id);
  }

  const album = albumVideos[0];
  if (album) {
    const stamps = parseTimestamps(album.v.description);
    for (const track of tracks) {
      if (out.has(track.index)) continue;
      out.set(track.index, { kind: 'album', video: album.v, videoId: album.id, startSeconds: albumOffset(tracks, track, stamps) });
    }
  }
  return out;
}

/** Where a track starts in a full-album video: description timestamps, else summed Discogs durations. */
export function albumOffset(tracks: PlayableTrack[], track: PlayableTrack, stamps: Array<{ seconds: number; title: string }>): number | null {
  const t = normalizeTitle(track.title);
  const stamp = stamps.find((s) => normalizeTitle(s.title) === t) ?? stamps.find((s) => containsPhrase(normalizeTitle(s.title), t));
  if (stamp) return stamp.seconds;
  const before = tracks.slice(0, tracks.indexOf(track));
  if (before.some((b) => !b.seconds)) return before.length === 0 ? 0 : null;
  return before.reduce((s, b) => s + b.seconds!, 0);
}
