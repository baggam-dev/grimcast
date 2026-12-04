import {
  parseAndValidateSaveJson,
  type RunSaveData,
} from '../domain/run/RunSaveData.ts';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type SaveLoadOutcome =
  | {
      readonly status: 'loaded';
      readonly data: RunSaveData;
      readonly recoveredFromBackup: boolean;
    }
  | { readonly status: 'empty' }
  | { readonly status: 'corrupt'; readonly reason: string };

export const PRIMARY_SAVE_KEY = 'grimcast.run_save.v1';
export const BACKUP_SAVE_KEY = 'grimcast.run_save.v1.bak';

function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage disabled (private mode / sandbox)
  }
  return null;
}

/**
 * Crash-safe local save adapter (Stage D-M4):
 * - Saves plain JSON snapshots at safe room boundaries only.
 * - Preserves the previous valid snapshot under BACKUP_SAVE_KEY (.bak) before updating PRIMARY_SAVE_KEY.
 * - Automatically recovers from .bak if primary is corrupted or truncated.
 * - Never throws on quota errors or blocked storage.
 */
export class SaveService {
  private readonly storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    this.storage = storage !== undefined ? storage : getBrowserStorage();
  }

  save(data: RunSaveData): boolean {
    if (!this.storage) return false;
    let serialized: string;
    try {
      serialized = JSON.stringify(data);
    } catch {
      return false;
    }

    try {
      // Preserve last known good primary as .bak before overwriting primary
      const existingPrimary = this.storage.getItem(PRIMARY_SAVE_KEY);
      if (existingPrimary) {
        const check = parseAndValidateSaveJson(existingPrimary);
        if (check.ok) {
          this.storage.setItem(BACKUP_SAVE_KEY, existingPrimary);
        }
      }
      this.storage.setItem(PRIMARY_SAVE_KEY, serialized);
      return true;
    } catch {
      return false;
    }
  }

  load(): SaveLoadOutcome {
    if (!this.storage) return { status: 'empty' };

    let rawPrimary: string | null = null;
    let rawBackup: string | null = null;
    try {
      rawPrimary = this.storage.getItem(PRIMARY_SAVE_KEY);
      rawBackup = this.storage.getItem(BACKUP_SAVE_KEY);
    } catch {
      return { status: 'empty' };
    }

    if (!rawPrimary && !rawBackup) {
      return { status: 'empty' };
    }

    let lastFailReason = 'corrupt_json';
    if (rawPrimary) {
      const primaryRes = parseAndValidateSaveJson(rawPrimary);
      if (primaryRes.ok) {
        return {
          status: 'loaded',
          data: primaryRes.data,
          recoveredFromBackup: false,
        };
      }
      lastFailReason = primaryRes.reason;
    }

    // Fall back to .bak backup if primary was corrupt/truncated
    if (rawBackup) {
      const backupRes = parseAndValidateSaveJson(rawBackup);
      if (backupRes.ok) {
        try {
          this.storage.setItem(PRIMARY_SAVE_KEY, rawBackup);
        } catch {
          // ignore restore write failure
        }
        return {
          status: 'loaded',
          data: backupRes.data,
          recoveredFromBackup: true,
        };
      }
      lastFailReason = backupRes.reason;
    }

    return { status: 'corrupt', reason: lastFailReason };
  }

  clear(): void {
    if (!this.storage) return;
    try {
      this.storage.removeItem(PRIMARY_SAVE_KEY);
      this.storage.removeItem(BACKUP_SAVE_KEY);
    } catch {
      // ignore storage errors
    }
  }
}
