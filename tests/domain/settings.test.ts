import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RUN_STATS,
  RunStatsService,
} from '../../src/infrastructure/RunStatsService.ts';
import type { StorageLike } from '../../src/infrastructure/SaveService.ts';
import {
  DEFAULT_USER_SETTINGS,
  SettingsService,
} from '../../src/infrastructure/SettingsService.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('SettingsService (Stage E-M1)', () => {
  it('returns default user settings when storage is empty', () => {
    const svc = new SettingsService(createMemoryStorage());
    expect(svc.load()).toEqual(DEFAULT_USER_SETTINGS);
  });

  it('persists settings and clamps out-of-range sfxVolume/bgmVolume on load', () => {
    const storage = createMemoryStorage();
    const svc = new SettingsService(storage);

    const saved = svc.save({
      sfxVolume: 1.8,
      sfxMuted: true,
      bgmVolume: 1.5,
      bgmMuted: true,
      highContrast: true,
      showControlHints: false,
    });
    expect(saved).toBe(true);

    const reloaded = new SettingsService(storage).load();
    expect(reloaded).toEqual({
      sfxVolume: 1,
      sfxMuted: true,
      bgmVolume: 1,
      bgmMuted: true,
      highContrast: true,
      showControlHints: false,
    });

    svc.save({ ...reloaded, sfxVolume: -0.5, bgmVolume: -0.2 });
    const clamped = svc.load();
    expect(clamped.sfxVolume).toBe(0);
    expect(clamped.bgmVolume).toBe(0);
  });

  it('falls back safely to defaults when stored JSON is corrupted', () => {
    const storage = createMemoryStorage();
    storage.setItem('grimcast.settings.v1', '{not-valid-json');
    const svc = new SettingsService(storage);
    expect(svc.load()).toEqual(DEFAULT_USER_SETTINGS);
  });
});

describe('RunStatsService (Title Screen Records)', () => {
  it('accumulates runs, victories, bestRoomsCleared, and lastBossDefeatedKo', () => {
    const storage = createMemoryStorage();
    const svc = new RunStatsService(storage);
    expect(svc.load()).toEqual(DEFAULT_RUN_STATS);

    const afterDefeat = svc.recordRunEnd({
      victory: false,
      roomsCleared: 3,
      totalDamageDealt: 240,
    });
    expect(afterDefeat).toEqual({
      totalRuns: 1,
      victories: 0,
      bestRoomsCleared: 3,
      bestDamageDealt: 240,
      lastBossDefeatedKo: null,
    });

    const afterWin = svc.recordRunEnd({
      victory: true,
      roomsCleared: 7,
      totalDamageDealt: 890,
      bossNameKo: '용암 골렘 군주',
    });
    expect(afterWin).toEqual({
      totalRuns: 2,
      victories: 1,
      bestRoomsCleared: 7,
      bestDamageDealt: 890,
      lastBossDefeatedKo: '용암 골렘 군주',
    });

    expect(new RunStatsService(storage).load()).toEqual(afterWin);
  });
});
