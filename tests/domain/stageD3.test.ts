import { describe, expect, it } from 'vitest';
import {
  BattleState,
  FOCUS_MANA_REGEN_BONUS,
} from '../../src/domain/battle/BattleState.ts';
import type { WaveDefinition } from '../../src/domain/enemies/EnemyStateMachine.ts';
import { RunState } from '../../src/domain/run/RunState.ts';

describe('Stage D-M3: Focus, Meteor, Shieldbearer frontGuard, and Elite Room', () => {
  it('applies Focus mana regen buff (+0.65/s for 8s) with strict max stack 1 (refresh only)', () => {
    const battle = new BattleState({ seed: 6001 });
    battle.mana = 10;
    battle.deck.handSlots[0] = { instanceId: 701, definitionId: 'focus' };
    battle.deck.handSlots[1] = { instanceId: 702, definitionId: 'focus' };

    const baseRegen = battle.getEffectiveManaRegenPerSec();
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [701], target: { kind: 'self' } },
    });
    battle.stepTick();

    expect(battle.focusBuffTicks).toBe(240);
    expect(battle.getEffectiveManaRegenPerSec()).toBeCloseTo(baseRegen + FOCUS_MANA_REGEN_BONUS, 2);

    // Advance 60 ticks (2 seconds), then re-cast Focus -> must refresh to 240 ticks, NOT stack 2x!
    for (let i = 0; i < 60; i++) battle.stepTick();
    expect(battle.focusBuffTicks).toBe(180);

    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [702], target: { kind: 'self' } },
    });
    battle.stepTick();

    expect(battle.focusBuffTicks).toBe(240);
    expect(battle.getEffectiveManaRegenPerSec()).toBeCloseTo(baseRegen + FOCUS_MANA_REGEN_BONUS, 2);
  });

  it('reduces direct projectile damage by 50% on Shieldbearer, while Meteor (1.2s delayed overhead AoE) deals full damage + ignites Oil', () => {
    const wave: WaveDefinition[] = [
      {
        waveNumber: 1,
        enemies: [
          {
            nameKo: '철벽 방패병',
            archetype: 'shieldbearer',
            x: 0.0,
            d: 0.55,
            maxHp: 100,
            attackDamage: 14,
            moveSpeedPerSec: 0,
            windupSec: 3.0,
          },
        ],
      },
    ];
    const battle = new BattleState({ seed: 6002, waves: wave });
    const sb = battle.enemies[0];
    expect(sb.frontGuard).toBe(true);

    // Direct Fireball (base 18) -> 50% guarded = 9 damage!
    battle.mana = 10;
    battle.deck.handSlots[0] = { instanceId: 711, definitionId: 'fireball' };
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [711], target: { kind: 'ground', x: 0.0, d: 0.55 } },
    });
    for (let i = 0; i < 7; i++) battle.stepTick();
    expect(sb.hp).toBe(100 - 9);

    // Meteor (6 mana, 36-tick delay, 52 overhead AoE + Oil ignition +10) -> bypasses frontGuard!
    battle.mana = 10;
    battle.field.spawnZone('oil', { x: 0.0, d: 0.55 }, 0.32);
    battle.deck.handSlots[1] = { instanceId: 712, definitionId: 'meteor' };
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [712], target: { kind: 'ground', x: 0.0, d: 0.55 } },
    });

    // Not resolved yet at 20 ticks
    for (let i = 0; i < 20; i++) battle.stepTick();
    expect(sb.hp).toBe(91);

    // Resolves at tick 36 -> deals full 52 + 10 ignition burst = 62 damage!
    for (let i = 0; i < 18; i++) battle.stepTick();
    expect(sb.hp).toBeLessThanOrEqual(91 - 52 - 10);
    expect(battle.field.zones.some((z) => z.kind === 'fire')).toBe(true);
  });

  it('branches to Elite room (elite_3a) and awards 85G + bonus unowned Artifact on clear', () => {
    const run = new RunState({ seed: 6003 });
    run.completeCurrentCombatRoom(95);
    run.skipReward();
    expect(run.moveToNode('shop_2b')?.type).toBe('shop');
    run.leaveShop();

    const nextIds = run.getAvailableNextNodes().map((n) => n.id);
    expect(nextIds).toContain('elite_3a');

    const elite = run.moveToNode('elite_3a');
    expect(elite?.type).toBe('elite');
    const goldBefore = run.gold;
    const artCountBefore = run.ownedArtifactIds.length;

    const res = run.completeCurrentCombatRoom(80);
    expect(res.isRunVictory).toBe(false);
    expect(res.goldAwarded).toBe(85);
    expect(res.artifactAwarded).not.toBeNull();
    expect(run.gold).toBe(goldBefore + 85);
    expect(run.ownedArtifactIds.length).toBe(artCountBefore + 1);
  });
});
