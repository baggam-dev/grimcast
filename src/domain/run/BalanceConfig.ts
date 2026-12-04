export type StartShieldMode = 'full_30' | 'partial_15' | 'overshield_allowed';
export type StarterDeckPreset = 'balanced_4_3' | 'aggressive_5_2';

export interface BalanceConfig {
  readonly startShieldMode: StartShieldMode;
  readonly starterDeckPreset: StarterDeckPreset;
  readonly manaRegenPerSec: number;
  readonly basicBoltEnabled: boolean;
  readonly maxHp: number;
  readonly maxShield: number;
  readonly maxOvershield: number;
  readonly maxMana: number;
  readonly startMana: number;
  readonly discardCooldownSec: number;
}

export const DEFAULT_BALANCE_CONFIG: BalanceConfig = {
  startShieldMode: 'full_30',
  starterDeckPreset: 'balanced_4_3',
  manaRegenPerSec: 1.0,
  basicBoltEnabled: false,
  maxHp: 100,
  maxShield: 30,
  maxOvershield: 45,
  maxMana: 10,
  startMana: 5,
  discardCooldownSec: 3.0,
};

export function getInitialShieldForConfig(config: BalanceConfig): number {
  switch (config.startShieldMode) {
    case 'partial_15':
      return Math.min(15, config.maxShield);
    case 'full_30':
    case 'overshield_allowed':
      return config.maxShield;
  }
}

export function getShieldCapForConfig(config: BalanceConfig): number {
  return config.startShieldMode === 'overshield_allowed'
    ? config.maxOvershield
    : config.maxShield;
}
