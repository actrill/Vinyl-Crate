import { Environment, Lightformer, RoundedBox } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGesture } from '@use-gesture/react';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { grooveRadius } from '../../lib/groove';
import { DISC, JACKET, discBodyGeometry, jacketFaceGeometry, sleeveGeometry } from './geometry';
import { ARM_REST, DECK, armAngleForRadius } from './turntable';

/** Jacket fills this fraction of the shorter side of the view at zoom 1. */
export const FIT = 0.74;
const FOV = 32;
const TAU = Math.PI * 2;

export interface InspectorTextures {
  front: THREE.Texture;
  back: THREE.Texture | null;
  labelA: THREE.Texture;
  labelB: THREE.Texture;
  groovesA: { normal: THREE.Texture; aniso: THREE.Texture };
  groovesB: { normal: THREE.Texture; aniso: THREE.Texture };
  bump: THREE.Texture;
  edgeColor: string;
  backColor: string;
  /** Inside of a gatefold (left and right panels). Only set when the release is a gatefold and an inside image exists. */
  gateLeft?: THREE.Texture | null;
  gateRight?: THREE.Texture | null;
}

export type Stage = 'jacket' | 'disc';

/**
 * The turntable for track previews. RecordScreen writes to this every time
 * playback changes; the scene animates toward it without re-rendering React.
 */
export interface DeckState {
  active: boolean;
  /** Which face of the disc is up (A, C… = 'A'). */
  face: 'A' | 'B';
  /** Groove position 0–1 (1 = outer edge) the stylus should be at, or null to rest. */
  u: number | null;
  /** Stylus on the record (playing) or lifted (paused). */
  down: boolean;
  spinning: boolean;
  /** Pixels at the top of the view kept clear for the YouTube player card. */
  topInset: number;
}

export const IDLE_DECK: DeckState = { active: false, face: 'A', u: null, down: false, spinning: false, topInset: 0 };

export interface InspectorControls {
  flip(): void;
  toggleRecord(): void;
  reset(): void;
  turn(dir: -1 | 1): void;
  /** Open or close a gatefold sleeve like a book. */
  setGatefold(open: boolean): void;
  /** Re-render after the deck state changed. */
  wake(): void;
}

/** All motion lives in this mutable object so gestures never re-render React. */
interface Phys {
  rotX: number; rotY: number; velX: number; velY: number;
  targetX: number | null; targetY: number | null;
  zoom: number; zoomTarget: number;
  s: number; sVel: number; sTarget: number;
  spin: number; spinVel: number;
  discFlip: number; discFlipTarget: number;
  dragging: boolean;
  reduced: boolean;
  invalidate: () => void;
  deckP: number; armAngle: number; armLift: number; platterOmega: number; platterAngle: number;
  /** Gatefold opening, 0 closed – 1 open flat. */
  gate: number; gateTarget: number; gateEnabled: boolean;
  onGate?: (open: boolean) => void;
}

const DECK_TILT = -1.02;
const DECK_SCALE = 0.72;
const _m = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scl = new THREE.Vector3();
const _id = new THREE.Quaternion();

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
        {/* Platter rim and rubber mat; the spindle turns with it. */}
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
        {/* Where a record sits: on the mat, facing up. */}
        <object3D ref={seatRef} position={[0, 0, H + DISC.half + 0.001]} />
        {/* Tonearm: base, counterweight, arm tube and headshell. */}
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

const nearestTurn = (a: number, base = 0) => base + Math.round((a - base) / TAU) * TAU;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOut = (t: number) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };

function cameraDistance(width: number, height: number): number {
  const f = (FIT * Math.min(width, height)) / height;
  return JACKET.size / (f * 2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
}

function Scene({ tex, phys, onStage, onReady, shadowOpacity, deck }: {
  tex: InspectorTextures; shadowOpacity: number; phys: MutableRefObject<Phys>; onStage: (s: Stage) => void; onReady: () => void;
  deck?: MutableRefObject<DeckState>;
}) {
  const { camera, size, invalidate, gl } = useThree();
  const jacket = useRef<THREE.Group>(null);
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
  const gateHinge = useRef<THREE.Group>(null);
  const gatefold = !!(tex.gateLeft || tex.gateRight);
  useEffect(() => { phys.current.gateEnabled = gatefold; if (!gatefold) phys.current.gateTarget = 0; }, [gatefold, phys]);

  const faceGeo = useMemo(() => jacketFaceGeometry(), []);
  const sleeveGeo = useMemo(() => sleeveGeometry(), []);
  const bodyGeo = useMemo(() => discBodyGeometry(), []);
  useEffect(() => () => { faceGeo.dispose(); sleeveGeo.dispose(); bodyGeo.dispose(); }, [faceGeo, sleeveGeo, bodyGeo]);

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

    // Jacket rotation: inertia when free, damped approach when a target is set.
    if (p.targetX !== null || p.targetY !== null) {
      if (p.targetX !== null) p.rotX = p.reduced ? p.targetX : THREE.MathUtils.damp(p.rotX, p.targetX, 9, dt);
      if (p.targetY !== null) p.rotY = p.reduced ? p.targetY : THREE.MathUtils.damp(p.rotY, p.targetY, 9, dt);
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

    // Zoom.
    if (Math.abs(p.zoom - p.zoomTarget) > 1e-4) {
      p.zoom = p.reduced ? p.zoomTarget : THREE.MathUtils.damp(p.zoom, p.zoomTarget, 12, dt);
      moving = true;
    }

    // Record stage: a slightly under-damped spring gives the slide a physical feel.
    if (!p.dragging && (Math.abs(p.s - p.sTarget) > 1e-4 || Math.abs(p.sVel) > 1e-4)) {
      if (p.reduced) { p.s = p.sTarget; p.sVel = 0; }
      else {
        const k = 70, c = 2 * Math.sqrt(k) * 0.82;
        p.sVel += (k * (p.sTarget - p.s) - c * p.sVel) * dt;
        p.s += p.sVel * dt;
      }
      moving = true;
    }

    // Disc spin slows naturally: drag proportional to speed plus a little friction.
    if (!p.dragging && Math.abs(p.spinVel) > 1e-3) {
      p.spin += p.spinVel * dt;
      const decel = 0.18 * Math.sign(p.spinVel) * dt;
      p.spinVel = Math.abs(p.spinVel) < Math.abs(decel) ? 0 : (p.spinVel - decel) * Math.exp(-0.35 * dt);
      moving = true;
    }
    if (Math.abs(p.discFlip - p.discFlipTarget) > 1e-3) {
      p.discFlip = p.reduced ? p.discFlipTarget : THREE.MathUtils.damp(p.discFlip, p.discFlipTarget, 8, dt);
      moving = true;
    } else p.discFlip = p.discFlipTarget;

    // Gatefold: the front cover swings open on its spine.
    if (!p.dragging || Math.abs(p.gate - p.gateTarget) > 1e-3) {
      if (Math.abs(p.gate - p.gateTarget) > 1e-3) {
        p.gate = p.reduced ? p.gateTarget : THREE.MathUtils.damp(p.gate, p.gateTarget, 6, dt);
        moving = true;
      } else p.gate = p.gateTarget;
    }

    // Turntable: blend in, swing the arm, spin the platter.
    const d = deck?.current ?? IDLE_DECK;
    if (d.active && !wasDeck.current) {
      // Take the record out (if it isn't) and turn the jacket to face front.
      p.velX = p.velY = 0; p.targetX = 0; p.targetY = nearestTurn(p.rotY); p.sTarget = 2; p.zoomTarget = 1; p.gateTarget = 0;
    }
    wasDeck.current = d.active;
    if (d.active) p.discFlipTarget = d.face === 'B' ? Math.PI : 0;
    const deckTarget = d.active ? 1 : 0;
    if (Math.abs(p.deckP - deckTarget) > 1e-3) {
      p.deckP = p.reduced ? deckTarget : THREE.MathUtils.damp(p.deckP, deckTarget, 4.2, dt);
      moving = true;
    } else p.deckP = deckTarget;
    const radius = d.u === null ? null : grooveRadius(d.u, DISC.grooveIn, DISC.grooveOut);
    const wantAngle = radius === null ? ARM_REST : armAngleForRadius(radius) ?? ARM_REST;
    const wantDown = d.active && d.down && radius !== null;
    const far = Math.abs(p.armAngle - wantAngle) > (p.armLift < 0.1 ? 0.04 : 0.006);
    if (p.reduced) { p.armAngle = wantAngle; p.armLift = wantDown ? 0 : 1; }
    else {
      // Lift, swing, then lower, the way a cueing lever does.
      const liftTarget = far || !wantDown ? 1 : 0;
      if (Math.abs(p.armLift - liftTarget) > 1e-3) { p.armLift = THREE.MathUtils.damp(p.armLift, liftTarget, liftTarget ? 9 : 4.5, dt); moving = true; }
      else p.armLift = liftTarget;
      if (p.armLift > 0.85 || !far) {
        if (Math.abs(p.armAngle - wantAngle) > 1e-4) { p.armAngle = THREE.MathUtils.damp(p.armAngle, wantAngle, far ? 2.6 : 8, dt); moving = true; }
        else p.armAngle = wantAngle;
      } else moving = true;
    }
    const omegaTarget = d.active && d.spinning && !p.reduced ? DECK.omega : 0;
    if (Math.abs(p.platterOmega - omegaTarget) > 1e-3) {
      p.platterOmega = THREE.MathUtils.damp(p.platterOmega, omegaTarget, omegaTarget ? 2.2 : 1.1, dt);
      moving = true;
    } else p.platterOmega = omegaTarget;
    if (p.platterOmega > 0) { p.platterAngle -= p.platterOmega * dt; moving = true; }

    // Apply to the scene.
    const out = easeOut(Math.min(p.s, 1));
    const t = clamp(p.s - 1, 0, 1.15);
    const g = easeInOut(p.gate);
    // Pull back so the open spread (twice as wide) still fits.
    camera.position.set(0, 0, (cameraDistance(size.width, size.height) / p.zoom) * (1 + 0.85 * g));
    camera.lookAt(0, 0, 0);
    if (jacket.current) {
      jacket.current.rotation.set(p.rotX, p.rotY, 0);
      const away = easeOut(p.deckP);
      jacket.current.position.set(-1.9 * away + 0.5 * g, -0.62 * t - 0.2 * away, -0.55 * t - 0.4 * away);
    }
    if (gateHinge.current) gateHinge.current.rotation.y = -Math.PI * 0.985 * g;
    if (sleeve.current) {
      sleeve.current.position.y = 1.02 * out * (1 - clamp(t, 0, 1));
      sleeve.current.visible = p.s > 0.002;
    }
    if (discPos.current) {
      // Disc follows the sleeve out of the jacket, then lifts free toward the camera.
      const sleeveY = 1.02 * out;
      const jy = -0.62 * t, jz = -0.55 * t;
      discPos.current.position.set(0, THREE.MathUtils.lerp(sleeveY, 0, clamp(t, 0, 1)) - jy, 0.12 * t - jz);
      discPos.current.visible = p.s > 0.002;
    }
    if (discTilt.current) discTilt.current.rotation.x = -0.32 * clamp(t, 0, 1);
    if (discFlip.current) discFlip.current.rotation.y = p.discFlip;
    if (discSpin.current) discSpin.current.rotation.z = p.spin;

    if (deckGroup.current) {
      const e = easeOut(p.deckP);
      const g = deckGroup.current;
      g.visible = p.deckP > 0.002;
      // Keep the deck below the YouTube card, sliding up from the bottom as it appears.
      const camDist = cameraDistance(size.width, size.height) / p.zoom;
      const worldPerPx = (2 * camDist * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / size.height;
      g.position.set(0, -(d.topInset / 2) * worldPerPx - 0.05 - (1 - e) * 2.4, 0.1);
      g.rotation.set(DECK_TILT, 0, 0);
      g.scale.setScalar(DECK_SCALE);
      if (platter.current) platter.current.rotation.z = p.platterAngle;
      if (armYaw.current) armYaw.current.rotation.z = p.armAngle;
      if (armPitch.current) armPitch.current.rotation.y = -p.armLift * 0.16;
      if (e > 0.001 && discPos.current && jacket.current && seat.current) {
        // Move the disc from its place in front of the jacket onto the platter.
        g.updateMatrixWorld(true);
        jacket.current.updateMatrixWorld(true);
        _m.copy(jacket.current.matrixWorld).invert().multiply(seat.current.matrixWorld);
        _m.decompose(_pos, _quat, _scl);
        discPos.current.position.lerp(_pos, e);
        discPos.current.quaternion.slerpQuaternions(_id, _quat, e);
        discPos.current.scale.setScalar(THREE.MathUtils.lerp(1, _scl.x, e));
        if (discTilt.current) discTilt.current.rotation.x *= 1 - e;
        if (discSpin.current && d.active) discSpin.current.rotation.z = p.spin + p.platterAngle * (d.face === 'B' ? -1 : 1);
      } else if (discPos.current) {
        discPos.current.quaternion.identity();
        discPos.current.scale.setScalar(1);
      }
    }

    const stage: Stage = p.sTarget > 1 ? 'disc' : 'jacket';
    if (stage !== lastStage.current) { lastStage.current = stage; onStage(stage); }
    if (moving) invalidate();
  });

  return (
    <>
      {/* One warm key light, like a lamp in a listening room, plus a faint fill. */}
      <ambientLight intensity={0.3} color="#fff0de" />
      <hemisphereLight args={['#fff4e6', '#17130f', 0.3]} />
      <spotLight
        position={[-1.3, 1.7, 2.8]} angle={0.6} penumbra={1} intensity={34} decay={2} color="#ffe1bf"
        castShadow shadow-mapSize={[1024, 1024]} shadow-radius={14} shadow-blurSamples={16} shadow-bias={-0.0006}
      />
      {/* A subtle, offline environment (no HDR download) for sheen on the vinyl. */}
      <Environment resolution={128} frames={1} environmentIntensity={0.5}>
        <Lightformer form="rect" intensity={2.2} color="#ffe6c8" position={[-3, 2.5, 3]} scale={[4, 1.2, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#dfe6ff" position={[3, -1, 2]} scale={[3, 3, 1]} />
        <Lightformer form="ring" intensity={0.8} color="#ffffff" position={[0, 4, -2]} scale={2} />
      </Environment>

      <mesh position={[0, 0, -0.5]} receiveShadow>
        <planeGeometry args={[8, 8]} />
        <shadowMaterial transparent opacity={shadowOpacity} />
      </mesh>

      <group ref={jacket}>
        <RoundedBox args={[JACKET.size - 0.002, JACKET.size - 0.002, JACKET.depth]} radius={JACKET.depth / 2.2} smoothness={3} castShadow>
          <meshStandardMaterial color={tex.edgeColor} roughness={0.85} bumpMap={tex.bump} bumpScale={0.4} />
        </RoundedBox>
        {gatefold ? (
          <>
            {/* Inside right panel, under the front cover. */}
            <mesh geometry={faceGeo} position={[0, 0, JACKET.depth / 2 + 0.0004]}>
              <meshStandardMaterial map={tex.gateRight ?? undefined} color={tex.gateRight ? '#ffffff' : tex.backColor} roughness={0.66} />
            </mesh>
            {/* The front cover, hinged on the spine (left edge). */}
            <group ref={gateHinge} position={[-JACKET.size / 2, 0, JACKET.depth / 2 + 0.0012]}>
              <mesh position={[JACKET.size / 2, 0, 0.0012]} castShadow>
                <boxGeometry args={[JACKET.size - 0.002, JACKET.size - 0.002, 0.0022]} />
                <meshStandardMaterial color={tex.edgeColor} roughness={0.85} />
              </mesh>
              <mesh geometry={faceGeo} position={[JACKET.size / 2, 0, 0.0026]}>
                <meshStandardMaterial map={tex.front} roughness={0.62} bumpMap={tex.bump} bumpScale={0.25} />
              </mesh>
              <mesh geometry={faceGeo} position={[JACKET.size / 2, 0, -0.0003]} rotation={[0, Math.PI, 0]}>
                <meshStandardMaterial map={tex.gateLeft ?? undefined} color={tex.gateLeft ? '#ffffff' : tex.backColor} roughness={0.66} />
              </mesh>
            </group>
          </>
        ) : (
          <mesh geometry={faceGeo} position={[0, 0, JACKET.depth / 2 + 0.0004]}>
            <meshStandardMaterial map={tex.front} roughness={0.62} bumpMap={tex.bump} bumpScale={0.25} />
          </mesh>
        )}
        <mesh geometry={faceGeo} position={[0, 0, -JACKET.depth / 2 - 0.0004]} rotation={[0, Math.PI, 0]}>
          <meshStandardMaterial map={tex.back ?? undefined} color={tex.back ? '#ffffff' : tex.backColor} roughness={0.66} bumpMap={tex.bump} bumpScale={0.25} />
        </mesh>

        <group ref={sleeve}>
          {[1, -1].map((side) => (
            <mesh key={side} geometry={sleeveGeo} position={[0, 0, side * (DISC.half + 0.0016)]} rotation={[0, side < 0 ? Math.PI : 0, 0]} castShadow>
              <meshStandardMaterial color="#efe9dd" roughness={0.9} side={THREE.DoubleSide} />
            </mesh>
          ))}
        </group>

        <group ref={discPos}>
          <group ref={discTilt}>
            <group ref={discFlip}>
              <group ref={discSpin}>
                <mesh geometry={bodyGeo} castShadow>
                  <meshPhysicalMaterial color="#060607" roughness={0.3} clearcoat={0.3} clearcoatRoughness={0.25} envMapIntensity={0.6} />
                </mesh>
                {(['A', 'B'] as const).map((side) => {
                  const g = side === 'A' ? tex.groovesA : tex.groovesB;
                  return (
                    <group key={side} rotation={[0, side === 'A' ? 0 : Math.PI, 0]}>
                      <mesh position={[0, 0, DISC.half * 0.82 + 0.00025]}>
                        <ringGeometry args={[DISC.grooveIn, DISC.grooveOut, 160, 1]} />
                        <meshPhysicalMaterial
                          color="#050506" roughness={0.16} metalness={0} clearcoat={0.2} clearcoatRoughness={0.1} envMapIntensity={0.5}
                          normalMap={g.normal} normalScale={new THREE.Vector2(0.55, 0.55)}
                          anisotropy={0.85} anisotropyMap={g.aniso}
                        />
                      </mesh>
                      <mesh position={[0, 0, DISC.half + 0.0007]}>
                        <ringGeometry args={[DISC.hole, DISC.label, 96, 1]} />
                        <meshStandardMaterial map={side === 'A' ? tex.labelA : tex.labelB} roughness={0.72} />
                      </mesh>
                    </group>
                  );
                })}
              </group>
            </group>
          </group>
        </group>
      </group>

      <Turntable groupRef={deckGroup} platterRef={platter} armYawRef={armYaw} armPitchRef={armPitch} seatRef={seat} />
    </>
  );
}

export function Inspector({ tex, reduced, controlsRef, onStage, onReady, onTapEmpty, onGate, light = false, deck }: {
  tex: InspectorTextures;
  /** Called when the gatefold opens or closes by gesture. */
  onGate?: (open: boolean) => void;
  deck?: MutableRefObject<DeckState>;
  light?: boolean;
  reduced: boolean;
  controlsRef: MutableRefObject<InspectorControls | null>;
  onStage: (s: Stage) => void;
  onReady: () => void;
  onTapEmpty?: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const phys = useRef<Phys>({
    rotX: 0, rotY: 0, velX: 0, velY: 0, targetX: null, targetY: null, zoom: 1, zoomTarget: 1,
    s: 0, sVel: 0, sTarget: 0, spin: 0, spinVel: 0, discFlip: 0, discFlipTarget: 0, dragging: false, reduced, invalidate: () => undefined,
    deckP: 0, armAngle: ARM_REST, armLift: 1, platterOmega: 0, platterAngle: 0,
    gate: 0, gateTarget: 0, gateEnabled: false,
  });
  phys.current.onGate = onGate;
  phys.current.reduced = reduced;
  const gesture = useRef<{ mode: 'pending' | 'rotate' | 'slide' | 'spin' | 'gate' | 'gatePending' | null; g0: number; s0: number; lastAngle: number; lastT: number; omega: number; lastTap: number }>({
    mode: null, g0: 0, s0: 0, lastAngle: 0, lastT: 0, omega: 0, lastTap: 0,
  });

  useEffect(() => {
    const p = phys.current;
    const kick = () => p.invalidate();
    controlsRef.current = {
      flip() {
        p.gateTarget = 0;
        if (p.sTarget > 1) p.discFlipTarget = p.discFlipTarget === 0 ? Math.PI : 0;
        else { p.velX = p.velY = 0; p.targetX = 0; p.targetY = Math.round(p.rotY / Math.PI) * Math.PI + Math.PI; }
        kick();
      },
      setGatefold(open) {
        if (!p.gateEnabled) return;
        if (open) { p.velX = p.velY = 0; p.targetX = 0; p.targetY = nearestTurn(p.rotY); p.sTarget = 0; p.zoomTarget = 1; }
        p.gateTarget = open ? 1 : 0;
        kick();
      },
      toggleRecord() {
        p.gateTarget = 0;
        if (p.sTarget > 1) { p.sTarget = 0; p.discFlipTarget = 0; }
        else { p.velX = p.velY = 0; p.targetX = 0; p.targetY = nearestTurn(p.rotY); p.sTarget = 2; p.zoomTarget = 1; }
        kick();
      },
      reset() {
        p.velX = p.velY = 0; p.targetX = 0; p.targetY = nearestTurn(p.rotY); p.zoomTarget = 1; p.spinVel = 0; p.discFlipTarget = 0;
        kick();
      },
      wake() { kick(); },
      turn(dir) {
        p.velX = p.velY = 0; p.targetX = 0; p.targetY = (p.targetY ?? p.rotY) + (dir * Math.PI) / 4;
        kick();
      },
    };
    return () => { controlsRef.current = null; };
  }, [controlsRef]);

  useGesture(
    {
      onDrag: ({ first, last, tap, xy: [x, y], delta: [dx, dy], movement: [mx, my], velocity: [vx, vy], direction: [dirX, dirY], initial: [ix, iy], timeStamp }) => {
        const p = phys.current;
        const g = gesture.current;
        const el = wrap.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
        if (deck?.current.active) return; // the turntable isn't draggable
        if (tap) {
          if (timeStamp - g.lastTap < 320) { controlsRef.current?.reset(); g.lastTap = 0; }
          else { g.lastTap = timeStamp; onTapEmpty?.(); }
          return;
        }
        if (first) {
          p.dragging = true;
          p.targetX = p.targetY = null;
          const jacketPx = FIT * Math.min(rect.width, rect.height) * p.zoom;
          const top = cy - jacketPx / 2;
          const facingFront = Math.abs(p.rotX) < 0.45 && Math.abs(p.rotY - nearestTurn(p.rotY)) < 0.5;
          const coverRight = cx + jacketPx / 2;
          if (p.gateEnabled && p.sTarget <= 1 && (p.gateTarget > 0 || p.gate > 0.01)) {
            g.mode = 'gate'; // while open, horizontal drags work the cover
            g.g0 = p.gate;
          } else if (p.gateEnabled && p.sTarget <= 1 && facingFront && ix > coverRight - jacketPx * 0.3 && ix < coverRight + 24 && iy > top + jacketPx * 0.28) {
            g.mode = 'gatePending'; // the cover's free edge: a leftward drag opens it like a book
            g.g0 = p.gate;
          } else if (p.sTarget > 1) {
            g.mode = 'spin';
            g.lastAngle = Math.atan2(iy - cy, ix - cx);
            g.lastT = timeStamp;
            g.omega = 0;
            p.spinVel = 0;
          } else if (facingFront && iy > top - 28 && iy < top + jacketPx * 0.28 && Math.abs(ix - cx) < jacketPx / 2) {
            g.mode = 'pending'; // near the opening: an upward drag pulls the record out
            g.s0 = p.s;
          } else g.mode = 'rotate';
        }
        if (g.mode === 'pending' && Math.hypot(mx, my) > 8) g.mode = my < 0 && Math.abs(my) > Math.abs(mx) ? 'slide' : 'rotate';
        if (g.mode === 'gatePending' && Math.hypot(mx, my) > 8) {
          if (mx < 0 && Math.abs(mx) > Math.abs(my)) { g.mode = 'gate'; p.targetX = 0; p.targetY = nearestTurn(p.rotY); }
          else g.mode = 'rotate';
        }
        if (g.mode === 'gate') {
          const jacketPx = FIT * Math.min(rect.width, rect.height) * p.zoom;
          // The cover's edge travels about one cover-width to open fully.
          p.gate = clamp(g.g0 - mx / (jacketPx * (1 + g.g0)), 0, 1);
          p.gateTarget = p.gate;
          if (last) {
            const open = p.gate > 0.4 ? !(vx > 0.4 && dirX > 0) : vx > 0.4 && dirX < 0;
            p.gateTarget = open ? 1 : 0;
            if (open !== g.g0 > 0.5) p.onGate?.(open);
          }
        }

        if (g.mode === 'rotate') {
          p.rotY += dx * 0.0085;
          p.rotX = clamp(p.rotX + dy * 0.0085, -1.35, 1.35);
          if (last) {
            p.velY = p.reduced ? 0 : clamp(vx * dirX * 8.5, -14, 14);
            p.velX = p.reduced ? 0 : clamp(vy * dirY * 8.5, -14, 14);
          }
        } else if (g.mode === 'slide') {
          const jacketPx = FIT * Math.min(rect.width, rect.height) * p.zoom;
          p.s = clamp(g.s0 + -my / (jacketPx * 0.95), 0, 1.05);
          p.sTarget = p.s;
          p.sVel = 0;
          if (last) p.sTarget = p.s > 0.38 || (vy > 0.4 && dirY < 0) ? 2 : 0;
        } else if (g.mode === 'spin') {
          const a = Math.atan2(y - cy, x - cx);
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
      onPinch: ({ offset: [scale] }) => {
        const p = phys.current;
        p.zoomTarget = clamp(scale, 0.7, 2.6);
        p.invalidate();
      },
    },
    {
      target: wrap,
      eventOptions: { passive: false },
      drag: { filterTaps: true },
      pinch: { scaleBounds: { min: 0.7, max: 2.6 }, from: () => [phys.current.zoomTarget, 0] },
    },
  );

  return (
    <div ref={wrap} className="inspector-canvas" style={{ touchAction: 'none' }}>
      <Canvas
        frameloop="demand"
        shadows={{ type: THREE.VSMShadowMap }}
        dpr={[1, 2]}
        camera={{ fov: FOV, near: 0.05, far: 20, position: [0, 0, 3] }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }}
        aria-hidden
      >
        <Scene tex={tex} phys={phys} onStage={onStage} onReady={onReady} shadowOpacity={light ? 0.12 : 0.22} deck={deck} />
      </Canvas>
    </div>
  );
}
