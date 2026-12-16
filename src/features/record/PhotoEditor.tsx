// Crop and straighten one of your photos before it's tagged. Everything stays on the phone.
import { RotateCw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type Rect = { x: number; y: number; w: number; h: number };
const MIN = 0.08;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Draw `img` turned by quarter turns `q` and straightened by `deg`, scaled so the
 * tilted photo still fills the frame (no empty corners), into a canvas of `w`×`h`.
 */
export function drawStraight(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, q: number, deg: number, w: number, h: number) {
  const a = (deg * Math.PI) / 180;
  const fill = Math.abs(Math.cos(a)) + Math.max(w / h, h / w) * Math.abs(Math.sin(a));
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  ctx.rotate(a + (q * Math.PI) / 2);
  ctx.scale(fill, fill);
  const sideways = q % 2 === 1;
  const dw = sideways ? h : w, dh = sideways ? w : h;
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

/** Size after quarter turns. */
const turned = (img: { width: number; height: number }, q: number) => (q % 2 ? { w: img.height, h: img.width } : { w: img.width, h: img.height });

export function PhotoEditor({ src, onDone, onCancel }: { src: string; onDone: (blob: Blob) => void; onCancel: () => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [q, setQ] = useState(0);
  const [deg, setDeg] = useState(0);
  const [crop, setCrop] = useState<Rect>({ x: 0.04, y: 0.04, w: 0.92, h: 0.92 });
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: 'move' | 'tl' | 'tr' | 'bl' | 'br'; x0: number; y0: number; r0: Rect } | null>(null);

  useEffect(() => {
    const i = new Image();
    i.onload = () => setImg(i);
    i.src = src;
  }, [src]);

  // Preview at screen size.
  useEffect(() => {
    const c = canvas.current, f = frame.current;
    if (!c || !f || !img) return;
    const t = turned(img, q);
    const box = f.getBoundingClientRect();
    const s = Math.min(box.width / t.w, (box.height || 360) / t.h);
    c.width = Math.round(t.w * s * devicePixelRatio);
    c.height = Math.round(t.h * s * devicePixelRatio);
    c.style.width = `${Math.round(t.w * s)}px`;
    c.style.height = `${Math.round(t.h * s)}px`;
    drawStraight(c.getContext('2d')!, img, q, deg, c.width, c.height);
  }, [img, q, deg]);

  const onDown = (mode: NonNullable<typeof drag.current>['mode']) => (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { mode, x0: e.clientX, y0: e.clientY, r0: crop };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current, c = canvas.current;
    if (!d || !c) return;
    const box = c.getBoundingClientRect();
    const dx = (e.clientX - d.x0) / box.width, dy = (e.clientY - d.y0) / box.height;
    const r = { ...d.r0 };
    if (d.mode === 'move') { r.x = clamp(r.x + dx, 0, 1 - r.w); r.y = clamp(r.y + dy, 0, 1 - r.h); }
    else {
      const right = r.x + r.w, bottom = r.y + r.h;
      if (d.mode === 'tl' || d.mode === 'bl') { r.x = clamp(r.x + dx, 0, right - MIN); r.w = right - r.x; }
      if (d.mode === 'tr' || d.mode === 'br') r.w = clamp(r.w + dx, MIN, 1 - r.x);
      if (d.mode === 'tl' || d.mode === 'tr') { r.y = clamp(r.y + dy, 0, bottom - MIN); r.h = bottom - r.y; }
      if (d.mode === 'bl' || d.mode === 'br') r.h = clamp(r.h + dy, MIN, 1 - r.y);
    }
    setCrop(r);
  };
  const onUp = () => { drag.current = null; };

  async function save() {
    if (!img) return;
    setBusy(true);
    const t = turned(img, q);
    const full = document.createElement('canvas');
    const s = Math.min(1, 3000 / Math.max(t.w, t.h));
    full.width = Math.round(t.w * s); full.height = Math.round(t.h * s);
    drawStraight(full.getContext('2d')!, img, q, deg, full.width, full.height);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(crop.w * full.width));
    out.height = Math.max(1, Math.round(crop.h * full.height));
    out.getContext('2d')!.drawImage(full, crop.x * full.width, crop.y * full.height, out.width, out.height, 0, 0, out.width, out.height);
    out.toBlob((b) => { setBusy(false); if (b) onDone(b); }, 'image/jpeg', 0.9);
  }

  const pct = (v: number) => `${v * 100}%`;
  return (
    <div className="photo-editor" role="dialog" aria-modal="true" aria-label="Crop and straighten">
      <header className="row">
        <button className="icon-btn" onClick={onCancel} aria-label="Cancel"><X size={22} aria-hidden /></button>
        <h2 className="grow">Crop and straighten</h2>
        <button className="btn primary" onClick={() => void save()} disabled={!img || busy}>{busy ? 'Saving…' : 'Use photo'}</button>
      </header>
      <div className="pe-frame" ref={frame} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <div className="pe-stage">
          <canvas ref={canvas} />
          <div className="pe-grid" style={{ left: pct(crop.x), top: pct(crop.y), width: pct(crop.w), height: pct(crop.h) }} onPointerDown={onDown('move')}>
            {(['tl', 'tr', 'bl', 'br'] as const).map((k) => (
              <span key={k} className={`pe-handle ${k}`} onPointerDown={onDown(k)} aria-hidden />
            ))}
          </div>
        </div>
      </div>
      <div className="pe-tools">
        <label className="pe-slider">
          <span>Straighten {deg > 0 ? '+' : ''}{deg.toFixed(1)}°</span>
          <input type="range" min={-15} max={15} step={0.5} value={deg} onChange={(e) => setDeg(Number(e.target.value))} aria-label="Straighten angle" />
        </label>
        <button className="icon-btn raised" onClick={() => { setQ((v) => (v + 1) % 4); setCrop({ x: 0.04, y: 0.04, w: 0.92, h: 0.92 }); }} aria-label="Rotate a quarter turn"><RotateCw size={20} aria-hidden /></button>
      </div>
      <p className="small muted pe-hint">Drag the corners to crop to the sleeve, label or insert. The photo stays on this phone.</p>
    </div>
  );
}
