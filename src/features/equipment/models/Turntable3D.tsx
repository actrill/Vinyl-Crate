// Procedural turntables, drawn in millimetres from the catalogue's dimensions.
// Styles: dj-direct (AT-LP120X, SL-1200), belt-minimal, vintage-wood, suitcase.
import { RoundedBox } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { EquipmentModel } from '../catalogue';
import { ARM_REST } from '../../inspector/turntable';
import { deckLayout } from './layout';
import { contactShadowTexture, strobeTexture, type DeckRefs } from './parts';

const ARM_SEG = 48;

/** The tonearm tube in arm space (+x from the pivot to the stylus), S-shaped or straight. */
function armCurve(length: number, sShape: boolean): THREE.Curve<THREE.Vector3> {
  const L = length;
  const pts = sShape
    ? [[-6, 0, 0], [0.22 * L, 0, 0.035 * L], [0.5 * L, 0, -0.03 * L], [0.78 * L, 0, 0.045 * L], [0.9 * L, 0, 0.03 * L]]
    : [[-6, 0, 0], [0.45 * L, 0, 0], [0.86 * L, 0, 0.012 * L], [0.9 * L, 0, 0.022 * L]];
  return new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
}

export function Turntable3D({ model, refs, rpm45 }: { model: EquipmentModel; refs: DeckRefs; rpm45: boolean }) {
  const l = deckLayout(model);
  const f = model.finish;
  const feat = model.features ?? {};
  const style = model.style;
  const { platter: P, arm } = l;
  const plinthTop = P.top - P.thick;
  const sShape = !!feat.sTonearm;
  const tube = useMemo(() => new THREE.TubeGeometry(armCurve(arm!.length, sShape), ARM_SEG, 3.6, 10, false), [arm, sShape]);
  const strobe = useMemo(() => (feat.strobe ? strobeTexture(f.metal) : null), [feat.strobe, f.metal]);
  useEffect(() => () => { tube.dispose(); strobe?.dispose(); }, [tube, strobe]);
  const shadow = contactShadowTexture();

  const body = <meshPhysicalMaterial color={f.body} roughness={0.55 - f.gloss * 0.45} clearcoat={f.gloss} clearcoatRoughness={0.2} metalness={style === 'dj-direct' ? 0.15 : 0.02} />;
  const metal = <meshStandardMaterial color={f.metal} metalness={0.9} roughness={0.28} />;
  const dark = <meshStandardMaterial color="#141416" roughness={0.6} metalness={0.2} />;
  const lamp = (color: string, key: string) => (
    <meshStandardMaterial key={key} color={color} emissive={color} emissiveIntensity={0} roughness={0.4}
      ref={(m) => { if (m && !refs.lamps.includes(m)) refs.lamps.push(m); }} />
  );

  // Stylus drop below the arm tube to the record surface.
  const drop = arm!.y - (P.top + 1.6);
  const front = l.d / 2;

  return (
    <group>
      {/* Contact shadow on the desk. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.6, 0]}>
        <planeGeometry args={[l.w * 1.18, l.d * 1.22]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} opacity={0.85} />
      </mesh>

      {/* Plinth: feet, body and (vintage) a metal top plate. */}
      {style === 'suitcase' ? (
        <>
          <RoundedBox args={[l.w, plinthTop, l.d]} radius={10} smoothness={3} position={[0, plinthTop / 2, 0]} castShadow receiveShadow>{body}</RoundedBox>
          <mesh position={[0, plinthTop + 0.4, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[l.w - 24, l.d - 24]} />
            <meshStandardMaterial color={f.accent} roughness={0.7} />
          </mesh>
          {/* Lid hinged open at the back. */}
          <group position={[0, plinthTop, -l.d / 2]} rotation={[-1.75, 0, 0]}>
            <RoundedBox args={[l.w, 60, l.d]} radius={10} smoothness={3} position={[0, -30, l.d / 2]} castShadow>{body}</RoundedBox>
          </group>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * (l.w / 2 - 70), plinthTop * 0.5, front + 0.6]}>
              <circleGeometry args={[30, 40]} />
              <meshStandardMaterial color="#1a1a1a" roughness={0.9} />
            </mesh>
          ))}
        </>
      ) : (
        <>
          {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => (
            <mesh key={`${sx}${sz}`} position={[sx! * (l.w / 2 - 50), 10, sz! * (l.d / 2 - 50)]} castShadow>
              <cylinderGeometry args={[28, 32, 20, 32]} />
              {dark}
            </mesh>
          ))}
          <RoundedBox args={[l.w, plinthTop - 18, l.d]} radius={style === 'belt-minimal' ? 4 : 8} smoothness={3} position={[0, 18 + (plinthTop - 18) / 2, 0]} castShadow receiveShadow>{body}</RoundedBox>
          {style === 'vintage-wood' && (
            <mesh position={[0, plinthTop + 0.6, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[l.w - 40, l.d - 40]} />
              <meshStandardMaterial color={f.accent} metalness={0.85} roughness={0.35} />
            </mesh>
          )}
        </>
      )}

      {/* Platter, mat, spindle. */}
      <group position={[P.x, 0, P.z]}>
        {style === 'dj-direct' && (
          <mesh position={[0, plinthTop + 1, 0]}>
            <cylinderGeometry args={[P.r + 6, P.r + 6, 2, 96]} />
            {dark}
          </mesh>
        )}
        <group ref={(g) => { refs.platter = g; }}>
          <mesh position={[0, P.top - P.thick / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[P.r, P.r, P.thick - 3, 128, 1, true]} />
            {strobe ? <meshStandardMaterial map={strobe} metalness={0.85} roughness={0.3} side={THREE.DoubleSide} /> : metal}
          </mesh>
          <mesh position={[0, P.top - 2, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <circleGeometry args={[P.r, 96]} />
            <meshStandardMaterial color={style === 'belt-minimal' && f.body === '#f2f1ee' ? '#2b2b2b' : '#111112'} roughness={0.95} />
          </mesh>
          {/* The mat's grooves catch the light a little. */}
          <mesh position={[0, P.top - 1.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[P.r * 0.25, P.r * 0.97, 96, 1]} />
            <meshStandardMaterial color="#1b1b1d" roughness={0.8} transparent opacity={0.6} />
          </mesh>
          <mesh position={[0, P.top + 6, 0]}>
            <cylinderGeometry args={[3.6, 3.6, 16, 16]} />
            <meshStandardMaterial color="#e4e2dc" metalness={0.95} roughness={0.15} />
          </mesh>
        </group>
        {/* Record seat: the disc's centre, record-side up. Scale undoes millimetres. */}
        <object3D ref={(o) => { refs.seat = o; }} position={[0, P.top, 0]} />
        <object3D ref={(o) => { refs.seatAbove = o; }} position={[0, P.top + 70, 0]} />
      </group>

      {/* Tonearm: base, arm rest, cue lever, then the moving arm. */}
      <group position={[arm!.x, plinthTop, arm!.z]}>
        <mesh position={[0, 8, 0]} castShadow>
          <cylinderGeometry args={[30, 32, 16, 40]} />
          {style === 'dj-direct' ? metal : dark}
        </mesh>
        <mesh position={[0, (arm!.y - plinthTop) / 2 + 8, 0]} castShadow>
          <cylinderGeometry args={[11, 13, arm!.y - plinthTop - 6, 24]} />
          {dark}
        </mesh>
        {style === 'dj-direct' && (
          <>
            {/* Height-adjust ring and anti-skate dial. */}
            <mesh position={[0, 20, 0]}><torusGeometry args={[24, 3, 8, 40]} />{metal}</mesh>
            <mesh position={[-26, 10, 34]} castShadow><cylinderGeometry args={[11, 11, 12, 24]} />{metal}</mesh>
          </>
        )}
        {/* Arm rest, where the arm lies when not playing. */}
        <group position={[arm!.length * 0.62 * Math.cos(ARM_REST), 0, -arm!.length * 0.62 * Math.sin(ARM_REST)]}>
          <mesh position={[0, (arm!.y - plinthTop) / 2 - 3, 0]} castShadow>
            <cylinderGeometry args={[4, 5, arm!.y - plinthTop - 6, 12]} />
            {dark}
          </mesh>
        </group>
        {/* Cue lever. */}
        <mesh position={[30, 30, 40]} rotation={[0, 0, 0.2]} castShadow>
          <boxGeometry args={[8, 6, 36]} />
          {metal}
        </mesh>
      </group>
      <group ref={(g) => { refs.armYaw = g; }} position={[arm!.x, arm!.y, arm!.z]}>
        <group ref={(g) => { refs.armPitch = g; }}>
          {/* Gimbal and counterweight behind the pivot. */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[12, 12, 22, 24]} />{metal}</mesh>
          <mesh position={[-52, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[17, 17, 34, 32]} />
            {style === 'dj-direct' ? dark : metal}
          </mesh>
          <mesh position={[-30, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[4, 4, 30, 12]} />{metal}</mesh>
          <mesh geometry={tube} castShadow>{metal}</mesh>
          {/* Headshell with finger lift, cartridge and stylus. */}
          <group position={[arm!.length * 0.9, 0, (sShape ? 0.03 : 0.022) * arm!.length]} rotation={[0, -0.38, 0]}>
            <mesh position={[arm!.length * 0.07, -2, 0]} castShadow>
              <boxGeometry args={[arm!.length * 0.15, 4, 18]} />
              {style === 'dj-direct' ? dark : metal}
            </mesh>
            <mesh position={[arm!.length * 0.07, 0, 14]} rotation={[0, -0.5, 0]}>
              <boxGeometry args={[16, 2, 3]} />
              {metal}
            </mesh>
            <mesh position={[arm!.length * 0.1, -2 - (drop - 4) / 2, 0]} castShadow>
              <boxGeometry args={[18, drop - 6, 15]} />
              <meshStandardMaterial color={style === 'dj-direct' ? '#1d1d20' : '#2a2a2e'} roughness={0.45} />
            </mesh>
            <mesh position={[arm!.length * 0.1 + 8, -drop + 1.2, 0]}>
              <boxGeometry args={[3, 2.4, 2]} />
              <meshStandardMaterial color="#c8a64a" metalness={0.8} roughness={0.3} />
            </mesh>
          </group>
        </group>
      </group>

      {/* Front controls. */}
      {style === 'dj-direct' && (
        <group position={[0, plinthTop, 0]}>
          {/* Start/stop, then 33 and 45. */}
          <RoundedBox args={[46, 6, 34]} radius={2} smoothness={2} position={[-l.w / 2 + 44, 3, front - 34]} castShadow>{metal}</RoundedBox>
          {[0, 1].map((i) => (
            <group key={i} position={[-l.w / 2 + 92 + i * 30, 2.5, front - 30]}>
              <RoundedBox args={[24, 5, 18]} radius={1.5} smoothness={2}>{metal}</RoundedBox>
              <mesh position={[0, 2.7, 6]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[10, 2.4]} />
                {lamp((i === 1) === rpm45 ? '#ff8a2a' : '#2a1a10', `speed${i}`)}
              </mesh>
            </group>
          ))}
          {/* Strobe / target light (pops up at the front left). */}
          {feat.strobe && (
            <group position={[-l.w / 2 + 26, 0, front - 22]}>
              <mesh position={[0, 12, 0]} castShadow><cylinderGeometry args={[10, 10, 24, 24]} />{metal}</mesh>
              <mesh position={[0, 24.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[7, 24]} />
                {lamp('#ff3b1f', 'strobe')}
              </mesh>
            </group>
          )}
          {/* Pitch slider: a long slot, the fader and its scale. */}
          {feat.pitchSlider && (
            <group position={[l.w / 2 - 40, 0.6, front - 110]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[10, 150]} /><meshStandardMaterial color="#050506" roughness={0.9} /></mesh>
              <RoundedBox args={[22, 10, 14]} radius={2} smoothness={2} position={[0, 5, 0]} castShadow>{dark}</RoundedBox>
              <mesh position={[0, 10.2, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[18, 2]} /><meshStandardMaterial color="#e8e8e8" /></mesh>
              <mesh position={[16, 0.2, -60]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[2.4, 12]} />
                {lamp('#3cff6a', 'pitch')}
              </mesh>
            </group>
          )}
          {/* Dust cover hinges at the back. */}
          {feat.dustCover && [-1, 1].map((s) => (
            <RoundedBox key={s} args={[40, 22, 14]} radius={3} smoothness={2} position={[s * (l.w / 2 - 70), 4, -l.d / 2 - 2]} castShadow>{dark}</RoundedBox>
          ))}
        </group>
      )}
      {style !== 'dj-direct' && (
        <group position={[0, plinthTop, 0]}>
          {/* Power / speed control. */}
          {style === 'vintage-wood' ? (
            [0, 1].map((i) => (
              <mesh key={i} position={[-l.w / 2 + 50 + i * 40, 7, front - 40]} castShadow>
                <cylinderGeometry args={[13, 14, 14, 32]} />
                {metal}
              </mesh>
            ))
          ) : (
            <RoundedBox args={[22, 6, 14]} radius={2} smoothness={2} position={[-l.w / 2 + 40, 3, front - 30]} castShadow>{style === 'suitcase' ? metal : dark}</RoundedBox>
          )}
          {feat.dustCover && style !== 'suitcase' && [-1, 1].map((s) => (
            <RoundedBox key={s} args={[34, 16, 12]} radius={3} smoothness={2} position={[s * (l.w / 2 - 70), 4, -l.d / 2 - 2]} castShadow>{dark}</RoundedBox>
          ))}
        </group>
      )}

      {/* Dust cover, propped open on its hinges. */}
      {feat.dustCover && style !== 'suitcase' && (
        <group position={[0, plinthTop + 14, -l.d / 2 - 4]} rotation={[-1.3, 0, 0]}>
          <mesh position={[0, 30, l.d / 2]} renderOrder={2}>
            <boxGeometry args={[l.w - 4, 60, l.d - 6]} />
            <meshPhysicalMaterial color="#dfe3e8" roughness={0.05} transparent opacity={0.07} clearcoat={1} depthWrite={false} envMapIntensity={0.6} />
          </mesh>
        </group>
      )}
    </group>
  );
}
