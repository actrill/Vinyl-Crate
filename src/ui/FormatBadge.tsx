import type { MediaFormat } from '../lib/media';

/** "Vinyl LP", "Vinyl 7-inch", "CD", "Box set · 4 × CD"… */
export function FormatBadge({ fmt, overlay = false }: { fmt: Pick<MediaFormat, 'badge' | 'family'>; overlay?: boolean }) {
  return <span className={`format-badge ${fmt.family} ${overlay ? 'overlay' : ''}`}>{fmt.badge}</span>;
}
