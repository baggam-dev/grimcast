export type TargetType = 'single_enemy' | 'ground_area' | 'enemy_or_ground' | 'self';

export interface EffectSpec {
  readonly kind:
    | 'damage'
    | 'slow'
    | 'stun'
    | 'guard_break'
    | 'oil_field'
    | 'poison_field'
    | 'dot_curse'
    | 'tornado_pull'
    | 'shield_restore'
    | 'hp_restore'
    | 'mana_focus'
    | 'mana_burst'
    | 'hand_cycle'
    | 'line_stun'
    | 'full_apocalypse'
    | 'meteor';
  readonly value: number;
  readonly durationSec?: number;
}

export interface CardDefinition {
  readonly id: string;
  readonly nameKo: string;
  readonly manaCost: number;
  readonly targetType: TargetType;
  readonly areaRadius: number;
  readonly fusionResultId?: string;
  readonly effects: readonly EffectSpec[];
  readonly shortDescKo: string;
  readonly theme:
    | 'fire'
    | 'frost'
    | 'oil'
    | 'wind'
    | 'shield'
    | 'heal'
    | 'arcane'
    | 'poison'
    | 'legendary';
  readonly rarity?: 'common' | 'rare' | 'legendary';
  readonly isLineSkillshot?: boolean;
}

export interface CardInstance {
  readonly instanceId: number;
  readonly definitionId: string;
}

export type CastTarget =
  | { readonly kind: 'enemy'; readonly enemyId: number }
  | { readonly kind: 'ground'; readonly x: number; readonly d: number }
  | { readonly kind: 'self' };

export interface CastCommand {
  readonly selectedInstanceIds: readonly number[];
  readonly target: CastTarget;
}

export type CastFailReason =
  | 'room_already_cleared'
  | 'card_not_in_hand'
  | 'duplicate_instance_id'
  | 'invalid_fusion_pair'
  | 'insufficient_mana'
  | 'invalid_or_dead_target';

export const STAGE_A_CARD_DEFINITIONS: Readonly<Record<string, CardDefinition>> = {
  fireball: {
    id: 'fireball',
    nameKo: '화염구',
    manaCost: 2,
    targetType: 'single_enemy',
    areaRadius: 0,
    fusionResultId: 'inferno',
    effects: [{ kind: 'damage', value: 18 }],
    shortDescKo: '단일 적 화염 타격',
    theme: 'fire',
  },
  frost: {
    id: 'frost',
    nameKo: '서리',
    manaCost: 2,
    targetType: 'single_enemy',
    areaRadius: 0,
    effects: [
      { kind: 'damage', value: 10 },
      { kind: 'slow', value: 0.45, durationSec: 3.0 },
    ],
    shortDescKo: '단일 피해 + 둔화',
    theme: 'frost',
  },
  oil: {
    id: 'oil',
    nameKo: '기름',
    manaCost: 2,
    targetType: 'ground_area',
    areaRadius: 0.3,
    effects: [{ kind: 'oil_field', value: 0.25, durationSec: 6.0 }],
    shortDescKo: '바닥 범위 둔화 장판',
    theme: 'oil',
  },
  tornado: {
    id: 'tornado',
    nameKo: '회오리',
    manaCost: 3,
    targetType: 'ground_area',
    areaRadius: 0.42,
    effects: [{ kind: 'tornado_pull', value: 1.0, durationSec: 2.5 }],
    shortDescKo: '바닥 중심 흡인 제어',
    theme: 'wind',
  },
  shield_charge: {
    id: 'shield_charge',
    nameKo: '실드 충전',
    manaCost: 3,
    targetType: 'self',
    areaRadius: 0,
    effects: [{ kind: 'shield_restore', value: 15 }],
    shortDescKo: '자기 시전 실드 회복',
    theme: 'shield',
  },
};

export function createStageADummyHand(): readonly CardInstance[] {
  return [
    { instanceId: 1, definitionId: 'fireball' },
    { instanceId: 2, definitionId: 'frost' },
    { instanceId: 3, definitionId: 'oil' },
    { instanceId: 4, definitionId: 'tornado' },
    { instanceId: 5, definitionId: 'shield_charge' },
  ];
}
