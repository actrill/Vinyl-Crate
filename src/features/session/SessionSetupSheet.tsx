import { useLiveQuery } from 'dexie-react-hooks';
import { Minus, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { db } from '../../db/db';
import type { Library } from '../../db/records';
import { folderDisplayName, formatAddedDate } from '../../lib/format';
import { type MediaFilter, candidatesFor } from '../../lib/session';
import { useApp } from '../../state/store';
import { Sheet } from '../../ui/Sheet';
import { toMoodInput, useMoods } from './moods';
import { useSession } from './sessionStore';
import { startSession } from './runner';

export function SessionSetupSheet({ lib }: { lib: Library }) {
  const selected = useApp((s) => s.selectedFolder);
  const moods = useMoods();
  const [count, setCount] = useState(4);
  const [scope, setScope] = useState(selected);
  const [moodId, setMoodId] = useState<string | null>(null);
  const [media, setMedia] = useState<MediaFilter>('all');
  const [showHistory, setShowHistory] = useState(false);
  const history = useLiveQuery(() => db.sessions.orderBy('createdAt').reverse().limit(10).toArray(), []);
  const close = () => useSession.getState().set({ setupOpen: false });

  const folders = lib.folders.filter((f) => f.id !== 0 && (lib.byFolder.get(f.id)?.length ?? 0) > 0);
  const scopeName = scope === 0 ? 'your whole collection' : folderDisplayName(lib.folders.find((f) => f.id === scope)?.name ?? '');
  const inputs = useMemo(() => lib.records.map(toMoodInput), [lib.records]);
  const mood = moods.find((m) => m.id === moodId) ?? null;
  const available = useMemo(() => candidatesFor(inputs, scope, mood, media).length, [inputs, scope, mood, media]);
  const scopeTotal = useMemo(() => candidatesFor(inputs, scope, null, media).length, [inputs, scope, media]);
  const short = available < count;

  const start = (fill: boolean) => {
    close();
    startSession(lib, { count: short && !fill ? Math.max(available, 0) : count, scope, scopeName, mood: moodId, fill, media });
  };

  return (
    <Sheet title="Listening session" onClose={close} className="session-setup">
      <p className="small muted">Crate picks records at random for you to play. Records from your last three sessions are left out when there are enough others.</p>

      <div className="setting-row">
        <span className="grow" id="count-label">Number of records</span>
        <div className="stepper" role="group" aria-labelledby="count-label">
          <button className="icon-btn" onClick={() => setCount((c) => Math.max(2, c - 1))} disabled={count <= 2} aria-label="Fewer records"><Minus size={20} aria-hidden /></button>
          <output aria-live="polite">{count}</output>
          <button className="icon-btn" onClick={() => setCount((c) => Math.min(10, c + 1))} disabled={count >= 10} aria-label="More records"><Plus size={20} aria-hidden /></button>
        </div>
      </div>

      <div className="field">
        <span className="label">From</span>
        <div className="chip-row" role="radiogroup" aria-label="Scope">
          <button className="chip" role="radio" aria-checked={scope === 0} onClick={() => setScope(0)}>All</button>
          {folders.map((f) => <button key={f.id} className="chip" role="radio" aria-checked={scope === f.id} onClick={() => setScope(f.id)}>{folderDisplayName(f.name)}</button>)}
        </div>
      </div>

      <div className="field">
        <span className="label">Format</span>
        <div className="chip-row" role="radiogroup" aria-label="Format">
          {([['all', 'All'], ['vinyl', 'Vinyl'], ['cd', 'CD']] as const).map(([v, label]) => (
            <button key={v} className="chip" role="radio" aria-checked={media === v} onClick={() => setMedia(v)}>{label}</button>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="label">Mood (optional)</span>
        <div className="chip-wrap" role="radiogroup" aria-label="Mood">
          <button className="chip" role="radio" aria-checked={moodId === null} onClick={() => setMoodId(null)}>Any mood</button>
          {moods.map((m) => <button key={m.id} className="chip" role="radio" aria-checked={moodId === m.id} onClick={() => setMoodId(m.id)}>{m.label}</button>)}
        </div>
      </div>

      {short && scopeTotal > 0 ? (
        <div className="card stack shortfall" role="status">
          <p>{available === 0 ? 'No records' : `Only ${available} record${available === 1 ? '' : 's'}`} match <strong>{mood?.label ?? 'this'}</strong>{media !== 'all' ? ` on ${media === 'cd' ? 'CD' : 'vinyl'}` : ''} in {scopeName}.</p>
          <div className="row wrap">
            {scopeTotal >= count && <button className="btn primary" onClick={() => start(true)}>Fill the rest from {scope === 0 ? 'everything' : scopeName}</button>}
            {available >= 1 && <button className="btn" onClick={() => start(false)}>Play {available}</button>}
          </div>
        </div>
      ) : (
        <button className="btn primary" disabled={scopeTotal === 0} onClick={() => start(false)}>Start</button>
      )}
      {scopeTotal > 0 && scopeTotal < count && !mood && <p className="small muted">There are only {scopeTotal} records in {scopeName}.</p>}

      {!!history?.length && (
        <details className="session-history" open={showHistory} onToggle={(e) => setShowHistory((e.target as HTMLDetailsElement).open)}>
          <summary>Recent sessions</summary>
          <ul className="list">
            {history.map((h) => (
              <li key={h.id} className="history-item">
                <p className="small"><strong>{formatAddedDate(new Date(h.createdAt).toISOString())}</strong> · {h.scopeName}{h.mood ? ` · ${moods.find((m) => m.id === h.mood)?.label ?? h.mood}` : ''}</p>
                <p className="small muted">{h.records.map((r) => `${r.played ? '✓ ' : ''}${r.artist} – ${r.title}`).join(' · ')}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Sheet>
  );
}
