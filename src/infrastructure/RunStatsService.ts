import type { StorageLike } from './SaveService.ts';

export interface RunStats {
  readonly totalRuns: number;
  readonly victories: number;
  readonly bestRoomsCleared: number;
  readonly bestDamageDealt: number;
  readonly lastBossDefeatedKo: string | null;
}

export const DEFAULT_RUN_STATS: RunStats = Object.freeze({
  totalRuns: 0,
  victories: 0,
  bestRoomsCleared: 0,
  bestDamageDealt: 0,
  lastBossDefeatedKo: null,
});

export const RUN_STATS_STORAGE_KEY = 'grimcast.runStats.v1';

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

function nonNegativeInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

export class RunStatsService {
  private readonly storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    this.storage = storage !== undefined ? storage : getBrowserStorage();
  }

  load(): RunStats {
    if (!this.storage) return { ...DEFAULT_RUN_STATS };
    try {
      const raw = this.storage.getItem(RUN_STATS_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_RUN_STATS };
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      return {
        totalRuns: nonNegativeInt(parsed.totalRuns),
        victories: nonNegativeInt(parsed.victories),
        bestRoomsCleared: nonNegativeInt(parsed.bestRoomsCleared),
        bestDamageDealt: nonNegativeInt(parsed.bestDamageDealt),
        lastBossDefeatedKo:
          typeof parsed.lastBossDefeatedKo === 'string' && parsed.lastBossDefeatedKo.length > 0
            ? parsed.lastBossDefeatedKo
            : null,
      };
    } catch {
      return { ...DEFAULT_RUN_STATS };
    }
  }

  save(stats: RunStats): boolean {
    if (!this.storage) return false;
    try {
      this.storage.setItem(RUN_STATS_STORAGE_KEY, JSON.stringify(stats));
      return true;
    } catch {
      return false;
    }
  }

  recordRunEnd(params: {
    readonly victory: boolean;
    readonly roomsCleared: number;
    readonly totalDamageDealt: number;
    readonly bossNameKo?: string | null;
  }): RunStats {
    const prev = this.load();
    const next: RunStats = {
      totalRuns: prev.totalRuns + 1,
      victories: prev.victories + (params.victory ? 1 : 0),
      bestRoomsCleared: Math.max(prev.bestRoomsCleared, Math.max(0, Math.floor(params.roomsCleared))),
      bestDamageDealt: Math.max(
        prev.bestDamageDealt,
        Math.max(0, Math.floor(params.totalDamageDealt)),
      ),
      lastBossDefeatedKo:
        params.victory && params.bossNameKo ? params.bossNameKo : prev.lastBossDefeatedKo,
    };
    this.save(next);
    return next;
  }
}
