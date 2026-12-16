import { useEffect, type RefObject } from 'react';
import { db } from '../../db/db';
import type { Library } from '../../db/records';
import { candidatesFor, planSession, recentIds, rerollPick, shuffleOrder } from '../../lib/session';
import { useApp } from '../../state/store';
import type { ShelfRowHandle } from '../library/ShelfRow';
import { toMoodInput } from './moods';
import { MOODS } from '../../config/moods';
import { persistSession, useSession, type SessionConfig } from './sessionStore';

const SPIN_MS = 2300;
const LIFT_MS = 700;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function recent(): Promise<Set<number>> {
  const history = await db.sessions.orderBy('createdAt').reverse().limit(3).toArray();
  return recentIds(history, 3);
}

function moodById(id: string | null, overrides?: Record<string, string[]>) {
  const m = MOODS.find((x) => x.id === id) ?? null;
  return m && overrides?.[m.id] ? { ...m, styles: overrides[m.id]! } : m;
}

/** Plan the picks and switch the library to the shelf, filtered to the session's scope. */
export async function startSession(lib: Library, config: SessionConfig): Promise<void> {
  const overrides = (await db.meta.get('moodOverrides'))?.value as Record<string, string[]> | undefined;
  const plan = planSession(lib.records.map(toMoodInput), {
    count: config.count, scope: config.scope, mood: moodById(config.mood, overrides), media: config.media, recent: await recent(), fillFromScope: config.fill,
  });
  if (!plan.picks.length) return;
  const app = useApp.getState();
  app.setFolder(config.scope);
  if (app.settings.view !== 'shelf') app.setView('shelf'); // just for now; your saved choice is unchanged
  useSession.getState().set({
    skipRequested: false,
    active: { config, picks: plan.picks.map((p) => p.instanceId), revealed: 0, phase: 'picking', played: [], rerolling: null, expanded: false },
  });
}

/** Pool for rerolls: the same scope and mood (or the whole scope if the session was filled). */
async function pool(lib: Library) {
  const a = useSession.getState().active!;
  const overrides = (await db.meta.get('moodOverrides'))?.value as Record<string, string[]> | undefined;
  return candidatesFor(lib.records.map(toMoodInput), a.config.scope, a.config.fill ? null : moodById(a.config.mood, overrides), a.config.media);
}

/** Runs the pick animation: spin, land, lift into the tray, repeat. */
export function useSessionRunner(shelf: RefObject<ShelfRowHandle | null>, lib: Library, reduced: boolean) {
  const active = useSession((s) => s.active);
  const phase = active?.phase;
  const startedAt = active?.picks.join(',');

  useEffect(() => {
    if (phase !== 'picking') return;
    let cancelled = false;
    void (async () => {
      // Wait for the shelf to mount with the new filter.
      for (let i = 0; i < 40 && !shelf.current; i++) await wait(50);
      await wait(reduced ? 150 : 450);
      const total = useSession.getState().active?.picks.length ?? 0;
      for (let i = useSession.getState().active?.revealed ?? 0; i < total; i++) {
        if (cancelled) return;
        const id = useSession.getState().active!.picks[i]!;
        const skip = useSession.getState().skipRequested;
        if (!reduced && !skip && shelf.current) {
          await shelf.current.spinTo(id, SPIN_MS);
          if (cancelled) return;
          if (!useSession.getState().skipRequested) await wait(260);
          useSession.getState().update(() => ({ rerolling: id }));
          await shelf.current?.lift(id, useSession.getState().skipRequested ? 1 : LIFT_MS);
        } else {
          await wait(skip ? 0 : 450); // reduced motion: picks simply fade into the tray
        }
        if (cancelled) return;
        useSession.getState().update(() => ({ revealed: i + 1, rerolling: null }));
      }
      useSession.getState().update(() => ({ phase: 'ready', expanded: true }));
      await persistSession(lib.byInstance);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, startedAt]);
}

export function skipAnimation(shelf: ShelfRowHandle | null) {
  useSession.getState().set({ skipRequested: true });
  shelf?.skip();
}

export async function reroll(lib: Library, index: number, shelf: ShelfRowHandle | null, reduced: boolean): Promise<boolean> {
  const a = useSession.getState().active;
  if (!a || a.phase !== 'ready' || a.rerolling) return false;
  const p = await pool(lib);
  const current = a.picks.map((id) => p.find((r) => r.instanceId === id) ?? { instanceId: id });
  const next = rerollPick(current, index, p, await recent());
  if (!next) return false;
  const newId = next[index]!.instanceId;
  useSession.getState().update(() => ({ rerolling: newId }));
  if (shelf && !reduced) {
    await shelf.spinTo(newId, 1300);
    await shelf.lift(newId, 550);
  }
  useSession.getState().update((s) => ({
    picks: s.picks.map((id, i) => (i === index ? newId : id)),
    played: s.played.filter((id) => id !== a.picks[index]),
    rerolling: null,
  }));
  await persistSession(lib.byInstance);
  return true;
}

export async function removePick(lib: Library, index: number) {
  useSession.getState().update((s) => ({ picks: s.picks.filter((_, i) => i !== index), revealed: s.revealed - 1 }));
  await persistSession(lib.byInstance);
}

export async function shufflePicks(lib: Library) {
  useSession.getState().update((s) => ({ picks: shuffleOrder(s.picks) }));
  await persistSession(lib.byInstance);
}

export async function togglePlayed(lib: Library, id: number) {
  useSession.getState().update((s) => ({ played: s.played.includes(id) ? s.played.filter((x) => x !== id) : [...s.played, id] }));
  await persistSession(lib.byInstance);
}

export async function startOver(lib: Library) {
  const a = useSession.getState().active;
  if (!a) return;
  useSession.getState().set({ active: null });
  await startSession(lib, a.config);
}

export function endSession() {
  useSession.getState().set({ active: null, skipRequested: false });
}
