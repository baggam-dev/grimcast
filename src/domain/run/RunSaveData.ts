import { STAGE_B_CARD_CATALOG } from '../cards/CardCatalog.ts';
import {
  ARTIFACT_CATALOG,
  type ArtifactId,
} from '../equipment/ArtifactCatalog.ts';
import {
  EQUIPMENT_CATALOG,
  EQUIPMENT_SLOTS,
  createStarterLoadout,
  type EquipmentSlot,
} from '../equipment/EquipmentCatalog.ts';
import {
  DEFAULT_BALANCE_CONFIG,
  type BalanceConfig,
} from './BalanceConfig.ts';
import {
  RunState,
  STAGE_C_ROUTE_GRAPH,
  type ComboId,
  type RunTelemetryTotals,
} from './RunState.ts';

export const SAVE_VERSION = 1;
export const CONTENT_VERSION = '0.4.0';

export type RunSaveBoundary = 'reward' | 'route' | 'shop';

export interface SerializedRunPayload {
  readonly seed: number;
  readonly hp: number;
  readonly gold: number;
  readonly currentNodeId: string;
  readonly clearedNodeIds: readonly string[];
  readonly deckDefinitionIds: readonly string[];
  readonly equipped: Readonly<Record<EquipmentSlot, string | null>>;
  readonly inventoryEquipmentIds: readonly string[];
  readonly ownedArtifactIds: readonly ArtifactId[];
  readonly discoveredCombos: readonly ComboId[];
  readonly totals: Readonly<RunTelemetryTotals>;
}

export interface RunSaveData {
  readonly saveVersion: number;
  readonly contentVersion: string;
  readonly savedAtIso: string;
  readonly boundary: RunSaveBoundary;
  readonly config: BalanceConfig;
  readonly run: SerializedRunPayload;
}

export type SaveParseResult =
  | { readonly ok: true; readonly data: RunSaveData }
  | {
      readonly ok: false;
      readonly reason: 'corrupt_json' | 'newer_version' | 'invalid_schema';
    };

const VALID_BOUNDARIES = new Set<string>(['reward', 'route', 'shop']);
const VALID_COMBOS = new Set<string>([
  'oil_ignition',
  'fireball_fusion',
  'projectile_reflect',
]);

// Versioned migration chain (v -> v+1). Keep every migration forever once shipped.
const MIGRATIONS: Readonly<Record<number, (raw: Record<string, unknown>) => Record<string, unknown>>> =
  Object.freeze({});

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function sanitizeBalanceConfig(raw: unknown): BalanceConfig {
  if (!isRecord(raw)) return { ...DEFAULT_BALANCE_CONFIG };
  const startShieldMode =
    raw.startShieldMode === 'full_30' ||
    raw.startShieldMode === 'partial_15' ||
    raw.startShieldMode === 'overshield_allowed'
      ? raw.startShieldMode
      : DEFAULT_BALANCE_CONFIG.startShieldMode;
  const starterDeckPreset =
    raw.starterDeckPreset === 'balanced_4_3' || raw.starterDeckPreset === 'aggressive_5_2'
      ? raw.starterDeckPreset
      : DEFAULT_BALANCE_CONFIG.starterDeckPreset;
  const manaRegenPerSec =
    typeof raw.manaRegenPerSec === 'number' && Number.isFinite(raw.manaRegenPerSec)
      ? Math.max(0.4, Math.min(2.5, raw.manaRegenPerSec))
      : DEFAULT_BALANCE_CONFIG.manaRegenPerSec;
  const basicBoltEnabled =
    typeof raw.basicBoltEnabled === 'boolean'
      ? raw.basicBoltEnabled
      : DEFAULT_BALANCE_CONFIG.basicBoltEnabled;

  return {
    ...DEFAULT_BALANCE_CONFIG,
    startShieldMode,
    starterDeckPreset,
    manaRegenPerSec,
    basicBoltEnabled,
  };
}

function sanitizeTotals(raw: unknown): RunTelemetryTotals {
  const num = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
  if (!isRecord(raw)) {
    return {
      roomsCleared: 0,
      cardsCast: 0,
      fusionsCast: 0,
      ignitionsTriggered: 0,
      reflectionsTriggered: 0,
      totalDamageDealt: 0,
      totalHpLost: 0,
    };
  }
  return {
    roomsCleared: num(raw.roomsCleared),
    cardsCast: num(raw.cardsCast),
    fusionsCast: num(raw.fusionsCast),
    ignitionsTriggered: num(raw.ignitionsTriggered),
    reflectionsTriggered: num(raw.reflectionsTriggered),
    totalDamageDealt: num(raw.totalDamageDealt),
    totalHpLost: num(raw.totalHpLost),
  };
}

/**
 * Parses, migrates, and defensively validates raw save JSON without throwing.
 * Refuses saves stamped with a newer saveVersion than SAVE_VERSION.
 */
export function parseAndValidateSaveJson(rawJson: string): SaveParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, reason: 'corrupt_json' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, reason: 'invalid_schema' };
  }

  const rawVersion = parsed.saveVersion;
  if (typeof rawVersion !== 'number' || !Number.isFinite(rawVersion) || rawVersion < 1) {
    return { ok: false, reason: 'invalid_schema' };
  }
  let version = Math.trunc(rawVersion);
  if (version > SAVE_VERSION) {
    return { ok: false, reason: 'newer_version' };
  }

  let current: Record<string, unknown> = { ...parsed };
  while (version < SAVE_VERSION) {
    const migrate = MIGRATIONS[version];
    if (!migrate) return { ok: false, reason: 'invalid_schema' };
    current = migrate(current);
    version += 1;
    current.saveVersion = version;
  }

  if (typeof current.boundary !== 'string' || !VALID_BOUNDARIES.has(current.boundary)) {
    return { ok: false, reason: 'invalid_schema' };
  }

  const runRaw = current.run;
  if (!isRecord(runRaw)) {
    return { ok: false, reason: 'invalid_schema' };
  }

  const validNodeIds = new Set(STAGE_C_ROUTE_GRAPH.map((n) => n.id));
  if (typeof runRaw.currentNodeId !== 'string' || !validNodeIds.has(runRaw.currentNodeId)) {
    return { ok: false, reason: 'invalid_schema' };
  }

  if (typeof runRaw.seed !== 'number' || !Number.isFinite(runRaw.seed)) {
    return { ok: false, reason: 'invalid_schema' };
  }
  if (typeof runRaw.hp !== 'number' || !Number.isFinite(runRaw.hp)) {
    return { ok: false, reason: 'invalid_schema' };
  }
  if (typeof runRaw.gold !== 'number' || !Number.isFinite(runRaw.gold)) {
    return { ok: false, reason: 'invalid_schema' };
  }

  if (!Array.isArray(runRaw.deckDefinitionIds)) {
    return { ok: false, reason: 'invalid_schema' };
  }
  const deckDefinitionIds = runRaw.deckDefinitionIds.filter(
    (id): id is string => typeof id === 'string' && id in STAGE_B_CARD_CATALOG,
  );
  if (deckDefinitionIds.length < 5) {
    return { ok: false, reason: 'invalid_schema' };
  }

  const config = sanitizeBalanceConfig(current.config);
  const starterLoadout = createStarterLoadout();
  const equipped: Record<EquipmentSlot, string | null> = { ...starterLoadout };
  if (isRecord(runRaw.equipped)) {
    for (const slot of EQUIPMENT_SLOTS) {
      const val = runRaw.equipped[slot];
      if (val === null) {
        equipped[slot] = null;
      } else if (
        typeof val === 'string' &&
        EQUIPMENT_CATALOG[val] &&
        EQUIPMENT_CATALOG[val].slot === slot
      ) {
        equipped[slot] = val;
      }
    }
  }

  const inventoryEquipmentIds = Array.isArray(runRaw.inventoryEquipmentIds)
    ? runRaw.inventoryEquipmentIds.filter(
        (id): id is string => typeof id === 'string' && id in EQUIPMENT_CATALOG,
      )
    : [];

  const ownedArtifactIds = Array.isArray(runRaw.ownedArtifactIds)
    ? Array.from(
        new Set(
          runRaw.ownedArtifactIds.filter(
            (id): id is ArtifactId => typeof id === 'string' && id in ARTIFACT_CATALOG,
          ),
        ),
      )
    : [];

  const clearedNodeIds = Array.isArray(runRaw.clearedNodeIds)
    ? Array.from(
        new Set(
          runRaw.clearedNodeIds.filter(
            (id): id is string => typeof id === 'string' && validNodeIds.has(id),
          ),
        ),
      )
    : [];

  const discoveredCombos = Array.isArray(runRaw.discoveredCombos)
    ? Array.from(
        new Set(
          runRaw.discoveredCombos.filter(
            (id): id is ComboId => typeof id === 'string' && VALID_COMBOS.has(id),
          ),
        ),
      )
    : [];

  const data: RunSaveData = {
    saveVersion: SAVE_VERSION,
    contentVersion:
      typeof current.contentVersion === 'string' ? current.contentVersion : CONTENT_VERSION,
    savedAtIso:
      typeof current.savedAtIso === 'string' ? current.savedAtIso : new Date(0).toISOString(),
    boundary: current.boundary as RunSaveBoundary,
    config,
    run: {
      seed: Math.trunc(runRaw.seed),
      hp: Math.max(1, Math.min(config.maxHp, Math.round(runRaw.hp))),
      gold: Math.max(0, Math.round(runRaw.gold)),
      currentNodeId: runRaw.currentNodeId,
      clearedNodeIds,
      deckDefinitionIds,
      equipped,
      inventoryEquipmentIds,
      ownedArtifactIds,
      discoveredCombos,
      totals: sanitizeTotals(runRaw.totals),
    },
  };

  return { ok: true, data };
}

export function serializeRunState(
  run: RunState,
  boundary: RunSaveBoundary,
  savedAtIso = new Date().toISOString(),
): RunSaveData {
  return {
    saveVersion: SAVE_VERSION,
    contentVersion: CONTENT_VERSION,
    savedAtIso,
    boundary,
    config: { ...run.config },
    run: {
      seed: run.seed,
      hp: run.hp,
      gold: run.gold,
      currentNodeId: run.currentNodeId,
      clearedNodeIds: [...run.clearedNodeIds],
      deckDefinitionIds: [...run.deckDefinitionIds],
      equipped: { ...run.equipped },
      inventoryEquipmentIds: [...run.inventoryEquipmentIds],
      ownedArtifactIds: [...run.ownedArtifactIds],
      discoveredCombos: Array.from(run.discoveredCombos),
      totals: { ...run.totals },
    },
  };
}

export function restoreRunState(data: RunSaveData): RunState {
  const run = new RunState({
    seed: data.run.seed,
    config: { ...data.config },
  });
  run.hp = Math.max(1, Math.min(run.maxHp, data.run.hp));
  run.gold = Math.max(0, data.run.gold);
  run.currentNodeId = data.run.currentNodeId;
  run.clearedNodeIds.length = 0;
  run.clearedNodeIds.push(...data.run.clearedNodeIds);
  run.deckDefinitionIds = [...data.run.deckDefinitionIds];
  run.equipped = { ...data.run.equipped };
  run.inventoryEquipmentIds = [...data.run.inventoryEquipmentIds];
  run.ownedArtifactIds = [...data.run.ownedArtifactIds];
  run.discoveredCombos.clear();
  for (const combo of data.run.discoveredCombos) {
    run.discoveredCombos.add(combo);
  }
  Object.assign(run.totals, data.run.totals);

  // Rebuild boundary-specific offers deterministically from saved state
  if (data.boundary === 'reward') {
    run.generateRewardOptions();
  } else if (data.boundary === 'shop') {
    run.generateShopInventory();
  }

  return run;
}
