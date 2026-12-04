import type { CardDefinition } from './types.ts';
import type { StarterDeckPreset } from '../run/BalanceConfig.ts';

const FIREBALL_DEF: CardDefinition = Object.freeze({
  id: 'fireball',
  nameKo: '화염구',
  manaCost: 2,
  targetType: 'single_enemy',
  areaRadius: 0.24, // small splash on impact
  fusionResultId: 'inferno',
  effects: Object.freeze([Object.freeze({ kind: 'damage', value: 18 })]),
  shortDescKo: '단일 18 + 소폭발 7',
  theme: 'fire',
});

const FROST_DEF: CardDefinition = Object.freeze({
  id: 'frost',
  nameKo: '서리',
  manaCost: 2,
  targetType: 'single_enemy',
  areaRadius: 0,
  effects: Object.freeze([
    Object.freeze({ kind: 'damage', value: 10 }),
    Object.freeze({ kind: 'slow', value: 0.45, durationSec: 3.5 }),
  ]),
  shortDescKo: '피해 10 + 3.5초 둔화',
  theme: 'frost',
});

const SHIELD_CHARGE_DEF: CardDefinition = Object.freeze({
  id: 'shield_charge',
  nameKo: '실드 충전',
  manaCost: 3,
  targetType: 'self',
  areaRadius: 0,
  effects: Object.freeze([Object.freeze({ kind: 'shield_restore', value: 15 })]),
  shortDescKo: '실드 +15 회복',
  theme: 'shield',
});

export const STAGE_B_CARD_CATALOG: Readonly<Record<string, CardDefinition>> = Object.freeze({
  fireball: FIREBALL_DEF,
  frost: FROST_DEF,
  shield_charge: SHIELD_CHARGE_DEF,
});

export function getStarterDeckDefinitionIds(preset: StarterDeckPreset): readonly string[] {
  if (preset === 'aggressive_5_2') {
    return [
      'fireball',
      'fireball',
      'fireball',
      'fireball',
      'fireball',
      'frost',
      'frost',
      'frost',
      'shield_charge',
      'shield_charge',
    ];
  }
  // Default balanced_4_3: 4 Fireball, 3 Frost, 3 Shield Charge (10 cards)
  return [
    'fireball',
    'fireball',
    'fireball',
    'fireball',
    'frost',
    'frost',
    'frost',
    'shield_charge',
    'shield_charge',
    'shield_charge',
  ];
}
