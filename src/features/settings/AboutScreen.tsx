import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { RELEASES_URL } from '../../config/app';
import { useApp } from '../../state/store';
import { currentVersion } from '../updates/updater';
import { allBackgroundPhotos, BACKGROUND_LABELS } from '../scene/backgrounds';
import { deskCredits } from '../scene/desks';

const ext = (href: string, text: string) => <a href={href} target="_blank" rel="noreferrer">{text} <ExternalLink size={12} aria-hidden /></a>;

export function AboutScreen() {
  const back = useApp((s) => s.back);
  const [version, setVersion] = useState('');
  useEffect(() => { void currentVersion().then(setVersion); }, []);
  return (
    <div className="screen about">
      <header className="screen-header sub-header">
        <button className="icon-btn" onClick={back} aria-label="Back"><ArrowLeft size={22} aria-hidden /></button>
        <h1>About and credits</h1>
      </header>
      <div className="card stack">
        <p><strong>Crate</strong> {version}</p>
        <p className="small muted">Your Discogs collection on your phone. Read-only toward Discogs: Crate never changes your collection or wantlist. {ext(RELEASES_URL, 'Releases')}</p>
      </div>

      <h2 className="section-title">Background photos</h2>
      <div className="card">
        <p className="small muted">Photographs from Poly Haven, released under CC0 (public domain). Blurred and darkened for Crate. No attribution is required; they are credited here with thanks.</p>
        <ul className="credits">
          {allBackgroundPhotos().map(({ scene, photo }) => (
            <li key={`${scene}-${photo.id}`}>
              <strong>{BACKGROUND_LABELS[scene]}</strong>: {photo.name} by {photo.authors.join(', ')}. {photo.license}. {ext(photo.source, 'Source')}
            </li>
          ))}
        </ul>
      </div>

      <h2 className="section-title">Desk textures</h2>
      <div className="card">
        <ul className="credits">
          {deskCredits().map(([desk, c]) => (
            <li key={desk}>{c.name} by {c.authors.join(', ')}. {c.license}. {ext(c.source, 'Source')}</li>
          ))}
        </ul>
      </div>

      <h2 className="section-title">Turntables and CD players</h2>
      <div className="card"><p className="small muted">Modelled in code from published dimensions and photos of each model. No third-party 3D model files are used.</p></div>

      <h2 className="section-title">Data</h2>
      <div className="card">
        <ul className="credits">
          <li>Collection, release details, images and prices: {ext('https://www.discogs.com', 'Discogs')} API. Crate is not affiliated with Discogs.</li>
          <li>Release dates and extra cover images: {ext('https://musicbrainz.org', 'MusicBrainz')} (CC0 data), {ext('https://coverartarchive.org', 'Cover Art Archive')}, {ext('https://www.wikidata.org', 'Wikidata')} (CC0).</li>
          <li>Track previews: YouTube videos linked on Discogs, and Apple iTunes Search previews.</li>
        </ul>
      </div>
    </div>
  );
}
