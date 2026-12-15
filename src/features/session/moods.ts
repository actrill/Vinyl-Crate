import { useLiveQuery } from 'dexie-react-hooks';
import { MOODS, type MoodDefinition } from '../../config/moods';
import { db, getMeta, setMeta } from '../../db/db';
import type { RecordView } from '../../db/records';
import { effectiveMoods, type MoodInput } from '../../lib/session';

export function toMoodInput(r: RecordView): MoodInput & RecordView {
  return { ...r, year: r.original?.date.year ?? r.pressingYear };
}

/** Moods with any style edits from Settings applied. */
export function useMoods(): MoodDefinition[] {
  const overrides = useLiveQuery(async () => (await db.meta.get('moodOverrides'))?.value as Record<string, string[]> | undefined, []);
  return effectiveMoods(MOODS, overrides);
}

export async function saveMoodStyles(id: string, styles: string[] | null): Promise<void> {
  const cur = { ...((await getMeta('moodOverrides')) ?? {}) };
  if (styles === null) delete cur[id];
  else cur[id] = styles;
  await setMeta('moodOverrides', cur);
}
