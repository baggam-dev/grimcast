import type {
  CardDefinition,
  CardInstance,
  CastCommand,
  CastFailReason,
  CastTarget,
  TargetType,
} from '../cards/types.ts';

export type SelectionState =
  | { readonly kind: 'idle' }
  | {
      readonly kind: 'selected';
      readonly instanceId: number;
      readonly selectedInstanceIds: readonly number[];
      readonly definition: CardDefinition;
      readonly isFusion: boolean;
      readonly previewTarget: CastTarget | null;
    };

export type ConfirmCastResult =
  | {
      readonly ok: true;
      readonly command: CastCommand;
      readonly definition: CardDefinition;
      readonly nextState: SelectionState;
    }
  | {
      readonly ok: false;
      readonly reason: CastFailReason;
      readonly nextState: SelectionState;
    };

export const INITIAL_SELECTION_STATE: SelectionState = { kind: 'idle' };

export function isTargetCompatible(targetType: TargetType, target: CastTarget): boolean {
  switch (targetType) {
    case 'single_enemy':
      return target.kind === 'enemy';
    case 'ground_area':
      return target.kind === 'ground';
    case 'enemy_or_ground':
      return target.kind === 'enemy' || target.kind === 'ground';
    case 'self':
      return target.kind === 'self';
  }
}

/**
 * Supports single-card selection AND non-adjacent 2-card fusion (e.g. Fireball + Fireball -> Inferno).
 * - Tapping the only selected card cancels to idle.
 * - Tapping a second fusible identical card (regardless of hand slot) enters fusion ready state.
 * - Tapping one of two fused cards returns to single-card selection of the remaining card.
 * - Tapping an incompatible card switches selection to the newly tapped card.
 */
export function selectCardInHand(
  state: SelectionState,
  instance: CardInstance,
  definition: CardDefinition,
  catalog?: Readonly<Record<string, CardDefinition>>,
  handLookup?: (id: number) => { instance: CardInstance; definition: CardDefinition } | null,
): SelectionState {
  if (state.kind === 'selected') {
    const alreadyIdx = state.selectedInstanceIds.indexOf(instance.instanceId);

    // Tapping an already-selected card
    if (alreadyIdx !== -1) {
      if (state.selectedInstanceIds.length === 1) {
        return INITIAL_SELECTION_STATE;
      }
      // Return to single selection of the remaining card
      const remainingId = state.selectedInstanceIds.find((id) => id !== instance.instanceId)!;
      const remaining = handLookup?.(remainingId);
      if (!remaining) return INITIAL_SELECTION_STATE;
      return {
        kind: 'selected',
        instanceId: remaining.instance.instanceId,
        selectedInstanceIds: [remaining.instance.instanceId],
        definition: remaining.definition,
        isFusion: false,
        previewTarget: remaining.definition.targetType === 'self' ? { kind: 'self' } : null,
      };
    }

    // Check non-adjacent identical card fusion (1 selected -> 2 selected)
    if (
      state.selectedInstanceIds.length === 1 &&
      !state.isFusion &&
      state.definition.id === definition.id &&
      definition.fusionResultId &&
      catalog?.[definition.fusionResultId]
    ) {
      const fusedDef = catalog[definition.fusionResultId];
      return {
        kind: 'selected',
        instanceId: state.instanceId,
        selectedInstanceIds: [state.instanceId, instance.instanceId],
        definition: fusedDef,
        isFusion: true,
        previewTarget: fusedDef.targetType === 'self' ? { kind: 'self' } : null,
      };
    }
  }

  return {
    kind: 'selected',
    instanceId: instance.instanceId,
    selectedInstanceIds: [instance.instanceId],
    definition,
    isFusion: false,
    previewTarget: definition.targetType === 'self' ? { kind: 'self' } : null,
  };
}

export function updateSelectionPreview(
  state: SelectionState,
  previewTarget: CastTarget | null,
): SelectionState {
  if (state.kind !== 'selected') return state;
  if (previewTarget !== null && !isTargetCompatible(state.definition.targetType, previewTarget)) {
    return { ...state, previewTarget: null };
  }
  return { ...state, previewTarget };
}

export function cancelSelection(): SelectionState {
  return INITIAL_SELECTION_STATE;
}

export function confirmSelectionTarget(
  state: SelectionState,
  target: CastTarget | null,
  availableMana: number,
): ConfirmCastResult {
  if (state.kind !== 'selected') {
    return { ok: false, reason: 'card_not_in_hand', nextState: state };
  }

  if (target === null || !isTargetCompatible(state.definition.targetType, target)) {
    return { ok: false, reason: 'invalid_or_dead_target', nextState: state };
  }

  if (availableMana < state.definition.manaCost) {
    return { ok: false, reason: 'insufficient_mana', nextState: state };
  }

  return {
    ok: true,
    command: {
      selectedInstanceIds: [...state.selectedInstanceIds],
      target,
    },
    definition: state.definition,
    nextState: INITIAL_SELECTION_STATE,
  };
}
