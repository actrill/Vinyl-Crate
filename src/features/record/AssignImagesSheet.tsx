import { Camera, ImagePlus, Search, Trash2, X } from 'lucide-react';
import { motion } from 'framer-motion';
import { useState } from 'react';
import { TIER_LABEL, type MatchTier } from '../../api/coverArt';
import { isMockUser } from '../../api/mock/transport';
import { updateLocal, type ImageRole } from '../../db/db';
import { allImages, imageForRole, type RecordView, type SourcedImage } from '../../db/records';
import { gatefoldState, isGatefold } from '../../lib/gatefold';
import { pickPhoto } from '../../lib/photos';
import { useApp } from '../../state/store';
import { Cover } from '../../ui/Cover';
import { addExtraImages, addPhoto, lookUpCoverArt, removeExtraImage, setImageRole } from './moreImages';
import { PhotoEditor } from './PhotoEditor';

const TAGS: Array<{ role: ImageRole; label: string; only?: 'vinyl' | 'cd' }> = [
  { role: 'front', label: 'Front' }, { role: 'back', label: 'Back' },
  { role: 'labelA', label: 'Label A', only: 'vinyl' }, { role: 'labelB', label: 'Label B', only: 'vinyl' }, { role: 'disc', label: 'Disc', only: 'cd' },
  { role: 'gatefoldLeft', label: 'Inside left' }, { role: 'gatefoldRight', label: 'Inside right' }, { role: 'gatefoldSpread', label: 'Inside spread' },
  { role: 'insert', label: 'Insert' }, { role: 'other', label: 'Other' },
];

const SOURCE: Record<SourcedImage['source'], string> = { discogs: 'Discogs', caa: 'Cover Art Archive', photo: 'Your photo' };

/** All images of a record, where each came from, and what each one is. Saved on this phone only. */
export function AssignImagesSheet({ r, onClose }: { r: RecordView; onClose: () => void }) {
  const username = useApp((s) => s.settings.username) ?? '';
  const images = allImages(r.release, r.local);
  const family = r.fmt.family === 'cd' ? 'cd' : 'vinyl';
  const tags = TAGS.filter((t) => !t.only || t.only === family);
  const discogsGate = isGatefold(r.release?.formats, r.release?.notes);
  const hasInside = (['gatefoldLeft', 'gatefoldRight', 'gatefoldSpread'] as const).some((role) => !!imageForRole(r.release, r.local, role));
  const gate = gatefoldState(discogsGate, r.local?.gatefold, hasInside);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  async function findArt() {
    setBusy(true);
    setStatus('Looking on MusicBrainz…');
    try {
      const found = await lookUpCoverArt(r, isMockUser(username), (tier: MatchTier) => setStatus(`Matching on MusicBrainz by ${TIER_LABEL[tier]}…`));
      if (!found) { setStatus('No match with artwork on the Cover Art Archive.'); return; }
      await addExtraImages(r, found.images.map((i) => ({ url: i.url, source: 'caa' as const, role: i.role, note: i.note })));
      setStatus(`Added ${found.images.length} image${found.images.length === 1 ? '' : 's'} from the Cover Art Archive (matched by ${TIER_LABEL[found.tier]}).`);
    } catch {
      setStatus('Couldn’t reach MusicBrainz. Try again when you’re online.');
    } finally { setBusy(false); }
  }

  async function photo(from: 'camera' | 'gallery') {
    const src = await pickPhoto(from);
    if (src) setEditing(src);
  }

  if (editing) {
    return (
      <PhotoEditor src={editing} onCancel={() => setEditing(null)}
        onDone={(blob) => { setEditing(null); void addPhoto(r, blob, 'other').then(() => setStatus('Photo added. Tag it below.')); }} />
    );
  }

  return (
    <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose}>
      <motion.div className="sheet assign-sheet" role="dialog" aria-modal="true" aria-labelledby="assign-title"
        initial={{ y: 40 }} animate={{ y: 0 }} onClick={(e) => e.stopPropagation()}>
        <header className="row">
          <h2 id="assign-title" className="grow">Images</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={22} aria-hidden /></button>
        </header>
        <p className="small muted">Tag which image is the back, a label, an inside panel or an insert, and the 3D {family === 'cd' ? 'case' : 'record'} will use it. Find more on the Cover Art Archive, or photograph your own copy. Tags and photos stay on this phone.</p>

        <div className="more-images" role="group" aria-label="Add images">
          <button className="btn" onClick={() => void findArt()} disabled={busy || !r.release}><Search size={18} aria-hidden /> Find on Cover Art Archive</button>
          <button className="btn" onClick={() => void photo('camera')}><Camera size={18} aria-hidden /> Take photo</button>
          <button className="btn" onClick={() => void photo('gallery')}><ImagePlus size={18} aria-hidden /> Choose photo</button>
        </div>
        {status && <p className="small assign-status" role="status">{status}</p>}

        {family === 'vinyl' && (
          <label className="gate-toggle">
            <input type="checkbox" checked={gate.eligible} onChange={(e) => void updateLocal(r.releaseId, { gatefold: e.target.checked === (discogsGate || hasInside) ? undefined : e.target.checked })} />
            <span>
              Gatefold sleeve
              <span className="small muted"> · {r.local?.gatefold !== undefined ? 'marked by you' : discogsGate ? 'Discogs says so' : hasInside ? 'you tagged an inside image' : 'not on Discogs'}</span>
              {gate.needsImage && <span className="small muted block">No inside image yet. Find one or add a photo, then tag it Inside left, right or spread.</span>}
            </span>
          </label>
        )}

        {images.length === 0 && <p className="empty">No images yet.</p>}
        <ul className="assign-list">
          {images.map((img, i) => (
            <li key={img.key} className="assign-item">
              <Cover url={img.url} alt={`Image ${i + 1}`} fallback={`Image ${i + 1}`} size="full" className="assign-thumb" />
              <div className="assign-meta">
                <p className="small assign-source">
                  <span className={`source-dot ${img.source}`} aria-hidden /> {SOURCE[img.source]}{img.note ? <span className="muted"> · {img.note}</span> : null}
                  {img.source !== 'discogs' && (
                    <button className="icon-btn small" onClick={() => void removeExtraImage(r, img.key.slice(1))} aria-label={`Remove image ${i + 1}`}><Trash2 size={16} aria-hidden /></button>
                  )}
                </p>
                <div className="role-chips" role="radiogroup" aria-label={`Tag for image ${i + 1}`}>
                  {tags.map(({ role, label }) => (
                    <button key={role} role="radio" aria-checked={img.role === role} className="chip" onClick={() => void setImageRole(r, img.key, role)}>{label}</button>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ul>
        {r.local?.imageRoles && (
          <button className="btn ghost" onClick={() => { void updateLocal(r.releaseId, { imageRoles: undefined }); }}>Go back to automatic tags for Discogs images</button>
        )}
      </motion.div>
    </motion.div>
  );
}
