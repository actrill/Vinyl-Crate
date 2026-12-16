// The desk the turntable stands on, in millimetres with its top at y = 0.
// Wood and marble scans are downloaded on first use and cached on the phone.
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { remoteAsset } from '../../lib/remoteAssets';
import type { DeskSpec } from './desks';

export const DESK_MM = { w: 1500, d: 900, thick: 32 };

type Maps = { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture };

function useDeskMaps(spec: DeskSpec, maxAniso: number): Maps | null {
  const [maps, setMaps] = useState<Maps | null>(null);
  const t = spec.textures;
  useEffect(() => {
    setMaps(null);
    if (!t) return;
    let alive = true;
    const loader = new THREE.TextureLoader();
    const made: THREE.Texture[] = [];
    void (async () => {
      const urls = await Promise.all([t.diff, t.nor, t.rough].map((p) => remoteAsset(p)));
      if (!alive || urls.some((u) => !u)) return; // offline and not cached: plain colour instead
      const [map, normalMap, roughnessMap] = await Promise.all(urls.map((u) => loader.loadAsync(u!)));
      const repeat = new THREE.Vector2(DESK_MM.w / 1000 / t.tileMetres, DESK_MM.d / 1000 / t.tileMetres);
      for (const x of [map!, normalMap!, roughnessMap!]) {
        x.wrapS = x.wrapT = THREE.RepeatWrapping;
        x.repeat.copy(repeat);
        x.anisotropy = maxAniso;
        made.push(x);
      }
      map!.colorSpace = THREE.SRGBColorSpace;
      if (alive) setMaps({ map: map!, normalMap: normalMap!, roughnessMap: roughnessMap! });
      else made.forEach((x) => x.dispose());
    })();
    return () => { alive = false; made.forEach((x) => x.dispose()); };
  }, [t?.diff, t?.nor, t?.rough, t?.tileMetres, maxAniso]); // eslint-disable-line react-hooks/exhaustive-deps
  return maps;
}

/** A desk top centred on (cx, cz). */
export function Desk({ spec, cx = 0, cz = 0, maxAniso = 8 }: { spec: DeskSpec; cx?: number; cz?: number; maxAniso?: number }) {
  const maps = useDeskMaps(spec, maxAniso);
  const nScale = useMemo(() => new THREE.Vector2(0.6, 0.6), []);
  const top = (
    <meshPhysicalMaterial
      key={maps ? 'tex' : 'plain'}
      color={maps ? '#ffffff' : spec.textures ? '#6b5440' : spec.color}
      map={maps?.map ?? null} normalMap={maps?.normalMap ?? null} normalScale={nScale} roughnessMap={maps?.roughnessMap ?? null}
      roughness={maps ? 1 : spec.roughness} clearcoat={spec.clearcoat} clearcoatRoughness={0.35} envMapIntensity={0.7}
    />
  );
  return (
    <group position={[cx, 0, cz]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[DESK_MM.w, DESK_MM.d]} />
        {top}
      </mesh>
      {/* The front edge, so the desk reads as a slab rather than a floor. */}
      <mesh position={[0, -DESK_MM.thick / 2, DESK_MM.d / 2]}>
        <planeGeometry args={[DESK_MM.w, DESK_MM.thick]} />
        <meshStandardMaterial color={maps ? '#ffffff' : spec.color} map={maps?.map ?? null} roughness={0.8} />
      </mesh>
    </group>
  );
}
