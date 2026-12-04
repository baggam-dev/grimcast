export interface PlayerVitals {
  hp: number;
  readonly maxHp: number;
  shield: number;
  readonly maxShield: number;
}

export interface DamageOptions {
  readonly nullified?: boolean;
  readonly damageReductionFlat?: number;
}

export interface PlayerDamageResult {
  readonly incoming: number;
  readonly shieldAbsorbed: number;
  readonly hpLost: number;
  readonly defeated: boolean;
}

/**
 * Deterministic player damage pipeline:
 * nullify/reflect -> flat reduction -> shield deduction -> overflow HP deduction -> death.
 */
export function resolvePlayerDamage(
  vitals: PlayerVitals,
  rawDamage: number,
  options: DamageOptions = {},
): PlayerDamageResult {
  if (rawDamage <= 0 || options.nullified) {
    return {
      incoming: Math.max(0, rawDamage),
      shieldAbsorbed: 0,
      hpLost: 0,
      defeated: vitals.hp <= 0,
    };
  }

  const reduced = Math.max(0, rawDamage - (options.damageReductionFlat ?? 0));
  const shieldAbsorbed = Math.min(vitals.shield, reduced);
  vitals.shield -= shieldAbsorbed;

  const overflow = reduced - shieldAbsorbed;
  const hpLost = Math.min(vitals.hp, overflow);
  vitals.hp -= hpLost;

  return {
    incoming: reduced,
    shieldAbsorbed,
    hpLost,
    defeated: vitals.hp <= 0,
  };
}

export function restorePlayerShield(
  vitals: PlayerVitals,
  amount: number,
  shieldCap: number,
): number {
  if (amount <= 0) return 0;
  const before = vitals.shield;
  vitals.shield = Math.min(shieldCap, vitals.shield + amount);
  return vitals.shield - before;
}
