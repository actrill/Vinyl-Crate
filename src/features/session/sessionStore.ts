import { create } from 'zustand';
import { db, type SessionRecord } from '../../db/db';
import type { RecordView } from '../../db/records';

export interface SessionConfig { count: number; scope: number; scopeName: string; mood: string | null; fill: boolean; media?: 'all' | 'vinyl' | 'cd' }

export interface ActiveSession {
  config: SessionConfig;
  /** Planned picks, in order. */
  picks: number[];
  /** How many picks have landed in the tray so far. */
  revealed: number;
  phase: 'picking' | 'ready';
  played: number[];
  /** Saved history row id, once the picks are in. */
  savedId?: number;
  /** A record mid-reroll: the shelf spins to it before it swaps in. */
  rerolling: number | null;
  expanded: boolean;
}

interface SessionState {
  setupOpen: boolean;
  active: ActiveSession | null;
  skipRequested: boolean;
  set(p: Partial<Omit<SessionState, 'set'>>): void;
  update(fn: (a: ActiveSession) => Partial<ActiveSession>): void;
}

export const useSession = create<SessionState>((set) => ({
  setupOpen: false,
  active: null,
  skipRequested: false,
  set: (p) => set(p),
  update: (fn) => set((s) => (s.active ? { active: { ...s.active, ...fn(s.active) } } : {})),
}));

export function sessionRecords(a: ActiveSession, byInstance: Map<number, RecordView>): SessionRecord[] {
  return a.picks.slice(0, a.revealed).map((id) => {
    const r = byInstance.get(id);
    return { instanceId: id, releaseId: r?.releaseId ?? 0, title: r?.title ?? '', artist: r?.artist ?? '', played: a.played.includes(id) };
  });
}

/** Save (or update) the session in the local history. */
export async function persistSession(byInstance: Map<number, RecordView>): Promise<void> {
  const a = useSession.getState().active;
  if (!a || a.phase !== 'ready') return;
  const row = { createdAt: Date.now(), scope: a.config.scope, scopeName: a.config.scopeName, mood: a.config.mood, records: sessionRecords(a, byInstance) };
  if (a.savedId) await db.sessions.update(a.savedId, { records: row.records });
  else {
    const id = await db.sessions.add(row);
    useSession.getState().update(() => ({ savedId: id as number }));
  }
}
