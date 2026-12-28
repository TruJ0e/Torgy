import { afterEach, describe, expect, it, vi } from 'vitest';
import { invoke } from '@tauri-apps/api/core';
import { check } from '@tauri-apps/plugin-updater';
import { checkForAppUpdate, installAvailableUpdate } from './updater';

vi.mock('@tauri-apps/api/app', () => ({
  getVersion: vi.fn(async () => '0.6.5-beta'),
}));
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(async () => undefined) }));
vi.mock('@tauri-apps/plugin-updater', () => ({ check: vi.fn() }));

const bridge = vi.mocked(invoke);
const checkMock = vi.mocked(check);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('updater service', () => {
  it('stays inert outside the installed Tauri runtime', async () => {
    const status = await checkForAppUpdate();
    expect(status).toEqual({
      supported: false,
      available: false,
      currentVersion: 'development',
      version: null,
      notes: null,
      message: 'Updates are available in the installed desktop app.',
    });
  });

  it('relaunches after installing so macOS runs the new bundle', async () => {
    vi.stubGlobal('window', { __TAURI_INTERNALS__: {} });
    const downloadAndInstall = vi.fn(async (onEvent?: (event: unknown) => void) => {
      onEvent?.({ event: 'Finished' });
    });
    checkMock.mockResolvedValue({
      currentVersion: '0.6.5-beta',
      version: '0.6.6-beta',
      body: null,
      downloadAndInstall,
      close: vi.fn(async () => undefined),
    } as never);

    const messages: string[] = [];
    await installAvailableUpdate((message) => messages.push(message));

    expect(downloadAndInstall).toHaveBeenCalledOnce();
    expect(bridge).toHaveBeenCalledWith('restart_app');
    expect(messages.at(-1)).toContain('Restarting');
  });
});
