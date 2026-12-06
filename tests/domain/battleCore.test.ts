import { describe, expect, it } from 'vitest';
import { BattleClock } from '../../src/domain/battle/BattleClock.ts';
import {
  BattleState,
  type BattleEvent,
} from '../../src/domain/battle/BattleState.ts';
import {
  resolvePlayerDamage,
  restorePlayerShield,
} from '../../src/domain/battle/DamageResolver.ts';
import { STAGE_B_CARD_CATALOG } from '../../src/domain/cards/CardCatalog.ts';
import { DeckState } from '../../src/domain/cards/DeckState.ts';
import {
  MIN_STRIKE_STAGGER_TICKS,
  TICK_RATE,
  type WaveDefinition,
} from '../../src/domain/enemies/EnemyStateMachine.ts';
import {
  DEFAULT_BALANCE_CONFIG,
  getShieldCapForConfig,
} from '../../src/domain/run/BalanceConfig.ts';
import { SeededRng } from '../../src/domain/run/SeededRng.ts';

function assertDeckConserved(deck: DeckState, expectedTotal: number): void {
  const allIds = deck.getAllInstanceIds();
  expect(allIds.length).toBe(expectedTotal);
  expect(new Set(allIds).size).toBe(expectedTotal);
}

describe('Stage B Pure Domain Combat Core (UT-01 ~ UT-15)', () => {
  it('UT-01: rejects cast on insufficient mana without consuming mana or card', () => {
    const battle = new BattleState({ seed: 101 });
    battle.mana = 1.5;
    const card = battle.deck.getHandCards().find((c) => c.definitionId === 'fireball')!;
    const enemy = battle.enemies[0];

    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [card.instanceId],
        target: { kind: 'enemy', enemyId: enemy.id },
      },
    });
    const events = battle.stepTick();

    expect(events.some((e) => e.kind === 'cast_failed' && e.reason === 'insufficient_mana')).toBe(
      true,
    );
    expect(battle.deck.findHandSlotIndex(card.instanceId)).not.toBe(-1);
    expect(battle.mana).toBeCloseTo(1.5 + battle.stats.manaRegenPerSec / TICK_RATE, 4);
  });

  it('UT-02: rejects cast targeting a dead enemy without auto-retargeting another enemy', () => {
    const battle = new BattleState({ seed: 102 });
    const [deadEnemy, aliveEnemy] = battle.enemies;
    deadEnemy.alive = false;
    deadEnemy.hp = 0;
    deadEnemy.phase = 'dead';

    const aliveHpBefore = aliveEnemy.hp;
    const manaBefore = battle.mana;
    const card = battle.deck
      .getHandCards()
      .find((c) => {
        const t = battle.catalog[c.definitionId].targetType;
        return t === 'single_enemy' || t === 'enemy_or_ground';
      })!;

    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [card.instanceId],
        target: { kind: 'enemy', enemyId: deadEnemy.id },
      },
    });
    const events = battle.stepTick();

    expect(
      events.some((e) => e.kind === 'cast_failed' && e.reason === 'invalid_or_dead_target'),
    ).toBe(true);
    expect(aliveEnemy.hp).toBe(aliveHpBefore);
    expect(battle.deck.findHandSlotIndex(card.instanceId)).not.toBe(-1);
    expect(battle.mana).toBeGreaterThanOrEqual(manaBefore);
  });

  it('UT-03: rejects duplicate instance IDs in CastCommand', () => {
    const battle = new BattleState({ seed: 103 });
    const card = battle.deck.getHandCards()[0];

    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [card.instanceId, card.instanceId],
        target: { kind: 'enemy', enemyId: battle.enemies[0].id },
      },
    });
    const events = battle.stepTick();
    expect(
      events.some((e) => e.kind === 'cast_failed' && e.reason === 'duplicate_instance_id'),
    ).toBe(true);
  });

  it('UT-05: preserves all 10 unique card instances across 100 cast & discard cycles', () => {
    const battle = new BattleState({ seed: 2026 });

    for (let cycle = 0; cycle < 100; cycle++) {
      battle.mana = 10;
      battle.discardCooldownTicks = 0;
      const hand = battle.deck.getHandCards();
      const card = hand[cycle % hand.length];
      if (cycle % 3 === 0) {
        battle.enqueueCommand({ kind: 'discard', instanceId: card.instanceId });
      } else {
        const def = battle.catalog[card.definitionId];
        const aliveEnemy = battle.enemies.find((e) => e.alive);
        if (def.targetType === 'self') {
          battle.enqueueCommand({
            kind: 'cast',
            command: { selectedInstanceIds: [card.instanceId], target: { kind: 'self' } },
          });
        } else if (aliveEnemy) {
          // Keep enemy healthy so battle stays active across 100 cycles
          aliveEnemy.hp = 999;
          battle.enqueueCommand({
            kind: 'cast',
            command: {
              selectedInstanceIds: [card.instanceId],
              target: { kind: 'enemy', enemyId: aliveEnemy.id },
            },
          });
        }
      }
      // Step 8 ticks so scheduled effects resolve and return cards from limbo to discard
      for (let t = 0; t < 8; t++) {
        battle.stepTick();
      }
      assertDeckConserved(battle.deck, 10);
    }
  });

  it('UT-06: handles empty draw and discard piles gracefully without errors or loops', () => {
    const rng = new SeededRng(42);
    const deck = new DeckState(['fireball', 'frost', 'shield_charge'], rng);
    expect(deck.getHandCards().length).toBe(3);
    expect(deck.drawPile.length).toBe(0);
    expect(deck.discardPile.length).toBe(0);

    // Move one card to limbo and attempt refill with both piles empty
    const first = deck.getHandCards()[0];
    deck.moveHandToLimbo(first.instanceId);
    const drawn = deck.refillEmptyHandSlots(rng);
    expect(drawn).toBe(0);
    expect(deck.getHandCards().length).toBe(2);
    assertDeckConserved(deck, 3);
  });

  it('UT-07: discard grants 0 mana and enforces 3-second (90-tick) cooldown', () => {
    const battle = new BattleState({ seed: 303 });
    battle.mana = 4.0;
    const first = battle.deck.getHandCards()[0];

    battle.enqueueCommand({ kind: 'discard', instanceId: first.instanceId });
    const ev1 = battle.stepTick();
    expect(ev1.some((e) => e.kind === 'discard_succeeded')).toBe(true);
    // Only natural 1-tick mana regen occurred, no bonus mana from discard
    expect(battle.mana).toBeCloseTo(4.0 + battle.stats.manaRegenPerSec / TICK_RATE, 4);
    // Command tick sets 90 and Step 2 decrements 1 => 89 remaining ticks (90 ticks total = 3.0s)
    expect(battle.discardCooldownTicks).toBe(89);

    // Immediate second discard fails on cooldown
    const second = battle.deck.getHandCards()[0];
    battle.enqueueCommand({ kind: 'discard', instanceId: second.instanceId });
    const ev2 = battle.stepTick();
    expect(ev2.some((e) => e.kind === 'discard_failed' && e.reason === 'cooldown')).toBe(true);

    // After 88 more ticks (90 ticks total since first discard), cooldown reaches 0
    for (let i = 0; i < 88; i++) battle.stepTick();
    expect(battle.discardCooldownTicks).toBe(0);

    const third = battle.deck.getHandCards()[0];
    battle.enqueueCommand({ kind: 'discard', instanceId: third.instanceId });
    const ev3 = battle.stepTick();
    expect(ev3.some((e) => e.kind === 'discard_succeeded')).toBe(true);
  });

  it('UT-08 & UT-09: applies shield-to-HP overflow damage and honors BalanceConfig shield cap', () => {
    const vitals = { hp: 100, maxHp: 100, shield: 5, maxShield: 30 };
    const dmg = resolvePlayerDamage(vitals, 12);
    expect(dmg.shieldAbsorbed).toBe(5);
    expect(dmg.hpLost).toBe(7);
    expect(vitals.shield).toBe(0);
    expect(vitals.hp).toBe(93);

    // Default cap = 30
    vitals.shield = 25;
    restorePlayerShield(vitals, 15, getShieldCapForConfig(DEFAULT_BALANCE_CONFIG));
    expect(vitals.shield).toBe(30);

    // Overshield mode cap = 45
    const overshieldCap = getShieldCapForConfig({
      ...DEFAULT_BALANCE_CONFIG,
      startShieldMode: 'overshield_allowed',
    });
    restorePlayerShield(vitals, 15, overshieldCap);
    expect(vitals.shield).toBe(45);
  });

  it('UT-10: resolves player kill BEFORE enemy melee strike on the exact same tick', () => {
    const singleWave: WaveDefinition[] = [
      {
        waveNumber: 1,
        enemies: [
          {
            nameKo: '임계 해골',
            x: 0,
            d: 0.14,
            maxHp: 10,
            attackDamage: 20,
            moveSpeedPerSec: 0.1,
            windupSec: 1.0,
          },
        ],
      },
    ];
    const battle = new BattleState({ seed: 777, waves: singleWave });
    const enemy = battle.enemies[0];
    enemy.phase = 'winding_up';
    // Frost resolves in 3 ticks; set enemy to strike on tick 4 (3 ticks after cast tick 1)
    enemy.windupProgressTicks = enemy.windupDurationTicks - 4;

    // Ensure frost is in hand
    let frostCard = battle.deck.getHandCards().find((c) => c.definitionId === 'frost');
    if (!frostCard) {
      battle.deck.handSlots[0] = { instanceId: 99, definitionId: 'frost' };
      frostCard = battle.deck.handSlots[0];
    }

    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [frostCard.instanceId],
        target: { kind: 'enemy', enemyId: enemy.id },
      },
    });

    const allEvents: BattleEvent[] = [];
    for (let i = 0; i < 6; i++) {
      allEvents.push(...battle.stepTick());
    }

    expect(allEvents.some((e) => e.kind === 'enemy_died')).toBe(true);
    expect(allEvents.some((e) => e.kind === 'enemy_struck_player')).toBe(false);
    expect(battle.vitals.shield).toBe(30);
    expect(battle.vitals.hp).toBe(100);
  });

  it('UT-11: frost slow reduces enemy windup preparation speed', () => {
    const wave: WaveDefinition[] = [
      {
        waveNumber: 1,
        enemies: [
          { nameKo: '정상 해골', x: -0.3, d: 0.14, maxHp: 50, attackDamage: 5, moveSpeedPerSec: 0.1, windupSec: 2.0 },
          { nameKo: '둔화 해골', x: 0.3, d: 0.14, maxHp: 50, attackDamage: 5, moveSpeedPerSec: 0.1, windupSec: 2.0 },
        ],
      },
    ];
    const battle = new BattleState({ seed: 888, waves: wave });
    const [normal, slowed] = battle.enemies;
    normal.phase = 'winding_up';
    slowed.phase = 'winding_up';
    slowed.slowFactor = 0.45;
    slowed.slowRemainingTicks = 90;

    for (let i = 0; i < 30; i++) battle.stepTick();
    expect(slowed.windupProgressTicks).toBeLessThan(normal.windupProgressTicks);
    expect(slowed.windupProgressTicks).toBeCloseTo(30 * 0.55, 2);
  });

  it('UT-12: staggers simultaneous skeleton strikes by at least MIN_STRIKE_STAGGER_TICKS', () => {
    const wave: WaveDefinition[] = [
      {
        waveNumber: 1,
        enemies: [
          { nameKo: '해골 1', x: -0.2, d: 0.14, maxHp: 50, attackDamage: 5, moveSpeedPerSec: 0.1, windupSec: 1.0 },
          { nameKo: '해골 2', x: 0.2, d: 0.14, maxHp: 50, attackDamage: 5, moveSpeedPerSec: 0.1, windupSec: 1.0 },
        ],
      },
    ];
    const battle = new BattleState({ seed: 999, waves: wave });
    for (const e of battle.enemies) {
      e.phase = 'winding_up';
      e.windupProgressTicks = e.windupDurationTicks - 2;
    }

    const strikeTicks: number[] = [];
    for (let i = 0; i < 40; i++) {
      const events = battle.stepTick();
      for (const ev of events) {
        if (ev.kind === 'enemy_struck_player') {
          strikeTicks.push(ev.tick);
        }
      }
    }

    expect(strikeTicks.length).toBe(2);
    expect(strikeTicks[1] - strikeTicks[0]).toBeGreaterThanOrEqual(MIN_STRIKE_STAGGER_TICKS);
  });

  it('UT-13: BattleClock stops advancing ticks when paused', () => {
    const clock = new BattleClock();
    let stepped = 0;
    clock.advance(0.1, () => {
      stepped += 1;
    });
    expect(stepped).toBe(3);

    clock.setPaused(true);
    const res = clock.advance(0.1, () => {
      stepped += 1;
    });
    expect(res.steps).toBe(0);
    expect(stepped).toBe(3);
  });

  it('UT-14 & UT-15: room_cleared fires exactly once, clears residuals, and card catalog is immutable', () => {
    const wave: WaveDefinition[] = [
      {
        waveNumber: 1,
        enemies: [
          { nameKo: '막타 해골', x: 0, d: 0.5, maxHp: 10, attackDamage: 10, moveSpeedPerSec: 0.1, windupSec: 2.0 },
        ],
      },
    ];
    const battle = new BattleState({ seed: 555, waves: wave });
    battle.deck.handSlots[0] = { instanceId: 1, definitionId: 'fireball' };
    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [1],
        target: { kind: 'enemy', enemyId: battle.enemies[0].id },
      },
    });

    let clearEvents = 0;
    for (let i = 0; i < 20; i++) {
      const events = battle.stepTick();
      clearEvents += events.filter((e) => e.kind === 'room_cleared').length;
    }
    expect(battle.roomStatus).toBe('cleared');
    expect(clearEvents).toBe(1);
    expect(battle.scheduledEffects.length).toBe(0);

    // Late cast after room clear is rejected
    const anotherCard = battle.deck.getHandCards()[0];
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [anotherCard.instanceId], target: { kind: 'self' } },
    });
    const lateEvents = battle.stepTick();
    expect(
      lateEvents.some((e) => e.kind === 'cast_failed' && e.reason === 'room_already_cleared'),
    ).toBe(true);

    // UT-15: Immutability of card catalog
    expect(Object.isFrozen(STAGE_B_CARD_CATALOG)).toBe(true);
    expect(Object.isFrozen(STAGE_B_CARD_CATALOG.fireball)).toBe(true);
  });
});
