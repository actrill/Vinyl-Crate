// Shared bits for the procedural equipment models: the refs the scene animates,
// and small canvas textures (strobe dots, contact shadow, CD display).
import * as THREE from 'three';

/** What the inspector scene moves each frame. All lengths inside are millimetres. */
export interface DeckRefs {
  /** Rotates about +y (turntable platter). */
  platter: THREE.Group | null;
  /** Tonearm yaw about +y at the pivot, then lift about local z. */
  armYaw: THREE.Group | null;
  armPitch: THREE.Group | null;
  /** Where the disc's centre sits when placed (scale undoes the mm units). */
  seat: THREE.Object3D | null;
  /** The same point, raised, so a record is lowered over the spindle. */
  seatAbove: THREE.Object3D | null;
  /** Opens the CD tray or lid: 0 closed, 1 open. */
  setTray: ((open: number) => void) | null;
  /** Lights that come on with the power (strobe, speed buttons, display). */
  lamps: THREE.MeshStandardMaterial[];
  /** CD display, redrawn when the text changes. */
  display: { tex: THREE.CanvasTexture; draw: (text: string, sub?: string) => void; last: string } | null;
}

export const emptyDeckRefs = (): DeckRefs => ({ platter: null, armYaw: null, armPitch: null, seat: null, seatAbove: null, setTray: null, lamps: [], display: null });

/** 1 world unit = an LP jacket (314 mm). */
export const MM_TO_WORLD = 1 / 314;

let blob: THREE.CanvasTexture | null = null;
/** A soft round-rect shadow for under objects standing on the desk. */
export function contactShadowTexture(): THREE.CanvasTexture {
  if (blob) return blob;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 18, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.75)');
  grd.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  blob = new THREE.CanvasTexture(c);
  return blob;
}

/** The rows of strobe dots on a direct-drive platter rim (for 50/60 Hz at 33 and 45). */
export function strobeTexture(metal: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = metal;
  g.fillRect(0, 0, c.width, c.height);
  const rows = [180, 183, 216, 222];
  rows.forEach((n, i) => {
    const y = 8 + i * 14, step = c.width / n;
    g.fillStyle = i % 2 ? '#2a2a2c' : '#3a3a3d';
    for (let k = 0; k < n; k++) g.fillRect(k * step, y, step * 0.5, 8);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** A glowing CD-player display (VFD teal or LCD grey) drawn on a canvas. */
export function displayTexture(kind: 'vfd' | 'lcd'): NonNullable<DeckRefs['display']> {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const fg = kind === 'vfd' ? '#7ff5e6' : '#1c2220';
  const bg = kind === 'vfd' ? '#04110f' : '#a9b3a4';
  const out = {
    tex,
    last: '',
    draw(text: string, sub = '') {
      g.fillStyle = bg;
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = fg;
      if (kind === 'vfd') { g.shadowColor = fg; g.shadowBlur = 10; }
      g.font = '600 64px ui-monospace, "DejaVu Sans Mono", monospace';
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      g.fillText(text, c.width / 2, c.height * 0.46);
      if (sub) { g.font = '500 22px ui-monospace, monospace'; g.textAlign = 'left'; g.fillText(sub, 18, c.height - 18); }
      g.shadowBlur = 0;
      tex.needsUpdate = true;
    },
  };
  out.draw('', '');
  return out;
}

/** "Track 3  1:07" as a CD display shows it. */
export function displayText(state: { active: boolean; spinning: boolean; track?: number; elapsed?: number; loaded: boolean }): { text: string; sub: string } {
  if (!state.active) return { text: '', sub: '' };
  if (!state.loaded) return { text: 'OPEN', sub: '' };
  if (state.track === undefined) return { text: 'READY', sub: '' };
  const e = Math.max(0, Math.floor(state.elapsed ?? 0));
  const time = `${Math.floor(e / 60)}:${String(e % 60).padStart(2, '0')}`;
  return { text: `${String(state.track).padStart(2, '0')}  ${time}`, sub: state.spinning ? '▶ PLAY' : '❚❚ PAUSE' };
}
