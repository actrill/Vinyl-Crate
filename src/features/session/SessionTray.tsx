import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, ChevronUp, FastForward, RotateCcw, Shuffle, Trash2, X, Dices } from 'lucide-react';
import { useCallback, type RefObject } from 'react';
import type { Library } from '../../db/records';
import { useBackHandler } from '../../state/hooks';
import { useApp } from '../../state/store';
import { Cover } from '../../ui/Cover';
import { ShelfLine } from '../../ui/ShelfLine';
import type { ShelfRowHandle } from '../library/ShelfRow';
import { endSession, removePick, reroll, shufflePicks, skipAnimation, startOver, togglePlayed } from './runner';
import { useSession } from './sessionStore';
import { useMoods } from './moods';

export function SessionTray({ lib, shelf, reduced }: { lib: Library; shelf: RefObject<ShelfRowHandle | null>; reduced: boolean }) {
  const a = useSession((s) => s.active);
  const moods = useMoods();
  const navigate = useApp((s) => s.navigate);
  const back = useCallback(() => {
    const s = useSession.getState().active;
    if (!s) return false;
    if (s.expanded) useSession.getState().update(() => ({ expanded: false }));
    else endSession();
    return true;
  }, []);
  useBackHandler(back, !!a);
  if (!a) return null;

  const picking = a.phase === 'picking';
  const shown = a.picks.slice(0, a.revealed);
  const mood = moods.find((m) => m.id === a.config.mood);
  const title = picking ? `Picking ${Math.min(a.revealed + 1, a.picks.length)} of ${a.picks.length}…` : `Your session · ${shown.length} record${shown.length === 1 ? '' : 's'}`;

  return (
    <motion.section className={`session-tray ${a.expanded ? 'expanded' : ''}`} aria-label="Listening session"
      initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 360, damping: 34 }}>
      <header className="row tray-head">
        <div className="grow">
          <p className="tray-title" aria-live="polite">{title}</p>
          <p className="small muted ellipsis">{a.config.scope === 0 ? 'All folders' : a.config.scopeName}{mood ? ` · ${mood.label}` : ''}</p>
        </div>
        {picking
          ? <button className="btn ghost" onClick={() => skipAnimation(shelf.current)}><FastForward size={18} aria-hidden /> Skip animation</button>
          : (
            <button className="icon-btn" onClick={() => useSession.getState().update((s) => ({ expanded: !s.expanded }))} aria-expanded={a.expanded} aria-label={a.expanded ? 'Collapse session' : 'Expand session'}>
              {a.expanded ? <ChevronDown size={22} aria-hidden /> : <ChevronUp size={22} aria-hidden />}
            </button>
          )}
        <button className="icon-btn" onClick={endSession} aria-label="End session"><X size={22} aria-hidden /></button>
      </header>

      {!a.expanded ? (
        <ol className="tray-strip">
          <AnimatePresence initial={false}>
            {shown.map((id) => {
              const r = lib.byInstance.get(id);
              return (
                <motion.li key={id} layout initial={reduced ? { opacity: 0 } : false} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.8 }}>
                  <button className="tray-thumb" onClick={() => useSession.getState().update(() => ({ expanded: true }))} aria-label={r ? `${r.artist}, ${r.title}` : 'Record'}>
                    <Cover url={r?.coverUrl} alt="" fallback={r?.title ?? ''} layoutId={`pick-${id}`} />
                  </button>
                </motion.li>
              );
            })}
            {a.picks.slice(a.revealed).map((id) => <li key={`slot-${id}`} className="tray-slot" aria-hidden />)}
          </AnimatePresence>
        </ol>
      ) : (
        <>
          <ol className="tray-list">
            <AnimatePresence initial={false}>
              {shown.map((id, i) => {
                const r = lib.byInstance.get(id);
                if (!r) return null;
                const played = a.played.includes(id);
                return (
                  <motion.li key={id} layout className={`tray-item ${played ? 'played' : ''}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }}>
                    <button className={`played-check ${played ? 'on' : ''}`} onClick={() => void togglePlayed(lib, id)} role="checkbox" aria-checked={played} aria-label={`Played ${r.title}`}>
                      {played && <Check size={16} aria-hidden />}
                    </button>
                    <button className="tray-open" onClick={() => navigate({ name: 'record', instanceId: id, from: 'other' })} aria-label={`Open ${r.title} by ${r.artist}`}>
                      <Cover url={r.coverUrl} alt="" fallback={r.title} layoutId={`pick-${id}`} className="tray-cover" />
                      <span className="grow">
                        <span className="tray-rtitle ellipsis">{i + 1}. {r.title}</span>
                        <span className="small muted ellipsis">{r.artist}</span>
                        <ShelfLine r={r} compact />
                      </span>
                    </button>
                    <div className="tray-actions">
                      <button className="icon-btn" disabled={!!a.rerolling} onClick={() => void reroll(lib, i, shelf.current, reduced)} aria-label={`Pick something else instead of ${r.title}`}><Dices size={20} aria-hidden /></button>
                      <button className="icon-btn" onClick={() => void removePick(lib, i)} aria-label={`Remove ${r.title}`}><Trash2 size={18} aria-hidden /></button>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ol>
          <div className="row tray-footer">
            <button className="btn" onClick={() => void shufflePicks(lib)} disabled={shown.length < 2}><Shuffle size={18} aria-hidden /> Shuffle order</button>
            <button className="btn" onClick={() => void startOver(lib)}><RotateCcw size={18} aria-hidden /> Start over</button>
          </div>
        </>
      )}
    </motion.section>
  );
}
