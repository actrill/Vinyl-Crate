import { motion } from 'framer-motion';
import { ArrowDownToLine, ArrowLeft, BookOpen, ChevronLeft, ChevronRight, Disc3, FileText, Images, LocateFixed, RefreshCw, RotateCcw, RotateCw, ScanText, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Library, RecordView } from '../../db/records';
import { accessibleAccent, BRASS, extractDominantColor } from '../../lib/color';
import { cachedImage } from '../../lib/imageCache';
import { useBackHandler, useReducedMotion } from '../../state/hooks';
import { useApp } from '../../state/store';
import { useImageSrc } from '../../ui/Cover';
import { FIT, IDLE_DECK, Inspector, type DeckState, type InspectorControls, type Stage } from '../inspector/Inspector';
import { isMockUser } from '../../api/mock/transport';
import { playableTracks, spanForTrack } from '../../lib/groove';
import { isYouTube, NowPlayingBar, PreviewCard } from '../previews/PreviewUI';
import { pausePreview, stopPreview, usePlayer } from '../previews/player';
import { AssignImagesSheet } from './AssignImagesSheet';
import { DetailsSheet } from './DetailsSheet';
import { useInsertTextures, useRecordTextures } from './useRecordTextures';
import { insertSheets, sheetLabel } from '../../lib/inserts';
import { discList } from '../../lib/media';
import { gatefoldState, isGatefold } from '../../lib/gatefold';
import { imageForRole, insertImages } from '../../db/records';
import { useBackground } from '../scene/backgrounds';
import { selectDesk } from '../scene/desks';
import { resolveEquipment } from '../equipment/catalogue';
import './record.css';

const LINER_BG = '#ECE5D5';

export default function RecordScreen({ instanceId, lib, view }: { instanceId: number; lib: Library; view?: RecordView }) {
  const r = view ?? lib.byInstance.get(instanceId);
  const back = useApp((s) => s.back);
  const theme = useApp((s) => s.settings.theme);
  const bgId = useApp((s) => s.settings.background);
  const bg = useBackground(bgId);
  const deskChoice = useApp((s) => s.settings.desk);
  const myTurntable = useApp((s) => s.settings.turntable);
  const myCdPlayer = useApp((s) => s.settings.cdPlayer);
  const setup = useMemo(() => ({
    desk: selectDesk(deskChoice, bgId),
    turntable: resolveEquipment(myTurntable, 'turntable').model,
    cdPlayer: resolveEquipment(myCdPlayer, 'cd').model,
  }), [deskChoice, bgId, myTurntable, myCdPlayer]);
  const reduced = useReducedMotion();
  const [raw, setRaw] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [stage, setStage] = useState<Stage>('jacket');
  const [discSide, setDiscSide] = useState<'A' | 'B'>('A');
  const [assignOpen, setAssignOpen] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const [pick, setPick] = useState(1);
  const [zoomed, setZoomed] = useState(1);
  const controls = useRef<InspectorControls | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const thumb = useImageSrc(r?.coverUrl, 'thumb');
  const username = useApp((s) => s.settings.username);
  const playing = usePlayer((s) => s.now);
  const now = playing && r && playing.releaseId === r.releaseId ? playing : null;
  const [deckOn, setDeckOn] = useState(false);
  const deck = useRef<DeckState>({ ...IDLE_DECK });
  const cardRef = useRef<HTMLDivElement>(null);
  const showCard = isYouTube(now);

  // Only one preview, and only while this record is open.
  useEffect(() => () => stopPreview(), []);
  useEffect(() => { if (now) { setDeckOn(true); setGateOpen(false); } }, [now?.track.index]); // eslint-disable-line react-hooks/exhaustive-deps

  // Drive the turntable from playback.
  const isCd = r?.fmt.family === 'cd';
  const tracks = playableTracks(r?.release?.tracklist, { cd: isCd });
  const disc = now?.track.disc ?? pick;
  useEffect(() => {
    const d = deck.current;
    d.active = deckOn;
    if (now) {
      d.face = now.track.face;
      const span = spanForTrack(tracks, now.track.index);
      const live = now.state === 'playing' || now.state === 'paused' || now.state === 'loading';
      if (span && live) {
        const f = reduced ? 0 : Math.min(1, Math.max(0, now.elapsed / span.length));
        d.u = span.start - f * (span.start - span.end);
      } else d.u = null;
      d.down = now.state === 'playing';
      d.spinning = now.state === 'playing' || now.state === 'loading';
      d.track = live ? now.track.trackNo : undefined;
      d.elapsed = now.elapsed;
    } else { d.u = null; d.down = false; d.spinning = false; d.track = undefined; d.elapsed = 0; }
    d.topInset = showCard ? (cardRef.current?.offsetHeight ?? 0) + 12 : 0;
    controls.current?.wake();
  });

  // Each record gets its own accent from its cover art, checked for contrast.
  useEffect(() => {
    let alive = true;
    if (!r) return;
    void (async () => {
      const src = (await cachedImage(r.coverUrl, 'thumb')) ?? null;
      const c = src ? await extractDominantColor(src) : null;
      if (alive) setRaw(c);
    })();
    return () => { alive = false; };
  }, [r?.coverUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const baseTex = useRecordTextures(r, raw, disc, zoomed > 1.8);
  // Inserts: images tagged Insert, paired front/back; a CD's are a booklet.
  const sheets = useMemo(() => (r ? insertSheets(insertImages(r.release, r.local)) : []), [r]);
  const [insertOut, setInsertOut] = useState(false);
  const [sheet, setSheet] = useState(0);
  const insertTex = useInsertTextures(sheets[Math.min(sheet, sheets.length - 1)] ?? null, (r?.releaseId ?? 0) + 40 + sheet);
  const tex = useMemo(() => (baseTex ? { ...baseTex, insertFront: insertTex?.front ?? null, insertBack: insertTex?.back ?? null } : null), [baseTex, insertTex]);
  const canInsert = sheets.length > 0 && (tex?.rig.packaging === 'jacket' || tex?.rig.family === 'cd');
  const pageTo = (i: number) => { setSheet(i); controls.current?.pageInsert(); };
  const putInsertBack = () => { setInsertOut(false); controls.current?.showInsert(false); };
  const onZoom = useCallback((z: number) => setZoomed(z), []);
  const discs = r ? discList(r.fmt) : [];
  const canTakeOut = tex?.rig.canTakeOut ?? true;
  const noun = isCd ? 'disc' : 'record';
  // Only when the release is a gatefold AND an inside image exists.
  const hasGate = !!(tex?.gateLeft || tex?.gateRight);
  const gate = r ? gatefoldState(
    isGatefold(r.release?.formats, r.release?.notes), r.local?.gatefold,
    (['gatefoldLeft', 'gatefoldRight', 'gatefoldSpread'] as const).some((role) => !!imageForRole(r.release, r.local, role)),
  ) : null;
  useEffect(() => { if (!tex) setReady(false); }, [tex]);
  const onReady = useCallback(() => setReady(true), []);
  // The sheet would cover the video: pause YouTube rather than play it hidden.
  const onSnap = useCallback((open: boolean) => {
    if (open && usePlayer.getState().now?.result?.kind === 'youtube') pausePreview();
  }, []);

  useBackHandler(useCallback(() => { if (assignOpen) { setAssignOpen(false); return true; } return false; }, [assignOpen]));

  if (!r) {
    return (
      <div className="record-screen">
        <header className="record-top"><button className="icon-btn" onClick={back} aria-label="Back"><ArrowLeft size={22} aria-hidden /></button></header>
        <p className="empty">This record is no longer in your collection on Discogs.</p>
      </div>
    );
  }

  const surface = theme === 'light' ? '#E9E2D2' : '#2A2D31';
  const accent = accessibleAccent(raw, surface, theme === 'light' ? '#7A5A1A' : BRASS);
  const linerAccent = accessibleAccent(raw, LINER_BG, '#7A5A1A');
  const side = box ? FIT * Math.min(box.w, box.h) : 0;

  return (
    <motion.div
      className="record-screen"
      style={{ '--accent': accent, '--liner-accent': linerAccent, '--glow': raw ?? BRASS } as React.CSSProperties}
      initial={{ opacity: 0.6 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
    >
      {bg.url && <div className="scene-bg" style={{ backgroundImage: `url(${bg.url})` }} aria-hidden />}
      <div className="record-glow" aria-hidden />
      <header className="record-top">
        <button className="icon-btn raised" onClick={back} aria-label="Back"><ArrowLeft size={22} aria-hidden /></button>
        <div className="grow" />
        {!r.browse && (
          <button className="icon-btn raised" onClick={() => setAssignOpen(true)} aria-label="Images: tag them, find more, or add a photo">
            <Images size={22} aria-hidden />
          </button>
        )}
      </header>

      <div className="stage-area" ref={area}>
        {tex && <Inspector tex={tex} light={theme === 'light'} reduced={reduced} controlsRef={controls} deck={deck} setup={setup} onStage={(st) => { setStage(st); if (st === 'jacket') setDiscSide('A'); if (st === 'disc') setGateOpen(false); }} onReady={onReady} onGate={setGateOpen} onZoom={onZoom} scene={bg.light} />}
        {now && showCard && <div ref={cardRef} className="preview-card-wrap"><PreviewCard now={now} demo={isMockUser(username ?? "")} /></div>}
        {box && (
          <motion.div
            layoutId={`cover-${r.instanceId}`}
            className="cover stage-placeholder"
            style={{ width: side, height: side, left: (box.w - side) / 2, top: (box.h - side) / 2 }}
            animate={{ opacity: ready ? 0 : 1 }}
            exit={{ opacity: 1 }}
            transition={{ layout: { type: 'spring', stiffness: 320, damping: 34 }, opacity: { duration: 0.25, delay: ready ? 0.1 : 0 } }}
            aria-hidden
          >
            {thumb && <img src={thumb} alt="" />}
          </motion.div>
        )}
        <p className="sr-only" aria-live="polite">{stage === 'disc' ? `${isCd ? 'Disc out of its case' : 'Record out of its sleeve'}. Drag in a circle to spin it. Double-tap the label to read it.` : gateOpen ? 'Gatefold open.' : hasGate ? 'Record jacket. Drag to turn it over, or drag the right edge of the cover to the left to open the gatefold.' : 'Record jacket. Drag to turn it over.'}</p>
      </div>

      {deckOn ? (
        <div className="inspector-controls deck-controls" role="toolbar" aria-label={isCd ? 'CD player' : 'Turntable'}>
          {now ? <NowPlayingBar now={now} artist={r.artist} /> : <p className="deck-hint">{isCd ? 'Choose a track in the tracklist to play it.' : 'Choose a track in the tracklist to drop the needle.'}</p>}
          <button className="btn" onClick={() => { stopPreview(); setDeckOn(false); }}><Undo2 size={18} aria-hidden /> Lift off</button>
        </div>
      ) : insertOut ? (
        <div className="inspector-controls" role="toolbar" aria-label="Insert">
          <div className="turn-row insert-pager">
            {sheets.length > 1 && <button className="icon-btn raised" onClick={() => pageTo((sheet - 1 + sheets.length) % sheets.length)} aria-label={isCd ? 'Previous pages' : 'Previous insert'}><ChevronLeft size={22} aria-hidden /></button>}
            <span className="insert-label" aria-live="polite">{sheetLabel(Math.min(sheet, sheets.length - 1), sheets, isCd)}</span>
            {sheets.length > 1 && <button className="icon-btn raised" onClick={() => pageTo((sheet + 1) % sheets.length)} aria-label={isCd ? 'Next pages' : 'Next insert'}><ChevronRight size={22} aria-hidden /></button>}
            {zoomed > 1.02 && <button className="icon-btn raised" onClick={() => controls.current?.reset()} aria-label="Reset the view"><LocateFixed size={20} aria-hidden /></button>}
          </div>
          <button className="btn" onClick={() => controls.current?.flip()}><RefreshCw size={18} aria-hidden /> Turn over</button>
          <button className="btn primary" onClick={putInsertBack}><Undo2 size={18} aria-hidden /> Put back</button>
        </div>
      ) : (
      <div className="inspector-controls" role="toolbar" aria-label="Inspect the record">
        {reduced && stage === 'jacket' && (
          <div className="turn-row">
            <button className="icon-btn raised" onClick={() => controls.current?.turn(-1)} aria-label="Turn left"><RotateCcw size={20} aria-hidden /></button>
            <button className="icon-btn raised" onClick={() => controls.current?.turn(1)} aria-label="Turn right"><RotateCw size={20} aria-hidden /></button>
          </div>
        )}
        {!r.browse && r.fmt.family === 'vinyl' && gate?.needsImage && stage === 'jacket' && (
          <p className="inside-prompt">No inside image yet. <button onClick={() => setAssignOpen(true)}>Find one or add a photo</button></p>
        )}
        {hasGate && stage === 'jacket' && (
          <button className="btn" aria-pressed={gateOpen} onClick={() => { controls.current?.setGatefold(!gateOpen); setGateOpen(!gateOpen); }}>
            <BookOpen size={18} aria-hidden /> {gateOpen ? 'Close gatefold' : 'Open gatefold'}
          </button>
        )}
        {discs.length > 1 && stage === 'jacket' && (
          <div className="disc-pick" role="radiogroup" aria-label={r.fmt.boxSet ? 'Which disc to take out of the box set' : 'Which disc to take out'}>
            {discs.map((d) => (
              <button key={d.index} role="radio" aria-checked={pick === d.index} className="chip" onClick={() => setPick(d.index)}>{d.label}</button>
            ))}
          </div>
        )}
        {(stage === 'disc' || zoomed > 1.02) && (
          <div className="turn-row">
            {stage === 'disc' && (
              <button className="icon-btn raised" onClick={() => controls.current?.readLabel()} aria-label={isCd ? 'Read the disc' : 'Read the label'}><ScanText size={20} aria-hidden /></button>
            )}
            {zoomed > 1.02 && <button className="icon-btn raised" onClick={() => controls.current?.reset()} aria-label="Reset the view"><LocateFixed size={20} aria-hidden /></button>}
          </div>
        )}
        <button className="btn" onClick={() => { setGateOpen(false); if (stage === 'disc') setDiscSide((d) => (d === 'A' ? 'B' : 'A')); controls.current?.flip(); }}>
          <RefreshCw size={18} aria-hidden /> {stage === 'disc' ? (isCd ? (discSide === 'A' ? 'Show shiny side' : 'Show printed side') : `Flip to side ${discSide === 'A' ? 'B' : 'A'}`) : 'Flip over'}
        </button>
        {canInsert && stage === 'jacket' && (
          <button className="btn" onClick={() => { setGateOpen(false); setSheet(0); setInsertOut(true); controls.current?.showInsert(true); }}>
            <FileText size={18} aria-hidden /> Inserts
          </button>
        )}
        {canTakeOut && (
          <button className="btn" onClick={() => { setGateOpen(false); setDeckOn(true); }}>
            <ArrowDownToLine size={18} aria-hidden /> {isCd ? 'Place in player' : 'Place on turntable'}
          </button>
        )}
        {canTakeOut && (
          <button className="btn primary" onClick={() => { setGateOpen(false); setDiscSide('A'); controls.current?.toggleRecord(); }}>
            {stage === 'disc' ? <><Undo2 size={18} aria-hidden /> Put back</> : <><Disc3 size={18} aria-hidden /> Take out {noun}{discs.length > 1 ? ` ${pick}` : ''}</>}
          </button>
        )}
      </div>
      )}

      <DetailsSheet r={r} lib={lib} onSnap={onSnap} />
      {assignOpen && <AssignImagesSheet r={r} onClose={() => setAssignOpen(false)} />}
    </motion.div>
  );
}
