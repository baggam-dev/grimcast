import { describe, expect, it } from 'vitest';
import { BattleState } from '../../src/domain/battle/BattleState.ts';
import {
  buildWavesForRoom,
  rollRoomModifier,
} from '../../src/domain/enemies/EnemyStateMachine.ts';
import { RunState, STAGE_C_ROUTE_GRAPH } from '../../src/domain/run/RunState.ts';

describe('Dungeon Expansion (7-tier map, Goblin, Heal card, Room Modifiers)', () => {
  it('connects all 7 dungeon tiers from room_1 through Tier 5/6 to boss_room', () => {
    const tiers = new Set(STAGE_C_ROUTE_GRAPH.map((n) => n.tier));
    expect(Array.from(tiers).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7]);

    const run = new RunState({ seed: 4242 });
    run.currentNodeId = 'rest_4b';
    expect(run.getAvailableNextNodes().map((n) => n.id)).toEqual(['room_5a', 'elite_5b']);

    run.currentNodeId = 'room_5a';
    expect(run.getAvailableNextNodes().map((n) => n.id)).toEqual(['rest_6a', 'shop_6b']);

    run.currentNodeId = 'rest_6a';
    expect(run.getAvailableNextNodes().map((n) => n.id)).toEqual(['boss_room']);
  });

  it('heal card restores up to 18 HP capped at maxHp without touching shield', () => {
    const battle = new BattleState({
      seed: 101,
      initialHp: 70,
      deckDefinitionIds: ['heal', 'fireball', 'frost', 'oil', 'shield_charge'],
    });
    const shieldBefore = battle.vitals.shield;
    battle.mana = 6;
    const healSlot = battle.deck.handSlots.find((c) => c?.definitionId === 'heal');
    expect(healSlot).toBeDefined();

    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [healSlot!.instanceId],
        target: { kind: 'self' },
      },
    });
    battle.stepTick();
    battle.stepTick();

    expect(battle.vitals.hp).toBe(88);
    expect(battle.vitals.shield).toBe(shieldBefore);
  });

  it('applies oil_spill, mana_surge, and horde_ambush room modifiers deterministically', () => {
    const modA = rollRoomModifier('room_5a', 7777);
    const modB = rollRoomModifier('room_5a', 7777);
    expect(modA).toBe(modB);
    expect(rollRoomModifier('room_1', 7777)).toBe('none');
    expect(rollRoomModifier('boss_room', 7777)).toBe('none');

    const oilBattle = new BattleState({
      seed: 202,
      roomModifier: 'oil_spill',
    });
    expect(oilBattle.field.zones.filter((z) => z.kind === 'oil').length).toBe(2);

    const baseBattle = new BattleState({ seed: 203, roomModifier: 'none' });
    const surgeBattle = new BattleState({ seed: 203, roomModifier: 'mana_surge' });
    expect(surgeBattle.getEffectiveManaRegenPerSec()).toBeCloseTo(
      baseBattle.getEffectiveManaRegenPerSec() + 0.35,
      2,
    );

    const baseWaves = buildWavesForRoom('room_5a', 999, 'none');
    const hordeWaves = buildWavesForRoom('room_5a', 999, 'horde_ambush');
    expect(hordeWaves.length).toBe(3);
    expect(hordeWaves[0].enemies.length).toBe(baseWaves[0].enemies.length + 1);
    expect(hordeWaves[0].enemies.some((e) => e.archetype === 'goblin')).toBe(true);
  });

  it('fuses frost×2 into Blizzard (AoE 24 + 5s strong slow) and shield_charge×2 into Bastion (+32 shield + 2s reflect)', () => {
    const battle = new BattleState({
      seed: 303,
      deckDefinitionIds: ['frost', 'frost', 'shield_charge', 'shield_charge', 'fireball'],
      waves: [
        {
          waveNumber: 1,
          enemies: [
            { nameKo: '해골 A', archetype: 'skeleton', x: -0.1, d: 0.6, maxHp: 60, attackDamage: 10, moveSpeedPerSec: 0, windupSec: 3 },
            { nameKo: '해골 B', archetype: 'skeleton', x: 0.15, d: 0.62, maxHp: 60, attackDamage: 10, moveSpeedPerSec: 0, windupSec: 3 },
          ],
        },
      ],
    });
    battle.mana = 10;
    battle.vitals.shield = 0;

    const frosts = battle.deck.handSlots.filter((c) => c?.definitionId === 'frost');
    expect(frosts.length).toBe(2);

    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [frosts[0]!.instanceId, frosts[1]!.instanceId],
        target: { kind: 'ground', x: 0.0, d: 0.6 },
      },
    });
    let sawFrostFusion = false;
    for (let i = 0; i < 12; i++) {
      const evts = battle.stepTick();
      if (evts.some((e) => e.kind === 'combo_triggered' && e.comboId === 'frost_fusion')) {
        sawFrostFusion = true;
      }
    }
    expect(sawFrostFusion).toBe(true);
    expect(battle.enemies.every((e) => e.hp === 36 && e.slowFactor >= 0.65)).toBe(true);

    // Now test shield_charge×2 -> Bastion
    battle.mana = 10;
    const shields = battle.deck.handSlots.filter((c) => c?.definitionId === 'shield_charge');
    expect(shields.length).toBe(2);
    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [shields[0]!.instanceId, shields[1]!.instanceId],
        target: { kind: 'self' },
      },
    });
    const evts = battle.stepTick();
    expect(evts.some((e) => e.kind === 'combo_triggered' && e.comboId === 'shield_fusion')).toBe(true);
    expect(battle.vitals.shield).toBe(30); // capped at maxShield 30
    expect(battle.reflectWindowTicks).toBeGreaterThanOrEqual(55);
  });

  it('rolls and resolves Mystery Event choices at event_2c and event_4c', () => {
    const run = new RunState({ seed: 505 });
    const node = run.moveToNode('event_2c');
    expect(node?.type).toBe('event');
    expect(run.activeEvent).not.toBeNull();

    // Pick the last (always free/safe) choice
    const safeChoice = run.activeEvent!.choices[run.activeEvent!.choices.length - 1];
    const res = run.resolveEventChoice(safeChoice.id);
    expect(res.ok).toBe(true);
    expect(run.activeEvent).toBeNull();
  });
});
