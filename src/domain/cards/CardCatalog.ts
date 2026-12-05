import type { CardDefinition } from './types.ts';
import type { StarterDeckPreset } from '../run/BalanceConfig.ts';

const FIREBALL_DEF: CardDefinition = Object.freeze({
  id: 'fireball',
  nameKo: '화염구',
  manaCost: 2,
  targetType: 'enemy_or_ground',
  areaRadius: 0.24,
  fusionResultId: 'inferno',
  effects: Object.freeze([Object.freeze({ kind: 'damage', value: 18 })]),
  shortDescKo: '화염 18 + 소폭발 7',
  theme: 'fire',
});

const INFERNO_DEF: CardDefinition = Object.freeze({
  id: 'inferno',
  nameKo: '인페르노',
  manaCost: 4,
  targetType: 'ground_area',
  areaRadius: 0.44,
  effects: Object.freeze([Object.freeze({ kind: 'damage', value: 34 })]),
  shortDescKo: '합성 광역 34 + 점화',
  theme: 'fire',
});

const FROST_DEF: CardDefinition = Object.freeze({
  id: 'frost',
  nameKo: '서리',
  manaCost: 2,
  targetType: 'enemy_or_ground',
  areaRadius: 0.22,
  fusionResultId: 'blizzard',
  effects: Object.freeze([
    Object.freeze({ kind: 'damage', value: 10 }),
    Object.freeze({ kind: 'slow', value: 0.45, durationSec: 3.5 }),
  ]),
  shortDescKo: '소범위 10 + 3.5초 둔화',
  theme: 'frost',
});

const BLIZZARD_DEF: CardDefinition = Object.freeze({
  id: 'blizzard',
  nameKo: '빙하 폭풍',
  manaCost: 4,
  targetType: 'ground_area',
  areaRadius: 0.46,
  effects: Object.freeze([
    Object.freeze({ kind: 'damage', value: 24 }),
    Object.freeze({ kind: 'slow', value: 0.65, durationSec: 5.0 }),
  ]),
  shortDescKo: '합성 광역 24 + 5초 빙결',
  theme: 'frost',
});

const OIL_DEF: CardDefinition = Object.freeze({
  id: 'oil',
  nameKo: '기름',
  manaCost: 2,
  targetType: 'ground_area',
  areaRadius: 0.32,
  effects: Object.freeze([Object.freeze({ kind: 'oil_field', value: 0.25, durationSec: 7.0 })]),
  shortDescKo: '바닥 둔화 + 화염 점화',
  theme: 'oil',
});

const TORNADO_DEF: CardDefinition = Object.freeze({
  id: 'tornado',
  nameKo: '회오리',
  manaCost: 3,
  targetType: 'ground_area',
  areaRadius: 0.42,
  effects: Object.freeze([Object.freeze({ kind: 'tornado_pull', value: 1.0, durationSec: 2.5 })]),
  shortDescKo: '적 흡인 + 근접 중단',
  theme: 'wind',
});

const SHIELD_CHARGE_DEF: CardDefinition = Object.freeze({
  id: 'shield_charge',
  nameKo: '실드 충전',
  manaCost: 3,
  targetType: 'self',
  areaRadius: 0,
  fusionResultId: 'bastion',
  effects: Object.freeze([Object.freeze({ kind: 'shield_restore', value: 15 })]),
  shortDescKo: '실드 +15 회복',
  theme: 'shield',
});

const BASTION_DEF: CardDefinition = Object.freeze({
  id: 'bastion',
  nameKo: '성채 결계',
  manaCost: 5,
  targetType: 'self',
  areaRadius: 0,
  effects: Object.freeze([Object.freeze({ kind: 'shield_restore', value: 32, durationSec: 2.0 })]),
  shortDescKo: '합성 실드 +32 + 2초 반사',
  theme: 'shield',
});

const REFLECT_BARRIER_DEF: CardDefinition = Object.freeze({
  id: 'reflect_barrier',
  nameKo: '반사 장막',
  manaCost: 3,
  targetType: 'self',
  areaRadius: 0,
  effects: Object.freeze([Object.freeze({ kind: 'shield_restore', value: 6, durationSec: 1.4 })]),
  shortDescKo: '1.4초 투사체 반사',
  theme: 'shield',
});

const FOCUS_DEF: CardDefinition = Object.freeze({
  id: 'focus',
  nameKo: '집중',
  manaCost: 2,
  targetType: 'self',
  areaRadius: 0,
  effects: Object.freeze([Object.freeze({ kind: 'mana_focus', value: 0.65, durationSec: 8.0 })]),
  shortDescKo: '8초 마나재생 +0.65/s (중첩1)',
  theme: 'arcane',
});

const METEOR_DEF: CardDefinition = Object.freeze({
  id: 'meteor',
  nameKo: '메테오',
  manaCost: 6,
  targetType: 'ground_area',
  areaRadius: 0.48,
  effects: Object.freeze([Object.freeze({ kind: 'meteor', value: 52, durationSec: 1.2 })]),
  shortDescKo: '1.2초 지연 광역 52 + 점화',
  theme: 'fire',
});

const HEAL_DEF: CardDefinition = Object.freeze({
  id: 'heal',
  nameKo: '치유의 빛',
  manaCost: 3,
  targetType: 'self',
  areaRadius: 0,
  effects: Object.freeze([Object.freeze({ kind: 'hp_restore', value: 18 })]),
  shortDescKo: 'HP +18 회복',
  theme: 'heal',
});

export const STAGE_B_CARD_CATALOG: Readonly<Record<string, CardDefinition>> = Object.freeze({
  fireball: FIREBALL_DEF,
  inferno: INFERNO_DEF,
  frost: FROST_DEF,
  blizzard: BLIZZARD_DEF,
  oil: OIL_DEF,
  tornado: TORNADO_DEF,
  shield_charge: SHIELD_CHARGE_DEF,
  bastion: BASTION_DEF,
  reflect_barrier: REFLECT_BARRIER_DEF,
  focus: FOCUS_DEF,
  meteor: METEOR_DEF,
  heal: HEAL_DEF,
});

export const REWARD_CARD_POOL: readonly string[] = [
  'fireball',
  'frost',
  'oil',
  'tornado',
  'shield_charge',
  'reflect_barrier',
  'focus',
  'meteor',
  'heal',
];

export function getStarterDeckDefinitionIds(preset: StarterDeckPreset): readonly string[] {
  if (preset === 'aggressive_5_2') {
    return [
      'fireball',
      'fireball',
      'fireball',
      'fireball',
      'oil',
      'frost',
      'tornado',
      'shield_charge',
      'heal',
      'reflect_barrier',
    ];
  }
  // Balanced 10-card starter deck with 1 HP heal card
  return [
    'fireball',
    'fireball',
    'fireball',
    'frost',
    'frost',
    'oil',
    'tornado',
    'shield_charge',
    'heal',
    'reflect_barrier',
  ];
}
