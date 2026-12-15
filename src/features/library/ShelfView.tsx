import { motion } from 'framer-motion';
import { forwardRef, useEffect, useRef, useState } from 'react';
import type { RecordView } from '../../db/records';
import { useReducedMotion } from '../../state/hooks';
import { useApp } from '../../state/store';
import { useImageSrc } from '../../ui/Cover';
import { ShelfLine } from '../../ui/ShelfLine';
import { centerSleevePx, ShelfRow, type ShelfRowHandle } from './ShelfRow';

/** Where each filter was left, so switching folders and coming back keeps your place. */
const lastCentre = new Map<number, number>();

function useRowHeight(): number {
  const calc = () => Math.round(Math.min(440, Math.max(240, window.innerHeight * 0.42)));
  const [h, setH] = useState(calc);
  useEffect(() => {
    const on = () => setH(calc());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return h;
}

/** Invisible stand-in at the centred sleeve, so opening a record animates from the shelf into the inspector. */
function HandOff({ r, size, rowHeight }: { r: RecordView; size: number; rowHeight: number }) {
  const src = useImageSrc(r.coverUrl, 'thumb');
  return (
    <motion.div layoutId={`cover-${r.instanceId}`} className="cover shelf-handoff" aria-hidden
      style={{ width: size, height: size, top: (rowHeight - size) / 2, left: `calc(50% - ${size / 2}px)` }}
      transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
      {src && <img src={src} alt="" />}
    </motion.div>
  );
}

/** The picked record leaving the row: a copy at the centre that framer flies into the tray. */
function PickFlight({ r, size, rowHeight }: { r: RecordView; size: number; rowHeight: number }) {
  const src = useImageSrc(r.coverUrl, 'thumb');
  return (
    <motion.div layoutId={`pick-${r.instanceId}`} className="cover pick-flight" aria-hidden
      initial={{ opacity: 0, y: 0 }} animate={{ opacity: 1, y: 24 }} transition={{ duration: 0.35 }}
      style={{ width: size, height: size, top: (rowHeight - size) / 2, left: `calc(50% - ${size / 2}px)` }}>
      {src && <img src={src} alt="" />}
    </motion.div>
  );
}

export const ShelfView = forwardRef<ShelfRowHandle, {
  records: RecordView[]; filterId: number; covered: boolean; wrap?: boolean; caption?: boolean;
  /** A record being lifted into the session tray (a DOM copy flies there from the centre). */
  flyingId?: number | null;
}>(function ShelfView({ records, filterId, covered, wrap = false, caption = true, flyingId = null }, ref) {
  const navigate = useApp((s) => s.navigate);
  const light = useApp((s) => s.settings.theme === 'light');
  const reduced = useReducedMotion();
  const height = useRowHeight();
  const initial = Math.min(lastCentre.get(filterId) ?? 0, Math.max(0, records.length - 1));
  const [center, setCenter] = useState(initial);
  const [opening, setOpening] = useState<number | null>(null);
  const centred = records[Math.min(center, records.length - 1)];
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { if (!covered) setOpening(null); }, [covered]);

  return (
    <div className="shelf-view">
      <div className="shelf-stage" style={{ height }}>
        <ShelfRow
          ref={ref}
          key={filterId}
          records={records}
          initialIndex={initial}
          reduced={reduced}
          paused={covered}
          light={light}
          wrap={wrap}
          height={height}
          onCenterChange={(i) => { setCenter(i); lastCentre.set(filterId, i); }}
          onOpen={(r) => {
            setOpening(r.instanceId);
            navigate({ name: 'record', instanceId: r.instanceId, from: 'shelf' });
          }}
        />
        {centred && !covered && opening === null && !flyingId && <HandOff r={centred} size={centerSleevePx(height)} rowHeight={height} />}
        {flyingId !== null && records.find((r) => r.instanceId === flyingId) && (
          <PickFlight r={records.find((r) => r.instanceId === flyingId)!} size={centerSleevePx(height)} rowHeight={height} />
        )}
        <div className="shelf-floor" aria-hidden />
      </div>
      {caption && centred && (
        <div className="shelf-caption" aria-live="polite">
          <p className="shelf-caption-title ellipsis"><span className="muted">{centred.artist}</span> · {centred.title}</p>
          <ShelfLine r={centred} compact />
        </div>
      )}
    </div>
  );
});
