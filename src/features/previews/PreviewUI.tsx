import { ExternalLink, Loader2, Pause, Play, Square } from 'lucide-react';
import { useCallback, useEffect, useRef } from 'react';
import { isMockUser } from '../../api/mock/transport';
import type { RecordView } from '../../db/records';
import { playableTracks, type PlayableTrack } from '../../lib/groove';
import { useApp } from '../../state/store';
import { findPreview, youtubeSearchUrl, youtubeWatchUrl } from './sources';
import { pausePreview, playTrack, releaseYouTube, resumePreview, setYouTubeHost, stopPreview, usePlayer, type NowPlaying } from './player';

/** Minimum size YouTube allows for an embedded player. */
export const YT_MIN = { w: 200, h: 200 };

/** Start (or restart) a preview of one track of this record. */
export function usePlayTrack(r: RecordView | undefined) {
  const youtubeKey = useApp((s) => s.settings.youtubeKey);
  const snippet = useApp((s) => s.settings.snippet);
  const username = useApp((s) => s.settings.username);
  return useCallback((t: PlayableTrack) => {
    if (!r?.release) return;
    const demo = isMockUser(username ?? "");
    const ctx = { releaseId: r.releaseId, release: r.release, artist: r.artist, album: r.title, youtubeKey, demo };
    void playTrack({ releaseId: r.releaseId, track: t, find: () => findPreview(ctx, t), snippet, demo });
  }, [r, youtubeKey, snippet, username]);
}

export function isYouTube(now: NowPlaying | null): boolean {
  return now?.result?.kind === 'youtube' && now.state !== 'error';
}

/** The video itself: visible, unobscured, at least YouTube's minimum size. */
export function PreviewCard({ now, demo }: { now: NowPlaying; demo: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const simulated = demo || (now.result?.kind === 'youtube' && now.result.videoId.startsWith('mk'));
  useEffect(() => {
    if (simulated) return;
    setYouTubeHost(hostRef.current);
    return () => { setYouTubeHost(null); releaseYouTube(); };
  }, [simulated]);
  const res = now.result?.kind === 'youtube' ? now.result : null;
  return (
    <div className="preview-card" role="region" aria-label="Video preview">
      <div className="yt-frame">
        {simulated
          ? <div className="yt-sim"><Play size={28} aria-hidden /><span>Sample video (demo account)</span></div>
          : <div ref={hostRef} className="yt-host" />}
      </div>
      {res && (
        <div className="preview-card-meta">
          <span className="preview-card-title">{res.title}</span>
          {res.album && <span className="preview-tag">{res.startSeconds != null ? 'Full album video' : 'Full album video · starts at the beginning'}</span>}
        </div>
      )}
    </div>
  );
}

function fmt(s: number) { const m = Math.floor(s / 60); return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }

/** Compact controls for whatever is playing on this record. */
export function NowPlayingBar({ now, artist }: { now: NowPlaying; artist: string }) {
  const res = now.result;
  const busy = now.state === 'finding' || now.state === 'loading';
  const limit = res?.kind === 'itunes' ? 30 : now.snippet ?? now.track.seconds;
  return (
    <div className="now-playing" aria-live="polite">
      <div className="np-text">
        <span className="np-title"><span className="np-pos">{now.track.position}</span> {now.track.title}</span>
        <span className="np-sub">
          {busy && 'Finding a preview…'}
          {now.state === 'playing' && `Playing${limit ? ` · ${fmt(now.elapsed)} / ${fmt(limit)}` : ''}`}
          {now.state === 'paused' && 'Paused'}
          {now.state === 'ended' && 'Preview finished'}
          {now.state === 'none' && 'No preview available'}
          {now.state === 'error' && (now.message ?? 'This preview couldn’t play.')}
        </span>
        {res?.kind === 'itunes' && now.state !== 'none' && (
          <span className="np-note">30-second clip, provided courtesy of iTunes. It may not start at the beginning of the track.</span>
        )}
      </div>
      <div className="np-actions">
        {busy && <Loader2 className="spin" size={20} aria-label="Loading" />}
        {now.state === 'playing' && <button className="icon-btn raised" onClick={pausePreview} aria-label="Pause preview"><Pause size={20} aria-hidden /></button>}
        {now.state === 'paused' && <button className="icon-btn raised" onClick={resumePreview} aria-label="Resume preview"><Play size={20} aria-hidden /></button>}
        {(now.state === 'none' || now.state === 'error') && (
          <a className="btn small" target="_blank" rel="noopener noreferrer"
            href={now.state === 'error' && res?.kind === 'youtube' ? youtubeWatchUrl(res.videoId, res.startSeconds) : youtubeSearchUrl(artist, now.track.title)}>
            {now.state === 'error' && res?.kind === 'youtube' ? 'Open in YouTube' : 'Search YouTube'} <ExternalLink size={14} aria-hidden />
          </a>
        )}
        <button className="icon-btn raised" onClick={stopPreview} aria-label="Stop preview"><Square size={18} aria-hidden /></button>
      </div>
    </div>
  );
}

/** The play button beside each track in the tracklist. */
export function TrackPlayButton({ r, index, title }: { r: RecordView; index: number; title: string }) {
  const now = usePlayer((s) => s.now);
  const play = usePlayTrack(r);
  const mine = now?.releaseId === r.releaseId && now.track.index === index;
  const playing = mine && (now.state === 'playing' || now.state === 'finding' || now.state === 'loading');
  return (
    <button className={`track-play${mine ? ' active' : ''}`}
      aria-label={playing ? `Pause ${title}` : `Play a preview of ${title}`}
      onClick={() => {
        if (playing) pausePreview();
        else if (mine && now.state === 'paused') resumePreview();
        else {
          const t = playableTracks(r.release?.tracklist, { cd: r.fmt.family === 'cd' }).find((x) => x.index === index);
          if (t) { window.dispatchEvent(new CustomEvent('crate:preview-start')); play(t); }
        }
      }}>
      {playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
    </button>
  );
}
