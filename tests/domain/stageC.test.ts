import { describe, expect, it } from 'vitest';
import {
  BattleState,
  type BattleEvent,
} from '../../src/domain/battle/BattleState.ts';
import { STAGE_B_CARD_CATALOG } from '../../src/domain/cards/CardCatalog.ts';
import type { WaveDefinition } from '../../src/domain/enemies/EnemyStateMachine.ts';
import { RunState } from '../../src/domain/run/RunState.ts';
import {
  INITIAL_SELECTION_STATE,
  selectCardInHand,
} from '../../src/domain/selection/SelectionStateMachine.ts';
import {
  SELF_CAST_ZONE_MAX_D,
  isInSelfCastZone,
} from '../../src/domain/spatial/BattleProjectionMath.ts';

describe('Stage C Vertical Slice Rules (C-11)', () => {
  it('supports non-adjacent identical card fusion (Fireball slot 1 + slot 5 -> Inferno) and single-cost atomic consumption', () => {
    const battle = new BattleState({ seed: 3001 });
    // Place two fireballs in non-adjacent slots (index 0 and index 4)
    battle.deck.handSlots[0] = { instanceId: 101, definitionId: 'fireball' };
    battle.deck.handSlots[4] = { instanceId: 105, definitionId: 'fireball' };
    battle.mana = 6;

    const handLookup = (id: number) => {
      const idx = battle.deck.findHandSlotIndex(id);
      if (idx === -1) return null;
      const inst = battle.deck.handSlots[idx]!;
      return { instance: inst, definition: STAGE_B_CARD_CATALOG[inst.definitionId] };
    };

    const s1 = selectCardInHand(
      INITIAL_SELECTION_STATE,
      battle.deck.handSlots[0],
      STAGE_B_CARD_CATALOG.fireball,
      STAGE_B_CARD_CATALOG,
      handLookup,
    );
    const s2 = selectCardInHand(
      s1,
      battle.deck.handSlots[4],
      STAGE_B_CARD_CATALOG.fireball,
      STAGE_B_CARD_CATALOG,
      handLookup,
    );

    expect(s2.kind).toBe('selected');
    if (s2.kind === 'selected') {
      expect(s2.isFusion).toBe(true);
      expect(s2.definition.id).toBe('inferno');
      expect(s2.selectedInstanceIds).toEqual([101, 105]);
    }

    // Re-tapping one card returns to single selection of the remaining card
    const sBack = selectCardInHand(
      s2,
      battle.deck.handSlots[0],
      STAGE_B_CARD_CATALOG.fireball,
      STAGE_B_CARD_CATALOG,
      handLookup,
    );
    expect(sBack.kind === 'selected' && !sBack.isFusion && sBack.instanceId === 105).toBe(true);

    // Cast fusion -> deducts single cost 4 and moves exact 2 instances to discard
    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [101, 105],
        target: { kind: 'ground', x: 0, d: 0.6 },
      },
    });
    const events: BattleEvent[] = [];
    for (let i = 0; i < 12; i++) events.push(...battle.stepTick());

    expect(events.some((e) => e.kind === 'combo_triggered' && e.comboId === 'fireball_fusion')).toBe(
      true,
    );
    expect(battle.deck.discardPile.some((c) => c.instanceId === 101)).toBe(true);
    expect(battle.deck.discardPile.some((c) => c.instanceId === 105)).toBe(true);
    expect(battle.mana).toBeLessThan(3.0); // 6 - 4 + ~0.4s regen
  });

  it('transforms Oil zone into burning Fire zone on Fireball hit and deals burst + burn damage', () => {
    const wave: WaveDefinition[] = [
      {
        waveNumber: 1,
        enemies: [
          { nameKo: '기름 해골', archetype: 'skeleton', x: 0.0, d: 0.55, maxHp: 60, attackDamage: 5, moveSpeedPerSec: 0.02, windupSec: 3.0 },
        ],
      },
    ];
    const battle = new BattleState({ seed: 3002, waves: wave });
    battle.field.spawnZone('oil', { x: 0.0, d: 0.55 }, 0.32);

    battle.deck.handSlots[0] = { instanceId: 201, definitionId: 'fireball' };
    battle.mana = 5;
    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [201],
        target: { kind: 'enemy', enemyId: battle.enemies[0].id },
      },
    });

    const events: BattleEvent[] = [];
    for (let i = 0; i < 30; i++) events.push(...battle.stepTick());

    expect(battle.field.zones[0]?.kind).toBe('fire');
    expect(events.some((e) => e.kind === 'combo_triggered' && e.comboId === 'oil_ignition')).toBe(
      true,
    );
    // 18 fireball + 12 ignition burst + at least 1 burn tick (6) = 36+ damage
    expect(battle.enemies[0].hp).toBeLessThanOrEqual(60 - 36);
  });

  it('reflects mage projectile back to caster without infinite loop and dissipates if caster dies', () => {
    const wave: WaveDefinition[] = [
      {
        waveNumber: 1,
        enemies: [
          { nameKo: '심연 마법사', archetype: 'mage', x: 0.0, d: 0.78, maxHp: 40, attackDamage: 14, moveSpeedPerSec: 0.08, windupSec: 3.0 },
        ],
      },
    ];
    const battle = new BattleState({ seed: 3003, waves: wave });
    const mage = battle.enemies[0];

    // Spawn incoming enemy projectile near player while reflect barrier is active
    battle.reflectWindowTicks = 30;
    battle.enemyProjectiles.push({
      id: 1,
      originEnemyId: mage.id,
      x: 0.0,
      d: 0.06,
      damage: 14,
      speedPerTick: 0.03,
      reflected: false,
    });

    const events: BattleEvent[] = [];
    for (let i = 0; i < 40; i++) events.push(...battle.stepTick());

    expect(events.filter((e) => e.kind === 'projectile_reflected').length).toBe(1);
    expect(battle.vitals.shield).toBe(30); // player took 0 damage
    expect(mage.hp).toBe(40 - 22); // reflected damage hit origin caster
    expect(battle.enemyProjectiles.length).toBe(0);

    // Dead caster dissipation check
    mage.alive = false;
    battle.enemyProjectiles.push({
      id: 2,
      originEnemyId: mage.id,
      x: 0.0,
      d: 0.2,
      damage: 14,
      speedPerTick: 0.03,
      reflected: true,
    });
    battle.stepTick();
    expect(battle.enemyProjectiles.length).toBe(0);
  });

  it('pulls skeleton with Tornado, grants control resistance after, does not cancel mage cast, and respects boss moveImmune', () => {
    const wave: WaveDefinition[] = [
      {
        waveNumber: 1,
        enemies: [
          { nameKo: '보스', archetype: 'boss', x: 0.0, d: 0.76, maxHp: 160, attackDamage: 16, moveSpeedPerSec: 0.05, windupSec: 3.0 },
          { nameKo: '마법사', archetype: 'mage', x: 0.12, d: 0.76, maxHp: 35, attackDamage: 12, moveSpeedPerSec: 0.08, windupSec: 2.5 },
          { nameKo: '해골', archetype: 'skeleton', x: -0.1, d: 0.66, maxHp: 35, attackDamage: 10, moveSpeedPerSec: 0.1, windupSec: 2.5 },
        ],
      },
    ];
    const battle = new BattleState({ seed: 3004, waves: wave });
    const [boss, mage, skel] = battle.enemies;
    mage.phase = 'winding_up';
    mage.windupProgressTicks = 10;

    // Spawn tornado at (0.0, 0.76) covering all 3
    battle.field.spawnZone('tornado', { x: 0.0, d: 0.76 }, 0.42, 10);
    const bossStartX = boss.x;
    const bossStartD = boss.d;
    const skelStartD = skel.d;

    for (let i = 0; i < 12; i++) battle.stepTick();

    // Boss never moved (moveImmune)
    expect(boss.x).toBe(bossStartX);
    expect(boss.d).toBe(bossStartD);
    // Skeleton was pulled back toward d=0.76 and gained controlResistTicks after tornado ended
    expect(skel.d).toBeGreaterThan(skelStartD);
    expect(skel.controlResistTicks).toBeGreaterThan(0);
    // Mage casting was NOT cancelled
    expect(mage.phase).toBe('winding_up');
    expect(mage.windupProgressTicks).toBeGreaterThan(10);
  });

  it('progresses full RunState loop: Combat -> Reward -> Branching Shop/Rest -> Boss Victory', () => {
    const run = new RunState({ seed: 4040 });
    expect(run.getCurrentNode().id).toBe('room_1');
    const startDeckLen = run.deckDefinitionIds.length;

    // Complete Room 1 -> reward includes duplicate_owned slot
    const r1 = run.completeCurrentCombatRoom(82);
    expect(r1.isRunVictory).toBe(false);
    expect(run.hp).toBe(82);
    expect(run.activeRewards.some((r) => r.kind === 'duplicate_owned')).toBe(true);

    // Pick duplicate reward
    expect(run.pickReward('rew-3')).toBe(true);
    expect(run.deckDefinitionIds.length).toBe(startDeckLen + 1);

    // Branch to Shop 2B -> buy card & remove card
    const shopNode = run.moveToNode('shop_2b');
    expect(shopNode?.type).toBe('shop');
    expect(run.buyShopCard('shop-1')).toBe(true);
    expect(run.removeCardAtShop(0)).toBe(true);
    run.leaveShop();

    // Advance Room 3 -> Rest 4B (+30 HP) -> Boss Victory
    expect(run.moveToNode('room_3')?.id).toBe('room_3');
    run.completeCurrentCombatRoom(60);
    run.skipReward();
    expect(run.moveToNode('rest_4b')?.type).toBe('rest');
    expect(run.hp).toBe(90);

    // Tier 5 combat -> Tier 6 rest -> Tier 7 boss
    expect(run.moveToNode('room_5a')?.type).toBe('combat');
    run.completeCurrentCombatRoom(80);
    run.skipReward();
    expect(run.moveToNode('rest_6a')?.type).toBe('rest');
    expect(run.moveToNode('boss_room')?.type).toBe('boss');
    const bossRes = run.completeCurrentCombatRoom(75);
    expect(bossRes.isRunVictory).toBe(true);
    expect(run.totals.roomsCleared).toBe(4);
  });

  it('C.5: resolves non-target ground skillshot Fireball (primary 18 + splash 7 + oil ignition) and Frost (AoE 10 + slow)', () => {
    const wave: WaveDefinition[] = [
      {
        waveNumber: 1,
        enemies: [
          { nameKo: '해골A', archetype: 'skeleton', x: 0.0, d: 0.55, maxHp: 40, attackDamage: 10, moveSpeedPerSec: 0, windupSec: 3 },
          { nameKo: '해골B', archetype: 'skeleton', x: 0.14, d: 0.55, maxHp: 40, attackDamage: 10, moveSpeedPerSec: 0, windupSec: 3 },
          { nameKo: '해골C', archetype: 'skeleton', x: -0.75, d: 0.55, maxHp: 40, attackDamage: 10, moveSpeedPerSec: 0, windupSec: 3 },
        ],
      },
    ];
    const battle = new BattleState({ seed: 3051, waves: wave });
    battle.mana = 10;
    battle.deck.handSlots[0] = { instanceId: 501, definitionId: 'fireball' };
    battle.deck.handSlots[1] = { instanceId: 502, definitionId: 'frost' };
    battle.field.spawnZone('oil', { x: 0.05, d: 0.55 }, 0.32);

    // Ground skillshot Fireball at (0.02, 0.55): hits A (18), splashes B (7), ignores far C, ignites Oil (+10 burst to A & B)
    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [501],
        target: { kind: 'ground', x: 0.02, d: 0.55 },
      },
    });
    for (let i = 0; i < 8; i++) battle.stepTick();

    const [a, b, c] = battle.enemies;
    expect(a.hp).toBeLessThanOrEqual(40 - 18 - 10);
    expect(b.hp).toBeLessThanOrEqual(40 - 7 - 10);
    expect(c.hp).toBe(40);
    expect(battle.field.zones.some((z) => z.kind === 'fire')).toBe(true);

    // Ground skillshot Frost at (-0.72, 0.55): hits C (10) and applies slow
    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [502],
        target: { kind: 'ground', x: -0.72, d: 0.55 },
      },
    });
    for (let i = 0; i < 5; i++) battle.stepTick();

    expect(c.hp).toBe(30);
    expect(c.slowRemainingTicks).toBeGreaterThan(0);
    expect(c.slowFactor).toBeCloseTo(0.45, 2);
  });

  it('C.5: validates near-player front self-cast zone boundary (d <= SELF_CAST_ZONE_MAX_D)', () => {
    expect(isInSelfCastZone({ x: 0, d: 0.1 })).toBe(true);
    expect(isInSelfCastZone({ x: -0.6, d: SELF_CAST_ZONE_MAX_D })).toBe(true);
    expect(isInSelfCastZone({ x: 0, d: SELF_CAST_ZONE_MAX_D + 0.05 })).toBe(false);
    expect(isInSelfCastZone({ x: 0, d: 0.75 })).toBe(false);
    expect(isInSelfCastZone(null)).toBe(false);
  });
});
