import { describe, expect, it } from 'vitest';
import {
  STAGE_A_CARD_DEFINITIONS,
  createStageADummyHand,
} from '../../src/domain/cards/types.ts';
import {
  INITIAL_SELECTION_STATE,
  cancelSelection,
  confirmSelectionTarget,
  selectCardInHand,
  updateSelectionPreview,
} from '../../src/domain/selection/SelectionStateMachine.ts';

describe('SelectionStateMachine (Stage A 2-Tap Input)', () => {
  const hand = createStageADummyHand();
  const fireball = hand[0];
  const oil = hand[2];
  const shield = hand[4];

  it('selects a card from idle, toggles off on re-tap, and switches on another card tap', () => {
    const s1 = selectCardInHand(
      INITIAL_SELECTION_STATE,
      fireball,
      STAGE_A_CARD_DEFINITIONS[fireball.definitionId],
    );
    expect(s1.kind).toBe('selected');
    if (s1.kind === 'selected') {
      expect(s1.instanceId).toBe(fireball.instanceId);
    }

    // Re-tap same card cancels
    const s2 = selectCardInHand(s1, fireball, STAGE_A_CARD_DEFINITIONS[fireball.definitionId]);
    expect(s2.kind).toBe('idle');

    // Switch to another card directly
    const s3 = selectCardInHand(s1, oil, STAGE_A_CARD_DEFINITIONS[oil.definitionId]);
    expect(s3.kind).toBe('selected');
    if (s3.kind === 'selected') {
      expect(s3.instanceId).toBe(oil.instanceId);
      expect(s3.definition.targetType).toBe('ground_area');
    }

    expect(cancelSelection().kind).toBe('idle');
  });

  it('rejects incompatible targets without clearing selection (no resource consumed)', () => {
    const selected = selectCardInHand(
      INITIAL_SELECTION_STATE,
      fireball,
      STAGE_A_CARD_DEFINITIONS.fireball,
    );

    const res = confirmSelectionTarget(selected, { kind: 'ground', x: 0, d: 0.5 }, 10);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe('invalid_or_dead_target');
      expect(res.nextState).toEqual(selected);
    }
  });

  it('blocks cast on insufficient mana while preserving selection for feedback', () => {
    const selected = selectCardInHand(
      INITIAL_SELECTION_STATE,
      oil,
      STAGE_A_CARD_DEFINITIONS.oil,
    );
    const res = confirmSelectionTarget(selected, { kind: 'ground', x: 0.1, d: 0.4 }, 1.5);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe('insufficient_mana');
      expect(res.nextState).toEqual(selected);
    }
  });

  it('confirms valid single_enemy, ground_area, and self targets and resets to idle', () => {
    const sEnemy = selectCardInHand(
      INITIAL_SELECTION_STATE,
      fireball,
      STAGE_A_CARD_DEFINITIONS.fireball,
    );
    const rEnemy = confirmSelectionTarget(sEnemy, { kind: 'enemy', enemyId: 1 }, 6);
    expect(rEnemy.ok).toBe(true);
    if (rEnemy.ok) {
      expect(rEnemy.command).toEqual({
        selectedInstanceIds: [fireball.instanceId],
        target: { kind: 'enemy', enemyId: 1 },
      });
      expect(rEnemy.nextState.kind).toBe('idle');
    }

    const sGround = selectCardInHand(
      INITIAL_SELECTION_STATE,
      oil,
      STAGE_A_CARD_DEFINITIONS.oil,
    );
    const previewed = updateSelectionPreview(sGround, { kind: 'ground', x: -0.2, d: 0.6 });
    expect(previewed.kind === 'selected' && previewed.previewTarget?.kind === 'ground').toBe(true);
    const rGround = confirmSelectionTarget(previewed, { kind: 'ground', x: -0.2, d: 0.6 }, 6);
    expect(rGround.ok).toBe(true);

    const sSelf = selectCardInHand(
      INITIAL_SELECTION_STATE,
      shield,
      STAGE_A_CARD_DEFINITIONS.shield_charge,
    );
    expect(sSelf.kind === 'selected' && sSelf.previewTarget?.kind === 'self').toBe(true);
    const rSelf = confirmSelectionTarget(sSelf, { kind: 'self' }, 6);
    expect(rSelf.ok).toBe(true);
  });
});
