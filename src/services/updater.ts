import { getVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import type { Update } from '@tauri-apps/plugin-updater';

export interface AppUpdateStatus {
  supported: boolean;
  available: boolean;
  currentVersion: string;
  version: string | null;
  notes: string | null;
  message: string;
}

let pendingUpdate: Update | null = null;
let checkGeneration = 0;

function isTauriRuntime() {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function checkForAppUpdate(): Promise<AppUpdateStatus> {
  if (!isTauriRuntime()) {
    return { supported: false, available: false, currentVersion: 'development', version: null, notes: null, message: 'Updates are available in the installed desktop app.' };
  }

  const generation = ++checkGeneration;
  const [{ check }, currentVersion] = await Promise.all([
    import('@tauri-apps/plugin-updater'),
    getVersion(),
  ]);
  const update = await check({ timeout: 15_000 });
  // Only the latest check wins; stale checks discard their handle instead of
  // clobbering a newer pendingUpdate that may be mid-install.
  if (generation !== checkGeneration) {
    if (update) await update.close().catch(() => undefined);
    return { supported: true, available: false, currentVersion, version: null, notes: null, message: 'A newer update check superseded this one.' };
  }
  if (pendingUpdate) await pendingUpdate.close().catch(() => undefined);
  pendingUpdate = update;

  if (!update) {
    return { supported: true, available: false, currentVersion, version: null, notes: null, message: `TruCalenZer ${currentVersion} is up to date.` };
  }

  return {
    supported: true,
    available: true,
    currentVersion: update.currentVersion,
    version: update.version,
    notes: update.body ?? null,
    message: `TruCalenZer ${update.version} is ready to install.`,
  };
}

export async function installAvailableUpdate(onProgress?: (message: string) => void) {
  if (!pendingUpdate) {
    const status = await checkForAppUpdate();
    if (!status.available || !pendingUpdate) throw new Error('No TruCalenZer update is currently available.');
  }

  let downloaded = 0;
  let total: number | null = null;
  onProgress?.(`Downloading TruCalenZer ${pendingUpdate.version}…`);
  await pendingUpdate.downloadAndInstall((event) => {
    if (event.event === 'Started') {
      total = event.data.contentLength ?? null;
      return;
    }
    if (event.event === 'Progress') {
      downloaded += event.data.chunkLength;
      if (total) onProgress?.(`Downloading update… ${Math.min(100, Math.round((downloaded / total) * 100))}%`);
      return;
    }
    if (event.event === 'Finished') onProgress?.('Download complete. Installing the verified update…');
  });

  pendingUpdate = null;
  // Windows exits into its installer; macOS/Linux replace the bundle in
  // place and need an explicit relaunch to run the new version. The Rust
  // command is a no-op on Windows and restarts the app elsewhere.
  onProgress?.('Update installed. Restarting TruCalenZer…');
  await invoke('restart_app');
}
