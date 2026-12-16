import { Canvas } from '@react-three/fiber';
import { useGesture } from '@use-gesture/react';
import { useEffect, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { fitSize } from './rig';
import { FIT, FOV, Scene, cameraDistance, clamp, nearestTurn, worldPerPx } from './Scene';
import { ARM_REST } from './turntable';
import type { DeckState, DeskSetup, InspectorControls, InspectorTextures, Phys, SceneLight, Stage } from './types';

export { FIT } from './Scene';
export { IDLE_DECK } from './types';
export type { DeckState, DeskSetup, InspectorControls, InspectorTextures, SceneLight, Stage } from './types';

const TAU = Math.PI * 2;
export const ZOOM_MIN = 0.7;
export const ZOOM_MAX = 8;
/** Above this zoom one finger pans instead of turning or spinning. */
export const PAN_ZOOM = 1.25;

/**
 * Zoom that makes a disc label of world radius `labelR` fill most of the
 * shorter side of a `w`×`h` view, given the framed size `fit`.
 */
export function labelZoom(labelR: number, fit: number, w: number, h: number): number {
  const d1 = cameraDistance(w, h, fit);
  const pxPerWorld = h / (2 * d1 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
  return clamp((0.78 * Math.min(w, h)) / (2 * labelR * pxPerWorld), 1, ZOOM_MAX);
}

/**
 * Pan that keeps the world point under a pinch's starting focus under the
 * fingers as the zoom changes. Offsets are pixels from the view centre (y down).
 */
export function focalPan(pan0: { x: number; y: number }, o0: { x: number; y: number }, wpp0: number, o: { x: number; y: number }, wpp: number) {
  const px = pan0.x + o0.x * wpp0, py = pan0.y - o0.y * wpp0;
  return { x: px - o.x * wpp, y: py + o.y * wpp };
}

export function Inspector({ tex, reduced, controlsRef, onStage, onReady, onTapEmpty, onGate, onZoom, light = false, scene, deck, setup }: {
  setup?: DeskSetup | null;
  tex: InspectorTextures;
  onGate?: (open: boolean) => void;
  /** Called as the zoom settles, so sharper textures can be loaded when zoomed in. */
  onZoom?: (zoom: number) => void;
  deck?: MutableRefObject<DeckState>;
  light?: boolean;
  scene?: SceneLight | null;
  reduced: boolean;
  controlsRef: MutableRefObject<InspectorControls | null>;
  onStage: (s: Stage) => void;
  onReady: () => void;
  onTapEmpty?: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const phys = useRef<Phys>({
    rotX: 0, rotY: 0, velX: 0, velY: 0, targetX: null, targetY: null, zoom: 1, zoomTarget: 1,
    panX: 0, panY: 0, panTX: 0, panTY: 0, pinching: false,
    s: 0, sVel: 0, sTarget: 0, ins: 0, insVel: 0, insTarget: 0, insFlip: 0, insFlipTarget: 0, spin: 0, spinVel: 0, spinTarget: null, discFlip: 0, discFlipTarget: 0, tilt: 1, reading: false,
    dragging: false, reduced, invalidate: () => undefined,
    deckP: 0, seatP: 0, trayP: 0, camBase: 3, armAngle: ARM_REST, armLift: 1, platterOmega: 0, platterAngle: 0,
    gate: 0, gateTarget: 0, gateEnabled: false, canTakeOut: true,
    screen: { rigX: 0, rigY: 0, rigW: 0, discX: 0, discY: 0, labelR: 0, discR: 0 },
    discWorld: new THREE.Vector3(),
  });
  // Dev builds only: lets browser tests find the label on screen.
  if (import.meta.env.DEV) (window as unknown as { __inspector?: Phys }).__inspector = phys.current;
  phys.current.onGate = onGate;
  phys.current.onZoom = onZoom;
  phys.current.reduced = reduced;
  const fit = fitSize(tex.rig);
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const gesture = useRef<{ mode: 'pending' | 'rotate' | 'slide' | 'spin' | 'gate' | 'gatePending' | 'pan' | null; g0: number; s0: number; lastAngle: number; lastT: number; omega: number; lastTap: number; px0: number; py0: number }>({
    mode: null, g0: 0, s0: 0, lastAngle: 0, lastT: 0, omega: 0, lastTap: 0, px0: 0, py0: 0,
  });

  /** World units per pixel on the subject plane at zoom `z`. */
  const wppAt = (z: number) => {
    const el = wrap.current;
    if (!el) return 0.001;
    return worldPerPx(phys.current.camBase / z, el.clientHeight);
  };
  const clampPan = (v: number) => {
    const r = phys.current.deckP > 0.5 ? 2.4 : fitRef.current * 1.1;
    return clamp(v, -r, r);
  };
  const settleZoom = () => {
    const p = phys.current;
    if (p.zoomTarget < 1) { p.zoomTarget = 1; p.panTX = p.panTY = 0; }
    if (p.zoomTarget < 1.3 && p.reading) p.reading = false;
    p.onZoom?.(p.zoomTarget);
  };

  useEffect(() => {
    const p = phys.current;
    const kick = () => p.invalidate();
    const home = () => { p.zoomTarget = 1; p.panTX = p.panTY = 0; p.reading = false; p.onZoom?.(1); };
    controlsRef.current = {
      flip() {
        p.gateTarget = 0;
        if (p.insTarget > 1) { p.insFlipTarget = p.insFlipTarget === 0 ? Math.PI : 0; kick(); return; }
        if (p.sTarget > 1) { p.discFlipTarget = p.discFlipTarget === 0 ? Math.PI : 0; if (p.reading) p.spinTarget = nearestTurn(p.spin); }
        else { p.velX = p.velY = 0; p.targetX = 0; p.targetY = Math.round(p.rotY / Math.PI) * Math.PI + Math.PI; }
        kick();
      },
      setGatefold(open) {
        if (!p.gateEnabled) return;
        if (open) { p.velX = p.velY = 0; p.targetX = 0; p.targetY = nearestTurn(p.rotY); p.sTarget = 0; home(); }
        p.gateTarget = open ? 1 : 0;
        kick();
      },
      showInsert(on) {
        p.gateTarget = 0;
        p.insFlipTarget = 0;
        if (on) { p.sTarget = 0; p.discFlipTarget = 0; p.velX = p.velY = 0; p.targetX = 0; p.targetY = nearestTurn(p.rotY); p.insTarget = 2; home(); }
        else p.insTarget = 0;
        kick();
      },
      pageInsert() {
        p.insFlipTarget = 0;
        if (p.insTarget > 1) { p.ins = Math.min(p.ins, 1.25); p.insVel = 0; }
        kick();
      },
      toggleRecord() {
        if (!p.canTakeOut) return;
        p.gateTarget = 0;
        p.insTarget = 0;
        if (p.sTarget > 1) { p.sTarget = 0; p.discFlipTarget = 0; home(); }
        else { p.velX = p.velY = 0; p.targetX = 0; p.targetY = nearestTurn(p.rotY); p.sTarget = 2; home(); }
        kick();
      },
      reset() {
        p.velX = p.velY = 0; p.targetX = 0; p.targetY = nearestTurn(p.rotY); p.spinVel = 0; p.discFlipTarget = 0; p.gateTarget = 0;
        home();
        kick();
      },
      readLabel(on) {
        const want = on ?? !p.reading;
        const el = wrap.current;
        if (!want || !el || !p.canTakeOut || p.deckP > 0.5) { home(); kick(); return; }
        p.gateTarget = 0;
        p.velX = p.velY = 0; p.targetX = 0; p.targetY = nearestTurn(p.rotY);
        if (p.sTarget <= 1) p.sTarget = 2;
        p.reading = true;
        p.spinVel = 0;
        p.spinTarget = nearestTurn(p.spin);
        const labelR = tex.rig.disc.label * tex.rig.k;
        p.panTX = p.panTY = 0;
        p.zoomTarget = labelZoom(labelR, fitRef.current, el.clientWidth, el.clientHeight);
        p.onZoom?.(p.zoomTarget);
        kick();
      },
      wake() { kick(); },
      turn(dir) {
        p.velX = p.velY = 0; p.targetX = 0; p.targetY = (p.targetY ?? p.rotY) + (dir * Math.PI) / 4;
        kick();
      },
    };
    return () => { controlsRef.current = null; };
  }, [controlsRef, tex.rig]);

  useGesture(
    {
      onDrag: ({ first, last, tap, touches, xy: [x, y], delta: [dx, dy], movement: [mx, my], velocity: [vx, vy], direction: [dirX, dirY], initial: [ix0, iy0], timeStamp, cancel }) => {
        const p = phys.current;
        const g = gesture.current;
        const el = wrap.current;
        if (!el) return;
        if (p.pinching || touches > 1) { if (g.mode) { p.dragging = false; g.mode = null; } cancel?.(); return; }
        const rect = el.getBoundingClientRect();
        const ix = ix0 - rect.left, iy = iy0 - rect.top, cx = x - rect.left, cy = y - rect.top;
        const deckOn = !!deck?.current.active;
        if (tap) {
          if (timeStamp - g.lastTap < 320) {
            g.lastTap = 0;
            const sc = p.screen;
            const onLabel = !deckOn && p.sTarget > 1 && Math.hypot(cx - sc.discX, cy - sc.discY) < Math.max(sc.labelR * 1.1, 30);
            if (onLabel || p.reading) controlsRef.current?.readLabel(!p.reading);
            else controlsRef.current?.reset();
          } else { g.lastTap = timeStamp; onTapEmpty?.(); }
          return;
        }
        if (first) {
          p.dragging = true;
          p.targetX = p.targetY = null;
          p.spinTarget = null;
          const sc = p.screen;
          const w = sc.rigW, h = sc.rigW * tex.rig.aspect;
          const top = sc.rigY - h / 2;
          const right = sc.rigX + w / 2;
          const facingFront = Math.abs(p.rotX) < 0.45 && Math.abs(p.rotY - nearestTurn(p.rotY)) < 0.5;
          g.px0 = p.panX; g.py0 = p.panY;
          if (p.zoom > PAN_ZOOM) {
            g.mode = 'pan'; // zoomed in: one finger moves the view
          } else if (deckOn) {
            g.mode = 'rotate'; // on the desk: one finger walks the camera around
          } else if (p.insTarget > 1) {
            g.mode = 'rotate'; // an insert is out: turn it in the hand
          } else if (p.gateEnabled && p.sTarget <= 1 && (p.gateTarget > 0 || p.gate > 0.01)) {
            g.mode = 'gate';
            g.g0 = p.gate;
          } else if (p.gateEnabled && p.sTarget <= 1 && facingFront && ix > right - w * 0.3 && ix < right + 24 && iy > top + h * 0.28) {
            g.mode = 'gatePending';
            g.g0 = p.gate;
          } else if (p.sTarget > 1) {
            g.mode = 'spin';
            g.lastAngle = Math.atan2(iy - sc.discY, ix - sc.discX);
            g.lastT = timeStamp;
            g.omega = 0;
            p.spinVel = 0;
          } else if (p.canTakeOut && facingFront && iy > top - 28 && iy < top + h * 0.28 && Math.abs(ix - sc.rigX) < w / 2) {
            g.mode = 'pending';
            g.s0 = p.s;
          } else g.mode = 'rotate';
        }
        if (g.mode === 'pending' && Math.hypot(mx, my) > 8) g.mode = my < 0 && Math.abs(my) > Math.abs(mx) ? 'slide' : 'rotate';
        if (g.mode === 'gatePending' && Math.hypot(mx, my) > 8) {
          if (mx < 0 && Math.abs(mx) > Math.abs(my)) { g.mode = 'gate'; p.targetX = 0; p.targetY = nearestTurn(p.rotY); }
          else g.mode = 'rotate';
        }
        const jacketPx = p.screen.rigW || FIT * Math.min(rect.width, rect.height);
        if (g.mode === 'gate') {
          p.gate = clamp(g.g0 - mx / (jacketPx * (1 + g.g0)), 0, 1);
          p.gateTarget = p.gate;
          if (last) {
            const open = p.gate > 0.4 ? !(vx > 0.4 && dirX > 0) : vx > 0.4 && dirX < 0;
            p.gateTarget = open ? 1 : 0;
            if (open !== g.g0 > 0.5) p.onGate?.(open);
          }
        }

        if (g.mode === 'pan') {
          const wpp = wppAt(p.zoom);
          p.panX = p.panTX = clampPan(g.px0 - mx * wpp);
          p.panY = p.panTY = clampPan(g.py0 + my * wpp);
        } else if (g.mode === 'rotate') {
          p.rotY += dx * 0.0085;
          p.rotX = clamp(p.rotX + dy * 0.0085, -1.35, 1.35);
          if (last) {
            p.velY = p.reduced ? 0 : clamp(vx * dirX * 8.5, -14, 14);
            p.velX = p.reduced ? 0 : clamp(vy * dirY * 8.5, -14, 14);
          }
        } else if (g.mode === 'slide') {
          p.s = clamp(g.s0 + -my / (jacketPx * tex.rig.aspect * 0.95), 0, 1.05);
          p.sTarget = p.s;
          p.sVel = 0;
          if (last) p.sTarget = p.s > 0.38 || (vy > 0.4 && dirY < 0) ? 2 : 0;
        } else if (g.mode === 'spin') {
          const sc = p.screen;
          const a = Math.atan2(cy - sc.discY, cx - sc.discX);
          let d = a - g.lastAngle;
          if (d > Math.PI) d -= TAU;
          if (d < -Math.PI) d += TAU;
          // Screen y points down, so a clockwise finger is a negative rotation about +z.
          p.spin -= d;
          const dt = Math.max(1, timeStamp - g.lastT) / 1000;
          g.omega = g.omega * 0.6 + (-d / dt) * 0.4;
          g.lastAngle = a;
          g.lastT = timeStamp;
          if (last) p.spinVel = p.reduced ? 0 : clamp(g.omega, -40, 40);
        }
        if (last) { p.dragging = false; g.mode = null; }
        p.invalidate();
      },
      onPinch: ({ first, last, origin: [ox, oy], da: [dist], memo }) => {
        const p = phys.current;
        const el = wrap.current;
        if (!el) return memo;
        const rect = el.getBoundingClientRect();
        const o = { x: ox - rect.left - rect.width / 2, y: oy - rect.top - rect.height / 2 };
        type M = { z0: number; pan0: { x: number; y: number }; o0: { x: number; y: number }; d0: number; wpp0: number };
        let m = memo as M | undefined;
        if (first || !m) {
          p.pinching = true;
          p.dragging = false;
          gesture.current.mode = null;
          m = { z0: p.zoom, pan0: { x: p.panX, y: p.panY }, o0: o, d0: Math.max(dist, 1), wpp0: wppAt(p.zoom) };
        }
        const z = clamp(m.z0 * (dist / m.d0), ZOOM_MIN, ZOOM_MAX);
        const pan = focalPan(m.pan0, m.o0, m.wpp0, o, wppAt(z));
        p.zoom = p.zoomTarget = z;
        p.panX = p.panTX = clampPan(pan.x);
        p.panY = p.panTY = clampPan(pan.y);
        if (last) { p.pinching = false; settleZoom(); }
        p.invalidate();
        return m;
      },
    },
    {
      target: wrap,
      eventOptions: { passive: false },
      drag: { filterTaps: true },
    },
  );

  return (
    <div ref={wrap} className="inspector-canvas" style={{ touchAction: 'none' }}>
      <Canvas
        frameloop="demand"
        shadows={{ type: THREE.VSMShadowMap }}
        dpr={[1, 2]}
        camera={{ fov: FOV, near: 0.02, far: 40, position: [0, 0, 3] }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }}
        aria-hidden
      >
        <Scene tex={tex} phys={phys} onStage={onStage} onReady={onReady} shadowOpacity={light ? 0.12 : 0.22} deck={deck} light={scene} setup={setup} />
      </Canvas>
    </div>
  );
}
