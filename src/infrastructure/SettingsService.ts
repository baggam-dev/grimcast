import type { StorageLike } from './SaveService.ts';

export interface UserSettings {
  readonly sfxVolume: number; // [0.0, 1.0]
  readonly sfxMuted: boolean;
  readonly bgmVolume: number; // [0.0, 1.0]
  readonly bgmMuted: boolean;
  readonly highContrast: boolean;
  readonly showControlHints: boolean;
}

export const DEFAULT_USER_SETTINGS: UserSettings = Object.freeze({
  sfxVolume: 0.8,
  sfxMuted: false,
  bgmVolume: 0.45,
  bgmMuted: false,
  highContrast: false,
  showControlHints: true,
});

export const SETTINGS_STORAGE_KEY = 'grimcast.settings.v1';

function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage restriction
  }
  return null;
}

export class SettingsService {
  private readonly storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    this.storage = storage !== undefined ? storage : getBrowserStorage();
  }

  load(): UserSettings {
    if (!this.storage) return { ...DEFAULT_USER_SETTINGS };
    try {
      const raw = this.storage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_USER_SETTINGS };
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      return {
        sfxVolume:
          typeof parsed.sfxVolume === 'number' && Number.isFinite(parsed.sfxVolume)
            ? Math.max(0, Math.min(1, parsed.sfxVolume))
            : DEFAULT_USER_SETTINGS.sfxVolume,
        sfxMuted:
          typeof parsed.sfxMuted === 'boolean'
            ? parsed.sfxMuted
            : DEFAULT_USER_SETTINGS.sfxMuted,
        bgmVolume:
          typeof parsed.bgmVolume === 'number' && Number.isFinite(parsed.bgmVolume)
            ? Math.max(0, Math.min(1, parsed.bgmVolume))
            : DEFAULT_USER_SETTINGS.bgmVolume,
        bgmMuted:
          typeof parsed.bgmMuted === 'boolean'
            ? parsed.bgmMuted
            : DEFAULT_USER_SETTINGS.bgmMuted,
        highContrast:
          typeof parsed.highContrast === 'boolean'
            ? parsed.highContrast
            : DEFAULT_USER_SETTINGS.highContrast,
        showControlHints:
          typeof parsed.showControlHints === 'boolean'
            ? parsed.showControlHints
            : DEFAULT_USER_SETTINGS.showControlHints,
      };
    } catch {
      return { ...DEFAULT_USER_SETTINGS };
    }
  }

  save(settings: UserSettings): boolean {
    if (!this.storage) return false;
    try {
      this.storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
      return true;
    } catch {
      return false;
    }
  }
}
