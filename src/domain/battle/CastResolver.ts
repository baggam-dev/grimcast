import type {
  CardDefinition,
  CastCommand,
  CastFailReason,
} from '../cards/types.ts';
import type { DeckState } from '../cards/DeckState.ts';
import type { EnemyEntity } from '../enemies/EnemyStateMachine.ts';
import { isTargetCompatible } from '../selection/SelectionStateMachine.ts';

export type CastValidationResult =
  | {
      readonly ok: true;
      readonly definition: CardDefinition;
      readonly manaCost: number;
      readonly isFusion: boolean;
    }
  | { readonly ok: false; readonly reason: CastFailReason };

export interface CastValidationContext {
  readonly roomStatus: 'active' | 'cleared' | 'defeated';
  readonly mana: number;
  readonly deck: DeckState;
  readonly catalog: Readonly<Record<string, CardDefinition>>;
  readonly enemies: readonly EnemyEntity[];
}

/**
 * Atomically validates single-card casts AND non-adjacent 2-card fusions
 * (e.g. Fireball + Fireball -> Inferno) before any mana or card is consumed.
 */
export function validateCastCommand(
  command: CastCommand,
  ctx: CastValidationContext,
): CastValidationResult {
  if (ctx.roomStatus !== 'active') {
    return { ok: false, reason: 'room_already_cleared' };
  }

  const ids = command.selectedInstanceIds;
  if (ids.length === 0) {
    return { ok: false, reason: 'card_not_in_hand' };
  }

  const uniqueIds = new Set(ids);
  if (uniqueIds.size !== ids.length) {
    return { ok: false, reason: 'duplicate_instance_id' };
  }

  const instances = [];
  for (const id of ids) {
    const slotIdx = ctx.deck.findHandSlotIndex(id);
    if (slotIdx === -1) {
      return { ok: false, reason: 'card_not_in_hand' };
    }
    instances.push(ctx.deck.handSlots[slotIdx]!);
  }

  let resolvedDef: CardDefinition | undefined;
  let isFusion = false;

  if (instances.length === 1) {
    resolvedDef = ctx.catalog[instances[0].definitionId];
  } else if (instances.length === 2) {
    const [a, b] = instances;
    if (a.definitionId !== b.definitionId) {
      return { ok: false, reason: 'invalid_fusion_pair' };
    }
    const baseDef = ctx.catalog[a.definitionId];
    if (!baseDef?.fusionResultId || !ctx.catalog[baseDef.fusionResultId]) {
      return { ok: false, reason: 'invalid_fusion_pair' };
    }
    resolvedDef = ctx.catalog[baseDef.fusionResultId];
    isFusion = true;
  } else {
    return { ok: false, reason: 'invalid_fusion_pair' };
  }

  if (!resolvedDef) {
    return { ok: false, reason: 'card_not_in_hand' };
  }

  if (!isTargetCompatible(resolvedDef.targetType, command.target)) {
    return { ok: false, reason: 'invalid_or_dead_target' };
  }

  if (command.target.kind === 'enemy') {
    const enemyId = command.target.enemyId;
    const targetEnemy = ctx.enemies.find((e) => e.id === enemyId);
    if (!targetEnemy || !targetEnemy.alive) {
      return { ok: false, reason: 'invalid_or_dead_target' };
    }
  }

  if (ctx.mana < resolvedDef.manaCost) {
    return { ok: false, reason: 'insufficient_mana' };
  }

  return {
    ok: true,
    definition: resolvedDef,
    manaCost: resolvedDef.manaCost,
    isFusion,
  };
}
