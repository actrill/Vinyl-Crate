import * as THREE from 'three';
import type { RigSpec } from './rig';
import type { EquipmentModel } from '../equipment/catalogue';
import type { DeskSpec } from '../scene/desks';

export interface InspectorTextures {
  rig: RigSpec;
  front: THREE.Texture;
  back: THREE.Texture | null;
  labelA: THREE.Texture;
  labelB: THREE.Texture;
  groovesA: { normal: THREE.Texture; aniso: THREE.Texture };
  groovesB: { normal: THREE.Texture; aniso: THREE.Texture };
  bump: THREE.Texture;
  edgeColor: string;
  backColor: string;
  /** Inside of a gatefold, a jewel-case booklet or a digipak (left and right panels). */
  gateLeft?: THREE.Texture | null;
  gateRight?: THREE.Texture | null;
  /** Printed face of a CD. */
  print?: THREE.Texture | null;
  /** The insert sheet that's out (front and back). */
  insertFront?: THREE.Texture | null;
  insertBack?: THREE.Texture | null;
  /** Cover cropped to a cassette J-card or DVD case. */
  caseCover?: THREE.Texture | null;
}

/** Lighting that matches the chosen background (null = the default studio light). */
export interface SceneLight {
  tint: string;
  keyColor: string;
  key: number;
  ambient: number;
  env?: THREE.Texture | null;
}

export type Stage = 'jacket' | 'disc';

/** The desk and the equipment chosen in Settings. */
export interface DeskSetup {
  desk: DeskSpec;
  turntable: EquipmentModel;
  cdPlayer: EquipmentModel;
}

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
  /** CD player display: track number and elapsed seconds. */
  track?: number;
  elapsed?: number;
}

export const IDLE_DECK: DeckState = { active: false, face: 'A', u: null, down: false, spinning: false, topInset: 0 };

export interface InspectorControls {
  flip(): void;
  toggleRecord(): void;
  /** Back to the starting view: no zoom, pan or rotation. */
  reset(): void;
  turn(dir: -1 | 1): void;
  setGatefold(open: boolean): void;
  /** Slide the insert out (or back in). */
  showInsert(on: boolean): void;
  /** The next or previous sheet is about to show: slide it in a little and back out. */
  pageInsert(): void;
  /** Zoom to the label (or a CD's printed face), upright; again to return. */
  readLabel(on?: boolean): void;
  wake(): void;
}

/** All motion lives in this mutable object so gestures never re-render React. */
export interface Phys {
  rotX: number; rotY: number; velX: number; velY: number;
  targetX: number | null; targetY: number | null;
  zoom: number; zoomTarget: number;
  /** Camera pan in world units (pinch focal point, two-finger drag, one finger when zoomed). */
  panX: number; panY: number; panTX: number; panTY: number;
  pinching: boolean;
  s: number; sVel: number; sTarget: number;
  /** Insert stage, like `s`: 0 in, 1 out of the top, 2 in front of the sleeve; and its flip. */
  ins: number; insVel: number; insTarget: number; insFlip: number; insFlipTarget: number;
  spin: number; spinVel: number; spinTarget: number | null;
  discFlip: number; discFlipTarget: number;
  /** Disc tilt when out of the sleeve (1 = tilted, 0 = flat to the camera for reading). */
  tilt: number;
  reading: boolean;
  dragging: boolean;
  reduced: boolean;
  invalidate: () => void;
  /** Desk mode blend (camera and jacket), the disc's way onto the platter or tray, and the CD tray. */
  deckP: number; seatP: number; trayP: number;
  /** Camera distance at zoom 1 (written by the scene, used to turn pixels into world units). */
  camBase: number;
  armAngle: number; armLift: number; platterOmega: number; platterAngle: number;
  gate: number; gateTarget: number; gateEnabled: boolean;
  canTakeOut: boolean;
  onGate?: (open: boolean) => void;
  onZoom?: (zoom: number) => void;
  onFrame?: () => void;
  /** Screen positions written each frame for hit tests. */
  screen: { rigX: number; rigY: number; rigW: number; discX: number; discY: number; labelR: number; discR: number };
  discWorld: THREE.Vector3;
}
