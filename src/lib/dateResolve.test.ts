import { describe, expect, it } from 'vitest';
import { resolveExternalDate, wikidataTimeToDate } from './dateResolve';

describe('resolveExternalDate', () => {
  it('accepts a full date in the Discogs year', () => {
    expect(resolveExternalDate(1959, [{ source: 'musicbrainz', date: '1959-08-17' }]))
      .toEqual({ status: 'resolved', date: { year: 1959, month: 8, day: 17 }, source: 'musicbrainz', needsReview: false });
  });

  it('prefers MusicBrainz over Wikidata when both match', () => {
    const r = resolveExternalDate(1959, [{ source: 'wikidata', date: '1959-08-01' }, { source: 'musicbrainz', date: '1959-08-17' }]);
    expect(r).toMatchObject({ status: 'resolved', source: 'musicbrainz' });
  });

  it('uses the earliest date within a source', () => {
    const r = resolveExternalDate(1958, [{ source: 'musicbrainz', date: '1958-11-03' }, { source: 'musicbrainz', date: '1958-06-01' }]);
    expect(r).toMatchObject({ date: { year: 1958, month: 6, day: 1 } });
  });

  it('prefers an exact-year match from a lower-priority source to an off-by-one match', () => {
    const r = resolveExternalDate(1959, [{ source: 'musicbrainz', date: '1960-01-04' }, { source: 'wikidata', date: '1959-12-01' }]);
    expect(r).toMatchObject({ source: 'wikidata', needsReview: false });
  });

  it('accepts one year off but flags it for review', () => {
    expect(resolveExternalDate(1959, [{ source: 'musicbrainz', date: '1960-01-04' }]))
      .toMatchObject({ status: 'resolved', needsReview: true, date: { year: 1960 } });
  });

  it('rejects dates two or more years off', () => {
    expect(resolveExternalDate(1959, [{ source: 'musicbrainz', date: '1961-03-01' }]))
      .toEqual({ status: 'unresolved', reason: 'year-mismatch' });
  });

  it('never invents a day from a year or month', () => {
    expect(resolveExternalDate(1959, [{ source: 'musicbrainz', date: '1959' }, { source: 'wikidata', date: '1959-08' }]))
      .toEqual({ status: 'unresolved', reason: 'no-full-date' });
    expect(resolveExternalDate(1959, [{ source: 'musicbrainz', date: '1959-00-00' }]))
      .toEqual({ status: 'unresolved', reason: 'no-full-date' });
    expect(resolveExternalDate(1959, [])).toEqual({ status: 'unresolved', reason: 'no-candidates' });
  });

  it('rejects invalid days', () => {
    expect(resolveExternalDate(1959, [{ source: 'wikidata', date: '1959-02-30' }])).toMatchObject({ status: 'unresolved' });
  });

  it('needs a Discogs year to check against', () => {
    expect(resolveExternalDate(null, [{ source: 'musicbrainz', date: '1959-08-17' }])).toMatchObject({ status: 'unresolved' });
  });
});

describe('wikidataTimeToDate', () => {
  it('only converts day precision', () => {
    expect(wikidataTimeToDate('+1959-08-17T00:00:00Z', 11)).toBe('1959-08-17');
    expect(wikidataTimeToDate('+1959-08-00T00:00:00Z', 10)).toBeNull();
    expect(wikidataTimeToDate('+1959-00-00T00:00:00Z', 9)).toBeNull();
    expect(wikidataTimeToDate('+1959-01-01T00:00:00Z', 9)).toBeNull();
  });
});
