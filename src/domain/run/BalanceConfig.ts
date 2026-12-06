export type StartShieldMode = 'full_30' | 'partial_15' | 'overshield_allowed';
export type StarterDeckPreset = 'balanced_4_3' | 'aggressive_5_2';
export type AscensionLevel = 0 | 1 | 2 | 3;

export const ASCENSION_META: Readonly<
  Record<AscensionLevel, { readonly labelKo: string; readonly descKo: string }>
> = Object.freeze({
  0: { labelKo: '일반', descKo: '표준 던전 난이도' },
  1: { labelKo: '어센션 1', descKo: '적 HP +15% · 정예/보스 골드 +20%' },
  2: { labelKo: '어센션 2', descKo: '적 공격력 +2 · 보스 2페이즈 HP 60% 각성' },
  3: { labelKo: '어센션 3', descKo: '시작 HP 85 · 모든 전투방 변형자 적용' },
});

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
  readonly ascensionLevel?: AscensionLevel;
}

export const DEFAULT_BALANCE_CONFIG: BalanceConfig = {
  startShieldMode: 'full_30',
  starterDeckPreset: 'balanced_4_3',
  manaRegenPerSec: 1.35,
  basicBoltEnabled: false,
  maxHp: 100,
  maxShield: 30,
  maxOvershield: 45,
  maxMana: 10,
  startMana: 5,
  discardCooldownSec: 3.0,
  ascensionLevel: 0,
};

export function getEffectiveMaxHpForConfig(config: BalanceConfig): number {
  return (config.ascensionLevel ?? 0) >= 3 ? Math.min(config.maxHp, 85) : config.maxHp;
}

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
