import { create } from 'zustand';
import type { PreviewResult } from '../../db/db';
import type { PlayableTrack } from '../../lib/groove';
import type { SnippetLength } from '../../state/settings';

// One preview plays at a time. YouTube previews use the official IFrame
// Player API in a visible card (never hidden, never audio-only, nothing drawn
// over it); iTunes clips use an <audio> element. Previews start at the top of
// the track and fade out gently at the end of the snippet.

export type PlayState = 'finding' | 'loading' | 'playing' | 'paused' | 'ended' | 'error' | 'none';

export interface NowPlaying {
  releaseId: number;
  track: PlayableTrack;
  result: PreviewResult | null;
  state: PlayState;
  message?: string;
  /** Seconds into the track (for the needle). */
  elapsed: number;
  /** Seconds the snippet lasts (null = full track). */
  snippet: number | null;
  /** Where the track starts inside the video (full-album videos). */
  offset: number;
}

interface PlayerState {
  now: NowPlaying | null;
  /** Bumped when the YouTube card needs (re)mounting. */
  set(p: Partial<Omit<PlayerState, 'set'>>): void;
  patch(p: Partial<NowPlaying>): void;
}

export const usePlayer = create<PlayerState>((set) => ({
  now: null,
  set: (p) => set(p),
  patch: (p) => set((s) => (s.now ? { now: { ...s.now, ...p } } : {})),
}));

const FADE = 4; // seconds

// ---------------------------------------------------------------- YouTube --

interface YTPlayer {
  loadVideoById(o: { videoId: string; startSeconds?: number; endSeconds?: number }): void;
  playVideo(): void; pauseVideo(): void; stopVideo(): void; seekTo(s: number, ahead: boolean): void;
  setVolume(v: number): void; getCurrentTime(): number; getDuration(): number; destroy(): void;
}
interface YTNamespace {
  Player: new (el: HTMLElement, o: unknown) => YTPlayer;
  PlayerState: { ENDED: number; PLAYING: number; PAUSED: number; BUFFERING: number; CUED: number };
}
declare global { interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void } }

let apiPromise: Promise<YTNamespace> | null = null;
function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT!); };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.onerror = () => { apiPromise = null; reject(new Error('YouTube could not be reached')); };
    document.head.appendChild(tag);
  });
  return apiPromise;
}

let host: HTMLElement | null = null;
let yt: YTPlayer | null = null;
let ytReady: Promise<YTPlayer> | null = null;
let ticker: ReturnType<typeof setInterval> | null = null;

/** The visible card registers its element here. */
export function setYouTubeHost(el: HTMLElement | null) {
  if (el === host) return;
  if (!el) { destroyYouTube(); host = null; return; }
  host = el;
}

function destroyYouTube() {
  try { yt?.destroy(); } catch { /* already gone */ }
  yt = null; ytReady = null;
  if (host) host.innerHTML = '';
}

const YT_ERRORS: Record<number, string> = {
  2: 'This video link is invalid.',
  5: 'This video can’t play in the app.',
  100: 'This video was removed or made private.',
  101: 'The video’s owner doesn’t allow playback in other apps.',
  150: 'The video’s owner doesn’t allow playback in other apps.',
  153: 'YouTube didn’t accept the app’s identification for this video.',
};

function ytPlayer(): Promise<YTPlayer> {
  if (ytReady) return ytReady;
  ytReady = loadYouTubeApi().then((YT) => new Promise<YTPlayer>((resolve) => {
    if (!host) throw new Error('no player card');
    const inner = document.createElement('div');
    host.innerHTML = '';
    host.appendChild(inner);
    const p = new YT.Player(inner, {
      width: '100%', height: '100%',
      playerVars: { origin: window.location.origin, playsinline: 1, rel: 0, enablejsapi: 1, controls: 1, modestbranding: 1 },
      events: {
        onReady: () => { yt = p; resolve(p); },
        onStateChange: (e: { data: number }) => {
          const now = usePlayer.getState().now;
          if (!now || now.result?.kind !== 'youtube') return;
          if (e.data === YT.PlayerState.PLAYING) usePlayer.getState().patch({ state: 'playing' });
          else if (e.data === YT.PlayerState.PAUSED && now.state === 'playing') usePlayer.getState().patch({ state: 'paused' });
          else if (e.data === YT.PlayerState.ENDED) finish();
        },
        onError: (e: { data: number }) => usePlayer.getState().patch({ state: 'error', message: YT_ERRORS[e.data] ?? 'YouTube couldn’t play this video.' }),
      },
    });
  }));
  return ytReady;
}

// ------------------------------------------------------------------ audio --

let audio: HTMLAudioElement | null = null;
let demoUrl: string | null = null;

/** A soft two-note tone for the demo account (no network). */
function demoTone(): string {
  if (demoUrl) return demoUrl;
  const rate = 8000, secs = 30, n = rate * secs;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const s = (Math.sin(2 * Math.PI * 220 * t) + 0.6 * Math.sin(2 * Math.PI * 277 * t)) * 0.12 * Math.min(1, t * 4);
    v.setInt16(44 + i * 2, s * 32767, true);
  }
  demoUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  return demoUrl;
}

// ------------------------------------------------------------- controller --

function stopTicker() { if (ticker) { clearInterval(ticker); ticker = null; } }

function finish() {
  stopTicker();
  try { yt?.pauseVideo(); } catch { /* ignore */ }
  audio?.pause();
  usePlayer.getState().patch({ state: 'ended' });
}

/** Poll position, apply the snippet length and the fade-out. */
function startTicker() {
  stopTicker();
  ticker = setInterval(() => {
    const now = usePlayer.getState().now;
    if (!now || now.state !== 'playing') return;
    let elapsed = now.elapsed;
    if (now.result?.kind === 'youtube' && yt) elapsed = Math.max(0, yt.getCurrentTime() - now.offset);
    else if (now.result?.kind === 'itunes' && audio) elapsed = audio.currentTime;
    const limit = now.result?.kind === 'itunes' ? Math.min(now.snippet ?? 30, 30) : now.snippet;
    const trackLen = now.track.seconds;
    const end = limit ?? trackLen ?? null;
    if (end !== null) {
      const left = end - elapsed;
      const vol = Math.max(0, Math.min(1, left / FADE));
      if (now.result?.kind === 'youtube') yt?.setVolume(Math.round(vol * 100));
      else if (audio) audio.volume = vol;
      if (left <= 0.05) { finish(); return; }
    }
    usePlayer.getState().patch({ elapsed });
  }, 200);
}

export interface PlayRequest {
  releaseId: number;
  track: PlayableTrack;
  find: () => Promise<PreviewResult>;
  snippet: SnippetLength;
  demo: boolean;
}

let generation = 0;

/** Play a track's preview, stopping whatever was playing. */
export async function playTrack(req: PlayRequest): Promise<void> {
  const gen = ++generation;
  pauseEngines();
  const snippet = req.snippet === 'full' ? null : req.snippet;
  usePlayer.getState().set({ now: { releaseId: req.releaseId, track: req.track, result: null, state: 'finding', elapsed: 0, snippet, offset: 0 } });
  const result = await req.find();
  if (gen !== generation) return;
  if (result.kind === 'none') { usePlayer.getState().patch({ result, state: 'none' }); return; }
  const offset = result.kind === 'youtube' && result.album ? result.startSeconds ?? 0 : 0;
  usePlayer.getState().patch({ result, state: 'loading', offset, snippet: result.kind === 'itunes' ? 30 : snippet });

  if (result.kind === 'youtube') {
    if (req.demo || result.videoId.startsWith('mk')) {
      // Demo account: simulate a video so the UI and animation can be tried offline.
      simulate(gen);
      return;
    }
    // Wait a moment for the card to mount.
    // eslint-disable-next-line no-unmodified-loop-condition -- set by the card's effect
    for (let i = 0; i < 20 && !host; i++) await new Promise((r) => setTimeout(r, 50));
    try {
      const p = await ytPlayer();
      if (gen !== generation) return;
      p.setVolume(100);
      const end = snippet === null ? undefined : offset + snippet + 0.5;
      p.loadVideoById({ videoId: result.videoId, startSeconds: offset, ...(end ? { endSeconds: end } : {}) });
      startTicker();
    } catch (e) {
      usePlayer.getState().patch({ state: 'error', message: e instanceof Error ? e.message : 'YouTube couldn’t play this video.' });
    }
    return;
  }

  audio ??= new Audio();
  audio.src = result.url === 'demo:tone' ? demoTone() : result.url;
  audio.volume = 1;
  audio.onended = () => finish();
  audio.onerror = () => usePlayer.getState().patch({ state: 'error', message: 'The preview clip couldn’t be played.' });
  try {
    await audio.play();
    if (gen !== generation) return;
    usePlayer.getState().patch({ state: 'playing' });
    startTicker();
  } catch {
    usePlayer.getState().patch({ state: 'error', message: 'The preview clip couldn’t be played.' });
  }
}

let simTimer: ReturnType<typeof setInterval> | null = null;
function simulate(gen: number) {
  if (simTimer) clearInterval(simTimer);
  usePlayer.getState().patch({ state: 'playing' });
  simTimer = setInterval(() => {
    const now = usePlayer.getState().now;
    if (gen !== generation || !now) { clearInterval(simTimer!); simTimer = null; return; }
    if (now.state !== 'playing') return;
    const elapsed = now.elapsed + 0.2;
    const end = now.snippet ?? now.track.seconds ?? 60;
    if (elapsed >= end) { clearInterval(simTimer!); simTimer = null; usePlayer.getState().patch({ state: 'ended', elapsed: end }); return; }
    usePlayer.getState().patch({ elapsed });
  }, 200);
}

function pauseEngines() {
  stopTicker();
  try { yt?.pauseVideo(); } catch { /* ignore */ }
  audio?.pause();
}

export function pausePreview() {
  const now = usePlayer.getState().now;
  if (!now || now.state !== 'playing') return;
  pauseEngines();
  usePlayer.getState().patch({ state: 'paused' });
}

export function resumePreview() {
  const now = usePlayer.getState().now;
  if (!now || now.state !== 'paused') return;
  if (now.result?.kind === 'youtube' && yt) { yt.playVideo(); startTicker(); }
  else if (now.result?.kind === 'itunes' && audio) { void audio.play(); startTicker(); }
  usePlayer.getState().patch({ state: 'playing' });
}

/** Stop and forget the current preview (leaving the record, or the stop button). */
export function stopPreview() {
  generation++;
  pauseEngines();
  if (simTimer) { clearInterval(simTimer); simTimer = null; }
  try { yt?.stopVideo(); } catch { /* ignore */ }
  if (audio) { audio.removeAttribute('src'); audio.load(); }
  usePlayer.getState().set({ now: null });
}

/** Called when the YouTube card unmounts. */
export function releaseYouTube() { destroyYouTube(); }
