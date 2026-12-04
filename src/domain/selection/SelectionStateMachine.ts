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
      readonly definition: CardDefinition;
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

export function selectCardInHand(
  state: SelectionState,
  instance: CardInstance,
  definition: CardDefinition,
): SelectionState {
  // Tapping the already-selected card cancels selection.
  if (state.kind === 'selected' && state.instanceId === instance.instanceId) {
    return INITIAL_SELECTION_STATE;
  }

  return {
    kind: 'selected',
    instanceId: instance.instanceId,
    definition,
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
    // Invalid target preserves current selection without consuming resources.
    return { ok: false, reason: 'invalid_or_dead_target', nextState: state };
  }

  if (availableMana < state.definition.manaCost) {
    // Insufficient mana keeps selection so player sees shortage feedback.
    return { ok: false, reason: 'insufficient_mana', nextState: state };
  }

  return {
    ok: true,
    command: {
      selectedInstanceIds: [state.instanceId],
      target,
    },
    definition: state.definition,
    nextState: INITIAL_SELECTION_STATE,
  };
}
