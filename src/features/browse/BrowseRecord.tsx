import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft } from 'lucide-react';
import { lazy, useEffect, useMemo, useState } from 'react';
import type { DiscogsMaster, DiscogsRelease } from '../../api/types';
import { db } from '../../db/db';
import { browseView, type Library } from '../../db/records';
import { markTransient } from '../../lib/imageCache';
import { refreshRecordPrices } from '../../state/hooks';
import { useApp } from '../../state/store';
import { BROWSE_TTL, browseCached } from './cache';

const RecordScreen = lazy(() => import('../record/RecordScreen'));

/** A release from Browse, shown with the same inspector and details as your records. */
export default function BrowseRecord({ releaseId, lib }: { releaseId: number; lib: Library }) {
  const client = useApp((s) => s.client);
  const back = useApp((s) => s.back);
  const [rel, setRel] = useState<DiscogsRelease | null>(null);
  const [master, setMaster] = useState<DiscogsMaster | null>(null);
  const [error, setError] = useState(false);
  const price = useLiveQuery(() => db.prices.get(releaseId), [releaseId]);

  useEffect(() => {
    if (!client) return;
    let alive = true;
    void (async () => {
      try {
        const r = await browseCached(`release:${releaseId}`, () => client.release(releaseId, undefined, 'high'));
        markTransient((r.images ?? []).flatMap((i) => [i.uri, i.uri150]));
        if (!alive) return;
        setRel(r);
        if (r.master_id) {
          const m = await browseCached(`master:${r.master_id}`, () => client.master(r.master_id!, 'high')).catch(() => null);
          if (alive) setMaster(m);
        }
      } catch { if (alive) setError(true); }
    })();
    return () => { alive = false; };
  }, [client, releaseId]);

  // Prices: fetched when opened, kept for a week.
  useEffect(() => {
    if (price === undefined && rel) void refreshRecordPrices(releaseId).catch(() => undefined);
    else if (price && Date.now() - price.fetchedAt > BROWSE_TTL) void refreshRecordPrices(releaseId).catch(() => undefined);
  }, [price === undefined, rel, releaseId]); // eslint-disable-line react-hooks/exhaustive-deps

  // The master's main release date gives the original date, as for your records.
  const [mainReleased, setMainReleased] = useState<string | null>(null);
  useEffect(() => {
    if (!client || !master || master.main_release === releaseId) { setMainReleased(null); return; }
    void browseCached(`release:${master.main_release}`, () => client.release(master.main_release, undefined, 'low'))
      .then((m) => setMainReleased(m.released ?? null)).catch(() => undefined);
  }, [client, master, releaseId]);

  const view = useMemo(() => {
    if (!rel) return undefined;
    const v = browseView(rel, master?.year || null, master?.main_release === releaseId ? rel.released ?? null : mainReleased);
    return { ...v, price: price ?? undefined };
  }, [rel, master, mainReleased, price, releaseId]);

  if (error) {
    return (
      <div className="record-screen">
        <header className="record-top"><button className="icon-btn" onClick={back} aria-label="Back"><ArrowLeft size={22} aria-hidden /></button></header>
        <p className="empty">Couldn’t load this release from Discogs. Check your connection and try again.</p>
      </div>
    );
  }
  if (!view) return <div className="record-screen"><p className="empty" role="status">Loading from Discogs…</p></div>;
  return <RecordScreen instanceId={view.instanceId} lib={lib} view={view} />;
}
