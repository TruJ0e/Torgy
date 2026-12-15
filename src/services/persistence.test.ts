import { describe, expect, it } from 'vitest';
import { createInitialSnapshot, DEFAULT_COPILOT_URL } from '../data/mock';
import { migrateSnapshot, parseBackupJson } from './persistence';

describe('backup migration and restore', () => {
  it('round-trips the current schema', () => {
    const source = createInitialSnapshot();
    const restored = parseBackupJson(JSON.stringify(source));
    expect(restored.schemaVersion).toBe(2);
    expect(restored.deviceId).toBe(source.deviceId);
    expect(restored.tasks).toEqual([]);
  });

  it('migrates the original v1 shape without introducing credentials', () => {
    const restored = migrateSnapshot({
      schemaVersion: 1,
      deviceId: 'old-device',
      students: [{ id: 's1', displayName: 'Student', initials: 'S', mailboxId: null }],
      tasks: [],
      syncQueue: [],
      nextSyncSequence: 1,
      settings: { role: 'coordinator' },
      updatedAt: '2026-09-09T00:00:00Z',
    });
    expect(restored?.schemaVersion).toBe(2);
    expect(restored?.students[0].canvasUserId).toBeNull();
    expect(restored?.students[0].pairingState).toBe('unpaired');
    expect((restored?.settings as unknown as Record<string, unknown>).canvasToken).toBeUndefined();
    expect(restored?.settings.appearanceTheme).toBe('neutral');
    expect(restored?.settings.appearanceTextSize).toBe('standard');
  });

  it('adds appearance defaults to an older v2 snapshot without changing its data', () => {
    const source = createInitialSnapshot();
    const { appearanceTheme: _theme, appearanceFont: _font, ...olderSettings } = source.settings;
    const restored = migrateSnapshot({ ...source, settings: olderSettings });

    expect(restored?.deviceId).toBe(source.deviceId);
    expect(restored?.settings.appearanceTheme).toBe('neutral');
    expect(restored?.settings.appearanceFont).toBe('system');
  });

  it('defaults Copilot on with the approved URL for fresh installs', () => {
    const fresh = createInitialSnapshot();
    expect(fresh.settings.copilotEnabled).toBe(true);
    expect(fresh.settings.copilotUrl).toBe('https://copilot.microsoft.com');
    expect(DEFAULT_COPILOT_URL).toBe('https://copilot.microsoft.com');
  });

  it('migration respects a saved Copilot opt-out but fills an empty URL', () => {
    const source = createInitialSnapshot();
    const restored = migrateSnapshot({ ...source, settings: { ...source.settings, copilotEnabled: false, copilotUrl: '' } });
    expect(restored?.settings.copilotEnabled).toBe(false);
    expect(restored?.settings.copilotUrl).toBe(DEFAULT_COPILOT_URL);
  });

  it('migration defaults Copilot on when the saved snapshot predates the setting', () => {
    const source = createInitialSnapshot();
    const { copilotEnabled: _enabled, copilotUrl: _url, ...olderSettings } = source.settings;
    const restored = migrateSnapshot({ ...source, settings: olderSettings });
    expect(restored?.settings.copilotEnabled).toBe(true);
    expect(restored?.settings.copilotUrl).toBe(DEFAULT_COPILOT_URL);
  });

  it('migration preserves a saved custom Copilot URL', () => {
    const source = createInitialSnapshot();
    const restored = migrateSnapshot({ ...source, settings: { ...source.settings, copilotUrl: 'https://m365.cloud.microsoft' } });
    expect(restored?.settings.copilotUrl).toBe('https://m365.cloud.microsoft');
  });

  it('rejects unrelated JSON', () => {
    expect(() => parseBackupJson('{"hello":"world"}')).toThrow(/supported TruCalenZer backup/i);
  });
});
