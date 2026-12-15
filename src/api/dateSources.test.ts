import { beforeEach, describe, expect, it, vi } from 'vitest';

const responses: Array<{ status: number; data: unknown; headers?: Record<string, string> }> = [];
const calls: string[] = [];
vi.mock('./http', () => ({
  httpGetJson: vi.fn(async (url: string) => { calls.push(url); const r = responses.shift()!; return { headers: {}, ...r }; }),
}));
vi.mock('../config/app', () => ({ LOOKUP_USER_AGENT: 'CrateTest/1 ( https://example.invalid )' }));

const { musicBrainzCandidates, wikidataCandidates } = await import('./dateSources');

beforeEach(() => { responses.length = 0; calls.length = 0; vi.useRealTimers(); });

describe('MusicBrainz lookup', () => {
  it('keeps matching albums and drops compilations, other artists and weak matches', async () => {
    responses.push({ status: 200, data: { 'release-groups': [
      { score: 100, title: 'Moanin’', 'first-release-date': '1959-01', 'primary-type': 'Album', 'artist-credit': [{ name: 'Art Blakey', joinphrase: ' & ' }, { name: 'The Jazz Messengers' }] },
      { score: 100, title: 'Moanin', 'first-release-date': '1958-10-30', 'primary-type': 'Album', 'artist-credit': [{ name: 'Art Blakey & The Jazz Messengers' }] },
      { score: 95, title: 'Moanin’', 'first-release-date': '1990-01-01', 'secondary-types': ['Compilation'], 'artist-credit': [{ name: 'Art Blakey' }] },
      { score: 100, title: 'Moanin’', 'first-release-date': '1960-05-05', 'artist-credit': [{ name: 'Someone Else' }] },
      { score: 40, title: 'Moanin’', 'first-release-date': '1958-01-01', 'artist-credit': [{ name: 'Art Blakey' }] },
    ] } });
    const c = await musicBrainzCandidates({ title: 'Moanin’', artist: 'Art Blakey' });
    expect(c).toEqual([{ source: 'musicbrainz', date: '1959-01' }, { source: 'musicbrainz', date: '1958-10-30' }]);
    expect(decodeURIComponent(calls[0]!)).toContain('releasegroup:"Moanin’" AND primarytype:album AND artist:"Art Blakey"');
  });

  it('retries once the service stops being busy', async () => {
    responses.push({ status: 503, data: {}, headers: { 'retry-after': '0.01' } });
    responses.push({ status: 200, data: { 'release-groups': [{ score: 100, title: 'X', 'first-release-date': '1970-02-03', 'artist-credit': [{ name: 'Y' }] }] } });
    expect(await musicBrainzCandidates({ title: 'X', artist: 'Y' })).toHaveLength(1);
    expect(calls).toHaveLength(2);
  });

  it('gives nothing (not an error) when the release is unknown', async () => {
    responses.push({ status: 404, data: {} });
    expect(await musicBrainzCandidates({ title: 'Nope', artist: null })).toEqual([]);
  });
});

describe('Wikidata lookup', () => {
  it('reads day-precision P577 dates from albums by the artist', async () => {
    responses.push({ status: 200, data: { search: [
      { id: 'Q283221', label: 'Kind of Blue', description: '1959 studio album by Miles Davis' },
      { id: 'Q1', label: 'Kind of Blue', description: 'painting by someone' },
      { id: 'Q2', label: 'Kind of Blue', description: 'album by The Other Band' },
    ] } });
    responses.push({ status: 200, data: { entities: { Q283221: { claims: {
      P31: [{ mainsnak: { datavalue: { value: { id: 'Q482994' } } } }],
      P577: [{ mainsnak: { datavalue: { value: { time: '+1959-08-17T00:00:00Z', precision: 11 } } } }, { mainsnak: { datavalue: { value: { time: '+1959-00-00T00:00:00Z', precision: 9 } } } }],
    } } } } });
    expect(await wikidataCandidates({ title: 'Kind of Blue', artist: 'Miles Davis' })).toEqual([{ source: 'wikidata', date: '1959-08-17' }]);
    expect(calls[1]).toContain('ids=Q283221&');
  });
});
