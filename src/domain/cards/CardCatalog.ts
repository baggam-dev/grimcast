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
  manaCost: 5,
  targetType: 'ground_area',
  areaRadius: 0.48,
  effects: Object.freeze([Object.freeze({ kind: 'meteor', value: 52, durationSec: 1.2 })]),
  shortDescKo: '1.2초 지연 광역 52 + 점화',
  theme: 'fire',
  rarity: 'rare',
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

const CHAIN_LIGHTNING_DEF: CardDefinition = Object.freeze({
  id: 'chain_lightning',
  nameKo: '연쇄 번개',
  manaCost: 3,
  targetType: 'enemy_or_ground',
  areaRadius: 0.24,
  fusionResultId: 'thunderstorm',
  effects: Object.freeze([Object.freeze({ kind: 'damage', value: 14 })]),
  shortDescKo: '14 + 주변 2체 10 연쇄',
  theme: 'arcane',
});

const THUNDERSTORM_DEF: CardDefinition = Object.freeze({
  id: 'thunderstorm',
  nameKo: '뇌전 폭풍',
  manaCost: 5,
  targetType: 'ground_area',
  areaRadius: 0.48,
  effects: Object.freeze([
    Object.freeze({ kind: 'damage', value: 30 }),
    Object.freeze({ kind: 'slow', value: 0.5, durationSec: 3.0 }),
  ]),
  shortDescKo: '합성 광역 30 + 3초 감전',
  theme: 'arcane',
});

const SIPHON_DEF: CardDefinition = Object.freeze({
  id: 'siphon',
  nameKo: '마력 흡수',
  manaCost: 3,
  targetType: 'enemy_or_ground',
  areaRadius: 0.22,
  fusionResultId: 'soul_drain',
  effects: Object.freeze([
    Object.freeze({ kind: 'damage', value: 14 }),
    Object.freeze({ kind: 'hp_restore', value: 7 }),
  ]),
  shortDescKo: '피해 14 + HP +7 흡수',
  theme: 'heal',
});

const SOUL_DRAIN_DEF: CardDefinition = Object.freeze({
  id: 'soul_drain',
  nameKo: '영혼 착취',
  manaCost: 5,
  targetType: 'ground_area',
  areaRadius: 0.44,
  effects: Object.freeze([
    Object.freeze({ kind: 'damage', value: 26 }),
    Object.freeze({ kind: 'hp_restore', value: 14 }),
    Object.freeze({ kind: 'shield_restore', value: 14 }),
  ]),
  shortDescKo: '합성 광역 26 + HP/실드 +14',
  theme: 'heal',
});

const BASH_DEF: CardDefinition = Object.freeze({
  id: 'bash',
  nameKo: '배쉬',
  manaCost: 1,
  targetType: 'enemy_or_ground',
  areaRadius: 0.22,
  fusionResultId: 'earthshatter',
  effects: Object.freeze([
    Object.freeze({ kind: 'damage', value: 8 }),
    Object.freeze({ kind: 'stun', value: 0.14, durationSec: 1.2 }),
    Object.freeze({ kind: 'guard_break', value: 1 }),
  ]),
  shortDescKo: '8 + 1.2초 기절 + 방패 파괴',
  theme: 'shield',
});

const EARTHSHATTER_DEF: CardDefinition = Object.freeze({
  id: 'earthshatter',
  nameKo: '대지 분쇄',
  manaCost: 3,
  targetType: 'ground_area',
  areaRadius: 0.44,
  effects: Object.freeze([
    Object.freeze({ kind: 'damage', value: 24 }),
    Object.freeze({ kind: 'stun', value: 0.2, durationSec: 1.8 }),
    Object.freeze({ kind: 'guard_break', value: 1 }),
  ]),
  shortDescKo: '합성 광역 24 + 1.8초 기절',
  theme: 'shield',
});

const CRESCENDO_WAVE_DEF: CardDefinition = Object.freeze({
  id: 'crescendo_wave',
  nameKo: '공명 파동',
  manaCost: 4,
  targetType: 'ground_area',
  areaRadius: 0.26,
  isLineSkillshot: true,
  effects: Object.freeze([Object.freeze({ kind: 'line_stun', value: 18, durationSec: 2.2 })]),
  shortDescKo: '직선 관통 18 + 2.2초 기절',
  theme: 'arcane',
  rarity: 'rare',
});

const POISON_CLOUD_DEF: CardDefinition = Object.freeze({
  id: 'poison_cloud',
  nameKo: '독안개',
  manaCost: 2,
  targetType: 'ground_area',
  areaRadius: 0.34,
  fusionResultId: 'plague_field',
  effects: Object.freeze([Object.freeze({ kind: 'poison_field', value: 6, durationSec: 6.0 })]),
  shortDescKo: '6초 독 장판 (초당 6 · 관통)',
  theme: 'poison',
});

const PLAGUE_FIELD_DEF: CardDefinition = Object.freeze({
  id: 'plague_field',
  nameKo: '역병 지대',
  manaCost: 4,
  targetType: 'ground_area',
  areaRadius: 0.48,
  effects: Object.freeze([
    Object.freeze({ kind: 'damage', value: 14 }),
    Object.freeze({ kind: 'poison_field', value: 10, durationSec: 7.0 }),
    Object.freeze({ kind: 'slow', value: 0.35, durationSec: 5.0 }),
  ]),
  shortDescKo: '합성 14 + 7초 초당 10 독',
  theme: 'poison',
});

const CURSE_BURN_DEF: CardDefinition = Object.freeze({
  id: 'curse_burn',
  nameKo: '부식의 저주',
  manaCost: 2,
  targetType: 'enemy_or_ground',
  areaRadius: 0.2,
  effects: Object.freeze([
    Object.freeze({ kind: 'damage', value: 6 }),
    Object.freeze({ kind: 'dot_curse', value: 7, durationSec: 6.0 }),
  ]),
  shortDescKo: '6초 초당 7 도트 + 취약 +25%',
  theme: 'poison',
});

const MANA_SURGE_DEF: CardDefinition = Object.freeze({
  id: 'mana_surge',
  nameKo: '마나 쇄도',
  manaCost: 0,
  targetType: 'self',
  areaRadius: 0,
  effects: Object.freeze([
    Object.freeze({ kind: 'mana_burst', value: 2.0 }),
    Object.freeze({ kind: 'shield_restore', value: 4 }),
  ]),
  shortDescKo: '즉시 마나 +2 · 실드 +4',
  theme: 'arcane',
});

const ARCANE_CYCLE_DEF: CardDefinition = Object.freeze({
  id: 'arcane_cycle',
  nameKo: '순환의 서',
  manaCost: 1,
  targetType: 'self',
  areaRadius: 0,
  effects: Object.freeze([Object.freeze({ kind: 'hand_cycle', value: 0.5 })]),
  shortDescKo: '손패 전체 교체 + 마나 0.5',
  theme: 'wind',
});

const APOCALYPSE_DEF: CardDefinition = Object.freeze({
  id: 'apocalypse',
  nameKo: '종말의 심판',
  manaCost: 7,
  targetType: 'ground_area',
  areaRadius: 2.0,
  effects: Object.freeze([
    Object.freeze({ kind: 'full_apocalypse', value: 48, durationSec: 1.5 }),
  ]),
  shortDescKo: '전설 · 전체 48 관통 + 기절',
  theme: 'legendary',
  rarity: 'legendary',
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
  chain_lightning: CHAIN_LIGHTNING_DEF,
  thunderstorm: THUNDERSTORM_DEF,
  siphon: SIPHON_DEF,
  soul_drain: SOUL_DRAIN_DEF,
  bash: BASH_DEF,
  earthshatter: EARTHSHATTER_DEF,
  crescendo_wave: CRESCENDO_WAVE_DEF,
  poison_cloud: POISON_CLOUD_DEF,
  plague_field: PLAGUE_FIELD_DEF,
  curse_burn: CURSE_BURN_DEF,
  mana_surge: MANA_SURGE_DEF,
  arcane_cycle: ARCANE_CYCLE_DEF,
  apocalypse: APOCALYPSE_DEF,
});

export const REWARD_CARD_POOL: readonly string[] = [
  'fireball',
  'frost',
  'chain_lightning',
  'siphon',
  'bash',
  'crescendo_wave',
  'poison_cloud',
  'curse_burn',
  'oil',
  'tornado',
  'shield_charge',
  'reflect_barrier',
  'focus',
  'mana_surge',
  'arcane_cycle',
  'meteor',
  'heal',
];

export const LEGENDARY_CARD_POOL: readonly string[] = ['apocalypse'];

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
