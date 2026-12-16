import { describe, expect, it } from 'vitest';
import type { PlayableTrack } from './groove';
import { albumOffset, matchVideosToTracks, normalizeTitle, parseTimestamps, titleScore, youtubeId } from './trackMatch';

const track = (index: number, title: string, seconds: number | null, side = 'A'): PlayableTrack => ({
  index, position: `${side}${index + 1}`, title, duration: '', seconds, side, face: side === 'A' ? 'A' : 'B', disc: 1, trackNo: index + 1,
});
const yt = (id: string) => `https://www.youtube.com/watch?v=${id}`;

describe('normalizeTitle', () => {
  it('ignores case, punctuation, accents and bracketed text', () => {
    expect(normalizeTitle('So What (Remastered 1997)')).toBe('so what');
    expect(normalizeTitle("'Round Midnight [Live]")).toBe('round midnight');
    expect(normalizeTitle('Desafinado — Stan Getz & João Gilberto')).toBe('desafinado stan getz and joao gilberto');
    expect(normalizeTitle('Blue Monk feat. Someone')).toBe('blue monk');
  });
});

describe('youtubeId', () => {
  it('reads the usual URL forms', () => {
    expect(youtubeId('https://www.youtube.com/watch?v=zqNTltOGh5c')).toBe('zqNTltOGh5c');
    expect(youtubeId('https://youtu.be/zqNTltOGh5c')).toBe('zqNTltOGh5c');
    expect(youtubeId('https://www.youtube.com/watch?feature=x&v=zqNTltOGh5c')).toBe('zqNTltOGh5c');
    expect(youtubeId('https://vimeo.com/123')).toBeNull();
  });
});

describe('titleScore', () => {
  it('scores an exact title highly and an unrelated one zero', () => {
    expect(titleScore('Miles Davis - So What (Official Audio)', 'So What', 'Miles Davis')).toBeGreaterThan(0.9);
    expect(titleScore('Miles Davis - All Blues', 'So What', 'Miles Davis')).toBe(0);
  });
  it('does not match a word inside another word', () => {
    expect(titleScore('Bluesette', 'Blue', 'Toots')).toBe(0);
  });
  it('rewards a matching duration', () => {
    const near = titleScore('So What', 'So What', 'Miles Davis', 560, 562);
    const far = titleScore('So What', 'So What', 'Miles Davis', 1800, 562);
    expect(near).toBeGreaterThan(far);
  });
});

describe('matchVideosToTracks', () => {
  const tracks = [track(0, 'So What', 562), track(1, 'Blue in Green', 337), track(2, 'All Blues', 693), track(3, 'Blue', 200)];

  it('matches each video to the right track', () => {
    const m = matchVideosToTracks(tracks, [
      { uri: yt('aaaaaaaaaaa'), title: 'Miles Davis - Blue In Green (Remastered)', duration: 338 },
      { uri: yt('bbbbbbbbbbb'), title: 'MILES DAVIS — so what', duration: 560 },
    ], { artist: 'Miles Davis', album: 'Kind of Blue' });
    expect(m.get(0)).toMatchObject({ kind: 'track', videoId: 'bbbbbbbbbbb' });
    expect(m.get(1)).toMatchObject({ kind: 'track', videoId: 'aaaaaaaaaaa' });
    expect(m.has(2)).toBe(false);
    // "Blue" must not take the "Blue in Green" video.
    expect(m.has(3)).toBe(false);
  });

  it('falls back to a full-album video with a start time from summed durations', () => {
    const m = matchVideosToTracks(tracks, [
      { uri: yt('ccccccccccc'), title: 'Miles Davis – Kind of Blue (Full Album)', duration: 2760 },
    ], { artist: 'Miles Davis', album: 'Kind of Blue' });
    expect(m.get(0)).toMatchObject({ kind: 'album', startSeconds: 0 });
    expect(m.get(2)).toMatchObject({ kind: 'album', startSeconds: 562 + 337 });
  });

  it('prefers description timestamps for full-album videos', () => {
    const m = matchVideosToTracks(tracks, [
      { uri: yt('ddddddddddd'), title: 'Kind of Blue', duration: 2800, description: '0:00 So What\n9:25 Freddie Freeloader\n19:12 - Blue in Green' },
    ], { artist: 'Miles Davis', album: 'Kind of Blue' });
    expect(m.get(1)).toMatchObject({ kind: 'album', startSeconds: 19 * 60 + 12 });
  });

  it('ignores non-YouTube links', () => {
    expect(matchVideosToTracks(tracks, [{ uri: 'https://vimeo.com/1', title: 'So What' }], { artist: 'Miles Davis', album: 'x' }).size).toBe(0);
  });
});

describe('timestamps', () => {
  it('parses several formats', () => {
    expect(parseTimestamps('1. So What (0:00)\n2. Freddie 9:22\n1:02:03 Long one')).toEqual([
      { seconds: 0, title: 'So What' }, { seconds: 562, title: 'Freddie' }, { seconds: 3723, title: 'Long one' },
    ]);
  });
  it('returns null when an earlier duration is unknown', () => {
    const ts = [track(0, 'a', null), track(1, 'b', 100)];
    expect(albumOffset(ts, ts[1]!, [])).toBeNull();
    expect(albumOffset(ts, ts[0]!, [])).toBe(0);
  });
});
