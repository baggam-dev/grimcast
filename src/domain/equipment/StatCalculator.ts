import type { BalanceConfig } from '../run/BalanceConfig.ts';
import {
  EQUIPMENT_CATALOG,
  EQUIPMENT_SLOTS,
  type EquipmentDefinition,
  type EquippedLoadout,
} from './EquipmentCatalog.ts';

export interface ComputedPlayerStats {
  readonly spellPower: number;
  readonly maxShield: number;
  readonly shieldCap: number;
  readonly manaRegenPerSec: number;
  readonly areaRadiusBonus: number;
  readonly shieldRestoreBonus: number;
}

const MIN_SPELL_POWER = 0;
const MAX_SPELL_POWER = 50;
const MIN_MAX_SHIELD = 10;
const MAX_MAX_SHIELD = 120;
const MIN_MANA_REGEN = 0.3;
const MAX_MANA_REGEN = 3.0;
const MIN_AREA_BONUS = -0.1;
const MAX_AREA_BONUS = 0.2;
const MIN_SHIELD_RESTORE_BONUS = 0;
const MAX_SHIELD_RESTORE_BONUS = 25;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Pure deterministic StatCalculator:
 * Base BalanceConfig -> Equipped 4-slot Gear -> Hard Caps.
 * Never mutates shared EquipmentDefinition records.
 */
export function calculatePlayerStats(
  config: BalanceConfig,
  equipped: EquippedLoadout,
  catalog: Readonly<Record<string, EquipmentDefinition>> = EQUIPMENT_CATALOG,
): ComputedPlayerStats {
  let spellPower = 0;
  let maxShield = config.maxShield;
  let manaRegenPerSec = config.manaRegenPerSec;
  let areaRadiusBonus = 0;
  let shieldRestoreBonus = 0;

  for (const slot of EQUIPMENT_SLOTS) {
    const equipId = equipped[slot];
    if (!equipId) continue;
    const def = catalog[equipId];
    if (!def || def.slot !== slot) continue;

    spellPower += def.spellPowerBonus;
    maxShield += def.maxShieldBonus;
    manaRegenPerSec += def.manaRegenBonus;
    areaRadiusBonus += def.areaRadiusBonus;
    shieldRestoreBonus += def.shieldRestoreBonus;
  }

  const finalSpellPower = Math.round(clamp(spellPower, MIN_SPELL_POWER, MAX_SPELL_POWER));
  const finalMaxShield = Math.round(clamp(maxShield, MIN_MAX_SHIELD, MAX_MAX_SHIELD));
  const finalShieldCap =
    config.startShieldMode === 'overshield_allowed'
      ? Math.round(finalMaxShield * 1.5)
      : finalMaxShield;
  const finalManaRegen = Number(
    clamp(manaRegenPerSec, MIN_MANA_REGEN, MAX_MANA_REGEN).toFixed(2),
  );
  const finalAreaBonus = Number(
    clamp(areaRadiusBonus, MIN_AREA_BONUS, MAX_AREA_BONUS).toFixed(3),
  );
  const finalShieldRestoreBonus = Math.round(
    clamp(shieldRestoreBonus, MIN_SHIELD_RESTORE_BONUS, MAX_SHIELD_RESTORE_BONUS),
  );

  return Object.freeze({
    spellPower: finalSpellPower,
    maxShield: finalMaxShield,
    shieldCap: finalShieldCap,
    manaRegenPerSec: finalManaRegen,
    areaRadiusBonus: finalAreaBonus,
    shieldRestoreBonus: finalShieldRestoreBonus,
  });
}

export function getInitialShieldForStats(
  config: BalanceConfig,
  stats: ComputedPlayerStats,
): number {
  if (config.startShieldMode === 'partial_15') {
    return Math.min(stats.maxShield, Math.round(stats.maxShield * 0.5));
  }
  return stats.maxShield;
}
