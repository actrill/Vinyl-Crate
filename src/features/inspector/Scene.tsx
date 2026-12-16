import { Environment, Lightformer, RoundedBox } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { grooveRadius } from '../../lib/groove';
import { CD, cdBodyGeometry, discBodyGeometry, rectGeometry, ringGeometry, sleeveGeometry } from './geometry';
import { fitSize, type RigSpec } from './rig';
import { ARM_REST, DECK, armAngleForRadius } from './turntable';
import type { DeckState, InspectorTextures, Phys, SceneLight, Stage } from './types';
import { IDLE_DECK } from './types';

export const FIT = 0.74;
export const FOV = 32;
const TAU = Math.PI * 2;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

const DECK_TILT = -1.02;
const DECK_SCALE = 0.72;
const _m = new THREE.Matrix4();
const _s = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scl = new THREE.Vector3();
const _id = new THREE.Quaternion();
const _v = new THREE.Vector3();

export const nearestTurn = (a: number, base = 0) => base + Math.round((a - base) / TAU) * TAU;
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOut = (t: number) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };

/** Camera distance that frames `size` world units in FIT of the shorter screen side at zoom 1. */
export function cameraDistance(width: number, height: number, size = 1): number {
  const f = (FIT * Math.min(width, height)) / height;
  return size / (f * 2 * TAN);
}

/** World units per screen pixel on a plane `dist` from the camera. */
export function worldPerPx(dist: number, height: number): number {
  return (2 * dist * TAN) / height;
}

function Turntable({ groupRef, platterRef, armYawRef, armPitchRef, seatRef }: {
  groupRef: React.RefObject<THREE.Group | null>; platterRef: React.RefObject<THREE.Group | null>;
  armYawRef: React.RefObject<THREE.Group | null>; armPitchRef: React.RefObject<THREE.Group | null>; seatRef: React.RefObject<THREE.Object3D | null>;
}) {
  const { plinth, platterOffset: o, platterRadius: R, platterHeight: H, pivot, armLength: L } = DECK;
  return (
    <group ref={groupRef} visible={false}>
      <RoundedBox args={[plinth.w, plinth.h, plinth.d]} radius={0.02} smoothness={3} position={[0, 0, -plinth.d / 2]} castShadow receiveShadow>
        <meshStandardMaterial color="#5A3E2B" roughness={0.5} metalness={0.05} />
      </RoundedBox>
      <group position={[o.x, o.y, 0]}>
        <group ref={platterRef}>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, H / 2]} castShadow>
            <cylinderGeometry args={[R, R, H, 96]} />
            <meshStandardMaterial color="#8d887e" metalness={0.85} roughness={0.32} />
          </mesh>
          <mesh position={[0, 0, H + 0.0004]}>
            <circleGeometry args={[R * 0.97, 96]} />
            <meshStandardMaterial color="#19191a" roughness={0.95} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, H + 0.012]}>
            <cylinderGeometry args={[0.009, 0.009, 0.03, 16]} />
            <meshStandardMaterial color="#d8d2c4" metalness={0.9} roughness={0.2} />
          </mesh>
        </group>
        <object3D ref={seatRef} position={[0, 0, H + 0.0046]} />
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[pivot.x, pivot.y, 0.03]} castShadow>
          <cylinderGeometry args={[0.045, 0.05, 0.06, 32]} />
          <meshStandardMaterial color="#2b2a28" metalness={0.6} roughness={0.4} />
        </mesh>
        <group ref={armYawRef} position={[pivot.x, pivot.y, 0.07]}>
          <group ref={armPitchRef}>
            <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.06, 0, 0]} castShadow>
              <cylinderGeometry args={[0.026, 0.026, 0.05, 24]} />
              <meshStandardMaterial color="#3a3936" metalness={0.7} roughness={0.35} />
            </mesh>
            <mesh rotation={[0, 0, -Math.PI / 2]} position={[L / 2 - 0.02, 0, 0]} castShadow>
              <cylinderGeometry args={[0.006, 0.006, L - 0.04, 12]} />
              <meshStandardMaterial color="#d6d1c5" metalness={0.9} roughness={0.22} />
            </mesh>
            <mesh position={[L - 0.012, 0, -0.016]} rotation={[0, 0, 0.35]} castShadow>
              <boxGeometry args={[0.07, 0.03, 0.012]} />
              <meshStandardMaterial color="#26211c" metalness={0.3} roughness={0.5} />
            </mesh>
            <mesh position={[L, 0, -0.032]}>
              <boxGeometry args={[0.012, 0.012, 0.022]} />
              <meshStandardMaterial color="#B8913E" metalness={0.8} roughness={0.3} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

/** A vinyl record: lathed body, grooved faces and paper labels. */
function VinylDisc({ tex, spec, bodyGeo }: { tex: InspectorTextures; spec: RigSpec; bodyGeo: THREE.BufferGeometry }) {
  const d = spec.disc;
  return (
    <>
      <mesh geometry={bodyGeo} castShadow>
        <meshPhysicalMaterial color="#060607" roughness={0.3} clearcoat={0.3} clearcoatRoughness={0.25} envMapIntensity={0.6} />
      </mesh>
      {(['A', 'B'] as const).map((side) => {
        const g = side === 'A' ? tex.groovesA : tex.groovesB;
        return (
          <group key={side} rotation={[0, side === 'A' ? 0 : Math.PI, 0]}>
            <mesh position={[0, 0, d.half * 0.82 + 0.00025]}>
              <ringGeometry args={[d.grooveIn, d.grooveOut, 160, 1]} />
              <meshPhysicalMaterial
                color="#050506" roughness={0.16} metalness={0} clearcoat={0.2} clearcoatRoughness={0.1} envMapIntensity={0.5}
                normalMap={g.normal} normalScale={new THREE.Vector2(0.55, 0.55)} anisotropy={0.85} anisotropyMap={g.aniso}
              />
            </mesh>
            <mesh position={[0, 0, d.half + 0.0007]}>
              <ringGeometry args={[d.hole, d.label, 96, 1]} />
              <meshStandardMaterial map={side === 'A' ? tex.labelA : tex.labelB} roughness={0.72} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

/** A CD: clear polycarbonate, an iridescent data side and a printed face. */
function CompactDisc({ tex, spec }: { tex: InspectorTextures; spec: RigSpec }) {
  const k = 1 / spec.k;
  const body = useMemo(() => cdBodyGeometry(k), [k]);
  const print = useMemo(() => ringGeometry(CD.clampOuter * k, CD.radius * k - 0.0006), [k]);
  const data = useMemo(() => new THREE.RingGeometry(CD.dataInner * k * 0.92, CD.radius * k - 0.0008, 160, 1), [k]);
  useEffect(() => () => { body.dispose(); print.dispose(); data.dispose(); }, [body, print, data]);
  const h = CD.half;
  return (
    <>
      <mesh geometry={body} castShadow>
        <meshPhysicalMaterial color="#e8ecef" roughness={0.08} metalness={0} transparent opacity={0.38} clearcoat={1} envMapIntensity={0.9} />
      </mesh>
      <mesh geometry={print} position={[0, 0, h + 0.0002]}>
        <meshStandardMaterial map={tex.print ?? tex.labelA} roughness={0.55} transparent alphaTest={0.02} />
      </mesh>
      <mesh geometry={data} position={[0, 0, -h - 0.0002]} rotation={[0, Math.PI, 0]}>
        <meshPhysicalMaterial
          color="#d4d6dc" metalness={1} roughness={0.12} envMapIntensity={1.4}
          iridescence={1} iridescenceIOR={1.75} iridescenceThicknessMinimum={180} iridescenceThicknessMaximum={820}
        />
      </mesh>
    </>
  );
}

const SMOKE = { color: '#f4f6f8', roughness: 0.04, transparent: true, opacity: 0.16, clearcoat: 1, envMapIntensity: 1.2 } as const;

export function Scene({ tex, phys, onStage, onReady, shadowOpacity, deck, light }: {
  light?: SceneLight | null;
  tex: InspectorTextures; shadowOpacity: number; phys: MutableRefObject<Phys>; onStage: (s: Stage) => void; onReady: () => void;
  deck?: MutableRefObject<DeckState>;
}) {
  const { camera, size, invalidate, gl } = useThree();
  const spec = tex.rig;
  const W = 1, H = spec.aspect, D = spec.depth;
  const rig = useRef<THREE.Group>(null);
  const sleeve = useRef<THREE.Group>(null);
  const discPos = useRef<THREE.Group>(null);
  const discTilt = useRef<THREE.Group>(null);
  const discFlip = useRef<THREE.Group>(null);
  const discSpin = useRef<THREE.Group>(null);
  const lastStage = useRef<Stage>('jacket');
  const deckGroup = useRef<THREE.Group>(null);
  const platter = useRef<THREE.Group>(null);
  const armYaw = useRef<THREE.Group>(null);
  const armPitch = useRef<THREE.Group>(null);
  const seat = useRef<THREE.Object3D>(null);
  const wasDeck = useRef(false);
  const hinge = useRef<THREE.Group>(null);
  const gatefold = spec.packaging === 'jacket' && !!(tex.gateLeft || tex.gateRight);
  useEffect(() => { phys.current.gateEnabled = gatefold; if (!gatefold) phys.current.gateTarget = 0; }, [gatefold, phys]);
  useEffect(() => { phys.current.canTakeOut = spec.canTakeOut; }, [spec.canTakeOut, phys]);

  const faceGeo = useMemo(() => rectGeometry(W, H, 0.006), [H]);
  const sleeveGeo = useMemo(() => sleeveGeometry(Math.max(spec.disc.label * 0.94, 0.06)), [spec.disc.label]);
  const bodyGeo = useMemo(() => discBodyGeometry(spec.disc), [spec.disc]);
  const bookletGeo = useMemo(() => rectGeometry(CD.booklet / CD.jewel.w, CD.booklet / CD.jewel.w, 0.004), []);
  const inlayGeo = useMemo(() => rectGeometry(0.97, H * 0.94, 0.003), [H]);
  useEffect(() => () => { for (const g of [faceGeo, sleeveGeo, bodyGeo, bookletGeo, inlayGeo]) g.dispose(); }, [faceGeo, sleeveGeo, bodyGeo, bookletGeo, inlayGeo]);

  useEffect(() => { phys.current.invalidate = invalidate; invalidate(); }, [invalidate, phys]);
  useEffect(() => {
    let raf = requestAnimationFrame(() => { raf = requestAnimationFrame(onReady); });
    return () => cancelAnimationFrame(raf);
  }, [onReady]);
  useEffect(() => { gl.toneMappingExposure = 1.05; }, [gl]);

  useFrame((_, rawDt) => {
    const p = phys.current;
    const dt = Math.min(rawDt, 1 / 30);
    let moving = p.dragging;
    const damp = (v: number, to: number, l: number) => (p.reduced ? to : THREE.MathUtils.damp(v, to, l, dt));

    // Rotation: inertia when free, damped approach when a target is set.
    if (p.targetX !== null || p.targetY !== null) {
      if (p.targetX !== null) p.rotX = damp(p.rotX, p.targetX, 9);
      if (p.targetY !== null) p.rotY = damp(p.rotY, p.targetY, 9);
      const done = (p.targetX === null || Math.abs(p.rotX - p.targetX) < 1e-3) && (p.targetY === null || Math.abs(p.rotY - p.targetY) < 1e-3);
      if (done) {
        if (p.targetX !== null) p.rotX = p.targetX;
        if (p.targetY !== null) p.rotY = p.targetY;
        p.targetX = p.targetY = null;
      } else moving = true;
    } else if (!p.dragging && (Math.abs(p.velX) > 1e-3 || Math.abs(p.velY) > 1e-3)) {
      p.rotX = clamp(p.rotX + p.velX * dt, -1.35, 1.35);
      p.rotY += p.velY * dt;
      const k = Math.exp(-3.2 * dt);
      p.velX *= k; p.velY *= k;
      moving = true;
    }

    // Zoom and pan (pinch, double-tap, Read label).
    if (!p.pinching) {
      if (Math.abs(p.zoom - p.zoomTarget) > 1e-4) { p.zoom = damp(p.zoom, p.zoomTarget, 12); moving = true; } else p.zoom = p.zoomTarget;
      if (Math.abs(p.panX - p.panTX) > 1e-5 || Math.abs(p.panY - p.panTY) > 1e-5) {
        p.panX = damp(p.panX, p.panTX, 12); p.panY = damp(p.panY, p.panTY, 12); moving = true;
      } else { p.panX = p.panTX; p.panY = p.panTY; }
    }

    // Take-out stage: a slightly under-damped spring gives the slide a physical feel.
    if (!p.dragging && (Math.abs(p.s - p.sTarget) > 1e-4 || Math.abs(p.sVel) > 1e-4)) {
      if (p.reduced) { p.s = p.sTarget; p.sVel = 0; }
      else {
        const k = 70, c = 2 * Math.sqrt(k) * 0.82;
        p.sVel += (k * (p.sTarget - p.s) - c * p.sVel) * dt;
        p.s += p.sVel * dt;
      }
      moving = true;
    }

    // Spin slows naturally; Read label turns it upright instead.
    if (p.spinTarget !== null) {
      p.spinVel = 0;
      p.spin = damp(p.spin, p.spinTarget, 7);
      if (Math.abs(p.spin - p.spinTarget) < 1e-3) { p.spin = p.spinTarget; p.spinTarget = null; } else moving = true;
    } else if (!p.dragging && Math.abs(p.spinVel) > 1e-3) {
      p.spin += p.spinVel * dt;
      const decel = 0.18 * Math.sign(p.spinVel) * dt;
      p.spinVel = Math.abs(p.spinVel) < Math.abs(decel) ? 0 : (p.spinVel - decel) * Math.exp(-0.35 * dt);
      moving = true;
    }
    if (Math.abs(p.discFlip - p.discFlipTarget) > 1e-3) { p.discFlip = damp(p.discFlip, p.discFlipTarget, 8); moving = true; } else p.discFlip = p.discFlipTarget;
    const tiltTarget = p.reading ? 0 : 1;
    if (Math.abs(p.tilt - tiltTarget) > 1e-3) { p.tilt = damp(p.tilt, tiltTarget, 8); moving = true; } else p.tilt = tiltTarget;

    // Gatefold: the front cover swings open on its spine.
    if (Math.abs(p.gate - p.gateTarget) > 1e-3) {
      if (!p.dragging) { p.gate = damp(p.gate, p.gateTarget, 6); moving = true; }
    } else p.gate = p.gateTarget;

    // Turntable (vinyl): blend in, swing the arm, spin the platter.
    const d = deck?.current ?? IDLE_DECK;
    const deckOn = d.active && spec.family === 'vinyl';
    if (deckOn && !wasDeck.current) {
      p.velX = p.velY = 0; p.targetX = 0; p.targetY = nearestTurn(p.rotY); p.sTarget = 2; p.zoomTarget = 1; p.panTX = p.panTY = 0; p.gateTarget = 0; p.reading = false;
    }
    wasDeck.current = deckOn;
    if (deckOn) p.discFlipTarget = d.face === 'B' ? Math.PI : 0;
    const deckTarget = deckOn ? 1 : 0;
    if (Math.abs(p.deckP - deckTarget) > 1e-3) { p.deckP = damp(p.deckP, deckTarget, 4.2); moving = true; } else p.deckP = deckTarget;
    const radius = d.u === null ? null : grooveRadius(d.u, spec.trueDisc.grooveIn, spec.trueDisc.grooveOut);
    const wantAngle = radius === null ? ARM_REST : armAngleForRadius(radius) ?? ARM_REST;
    const wantDown = deckOn && d.down && radius !== null;
    const far = Math.abs(p.armAngle - wantAngle) > (p.armLift < 0.1 ? 0.04 : 0.006);
    if (p.reduced) { p.armAngle = wantAngle; p.armLift = wantDown ? 0 : 1; }
    else {
      const liftTarget = far || !wantDown ? 1 : 0;
      if (Math.abs(p.armLift - liftTarget) > 1e-3) { p.armLift = THREE.MathUtils.damp(p.armLift, liftTarget, liftTarget ? 9 : 4.5, dt); moving = true; }
      else p.armLift = liftTarget;
      if (p.armLift > 0.85 || !far) {
        if (Math.abs(p.armAngle - wantAngle) > 1e-4) { p.armAngle = THREE.MathUtils.damp(p.armAngle, wantAngle, far ? 2.6 : 8, dt); moving = true; }
        else p.armAngle = wantAngle;
      } else moving = true;
    }
    const omegaTarget = deckOn && d.spinning && !p.reduced ? DECK.omega : 0;
    if (Math.abs(p.platterOmega - omegaTarget) > 1e-3) { p.platterOmega = THREE.MathUtils.damp(p.platterOmega, omegaTarget, omegaTarget ? 2.2 : 1.1, dt); moving = true; }
    else p.platterOmega = omegaTarget;
    if (p.platterOmega > 0) { p.platterAngle -= p.platterOmega * dt; moving = true; }

    // ---- Apply to the scene ----
    const out = easeOut(Math.min(p.s, 1));
    const t = clamp(p.s - 1, 0, 1.15);
    const tt = clamp(t, 0, 1);
    const g = easeInOut(p.gate);
    const fit = fitSize(spec);
    const camDist = (cameraDistance(size.width, size.height, fit) / p.zoom) * (1 + 0.85 * g);
    camera.position.set(p.panX, p.panY, camDist);
    camera.lookAt(p.panX, p.panY, 0);
    camera.updateMatrixWorld();

    const kind = spec.packaging;
    const cdHinged = kind === 'jewel' || kind === 'digipak';
    if (rig.current) {
      rig.current.scale.setScalar(spec.k);
      rig.current.rotation.set(p.rotX, p.rotY, 0);
      const away = easeOut(p.deckP);
      // Units below are rig units (× k in the world).
      rig.current.position.set((-1.9 * away + 0.5 * g) * spec.k, (-0.62 * t - 0.2 * away) * spec.k * H, (-0.55 * t - 0.4 * away) * spec.k);
    }
    if (hinge.current) {
      if (kind === 'jacket') hinge.current.rotation.y = -Math.PI * 0.985 * g;
      else if (cdHinged) hinge.current.rotation.y = -1.92 * out; // the lid opens about 110°
    }
    if (sleeve.current) {
      sleeve.current.position.y = 1.02 * out * (1 - tt);
      sleeve.current.visible = kind === 'jacket' && p.s > 0.002;
    }
    if (discPos.current) {
      const jy = -0.62 * t * H, jz = -0.55 * t;
      if (kind === 'jacket') {
        // The record follows the inner sleeve out of the top, then lifts free toward the camera.
        const sleeveY = 1.02 * out;
        discPos.current.position.set(0, THREE.MathUtils.lerp(sleeveY, 0, tt) - jy, 0.12 * t - jz);
      } else if (cdHinged) {
        // Lid opens (stage 0–1), then the disc lifts off the tray hub.
        const tray = { x: kind === 'jewel' ? 0.02 : 0.03, z: D * 0.12 };
        discPos.current.position.set(THREE.MathUtils.lerp(tray.x, 0, tt), -jy * tt, THREE.MathUtils.lerp(tray.z, 0.12 * t - jz, tt) + 0.04 * Math.sin(Math.PI * tt));
      } else {
        // Card sleeves and digisleeves: the disc slides out of the right-hand side.
        discPos.current.position.set(THREE.MathUtils.lerp(0.9 * out, 0, tt), -jy * tt, 0.12 * t - jz * tt);
      }
      discPos.current.visible = spec.canTakeOut && (kind !== 'jacket' || p.s > 0.002);
    }
    if (discTilt.current) discTilt.current.rotation.x = -0.32 * tt * p.tilt;
    if (discFlip.current) discFlip.current.rotation.y = p.discFlip;
    if (discSpin.current) discSpin.current.rotation.z = p.spin;

    if (deckGroup.current) {
      const e = easeOut(p.deckP);
      const dg = deckGroup.current;
      dg.visible = p.deckP > 0.002;
      const wpp = worldPerPx(camDist, size.height);
      const scale = DECK_SCALE * fit;
      dg.position.set(p.panX, p.panY - (d.topInset / 2) * wpp - 0.05 * fit - (1 - e) * 2.4 * fit, 0.1 * fit);
      dg.rotation.set(DECK_TILT, 0, 0);
      dg.scale.setScalar(scale);
      if (platter.current) platter.current.rotation.z = p.platterAngle;
      if (armYaw.current) armYaw.current.rotation.z = p.armAngle;
      if (armPitch.current) armPitch.current.rotation.y = -p.armLift * 0.16;
      if (e > 0.001 && discPos.current && rig.current && seat.current) {
        // Move the disc from in front of the sleeve onto the platter, at its true size.
        dg.updateMatrixWorld(true);
        rig.current.updateMatrixWorld(true);
        _m.copy(rig.current.matrixWorld).invert().multiply(seat.current.matrixWorld).multiply(_s.makeScale(spec.k, spec.k, spec.k));
        _m.decompose(_pos, _quat, _scl);
        discPos.current.position.lerp(_pos, e);
        discPos.current.quaternion.slerpQuaternions(_id, _quat, e);
        discPos.current.scale.setScalar(THREE.MathUtils.lerp(1, _scl.x, e));
        if (discTilt.current) discTilt.current.rotation.x *= 1 - e;
        if (discSpin.current && deckOn) discSpin.current.rotation.z = p.spin + p.platterAngle * (d.face === 'B' ? -1 : 1);
      } else if (discPos.current) {
        discPos.current.quaternion.identity();
        discPos.current.scale.setScalar(1);
      }
    }

    // Where things are on screen, for gestures (spin centre, label hit test, sleeve edges).
    if (rig.current && discPos.current) {
      const toPx = (v: THREE.Vector3) => { v.project(camera); return { x: (v.x + 1) / 2 * size.width, y: (1 - v.y) / 2 * size.height }; };
      rig.current.updateMatrixWorld(true);
      rig.current.getWorldPosition(_v);
      const rp = toPx(_v.clone());
      const rigDist = camera.position.distanceTo(_v);
      p.screen.rigX = rp.x; p.screen.rigY = rp.y; p.screen.rigW = spec.k / worldPerPx(rigDist, size.height);
      discPos.current.getWorldPosition(_v);
      const dw = _v.clone();
      const dp = toPx(_v);
      const dDist = camera.position.distanceTo(dw);
      const unit = spec.k * discPos.current.scale.x / worldPerPx(dDist, size.height);
      p.screen.discX = dp.x; p.screen.discY = dp.y; p.screen.labelR = spec.disc.label * unit; p.screen.discR = spec.disc.radius * unit;
      p.discWorld.copy(dw);
    }

    const stage: Stage = p.sTarget > 1 ? 'disc' : 'jacket';
    if (stage !== lastStage.current) { lastStage.current = stage; onStage(stage); }
    p.onFrame?.();
    if (moving) invalidate();
  });

  const cover = <meshStandardMaterial map={tex.front} roughness={0.62} bumpMap={tex.bump} bumpScale={0.25} />;
  const backMat = <meshStandardMaterial map={tex.back ?? undefined} color={tex.back ? '#ffffff' : tex.backColor} roughness={0.66} bumpMap={tex.bump} bumpScale={0.25} />;

  return (
    <>
      <ambientLight intensity={0.3 * (light?.ambient ?? 1)} color={light?.tint ?? '#fff0de'} />
      <hemisphereLight args={[light?.tint ?? '#fff4e6', '#17130f', 0.3]} />
      <spotLight
        position={[-1.3, 1.7, 2.8]} angle={0.6} penumbra={1} intensity={34 * (light?.key ?? 1)} decay={2} color={light?.key ? light.keyColor : '#ffe1bf'}
        castShadow shadow-mapSize={[1024, 1024]} shadow-radius={14} shadow-blurSamples={16} shadow-bias={-0.0006}
      />
      {light?.env ? (
        <Environment map={light.env} environmentIntensity={0.55} />
      ) : (
        <Environment resolution={128} frames={1} environmentIntensity={0.5}>
          <Lightformer form="rect" intensity={2.2} color="#ffe6c8" position={[-3, 2.5, 3]} scale={[4, 1.2, 1]} />
          <Lightformer form="rect" intensity={0.5} color="#dfe6ff" position={[3, -1, 2]} scale={[3, 3, 1]} />
          <Lightformer form="ring" intensity={0.8} color="#ffffff" position={[0, 4, -2]} scale={2} />
        </Environment>
      )}

      <mesh position={[0, 0, -0.5]} receiveShadow>
        <planeGeometry args={[8, 8]} />
        <shadowMaterial transparent opacity={shadowOpacity} />
      </mesh>

      <group ref={rig}>
        {spec.packaging === 'jacket' && (
          <>
            <RoundedBox args={[W - 0.002, H - 0.002, D]} radius={D / 2.2} smoothness={3} castShadow>
              <meshStandardMaterial color={tex.edgeColor} roughness={0.85} bumpMap={tex.bump} bumpScale={0.4} />
            </RoundedBox>
            {gatefold ? (
              <>
                <mesh geometry={faceGeo} position={[0, 0, D / 2 + 0.0004]}>
                  <meshStandardMaterial map={tex.gateRight ?? undefined} color={tex.gateRight ? '#ffffff' : tex.backColor} roughness={0.66} />
                </mesh>
                <group ref={hinge} position={[-W / 2, 0, D / 2 + 0.0012]}>
                  <mesh position={[W / 2, 0, 0.0012]} castShadow>
                    <boxGeometry args={[W - 0.002, H - 0.002, 0.0022]} />
                    <meshStandardMaterial color={tex.edgeColor} roughness={0.85} />
                  </mesh>
                  <mesh geometry={faceGeo} position={[W / 2, 0, 0.0026]}>{cover}</mesh>
                  <mesh geometry={faceGeo} position={[W / 2, 0, -0.0003]} rotation={[0, Math.PI, 0]}>
                    <meshStandardMaterial map={tex.gateLeft ?? undefined} color={tex.gateLeft ? '#ffffff' : tex.backColor} roughness={0.66} />
                  </mesh>
                </group>
              </>
            ) : (
              <mesh geometry={faceGeo} position={[0, 0, D / 2 + 0.0004]}>{cover}</mesh>
            )}
            <mesh geometry={faceGeo} position={[0, 0, -D / 2 - 0.0004]} rotation={[0, Math.PI, 0]}>{backMat}</mesh>
            <group ref={sleeve}>
              {[1, -1].map((side) => (
                <mesh key={side} geometry={sleeveGeo} position={[0, 0, side * (spec.disc.half + 0.0016)]} rotation={[0, side < 0 ? Math.PI : 0, 0]} castShadow>
                  <meshStandardMaterial color="#efe9dd" roughness={0.9} side={THREE.DoubleSide} />
                </mesh>
              ))}
            </group>
          </>
        )}

        {spec.packaging === 'jewel' && (
          <>
            {/* Tray: black plastic with the back inlay behind clear plastic. */}
            <mesh position={[0, 0, -D * 0.22]} castShadow>
              <boxGeometry args={[W * 0.985, H * 0.985, D * 0.5]} />
              <meshStandardMaterial color="#141416" roughness={0.35} metalness={0.1} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0.02, 0, D * 0.06]}>
              <cylinderGeometry args={[0.07, 0.08, D * 0.12, 24]} />
              <meshStandardMaterial color="#1d1d20" roughness={0.3} />
            </mesh>
            <mesh geometry={inlayGeo} position={[0, 0, -D / 2 - 0.0004]} rotation={[0, Math.PI, 0]}>{backMat}</mesh>
            <mesh position={[0, 0, -D * 0.47]}>
              <boxGeometry args={[W, H, D * 0.06]} />
              <meshPhysicalMaterial {...SMOKE} />
            </mesh>
            {/* Hinged clear lid holding the booklet. */}
            <group ref={hinge} position={[-W / 2, 0, D * 0.42]}>
              <mesh position={[W / 2, 0, 0]} castShadow>
                <boxGeometry args={[W, H, D * 0.12]} />
                <meshPhysicalMaterial {...SMOKE} />
              </mesh>
              <mesh geometry={bookletGeo} position={[W / 2 + 0.035, 0, -D * 0.07]}>{cover}</mesh>
              <mesh geometry={bookletGeo} position={[W / 2 + 0.035, 0, -D * 0.075]} rotation={[0, Math.PI, 0]}>
                <meshStandardMaterial map={tex.gateLeft ?? undefined} color={tex.gateLeft ? '#ffffff' : '#eeeae2'} roughness={0.8} />
              </mesh>
            </group>
          </>
        )}

        {spec.packaging === 'digipak' && (
          <>
            <RoundedBox args={[W, H, D * 0.45]} radius={0.004} smoothness={2} position={[0, 0, -D * 0.25]} castShadow>
              <meshStandardMaterial color={tex.edgeColor} roughness={0.85} />
            </RoundedBox>
            <mesh geometry={faceGeo} position={[0, 0, -D * 0.475 - 0.0004]} rotation={[0, Math.PI, 0]}>{backMat}</mesh>
            <mesh position={[0.03, 0, 0]}>
              <boxGeometry args={[W * 0.9, H * 0.94, D * 0.08]} />
              <meshPhysicalMaterial {...SMOKE} opacity={0.35} />
            </mesh>
            <group ref={hinge} position={[-W / 2, 0, D * 0.3]}>
              <mesh position={[W / 2, 0, 0]} castShadow>
                <boxGeometry args={[W, H, D * 0.06]} />
                <meshStandardMaterial color={tex.edgeColor} roughness={0.85} />
              </mesh>
              <mesh geometry={faceGeo} position={[W / 2, 0, D * 0.03 + 0.0004]}>{cover}</mesh>
              <mesh geometry={faceGeo} position={[W / 2, 0, -D * 0.03 - 0.0004]} rotation={[0, Math.PI, 0]}>
                <meshStandardMaterial map={tex.gateLeft ?? undefined} color={tex.gateLeft ? '#ffffff' : tex.backColor} roughness={0.7} />
              </mesh>
            </group>
          </>
        )}

        {(spec.packaging === 'digisleeve' || spec.packaging === 'card') && (
          <>
            <RoundedBox args={[W - 0.002, H - 0.002, D]} radius={D / 2.2} smoothness={3} castShadow>
              <meshStandardMaterial color={tex.edgeColor} roughness={0.85} bumpMap={tex.bump} bumpScale={0.4} />
            </RoundedBox>
            <mesh geometry={faceGeo} position={[0, 0, D / 2 + 0.0004]}>{cover}</mesh>
            <mesh geometry={faceGeo} position={[0, 0, -D / 2 - 0.0004]} rotation={[0, Math.PI, 0]}>{backMat}</mesh>
          </>
        )}

        {(spec.packaging === 'cassette' || spec.packaging === 'case') && (
          <>
            <RoundedBox args={[W, H, D]} radius={0.012} smoothness={3} castShadow>
              <meshPhysicalMaterial color={spec.packaging === 'cassette' ? '#d8dadd' : '#151517'} roughness={0.12} transparent opacity={spec.packaging === 'cassette' ? 0.5 : 1} clearcoat={1} />
            </RoundedBox>
            <mesh geometry={faceGeo} position={[0, 0, D / 2 - 0.004]} scale={[0.94, 0.95, 1]}>
              <meshStandardMaterial map={tex.caseCover ?? tex.front} roughness={0.6} />
            </mesh>
            {spec.packaging === 'cassette' && (
              <mesh position={[0.06, 0, -D * 0.1]}>
                <boxGeometry args={[W * 0.58, H * 0.92, D * 0.55]} />
                <meshStandardMaterial color="#2a2826" roughness={0.5} />
              </mesh>
            )}
            <mesh geometry={faceGeo} position={[0, 0, -D / 2 - 0.0004]} rotation={[0, Math.PI, 0]}>{backMat}</mesh>
          </>
        )}

        <group ref={discPos}>
          <group ref={discTilt}>
            <group ref={discFlip}>
              <group ref={discSpin}>
                {spec.family === 'vinyl' && <VinylDisc tex={tex} spec={spec} bodyGeo={bodyGeo} />}
                {spec.family === 'cd' && <CompactDisc tex={tex} spec={spec} />}
              </group>
            </group>
          </group>
        </group>
      </group>

      <Turntable groupRef={deckGroup} platterRef={platter} armYawRef={armYaw} armPitchRef={armPitch} seatRef={seat} />
    </>
  );
}
