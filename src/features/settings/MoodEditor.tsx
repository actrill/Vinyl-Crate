import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MOODS } from '../../config/moods';
import { db } from '../../db/db';
import type { Library } from '../../db/records';
import { matchesMood } from '../../lib/session';
import { useApp } from '../../state/store';
import { saveMoodStyles, toMoodInput, useMoods } from '../session/moods';

/** Choose which Discogs styles count toward each Listening Session mood. Saved on this phone. */
export function MoodEditor({ lib }: { lib: Library }) {
  const back = useApp((s) => s.back);
  const moods = useMoods();
  const overrides = useLiveQuery(async () => (await db.meta.get('moodOverrides'))?.value as Record<string, string[]> | undefined, []);
  const inputs = useMemo(() => lib.records.map(toMoodInput), [lib.records]);
  const allStyles = useMemo(() => [...new Set(lib.records.flatMap((r) => r.styles))].sort(), [lib.records]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  return (
    <div className="screen settings">
      <header className="screen-header">
        <button className="icon-btn" onClick={back} aria-label="Back"><ArrowLeft size={22} aria-hidden /></button>
        <h1>Moods</h1>
      </header>
      <p className="small muted">Each mood is a list of Discogs styles. A record can have several moods. Genres, folder names and holiday titles are matched too (set in src/config/moods.ts).</p>
      <datalist id="style-options">{allStyles.map((s) => <option key={s} value={s} />)}</datalist>
      {moods.map((m) => {
        const count = inputs.filter((r) => matchesMood(r, m)).length;
        const add = () => {
          const v = (drafts[m.id] ?? '').trim();
          if (!v || m.styles.some((s) => s.toLowerCase() === v.toLowerCase())) return;
          void saveMoodStyles(m.id, [...m.styles, v]);
          setDrafts((d) => ({ ...d, [m.id]: '' }));
        };
        return (
          <section key={m.id} className="card stack mood-card" aria-labelledby={`mood-${m.id}`}>
            <div className="row">
              <h2 id={`mood-${m.id}`} className="grow mood-name">{m.label}</h2>
              <span className="small muted">{count} record{count === 1 ? '' : 's'}</span>
            </div>
            <ul className="chip-wrap" aria-label={`Styles for ${m.label}`}>
              {m.styles.length === 0 && <li className="small muted">No styles; matched by genre or folder name.</li>}
              {m.styles.map((s) => (
                <li key={s}><button className="chip removable" onClick={() => void saveMoodStyles(m.id, m.styles.filter((x) => x !== s))} aria-label={`Remove ${s} from ${m.label}`}>{s} <X size={14} aria-hidden /></button></li>
              ))}
            </ul>
            <form className="row" onSubmit={(e) => { e.preventDefault(); add(); }}>
              <input className="input grow" list="style-options" placeholder="Add a style, e.g. Hard Bop" aria-label={`Add a style to ${m.label}`}
                value={drafts[m.id] ?? ''} onChange={(e) => setDrafts((d) => ({ ...d, [m.id]: e.target.value }))} />
              <button className="icon-btn" type="submit" aria-label="Add style"><Plus size={20} aria-hidden /></button>
            </form>
            {overrides?.[m.id] && (
              <button className="link-btn small" onClick={() => void saveMoodStyles(m.id, null)}>
                Reset to {MOODS.find((d) => d.id === m.id)?.styles.join(', ') || 'default'}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}
