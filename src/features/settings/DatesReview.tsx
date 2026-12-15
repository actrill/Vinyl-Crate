import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Check } from 'lucide-react';
import { useState } from 'react';
import { db, updateLocal } from '../../db/db';
import type { Library, RecordView } from '../../db/records';
import { formatPartialDate } from '../../lib/anniversary';
import { useApp } from '../../state/store';
import { Cover } from '../../ui/Cover';
import { confirmLookup } from '../dates/lookups';

const SOURCE = { musicbrainz: 'MusicBrainz', wikidata: 'Wikidata' } as const;

function ManualDate({ r, label }: { r: RecordView; label: string }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  if (!open) return <button className="btn small" onClick={() => setOpen(true)}>{label}</button>;
  return (
    <form className="row" onSubmit={(e) => { e.preventDefault(); if (value) void updateLocal(r.releaseId, { manualDate: value }); setOpen(false); }}>
      <label className="sr-only" htmlFor={`d-${r.releaseId}`}>Original release date of {r.title}</label>
      <input id={`d-${r.releaseId}`} className="input" type="date" min="1880-01-01" max={new Date().toISOString().slice(0, 10)} value={value} onChange={(e) => setValue(e.target.value)} />
      <button className="btn small primary" type="submit" disabled={!value}>Save</button>
    </form>
  );
}

/** Release dates found one year away from Discogs, and records still without an exact date. */
export function DatesReview({ lib }: { lib: Library }) {
  const back = useApp((s) => s.back);
  const navigate = useApp((s) => s.navigate);
  const lookups = useLiveQuery(() => db.dateLookups.toArray(), []);
  const byId = new Map((lookups ?? []).map((l) => [l.releaseId, l]));
  const seen = new Set<number>();
  const unique = lib.records.filter((r) => (seen.has(r.releaseId) ? false : (seen.add(r.releaseId), true)));
  const flagged = unique.filter((r) => r.original?.needsReview);
  const missing = unique.filter((r) => r.original && !r.original.date.day && byId.get(r.releaseId)?.status === 'unresolved');

  const row = (r: RecordView, children: React.ReactNode) => (
    <li key={r.instanceId} className="date-review">
      <button className="date-review-cover" onClick={() => navigate({ name: 'record', instanceId: r.instanceId, from: 'grid' })} aria-label={`Open ${r.title}`}>
        <Cover url={r.coverUrl} alt="" fallback={r.title} size="thumb" />
      </button>
      <div className="grow stack-tight">
        <p className="ellipsis"><strong>{r.title}</strong></p>
        <p className="small muted ellipsis">{r.artist}</p>
        {children}
      </div>
    </li>
  );

  return (
    <div className="screen settings">
      <header className="screen-header">
        <button className="icon-btn" onClick={back} aria-label="Back"><ArrowLeft size={22} aria-hidden /></button>
        <h1>Dates needing attention</h1>
      </header>
      <p className="small muted">When Discogs only has a year, Crate looks for the exact original release date on MusicBrainz, then Wikidata. A date is used only when its year matches Discogs. One year off is used but listed here so you can check it.</p>

      <h2 className="section-title">One year off ({flagged.length})</h2>
      {flagged.length === 0 ? <p className="small muted">Nothing to check.</p> : (
        <ul className="card date-review-list">
          {flagged.map((r) => {
            const l = byId.get(r.releaseId);
            return row(r, <>
              <p className="small">{formatPartialDate(r.original!.date)} from {SOURCE[r.original!.source as 'musicbrainz' | 'wikidata'] ?? 'another source'} · Discogs says {l?.discogsYear}</p>
              <div className="row wrap">
                <button className="btn small" onClick={() => void confirmLookup(r.releaseId)}><Check size={16} aria-hidden /> Looks right</button>
                <ManualDate r={r} label="Enter the date" />
              </div>
            </>);
          })}
        </ul>
      )}

      <h2 className="section-title">No exact date found ({missing.length})</h2>
      {missing.length === 0 ? <p className="small muted">Every record with a lookup has a date.</p> : (
        <ul className="card date-review-list">
          {missing.map((r) => row(r, <>
            <p className="small muted">Discogs: {formatPartialDate(r.original!.date)}</p>
            <ManualDate r={r} label="Add the date" />
          </>))}
        </ul>
      )}
    </div>
  );
}
