import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useGesture } from '@use-gesture/react';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { RecordView } from '../../db/records';
import { setShelfTextureListener, shelfTexture } from './shelfTextures';
import { rigSpec } from '../inspector/rig';

// The shelf: one horizontal row of sleeves in 3D, like flipping through a bin.
// One Canvas for the whole row; only records within ±WINDOW of the centre are
// mounted; thumbnails only; frameloop="demand", so nothing renders while the
// row is still.

const WINDOW = 12;
const SIZE = 1; // sleeve width/height
const DEPTH = 0.014;
const FIRST = 0.74; // x offset of the first neighbour from the centre
const STEP = 0.2; // spacing of the rest
const ANGLE = THREE.MathUtils.degToRad(68);
const PX_PER_RECORD = 64; // finger travel to move one record
const FOV = 28;

export interface ShelfRowHandle {
  /** Centre a record (smoothly). */
  center(instanceId: number): void;
  /** Spin rapidly through the row and land on a record. Resolves when settled. */
  spinTo(instanceId: number, ms: number): Promise<void>;
  /** Drop a record out of the row (the caller removes it from `records` afterwards). */
  lift(instanceId: number, ms: number): Promise<void>;
  /** Finish any running spin or lift immediately. */
  skip(): void;
}

interface Motion {
  pos: number; vel: number; target: number | null;
  dragging: boolean;
  spin: { from: number; to: number; t0: number; ms: number; resolve: () => void } | null;
  lift: { id: number; t0: number; ms: number; resolve: () => void } | null;
  liftT: Map<number, number>;
  slots: Map<number, number>;
  goals: Map<number, number>;
  wrap: boolean;
  reduced: boolean;
  invalidate: () => void;
}

const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);

/** Coverflow layout for an offset `d` from the centre (in records). */
export function layout(d: number, reduced: boolean) {
  const a = Math.min(Math.abs(d), 1);
  const s = Math.sign(d);
  if (reduced) return { x: d * (SIZE * 1.08), z: 0, rotY: 0, scale: 1 - 0.06 * a };
  const x = s * (a * FIRST + Math.max(Math.abs(d) - 1, 0) * STEP);
  return { x, z: -a * 0.55 - Math.max(Math.abs(d) - 1, 0) * 0.02, rotY: -s * a * ANGLE, scale: 1.08 - 0.08 * a };
}

function wrapD(d: number, n: number) {
  return ((((d + n / 2) % n) + n) % n) - n / 2;
}

const geo = new THREE.BoxGeometry(SIZE, SIZE, DEPTH);

function Sleeve({ r, motion, index, onTap, light }: { r: RecordView; motion: React.MutableRefObject<Motion>; index: number; onTap: (i: number) => void; light: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const tex = shelfTexture(r.coverUrl);
  // True size against an LP: a jewel case or 7" stands on the bin floor beside the 12" sleeves.
  const dims = useMemo(() => {
    const spec = rigSpec(r.fmt);
    const w = spec.k, h = spec.k * spec.aspect;
    return { w, h, d: Math.max(spec.depth * spec.k, DEPTH) / DEPTH, y: -(SIZE - h) / 2 };
  }, [r.fmt]);
  const mats = useMemo(() => {
    // Non-square cases show a centre crop of the square cover.
    const a = dims.h / dims.w;
    let map = tex;
    if (tex && Math.abs(a - 1) > 0.02) {
      map = tex.clone();
      if (a > 1) { map.repeat.set(1 / a, 1); map.offset.set((1 - 1 / a) / 2, 0); } else { map.repeat.set(1, a); map.offset.set(0, (1 - a) / 2); }
    }
    const edge = new THREE.MeshStandardMaterial({ color: light ? '#cfc6b3' : '#3b3631', roughness: 0.9 });
    const front = new THREE.MeshStandardMaterial({ color: tex ? '#ffffff' : '#5A3E2B', roughness: 0.6, map: map ?? null });
    const back = new THREE.MeshStandardMaterial({ color: '#d9d1c0', roughness: 0.85 });
    return [edge, edge, edge, edge, front, back];
  }, [tex, light, dims]);
  useEffect(() => () => { for (const m of new Set(mats)) { if (m.map && m.map !== tex) m.map.dispose(); m.dispose(); } }, [mats, tex]);

  useFrame(() => {
    const g = ref.current;
    const m = motion.current;
    if (!g) return;
    const slot = m.slots.get(r.instanceId) ?? index;
    const n = m.slots.size || 1;
    const d = m.wrap ? wrapD(slot - m.pos, n) : slot - m.pos;
    const l = layout(d, m.reduced);
    const lift = m.liftT.get(r.instanceId) ?? 0;
    g.visible = Math.abs(d) <= WINDOW + 0.5;
    g.position.set(l.x, -lift * 1.6, l.z + lift * 0.4);
    g.rotation.set(-lift * 0.3, l.rotY, 0);
    g.scale.setScalar(l.scale * (1 - lift * 0.35));
  });

  return (
    <group ref={ref}>
      <mesh geometry={geo} material={mats} scale={[dims.w, dims.h, dims.d]} position={[0, dims.y, 0]} onClick={(e: ThreeEvent<MouseEvent>) => { if (e.delta < 8) { e.stopPropagation(); onTap(index); } }} />
    </group>
  );
}

const CAM_DIST = 0.35 + (SIZE * 1.08 / 0.7) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
/** On-screen size (px) of the centred sleeve in a row of the given height. */
export function centerSleevePx(height: number): number {
  return height * (SIZE * 1.08) / (2 * CAM_DIST * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
}

function Driver({ motion, onCenter, count }: { motion: React.MutableRefObject<Motion>; onCenter: (i: number) => void; count: number }) {
  const { invalidate, camera, size } = useThree();
  const lastCenter = useRef(-1);
  useEffect(() => { motion.current.invalidate = invalidate; invalidate(); }, [invalidate, motion]);
  useEffect(() => {
    setShelfTextureListener(invalidate);
    return () => setShelfTextureListener(null);
  }, [invalidate]);
  useEffect(() => {
    // Fit the centre sleeve to ~70% of the canvas height.
    const cam = camera as THREE.PerspectiveCamera;
    cam.position.set(0, 0, CAM_DIST);
    cam.lookAt(0, 0, 0);
    invalidate();
  }, [camera, size, invalidate]);

  useFrame((_, rawDt) => {
    const m = motion.current;
    const dt = Math.min(rawDt, 1 / 30);
    let moving = m.dragging;
    const now = performance.now();
    const max = Math.max(0, count - 1);

    if (m.spin) {
      const t = Math.min(1, (now - m.spin.t0) / m.spin.ms);
      m.pos = m.spin.from + (m.spin.to - m.spin.from) * easeOutQuart(t);
      moving = true;
      if (t >= 1) { m.pos = m.spin.to; const done = m.spin.resolve; m.spin = null; done(); }
    } else if (!m.dragging) {
      if (m.target === null && Math.abs(m.vel) > 0.01) m.target = Math.round(Math.min(max, Math.max(0, m.pos + m.vel * 0.32)));
      if (m.target !== null) {
        if (m.reduced) {
          m.pos += Math.sign(m.target - m.pos) * Math.min(Math.abs(m.target - m.pos), dt * 14);
          m.vel = 0;
        } else {
          // Critically damped spring: momentum first, then a gentle settle on the target.
          const k = 38, c = 2 * Math.sqrt(k) * 0.95;
          m.vel += (k * (m.target - m.pos) - c * m.vel) * dt;
          m.pos += m.vel * dt;
        }
        if (Math.abs(m.target - m.pos) < 0.001 && Math.abs(m.vel) < 0.01) { m.pos = m.target; m.vel = 0; m.target = null; }
        else moving = true;
      }
    }

    // Close gaps smoothly when records are removed or the list changes.
    for (const [id, slot] of m.slots) {
      const goal = m.goals.get(id);
      if (goal === undefined || Math.abs(goal - slot) < 1e-3) { if (goal !== undefined) m.slots.set(id, goal); continue; }
      m.slots.set(id, m.reduced ? goal : THREE.MathUtils.damp(slot, goal, 10, dt));
      moving = true;
    }
    if (m.lift) {
      const t = Math.min(1, (now - m.lift.t0) / m.lift.ms);
      m.liftT.set(m.lift.id, m.reduced ? t : easeOutQuart(t));
      moving = true;
      if (t >= 1) { const done = m.lift.resolve; m.lift = null; done(); }
    }

    const n = count || 1;
    const c = Math.round(m.wrap ? ((m.pos % n) + n) % n : m.pos);
    if (c !== lastCenter.current) { lastCenter.current = c; onCenter(c); }
    if (moving) invalidate();
  });
  return null;
}

export const ShelfRow = forwardRef<ShelfRowHandle, {
  records: RecordView[];
  initialIndex?: number;
  reduced: boolean;
  paused: boolean;
  light: boolean;
  wrap?: boolean;
  onCenterChange: (index: number) => void;
  onOpen: (r: RecordView) => void;
  height: number;
}>(function ShelfRow({ records, initialIndex = 0, reduced, paused, light, wrap = false, onCenterChange, onOpen, height }, ref) {
  const wrapEl = useRef<HTMLDivElement>(null);
  const motion = useRef<Motion>({
    pos: initialIndex, vel: 0, target: null, dragging: false, spin: null, lift: null, liftT: new Map(), slots: new Map(), goals: new Map(),
    wrap, reduced, invalidate: () => undefined,
  });
  motion.current.reduced = reduced;
  motion.current.wrap = wrap;
  const [center, setCenter] = useState(initialIndex);

  // Keep slot goals in step with the list; new records appear in place.
  useEffect(() => {
    const m = motion.current;
    const goals = new Map(records.map((r, i) => [r.instanceId, i]));
    for (const id of [...m.slots.keys()]) if (!goals.has(id)) { m.slots.delete(id); m.liftT.delete(id); }
    for (const [id, i] of goals) if (!m.slots.has(id)) m.slots.set(id, i);
    m.goals = goals;
    const max = Math.max(0, records.length - 1);
    if (m.pos > max) { m.pos = Math.min(m.pos, max); m.target = max; }
    m.invalidate();
  }, [records]);

  useImperativeHandle(ref, () => ({
    center(id) {
      const i = records.findIndex((r) => r.instanceId === id);
      if (i < 0) return;
      const m = motion.current;
      m.target = i; m.vel = 0; m.invalidate();
    },
    spinTo(id, ms) {
      const i = records.findIndex((r) => r.instanceId === id);
      const m = motion.current;
      if (i < 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const n = records.length;
        // Travel at least ~2 rows' worth (wrapping), so the spin reads as a spin.
        const base = m.wrap ? Math.round(m.pos) : m.pos;
        let to = i;
        if (m.wrap) {
          const ahead = (((i - base) % n) + n) % n;
          to = base + ahead + n * Math.max(1, Math.ceil((24 - ahead) / n));
        }
        m.target = null; m.vel = 0;
        m.spin = { from: m.pos, to, t0: performance.now(), ms: m.reduced ? 1 : ms, resolve: () => { m.pos = i; resolve(); } };
        m.invalidate();
      });
    },
    lift(id, ms) {
      const m = motion.current;
      return new Promise<void>((resolve) => {
        m.lift = { id, t0: performance.now(), ms, resolve };
        m.invalidate();
      });
    },
    skip() {
      const m = motion.current;
      if (m.spin) { m.spin.t0 = -1e9; }
      if (m.lift) { m.lift.t0 = -1e9; }
      m.invalidate();
    },
  }), [records]);

  useGesture({
    onDrag: ({ first, last, delta: [dx], velocity: [vx], direction: [dirX], tap }) => {
      if (tap) return;
      const m = motion.current;
      if (m.spin || m.lift) return;
      if (first) { m.dragging = true; m.target = null; m.vel = 0; }
      const max = Math.max(0, records.length - 1);
      let next = m.pos - dx / PX_PER_RECORD;
      // Rubber-band past the ends.
      if (!m.wrap && (next < 0 || next > max)) next = m.pos - (dx / PX_PER_RECORD) * 0.35;
      m.pos = next;
      if (last) {
        m.dragging = false;
        m.vel = m.reduced ? 0 : -dirX * vx * (1000 / PX_PER_RECORD) * 0.9;
        m.target = m.reduced ? Math.round(Math.min(max, Math.max(0, m.pos))) : null;
        if (!m.reduced && Math.abs(m.vel) < 0.01) m.target = Math.round(Math.min(max, Math.max(0, m.pos)));
        if (!m.reduced && m.target === null) {
          // Clamp momentum at the ends.
          const proj = m.pos + m.vel * 0.32;
          if (proj < 0 || proj > max) m.target = Math.round(Math.min(max, Math.max(0, proj)));
        }
      }
      m.invalidate();
    },
  }, { target: wrapEl, drag: { axis: 'x', filterTaps: true, pointer: { capture: false } }, eventOptions: { passive: true } });

  // Arrow keys for keyboard users.
  const onKey = (e: React.KeyboardEvent) => {
    const m = motion.current;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const step = e.key === 'ArrowRight' ? 1 : -1;
      m.target = Math.min(records.length - 1, Math.max(0, Math.round(m.target ?? m.pos) + step));
      m.invalidate();
    } else if (e.key === 'Enter' && records[center]) onOpen(records[center]!);
  };

  const firstVisible = Math.max(0, center - WINDOW);
  const lastVisible = Math.min(records.length - 1, center + WINDOW);
  const visible: Array<{ r: RecordView; i: number }> = [];
  if (wrap && records.length > 2 * WINDOW + 1) {
    for (let k = -WINDOW; k <= WINDOW; k++) {
      const i = ((center + k) % records.length + records.length) % records.length;
      visible.push({ r: records[i]!, i });
    }
  } else {
    for (let i = wrap ? 0 : firstVisible; i <= (wrap ? records.length - 1 : lastVisible); i++) visible.push({ r: records[i]!, i });
  }

  const tap = (i: number) => {
    const m = motion.current;
    if (m.spin || m.lift) return;
    const n = records.length;
    const c = Math.round(m.wrap ? ((m.pos % n) + n) % n : m.pos);
    if (i === c && Math.abs(m.pos - Math.round(m.pos)) < 0.05) onOpen(records[i]!);
    else {
      // Bring it to the centre first.
      m.vel = 0;
      m.target = m.wrap ? Math.round(m.pos) + wrapD(i - Math.round(m.pos), n) : i;
      m.invalidate();
    }
  };

  return (
    <div ref={wrapEl} className="shelf-row" style={{ height, touchAction: 'pan-y' }} tabIndex={0} onKeyDown={onKey}
      role="listbox" aria-label="Shelf. Swipe or use arrow keys to browse; tap the record in the middle to open it."
      aria-activedescendant={records[center] ? `shelf-${records[center]!.instanceId}` : undefined}>
      <Canvas
        frameloop={paused ? 'never' : 'demand'}
        dpr={[1, 2]}
        camera={{ fov: FOV, near: 0.1, far: 30, position: [0, 0, 4] }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        aria-hidden
      >
        <ambientLight intensity={light ? 1.25 : 1.0} color="#fff3e2" />
        <directionalLight position={[-1.5, 2, 3]} intensity={1.6} color="#ffe6c8" />
        <Driver motion={motion} count={records.length} onCenter={(i) => { setCenter(i); onCenterChange(i); }} />
        {visible.map(({ r, i }) => <Sleeve key={r.instanceId} r={r} index={i} motion={motion} onTap={tap} light={light} />)}
      </Canvas>
      <ul className="sr-only">
        {records.slice(firstVisible, lastVisible + 1).map((r) => (
          <li key={r.instanceId} id={`shelf-${r.instanceId}`} role="option" aria-selected={r === records[center]}>{r.artist}, {r.title}</li>
        ))}
      </ul>
    </div>
  );
});
