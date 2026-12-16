// Procedural CD players, in millimetres: front-loader (Marantz, Yamaha), slim
// (TEAC), top-loader and portable. The tray or lid opens; the display shows the
// track number and elapsed time.
import { RoundedBox } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { EquipmentModel } from '../catalogue';
import { deckLayout } from './layout';
import { contactShadowTexture, displayTexture, type DeckRefs } from './parts';

export function CdPlayer3D({ model, refs }: { model: EquipmentModel; refs: DeckRefs }) {
  const l = deckLayout(model);
  const f = model.finish;
  const lo = l.loader!;
  const style = model.style;
  const display = useMemo(() => displayTexture(model.features?.display ?? 'vfd'), [model.features?.display]);
  useEffect(() => { refs.display = display; return () => { display.tex.dispose(); if (refs.display === display) refs.display = null; }; }, [display, refs]);
  const tray = useRef<THREE.Group>(null);
  useEffect(() => {
    refs.setTray = (p) => {
      const g = tray.current;
      if (!g) return;
      if (lo.kind === 'tray') g.position.z = lo.at.z + lo.travel * p;
      else g.rotation.x = -(lo.kind === 'lid' ? 1.45 : lo.travel) * p;
    };
    refs.setTray(0);
    return () => { refs.setTray = null; };
  }, [refs, lo]);
  const shadow = contactShadowTexture();

  const body = <meshPhysicalMaterial color={f.body} roughness={0.5 - f.gloss * 0.35} metalness={0.35} clearcoat={f.gloss * 0.6} />;
  const fascia = <meshStandardMaterial color={f.accent} roughness={0.35} metalness={0.7} />;
  const metal = <meshStandardMaterial color={f.metal} metalness={0.9} roughness={0.25} />;
  const black = <meshStandardMaterial color="#0b0b0c" roughness={0.7} />;
  const front = l.d / 2;
  const seat = (
    <>
      <object3D ref={(o) => { refs.seat = o; }} position={[lo.seat.x, lo.seat.y, lo.seat.z]} />
      <object3D ref={(o) => { refs.seatAbove = o; }} position={[lo.seat.x, lo.seat.y + 40, lo.seat.z]} />
    </>
  );
  const screen = (w: number, h: number) => (
    <mesh>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={display.tex} toneMapped={false} />
    </mesh>
  );

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.6, 0]}>
        {style === 'portable' ? <circleGeometry args={[l.w * 0.62, 48]} /> : <planeGeometry args={[l.w * 1.15, l.d * 1.2]} />}
        <meshBasicMaterial map={shadow} transparent depthWrite={false} opacity={0.8} />
      </mesh>

      {(style === 'front-loader' || style === 'slim') && (() => {
        const feet = style === 'slim' ? 6 : 12;
        const bh = l.h - feet;
        const trayW = 146, trayD = 150, trayH = 9;
        const dispW = style === 'slim' ? 84 : 130, dispH = style === 'slim' ? 18 : 30;
        const dispX = style === 'slim' ? 0 : l.w / 2 - 120;
        const dispY = style === 'slim' ? feet + bh * 0.32 : feet + bh * 0.62;
        return (
          <>
            {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => (
              <mesh key={`${sx}${sz}`} position={[sx! * (l.w / 2 - 40), feet / 2, sz! * (l.d / 2 - 40)]}>
                <cylinderGeometry args={[18, 20, feet, 24]} />
                {black}
              </mesh>
            ))}
            <RoundedBox args={[l.w, bh, l.d - 6]} radius={3} smoothness={2} position={[0, feet + bh / 2, -3]} castShadow receiveShadow>{body}</RoundedBox>
            <RoundedBox args={[l.w, bh, 10]} radius={3} smoothness={2} position={[0, feet + bh / 2, front - 5]} castShadow>{fascia}</RoundedBox>
            {/* Tray slot, then the tray that slides out of it. */}
            <mesh position={[lo.at.x, lo.at.y, front + 0.3]}>
              <planeGeometry args={[trayW + 6, trayH + 6]} />
              {black}
            </mesh>
            <group ref={tray} position={[lo.at.x, lo.at.y, lo.at.z]}>
              <mesh position={[0, -trayH / 2, 0]} castShadow receiveShadow>
                <boxGeometry args={[trayW, trayH, trayD]} />
                <meshStandardMaterial color="#141416" roughness={0.55} metalness={0.1} />
              </mesh>
              <mesh position={[0, 0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[40, 61, 64]} />
                <meshStandardMaterial color="#0a0a0b" roughness={0.8} />
              </mesh>
              <mesh position={[0, 0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[14, 32]} />
                <meshStandardMaterial color="#0a0a0b" roughness={0.8} />
              </mesh>
              {seat}
            </group>
            {/* Display. */}
            <group position={[dispX, dispY, front + 0.4]}>
              <mesh position={[0, 0, -0.1]}><planeGeometry args={[dispW + 8, dispH + 8]} />{black}</mesh>
              {screen(dispW, dispH)}
            </group>
            {/* Power, transport buttons and a volume knob. */}
            <mesh position={[-l.w / 2 + (style === 'slim' ? 14 : 30), style === 'slim' ? feet + bh * 0.75 : feet + bh * 0.3, front + 1]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[6, 6, 4, 20]} />{metal}</mesh>
            {(style === 'slim' ? [-80, -62, 62, 80] : [-40, -20, 0, 20, 40]).map((x) => (
              <RoundedBox key={x} args={[style === 'slim' ? 12 : 16, 6, 4]} radius={1.5} smoothness={2}
                position={[style === 'slim' ? x : lo.at.x + x, style === 'slim' ? dispY : lo.at.y - 22, front + 1.5]}>
                {metal}
              </RoundedBox>
            ))}
            {style === 'front-loader' && (
              <mesh position={[l.w / 2 - 50, feet + bh * 0.3, front + 7]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[16, 17, 12, 40]} />
                {metal}
              </mesh>
            )}
          </>
        );
      })()}

      {style === 'top-loader' && (
        <>
          <RoundedBox args={[l.w, l.h, l.d]} radius={6} smoothness={3} position={[0, l.h / 2, 0]} castShadow receiveShadow>{body}</RoundedBox>
          <mesh position={[lo.at.x, l.h + 0.4, lo.at.z]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[66, 64]} />
            {black}
          </mesh>
          <group position={[lo.at.x, l.h, lo.at.z]}>{seat}</group>
          <group ref={tray} position={[lo.at.x, l.h, lo.at.z - 70]}>
            <RoundedBox args={[140, 6, 140]} radius={3} smoothness={2} position={[0, 5, 70]} castShadow>
              <meshPhysicalMaterial color="#2a2c30" roughness={0.1} transparent opacity={0.55} clearcoat={1} />
            </RoundedBox>
          </group>
          <group position={[l.w / 2 - 90, l.h * 0.55, front + 0.4]}>{screen(110, 26)}</group>
        </>
      )}

      {style === 'portable' && (
        <>
          <mesh position={[0, (l.h - 8) / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[l.w / 2, l.w / 2, l.h - 8, 96]} />
            {body}
          </mesh>
          <mesh position={[0, l.h - 7.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[l.w / 2 - 6, 64]} />
            {black}
          </mesh>
          <group position={[0, l.h - 8, 0]}>{seat}</group>
          <group ref={tray} position={[0, l.h - 8, -l.w / 2]}>
            <mesh position={[0, 5, l.w / 2]} castShadow>
              <cylinderGeometry args={[l.w / 2, l.w / 2, 10, 96]} />
              {body}
            </mesh>
            <group position={[0, 10.3, l.w / 2 + 30]} rotation={[-Math.PI / 2, 0, 0]}>{screen(56, 16)}</group>
          </group>
        </>
      )}
    </group>
  );
}
