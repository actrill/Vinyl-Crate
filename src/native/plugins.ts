import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

// Bindings for Crate's own Android plugins (android/app/src/main/java/app/crate/vinyl).

export interface DownloadProgress { received: number; total: number }
export type InstallStatus =
  | { status: 'pending-user' }
  | { status: 'success' }
  | { status: 'cancelled' }
  | { status: 'failed'; message?: string };

export interface CrateUpdaterPlugin {
  canInstall(): Promise<{ allowed: boolean }>;
  openInstallSettings(): Promise<{ allowed: boolean }>;
  download(o: { url: string; headers?: Record<string, string>; sha256?: string }): Promise<{ path: string; size: number; sha256: string }>;
  cancelDownload(): Promise<void>;
  install(o: { path: string }): Promise<{ sessionId: number }>;
  cleanup(): Promise<void>;
  addListener(e: 'downloadProgress', fn: (p: DownloadProgress) => void): Promise<PluginListenerHandle>;
  addListener(e: 'installStatus', fn: (s: InstallStatus) => void): Promise<PluginListenerHandle>;
}

export interface LegacyDataPlugin {
  get(): Promise<{ rows: string | null }>;
  clear(): Promise<void>;
}

export const CrateUpdater = registerPlugin<CrateUpdaterPlugin>('CrateUpdater');
export const LegacyData = registerPlugin<LegacyDataPlugin>('LegacyData');
