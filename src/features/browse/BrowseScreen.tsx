import { Disc3, Search as SearchIcon, User, X } from 'lucide-react';
import { detectFormat, formatsFromSearch } from '../../lib/media';
import { FormatBadge } from '../../ui/FormatBadge';
import { useMemo, useRef, useState } from 'react';
import type { DiscogsSearchParams, DiscogsSearchResult } from '../../api/types';
import type { Library } from '../../db/records';
import { markTransient } from '../../lib/imageCache';
import { useApp } from '../../state/store';
import { Cover } from '../../ui/Cover';
import { browseCached } from './cache';
import './browse.css';

type Kind = DiscogsSearchParams['type'];
const KINDS: Array<[Kind, string]> = [['release', 'Releases'], ['master', 'Albums (masters)'], ['artist', 'Artists']];
const FORMATS: Array<[string, string]> = [['Vinyl', 'Vinyl'], ['', 'Any format'], ['CD', 'CD'], ['Cassette', 'Cassette']];

/** Discogs titles are "Artist - Title". */
export function splitTitle(t: string): { artist: string; title: string } {
  const i = t.indexOf(' - ');
  return i > 0 ? { artist: t.slice(0, i), title: t.slice(i + 3) } : { artist: '', title: t };
}

export type Owned = 'this' | 'other' | null;

export function ownership(r: DiscogsSearchResult, ownedReleases: Set<number>, ownedMasters: Set<number>): Owned {
  if (r.type === 'release' && ownedReleases.has(r.id)) return 'this';
  const master = r.type === 'master' ? r.id : r.master_id;
  if (master && ownedMasters.has(master)) return r.type === 'master' ? 'this' : 'other';
  return null;
}

/** Search the whole Discogs database (read-only: nothing is added to your collection or wantlist). */
export function BrowseScreen({ lib }: { lib: Library }) {
  const client = useApp((s) => s.client);
  const navigate = useApp((s) => s.navigate);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind>('release');
  const [format, setFormat] = useState('Vinyl');
  const [year, setYear] = useState('');
  const [label, setLabel] = useState('');
  const [artist, setArtist] = useState<string | null>(null);
  const [results, setResults] = useState<DiscogsSearchResult[]>([]);
  const [page, setPage] = useState({ page: 0, pages: 0, items: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const ownedReleases = useMemo(() => new Set(lib.records.map((r) => r.releaseId)), [lib.records]);
  const ownedMasters = useMemo(() => new Set(lib.records.flatMap((r) => (r.release?.master_id ? [r.release.master_id] : []))), [lib.records]);

  async function run(p = 1, over: Partial<{ kind: Kind; artist: string | null; format: string }> = {}) {
    if (!client) return;
    const k = over.kind ?? kind, a = over.artist !== undefined ? over.artist : artist, fmt = over.format ?? format;
    const params: DiscogsSearchParams = {
      type: k, q: q.trim() || undefined, artist: a ?? undefined,
      ...(k !== 'artist' ? { format: fmt || undefined, year: /^\d{4}$/.test(year.trim()) ? year.trim() : undefined, label: label.trim() || undefined } : {}),
    };
    if (!params.q && !params.artist && !params.label && !params.year) { setError('Type something to search for, or set a year or label.'); return; }
    setBusy(true); setError(null);
    try {
      const key = `search:${JSON.stringify(params)}:${p}`;
      const res = await browseCached(key, () => client.search(params, p));
      markTransient(res.results.flatMap((x) => [x.thumb, x.cover_image]));
      setResults((prev) => (p === 1 ? res.results : [...prev, ...res.results]));
      setPage({ page: res.pagination.page, pages: res.pagination.pages, items: res.pagination.items });
    } catch {
      setError('Couldn’t reach Discogs. Check your connection and try again.');
    } finally { setBusy(false); }
  }

  async function openResult(r: DiscogsSearchResult) {
    if (r.type === 'artist') {
      setArtist(r.title); setKind('release'); setQ('');
      void run(1, { kind: 'release', artist: r.title });
      return;
    }
    if (r.type === 'release') { navigate({ name: 'release', releaseId: r.id }); return; }
    if (!client) return;
    // An album (master): open its main release.
    setOpening(r.id);
    try {
      const m = await browseCached(`master:${r.id}`, () => client.master(r.id, 'high'));
      navigate({ name: 'release', releaseId: m.main_release });
    } catch { setError('Couldn’t open that album. Try again.'); } finally { setOpening(null); }
  }

  return (
    <div className="screen browse">
      <form className="search-box" onSubmit={(e) => { e.preventDefault(); input.current?.blur(); void run(1); }}>
        <SearchIcon size={20} aria-hidden className="muted" />
        <input ref={input} className="search-input" type="search" inputMode="search" enterKeyHint="search" autoCapitalize="none"
          placeholder="Search Discogs: artist, album, catalog number…" aria-label="Search the Discogs database"
          value={q} onChange={(e) => setQ(e.target.value)} />
        {q && <button type="button" className="icon-btn" onClick={() => { setQ(''); input.current?.focus(); }} aria-label="Clear search"><X size={20} aria-hidden /></button>}
      </form>

      <div className="chip-row" role="radiogroup" aria-label="Search for">
        {KINDS.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={kind === k} className="chip" onClick={() => { setKind(k); setResults([]); if (page.page > 0) void run(1, { kind: k }); }}>{l}</button>)}
      </div>
      {kind !== 'artist' && (
        <>
          <div className="chip-row" role="radiogroup" aria-label="Format">
            {FORMATS.map(([f, l]) => <button key={l} type="button" role="radio" aria-checked={format === f} className="chip" onClick={() => { setFormat(f); if (page.page > 0) void run(1, { format: f }); }}>{l}</button>)}
          </div>
          <div className="browse-filters">
            <label className="sr-only" htmlFor="browse-year">Year</label>
            <input id="browse-year" className="input" inputMode="numeric" maxLength={4} placeholder="Year" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))} />
            <label className="sr-only" htmlFor="browse-label">Label</label>
            <input id="browse-label" className="input" placeholder="Label" value={label} onChange={(e) => setLabel(e.target.value)} />
            <button className="btn primary" onClick={() => void run(1)} disabled={busy}>Search</button>
          </div>
        </>
      )}
      {artist && (
        <p className="small browse-artist">Records by <strong>{artist}</strong> <button className="chip" onClick={() => { setArtist(null); setResults([]); }}>Clear <X size={14} aria-hidden /></button></p>
      )}

      {error && <p className="error-text small" role="alert">{error}</p>}
      {page.page > 0 && !busy && results.length === 0 && <p className="empty">Nothing on Discogs matches that.</p>}
      {page.page === 0 && !busy && !error && (
        <p className="search-hint muted small">Search every record on Discogs. Results show whether you own that pressing or another pressing of the same album. Browsing never changes your Discogs collection or wantlist.</p>
      )}

      <ul className="list" aria-label="Discogs results">
        {results.map((r) => {
          const { artist: a, title } = r.type === 'artist' ? { artist: '', title: r.title } : splitTitle(r.title);
          const owned = ownership(r, ownedReleases, ownedMasters);
          return (
            <li key={`${r.type}-${r.id}`}>
              <button className="list-button list-item result" onClick={() => void openResult(r)} disabled={opening === r.id}>
                {r.type === 'artist'
                  ? <span className="result-cover browse-icon"><User size={26} aria-hidden /></span>
                  : <Cover url={r.thumb || r.cover_image} alt="" fallback={title} className="result-cover" />}
                <span className="result-text">
                  <span className="result-title ellipsis">{title}</span>
                  {a && <span className="small ellipsis">{a}</span>}
                  {r.type !== 'artist' && (
                    <span className="small muted ellipsis">{[r.year, r.label?.[0], r.catno].filter(Boolean).join(' · ')}{r.type === 'master' ? ' · album' : ''}</span>
                  )}
                  {r.type === 'release' && r.format?.length ? <FormatBadge fmt={detectFormat(formatsFromSearch(r.format))} /> : null}
                  {owned && <span className={`owned-badge ${owned}`}><Disc3 size={12} aria-hidden /> {owned === 'this' ? 'In your collection' : 'You own another pressing'}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {busy && <p className="muted small" role="status">Searching Discogs…</p>}
      {!busy && page.page > 0 && page.page < page.pages && (
        <button className="btn browse-more" onClick={() => void run(page.page + 1)}>Show more ({page.items - results.length} more)</button>
      )}
    </div>
  );
}
