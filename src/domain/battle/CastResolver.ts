import type {
  CardDefinition,
  CastCommand,
  CastFailReason,
} from '../cards/types.ts';
import type { DeckState } from '../cards/DeckState.ts';
import type { EnemyEntity } from '../enemies/EnemyStateMachine.ts';
import { isTargetCompatible } from '../selection/SelectionStateMachine.ts';

export type CastValidationResult =
  | { readonly ok: true; readonly definition: CardDefinition; readonly manaCost: number }
  | { readonly ok: false; readonly reason: CastFailReason };

export interface CastValidationContext {
  readonly roomStatus: 'active' | 'cleared' | 'defeated';
  readonly mana: number;
  readonly deck: DeckState;
  readonly catalog: Readonly<Record<string, CardDefinition>>;
  readonly enemies: readonly EnemyEntity[];
}

/**
 * Atomically validates a CastCommand before any mana or card is consumed.
 * Guarantees dead targets never auto-retarget, duplicate IDs are rejected,
 * and room-cleared state cannot accept casts.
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

  // Check for duplicate instance IDs
  const uniqueIds = new Set(ids);
  if (uniqueIds.size !== ids.length) {
    return { ok: false, reason: 'duplicate_instance_id' };
  }

  // Verify every instance exists in hand
  const instances = [];
  for (const id of ids) {
    const slotIdx = ctx.deck.findHandSlotIndex(id);
    if (slotIdx === -1) {
      return { ok: false, reason: 'card_not_in_hand' };
    }
    instances.push(ctx.deck.handSlots[slotIdx]!);
  }

  // Stage B supports single card cast (Stage C extends 2-card fusion here)
  if (instances.length > 1) {
    return { ok: false, reason: 'invalid_fusion_pair' };
  }

  const def = ctx.catalog[instances[0].definitionId];
  if (!def) {
    return { ok: false, reason: 'card_not_in_hand' };
  }

  if (!isTargetCompatible(def.targetType, command.target)) {
    return { ok: false, reason: 'invalid_or_dead_target' };
  }

  if (command.target.kind === 'enemy') {
    const enemyId = command.target.enemyId;
    const targetEnemy = ctx.enemies.find((e) => e.id === enemyId);
    if (!targetEnemy || !targetEnemy.alive) {
      return { ok: false, reason: 'invalid_or_dead_target' };
    }
  }

  if (ctx.mana < def.manaCost) {
    return { ok: false, reason: 'insufficient_mana' };
  }

  return {
    ok: true,
    definition: def,
    manaCost: def.manaCost,
  };
}
