import { describe, expect, it } from 'vitest';
import { BattleState } from '../../src/domain/battle/BattleState.ts';
import { STAGE_B_CARD_CATALOG } from '../../src/domain/cards/CardCatalog.ts';
import {
  buildWavesForRoom,
  rollRoomModifier,
} from '../../src/domain/enemies/EnemyStateMachine.ts';
import {
  QUEST_CATALOG,
  QUEST_ORDER,
  getGuildRank,
  getNodeScoutInfo,
} from '../../src/domain/run/QuestCatalog.ts';
import { RunState, STAGE_C_ROUTE_GRAPH } from '../../src/domain/run/RunState.ts';
import { StarterDeckDraft } from '../../src/domain/run/StarterDeckDraft.ts';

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

  it('supports active projectile deflection (+0.5 mana), golden-window Just Parry counter, and free active arcane bolt', () => {
    const battle = new BattleState({
      seed: 606,
      waves: [
        {
          waveNumber: 1,
          enemies: [
            { nameKo: '해골 병사', archetype: 'skeleton', x: 0.0, d: 0.14, maxHp: 40, attackDamage: 12, moveSpeedPerSec: 0, windupSec: 2.0 },
          ],
        },
      ],
    });
    battle.mana = 4;
    battle.vitals.shield = 10;

    // 1) Active projectile deflect
    battle.enemyProjectiles.push({
      id: 99,
      originEnemyId: battle.enemies[0].id,
      x: 0.1,
      d: 0.4,
      damage: 14,
      speedPerTick: 0.02,
      reflected: false,
    });
    battle.enqueueCommand({ kind: 'deflect_projectile', projectileId: 99 });
    const deflectEvts = battle.stepTick();
    expect(deflectEvts.some((e) => e.kind === 'projectile_reflected' && e.activeDeflect)).toBe(true);
    expect(battle.enemyProjectiles[0].reflected).toBe(true);
    expect(battle.mana).toBeGreaterThanOrEqual(4.5);
    battle.enemyProjectiles.length = 0;

    // 2) Golden-window Just Parry counter (windup >= 60%)
    const skel = battle.enemies[0];
    skel.phase = 'winding_up';
    skel.windupProgressTicks = Math.ceil(skel.windupDurationTicks * 0.7);
    const dBefore = skel.d;
    const hpBefore = skel.hp;
    battle.enqueueCommand({ kind: 'active_strike', enemyId: skel.id });
    const parryEvts = battle.stepTick();
    expect(parryEvts.some((e) => e.kind === 'counter_parry')).toBe(true);
    expect(skel.phase).toBe('recovering');
    expect(skel.d).toBeGreaterThan(dBefore);
    expect(skel.hp).toBe(hpBefore - 8);
    expect(battle.vitals.shield).toBe(14);
    expect(battle.parryCooldownTicks).toBeGreaterThan(0);

    // 3) Outside parry window -> free active arcane bolt (4 dmg)
    const hpBeforeBolt = skel.hp;
    battle.enqueueCommand({ kind: 'active_strike', enemyId: skel.id });
    battle.stepTick();
    battle.stepTick();
    battle.stepTick();
    expect(skel.hp).toBe(hpBeforeBolt - 4);
  });

  it('emits guarded: true on direct projectile hit against frontGuard shieldbearer', () => {
    const battle = new BattleState({
      seed: 707,
      deckDefinitionIds: ['fireball', 'frost', 'oil', 'shield_charge', 'heal'],
      waves: [
        {
          waveNumber: 1,
          enemies: [
            { nameKo: '해골 방패병', archetype: 'shieldbearer', x: 0.0, d: 0.55, maxHp: 60, attackDamage: 12, moveSpeedPerSec: 0, windupSec: 3.0 },
          ],
        },
      ],
    });
    battle.mana = 6;
    const shieldbearer = battle.enemies[0];
    const fb = battle.deck.handSlots.find((c) => c?.definitionId === 'fireball');
    expect(fb).toBeDefined();

    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [fb!.instanceId],
        target: { kind: 'enemy', enemyId: shieldbearer.id },
      },
    });
    let sawGuardedHit = false;
    for (let i = 0; i < 10; i++) {
      const evts = battle.stepTick();
      if (evts.some((e) => e.kind === 'effect_hit' && e.guarded === true && e.damage === 9)) {
        sawGuardedHit = true;
      }
    }
    expect(sawGuardedHit).toBe(true);
    expect(shieldbearer.hp).toBe(51);
  });

  it('transitions boss to Phase 2 at <= 50% HP, accelerating windup and emitting boss_phase_changed', () => {
    const battle = new BattleState({
      seed: 808,
      deckDefinitionIds: ['meteor', 'fireball', 'frost', 'oil', 'shield_charge'],
      waves: [
        {
          waveNumber: 1,
          enemies: [
            { nameKo: '심연의 리치 군주', archetype: 'boss', x: 0.0, d: 0.8, maxHp: 100, attackDamage: 16, moveSpeedPerSec: 0, windupSec: 3.0 },
          ],
        },
      ],
    });
    const boss = battle.enemies[0];
    const initialWindup = boss.windupDurationTicks;
    expect(boss.bossPhase).toBe(1);

    // Drop boss HP to 50% and step a tick
    boss.hp = 50;
    const evts = battle.stepTick();
    expect(evts.some((e) => e.kind === 'boss_phase_changed' && e.phase === 2)).toBe(true);
    expect(boss.bossPhase).toBe(2);
    expect(boss.windupDurationTicks).toBeLessThan(initialWindup);

    // Phase 2 transition is idempotent (does not fire again)
    const nextEvts = battle.stepTick();
    expect(nextEvts.some((e) => e.kind === 'boss_phase_changed')).toBe(false);
  });

  it('detonates Bomber Goblin for 18 AoE splash on player kill and triggers Priest ally healing', () => {
    const battle = new BattleState({
      seed: 909,
      deckDefinitionIds: ['fireball', 'frost', 'oil', 'shield_charge', 'heal'],
      waves: [
        {
          waveNumber: 1,
          enemies: [
            { nameKo: '폭탄 고블린', archetype: 'bomber', x: 0.0, d: 0.6, maxHp: 15, attackDamage: 18, moveSpeedPerSec: 0, windupSec: 3.0 },
            { nameKo: '해골 병사', archetype: 'skeleton', x: 0.15, d: 0.62, maxHp: 50, attackDamage: 10, moveSpeedPerSec: 0, windupSec: 3.0 },
            { nameKo: '심연 사제', archetype: 'priest', x: 0.55, d: 0.85, maxHp: 40, attackDamage: 12, moveSpeedPerSec: 0, windupSec: 3.0 },
          ],
        },
      ],
    });
    battle.mana = 6;
    const bomber = battle.enemies[0];
    const skel = battle.enemies[1];
    const priest = battle.enemies[2];

    const fb = battle.deck.handSlots.find((c) => c?.definitionId === 'fireball');
    expect(fb).toBeDefined();
    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [fb!.instanceId],
        target: { kind: 'enemy', enemyId: bomber.id },
      },
    });
    let sawBomberBlast = false;
    for (let i = 0; i < 10; i++) {
      const evts = battle.stepTick();
      if (evts.some((e) => e.kind === 'bomber_exploded' && e.hitCount >= 1 && e.splashDamage === 18)) {
        sawBomberBlast = true;
      }
    }
    expect(sawBomberBlast).toBe(true);
    expect(bomber.alive).toBe(false);
    // Skeleton took 7 fireball splash + 18 bomber chain explosion = 25 dmg (50 -> 25)
    expect(skel.hp).toBe(25);

    // Advance priest heal timer to 1 tick -> should heal wounded skeleton by +14 HP (25 -> 39)
    priest.healTimerTicks = 1;
    const healEvts = battle.stepTick();
    expect(healEvts.some((e) => e.kind === 'enemy_healed' && e.targetId === skel.id && e.amount === 14)).toBe(true);
    expect(skel.hp).toBe(39);
  });

  it('spawns Lava Golem Lord (frontGuard, boss_golem) on odd seeds and Lich Lord on even seeds', () => {
    const evenBoss = buildWavesForRoom('boss_room', 2026, 'none');
    expect(evenBoss[0].enemies[0].archetype).toBe('boss');

    const oddBoss = buildWavesForRoom('boss_room', 2027, 'none');
    expect(oddBoss[0].enemies[0].archetype).toBe('boss_golem');
    expect(oddBoss[0].enemies[0].nameKo).toBe('용암 골렘 군주');

    const golemBattle = new BattleState({
      seed: 2027,
      waves: oddBoss,
    });
    const golem = golemBattle.enemies[0];
    expect(golem.moveImmune).toBe(true);
    expect(golem.frontGuard).toBe(true);
    golem.hp = Math.floor(golem.maxHp * 0.5);
    const evts = golemBattle.stepTick();
    expect(evts.some((e) => e.kind === 'boss_phase_changed' && e.bossNameKo === '용암 골렘 군주')).toBe(true);
  });

  it('generates balanced 10-card starter decks with 3 full rerolls and 3 pick-1-of-3 swaps', () => {
    const draft = new StarterDeckDraft(424242);
    const initial = draft.getState();
    expect(initial.deckDefinitionIds.length).toBe(10);
    expect(initial.rerollsRemaining).toBe(3);
    expect(initial.swapsRemaining).toBe(3);

    // Every card in the rolled deck exists in catalog and has at most 1 meteor
    expect(initial.deckDefinitionIds.every((id) => Boolean(STAGE_B_CARD_CATALOG[id]))).toBe(true);
    expect(initial.deckDefinitionIds.filter((id) => id === 'meteor').length).toBeLessThanOrEqual(1);

    // Perform 3 full rerolls; 4th should return false
    expect(draft.rerollAll()).toBe(true);
    expect(draft.rerollAll()).toBe(true);
    expect(draft.rerollAll()).toBe(true);
    expect(draft.rerollAll()).toBe(false);
    expect(draft.getState().rerollsRemaining).toBe(0);

    // Perform 3 pick-1-of-3 swaps; 4th slot selection should return false
    for (let s = 0; s < 3; s++) {
      const beforeId = draft.getState().deckDefinitionIds[s];
      expect(draft.selectSlotForSwap(s)).toBe(true);
      const st = draft.getState();
      expect(st.swapCandidates.length).toBe(3);
      expect(st.swapCandidates.includes(beforeId)).toBe(false);
      const chosen = st.swapCandidates[0];
      expect(draft.applySwapChoice(chosen)).toBe(true);
      expect(draft.getState().deckDefinitionIds[s]).toBe(chosen);
    }
    expect(draft.getState().swapsRemaining).toBe(0);
    expect(draft.selectSlotForSwap(4)).toBe(false);
  });

  it('casts Chain Lightning (bypasses frontGuard + chains to 2 allies), fuses Thunderstorm, and Siphon drains HP', () => {
    const battle = new BattleState({
      seed: 1234,
      initialHp: 75,
      deckDefinitionIds: ['chain_lightning', 'chain_lightning', 'siphon', 'fireball', 'frost'],
      waves: [
        {
          waveNumber: 1,
          enemies: [
            { nameKo: '방패병', archetype: 'shieldbearer', x: 0.0, d: 0.55, maxHp: 80, attackDamage: 12, moveSpeedPerSec: 0, windupSec: 3.0 },
            { nameKo: '해골 A', archetype: 'skeleton', x: -0.25, d: 0.6, maxHp: 60, attackDamage: 10, moveSpeedPerSec: 0, windupSec: 3.0 },
            { nameKo: '해골 B', archetype: 'skeleton', x: 0.28, d: 0.62, maxHp: 60, attackDamage: 10, moveSpeedPerSec: 0, windupSec: 3.0 },
          ],
        },
      ],
    });
    battle.mana = 10;
    const shieldbearer = battle.enemies[0];
    const skelA = battle.enemies[1];
    const skelB = battle.enemies[2];

    // 1) Cast single Chain Lightning on shieldbearer -> 14 full dmg (ignores frontGuard) + 10 each to skelA & skelB
    const lightnings = battle.deck.handSlots.filter((c) => c?.definitionId === 'chain_lightning');
    expect(lightnings.length).toBe(2);
    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [lightnings[0]!.instanceId],
        target: { kind: 'enemy', enemyId: shieldbearer.id },
      },
    });
    for (let i = 0; i < 6; i++) battle.stepTick();
    expect(shieldbearer.hp).toBe(66);
    expect(skelA.hp).toBe(50);
    expect(skelB.hp).toBe(50);

    // 2) Cast Siphon on skelA -> deals 14 dmg (50 -> 36) and restores +7 HP to player (75 -> 82)
    battle.mana = 10;
    const siphon = battle.deck.handSlots.find((c) => c?.definitionId === 'siphon');
    expect(siphon).toBeDefined();
    battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [siphon!.instanceId],
        target: { kind: 'enemy', enemyId: skelA.id },
      },
    });
    for (let i = 0; i < 6; i++) battle.stepTick();
    expect(skelA.hp).toBe(36);
    expect(battle.vitals.hp).toBe(82);

    // 3) Fuse chain_lightning×2 -> Thunderstorm (30 AoE + slow + lightning_fusion combo)
    const battle2 = new BattleState({
      seed: 1235,
      deckDefinitionIds: ['chain_lightning', 'chain_lightning', 'fireball', 'frost', 'oil'],
      waves: [
        {
          waveNumber: 1,
          enemies: [
            { nameKo: '해골 A', archetype: 'skeleton', x: -0.1, d: 0.6, maxHp: 60, attackDamage: 10, moveSpeedPerSec: 0, windupSec: 3.0 },
            { nameKo: '해골 B', archetype: 'skeleton', x: 0.15, d: 0.62, maxHp: 60, attackDamage: 10, moveSpeedPerSec: 0, windupSec: 3.0 },
          ],
        },
      ],
    });
    battle2.mana = 10;
    const pair = battle2.deck.handSlots.filter((c) => c?.definitionId === 'chain_lightning');
    battle2.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [pair[0]!.instanceId, pair[1]!.instanceId],
        target: { kind: 'ground', x: 0.0, d: 0.6 },
      },
    });
    let sawLightningFusion = false;
    for (let i = 0; i < 12; i++) {
      const evts = battle2.stepTick();
      if (evts.some((e) => e.kind === 'combo_triggered' && e.comboId === 'lightning_fusion')) {
        sawLightningFusion = true;
      }
    }
    expect(sawLightningFusion).toBe(true);
    expect(battle2.enemies.every((e) => e.hp === 30 && e.slowFactor >= 0.5)).toBe(true);
  });

  it('triggers parry_ring (+1.5 mana & -0.6s cooldown), storm_heart (6 AoE on reflect), and blood_chalice (+3 shield on kill)', () => {
    const battle = new BattleState({
      seed: 5555,
      artifactIds: ['parry_ring', 'storm_heart', 'blood_chalice'],
      waves: [
        {
          waveNumber: 1,
          enemies: [
            { nameKo: '해골 A', archetype: 'skeleton', x: -0.2, d: 0.14, maxHp: 40, attackDamage: 10, moveSpeedPerSec: 0, windupSec: 2.0 },
            { nameKo: '해골 B', archetype: 'skeleton', x: 0.25, d: 0.55, maxHp: 6, attackDamage: 10, moveSpeedPerSec: 0, windupSec: 2.0 },
          ],
        },
      ],
    });
    battle.mana = 3.0;
    battle.vitals.shield = 10;

    // 1) Just Parry with parry_ring -> +1.5 mana & shorter cooldown (< 66 ticks)
    const skelA = battle.enemies[0];
    const skelB = battle.enemies[1];
    skelA.phase = 'winding_up';
    skelA.windupProgressTicks = Math.ceil(skelA.windupDurationTicks * 0.7);
    battle.enqueueCommand({ kind: 'active_strike', enemyId: skelA.id });
    battle.stepTick();
    expect(battle.mana).toBeGreaterThanOrEqual(4.5);
    expect(battle.parryCooldownTicks).toBeLessThanOrEqual(48);

    // 2) Active projectile deflect with storm_heart -> 6 AoE dmg to all enemies (kills 6-HP skelB)
    //    AND killing skelB triggers blood_chalice (+3 shield!)
    const shieldBeforeDeflect = battle.vitals.shield;
    const hpABeforeDeflect = skelA.hp;
    battle.enemyProjectiles.push({
      id: 77,
      originEnemyId: skelA.id,
      x: 0.0,
      d: 0.35,
      damage: 12,
      speedPerTick: 0.02,
      reflected: false,
    });
    battle.enqueueCommand({ kind: 'deflect_projectile', projectileId: 77 });
    battle.stepTick();
    expect(skelA.hp).toBe(hpABeforeDeflect - 6);
    expect(skelB.alive).toBe(false);
    expect(battle.vitals.shield).toBe(shieldBeforeDeflect + 3);
  });

  it('resolves new Mystery Events (wandering_gambler and ancient_vault) cleanly', () => {
    const run = new RunState({ seed: 7777 });
    run.gold = 100;
    run.hp = 80;

    // Test wandering_gambler walk_away (+10G)
    run.activeEvent = {
      id: 'wandering_gambler',
      titleKo: '🎲 방랑 마법사의 도박판',
      loreKo: '',
      choices: [
        { id: 'bet_high', labelKo: '', descKo: '', goldCost: 40 },
        { id: 'trade_card', labelKo: '', descKo: '', goldCost: 25 },
        { id: 'walk_away', labelKo: '', descKo: '' },
      ],
    };
    const r1 = run.resolveEventChoice('walk_away');
    expect(r1.ok).toBe(true);
    expect(run.gold).toBe(110);

    // Test ancient_vault absorb_mana (+18 HP, +20G)
    run.activeEvent = {
      id: 'ancient_vault',
      titleKo: '🗝 고대 유물 보관소',
      loreKo: '',
      choices: [
        { id: 'crack_seal', labelKo: '', descKo: '', hpCost: 15 },
        { id: 'absorb_mana', labelKo: '', descKo: '' },
        { id: 'take_scroll', labelKo: '', descKo: '' },
      ],
    };
    const r2 = run.resolveEventChoice('absorb_mana');
    expect(r2.ok).toBe(true);
    expect(run.hp).toBe(98);
    expect(run.gold).toBe(130);
  });

  it('scales enemy HP/dmg, boss Phase 2 threshold (60%), max HP (85), and forced modifiers across Ascension 1-3', () => {
    const baseWaves = buildWavesForRoom('room_1', 2026, 'none', 0);
    const asc2Waves = buildWavesForRoom('room_1', 2026, 'none', 2);
    expect(asc2Waves[0].enemies[0].maxHp).toBeGreaterThan(baseWaves[0].enemies[0].maxHp);
    expect(asc2Waves[0].enemies[0].attackDamage).toBe(baseWaves[0].enemies[0].attackDamage + 2);

    // Ascension 3: max HP = 85 and room_1 always gets a non-none modifier
    const asc3Run = new RunState({
      seed: 2026,
      config: {
        startShieldMode: 'full_30',
        starterDeckPreset: 'balanced_4_3',
        manaRegenPerSec: 1.0,
        basicBoltEnabled: false,
        maxHp: 100,
        maxShield: 30,
        maxOvershield: 45,
        maxMana: 10,
        startMana: 5,
        discardCooldownSec: 3.0,
        ascensionLevel: 3,
      },
    });
    expect(asc3Run.maxHp).toBe(85);
    expect(asc3Run.hp).toBe(85);
    expect(asc3Run.getModifierForNode('room_1')).not.toBe('none');

    // Ascension 2+: Boss triggers Phase 2 at <= 60% HP
    const bossBattle = new BattleState({
      seed: 2026,
      config: { ...asc3Run.config, ascensionLevel: 2 },
      waves: [
        {
          waveNumber: 1,
          enemies: [
            { nameKo: '심연의 리치 군주', archetype: 'boss', x: 0.0, d: 0.8, maxHp: 100, attackDamage: 16, moveSpeedPerSec: 0, windupSec: 3.0 },
          ],
        },
      ],
    });
    bossBattle.enemies[0].hp = 58; // 58% HP -> Phase 2 on A2 (would still be Phase 1 on A0)
    const evts = bossBattle.stepTick();
    expect(evts.some((e) => e.kind === 'boss_phase_changed')).toBe(true);
  });

  it('executes one-button quick_parry (deflects incoming projectile first, else parries golden enemy with +0.5 mana)', () => {
    const battle = new BattleState({
      seed: 9191,
      waves: [
        {
          waveNumber: 1,
          enemies: [
            { nameKo: '해골 병사', archetype: 'skeleton', x: 0.0, d: 0.14, maxHp: 40, attackDamage: 10, moveSpeedPerSec: 0, windupSec: 2.0 },
          ],
        },
      ],
    });
    battle.mana = 3.0;
    const skel = battle.enemies[0];
    skel.phase = 'winding_up';
    // 52% progress is valid under widened 50% parry timing!
    skel.windupProgressTicks = Math.ceil(skel.windupDurationTicks * 0.52);

    // 1) With an incoming projectile present, quick_parry deflects the projectile first
    battle.enemyProjectiles.push({
      id: 404,
      originEnemyId: skel.id,
      x: 0.0,
      d: 0.4,
      damage: 12,
      speedPerTick: 0.02,
      reflected: false,
    });
    battle.enqueueCommand({ kind: 'quick_parry' });
    const evts1 = battle.stepTick();
    expect(evts1.some((e) => e.kind === 'projectile_reflected' && e.activeDeflect)).toBe(true);
    expect(battle.parryCooldownTicks).toBe(0); // deflecting projectile does not consume parry cooldown
    battle.enemyProjectiles.length = 0;

    // 2) With no projectile, quick_parry executes Just Parry on the golden enemy (+0.5 base mana)
    const manaBefore = battle.mana;
    battle.enqueueCommand({ kind: 'quick_parry' });
    const evts2 = battle.stepTick();
    expect(evts2.some((e) => e.kind === 'counter_parry')).toBe(true);
    expect(battle.mana).toBeGreaterThanOrEqual(manaBefore + 0.5);
  });

  it('Phase 1 cards: bash breaks frontGuard & stuns, crescendo_wave pierces linear lane, and meteor costs 5 mana', () => {
    expect(STAGE_B_CARD_CATALOG.meteor.manaCost).toBe(5);
    expect(STAGE_B_CARD_CATALOG.apocalypse.manaCost).toBe(7);
    expect(STAGE_B_CARD_CATALOG.apocalypse.rarity).toBe('legendary');

    const battle = new BattleState({
      seed: 9501,
      deckDefinitionIds: ['bash', 'crescendo_wave', 'fireball', 'frost', 'oil'],
      waves: [
        {
          waveNumber: 1,
          enemies: [
            { nameKo: '철벽 방패병', archetype: 'shieldbearer', x: 0.0, d: 0.25, maxHp: 80, attackDamage: 12, moveSpeedPerSec: 0, windupSec: 2.0 },
            { nameKo: '후열 마법사', archetype: 'mage', x: 0.05, d: 0.88, maxHp: 50, attackDamage: 12, moveSpeedPerSec: 0, windupSec: 2.0 },
            { nameKo: '측면 해골', archetype: 'skeleton', x: 0.72, d: 0.5, maxHp: 50, attackDamage: 10, moveSpeedPerSec: 0, windupSec: 2.0 },
          ],
        },
      ],
    });
    battle.mana = 10;
    const shield = battle.enemies[0];
    const mage = battle.enemies[1];
    const side = battle.enemies[2];
    expect(shield.frontGuard).toBe(true);

    // 1) Cast bash on shieldbearer -> breaks frontGuard, deals 8 dmg, stuns & knocks back
    const bashCard = battle.deck.handSlots.find((c) => c?.definitionId === 'bash')!;
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [bashCard.instanceId], target: { kind: 'enemy', enemyId: shield.id } },
    });
    for (let i = 0; i < 4; i++) battle.stepTick();
    expect(shield.frontGuard).toBe(false);
    expect(shield.hp).toBe(72);
    expect(shield.stunRemainingTicks).toBeGreaterThan(20);
    expect(shield.d).toBeGreaterThan(0.25);

    // 2) Cast crescendo_wave down x=0 lane -> hits BOTH shieldbearer (front) and mage (back), misses side (x=0.72)
    const waveCard = battle.deck.handSlots.find((c) => c?.definitionId === 'crescendo_wave')!;
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [waveCard.instanceId], target: { kind: 'ground', x: 0.0, d: 0.5 } },
    });
    for (let i = 0; i < 5; i++) battle.stepTick();
    expect(shield.hp).toBe(54);
    expect(mage.hp).toBe(32);
    expect(mage.stunRemainingTicks).toBeGreaterThan(50);
    expect(side.hp).toBe(50); // outside lane corridor
  });

  it('Phase 1 cards: poison_cloud and curse_burn apply guard-ignoring DoT ticks and +25% vulnerable', () => {
    const battle = new BattleState({
      seed: 9502,
      deckDefinitionIds: ['poison_cloud', 'curse_burn', 'fireball', 'frost', 'oil'],
      waves: [
        {
          waveNumber: 1,
          enemies: [
            { nameKo: '철벽 방패병', archetype: 'shieldbearer', x: 0.0, d: 0.55, maxHp: 100, attackDamage: 12, moveSpeedPerSec: 0, windupSec: 5.0 },
          ],
        },
      ],
    });
    battle.mana = 10;
    const shield = battle.enemies[0];

    const poisonCard = battle.deck.handSlots.find((c) => c?.definitionId === 'poison_cloud')!;
    const curseCard = battle.deck.handSlots.find((c) => c?.definitionId === 'curse_burn')!;

    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [poisonCard.instanceId], target: { kind: 'ground', x: 0.0, d: 0.55 } },
    });
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [curseCard.instanceId], target: { kind: 'enemy', enemyId: shield.id } },
    });

    let dotEvents = 0;
    for (let i = 0; i < 36; i++) {
      const evts = battle.stepTick();
      dotEvents += evts.filter((e) => e.kind === 'dot_tick').length;
    }
    expect(dotEvents).toBeGreaterThanOrEqual(2);
    expect(shield.vulnerableRemainingTicks).toBeGreaterThan(0);
    expect(shield.hp).toBeLessThan(85);
  });

  it('Phase 1 cards: mana_surge, arcane_cycle (conserving deck), and legendary apocalypse full-board + projectile wipe', () => {
    const battle = new BattleState({
      seed: 9503,
      deckDefinitionIds: [
        'mana_surge',
        'arcane_cycle',
        'apocalypse',
        'fireball',
        'frost',
        'oil',
        'tornado',
        'heal',
        'bash',
        'siphon',
      ],
      waves: [
        {
          waveNumber: 1,
          enemies: [
            { nameKo: '철벽 방패병', archetype: 'shieldbearer', x: -0.6, d: 0.35, maxHp: 90, attackDamage: 12, moveSpeedPerSec: 0, windupSec: 3.0 },
            { nameKo: '심연 마법사', archetype: 'mage', x: 0.65, d: 0.9, maxHp: 60, attackDamage: 12, moveSpeedPerSec: 0, windupSec: 3.0 },
          ],
        },
      ],
    });
    battle.mana = 5.0;
    battle.vitals.shield = 10;

    // Place our 3 test cards directly in hand for deterministic verification
    battle.deck.handSlots[0] = { instanceId: 901, definitionId: 'mana_surge' };
    battle.deck.handSlots[1] = { instanceId: 902, definitionId: 'arcane_cycle' };
    battle.deck.handSlots[2] = { instanceId: 903, definitionId: 'apocalypse' };

    // 1) mana_surge (0 mana) -> +2.0 mana & +4 shield
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [901], target: { kind: 'self' } },
    });
    battle.stepTick();
    expect(battle.mana).toBeGreaterThanOrEqual(7.0);
    expect(battle.vitals.shield).toBe(14);

    // 2) apocalypse (7 mana) -> hits BOTH enemies ignoring frontGuard (48 dmg each) + stuns + clears incoming projectiles
    battle.enemyProjectiles.push({
      id: 999,
      originEnemyId: battle.enemies[1].id,
      x: 0.2,
      d: 0.45,
      damage: 14,
      speedPerTick: 0.02,
      reflected: false,
    });
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [903], target: { kind: 'ground', x: 0, d: 0.5 } },
    });
    for (let i = 0; i < 5; i++) battle.stepTick();
    expect(battle.enemies[0].hp).toBe(90 - 48);
    expect(battle.enemies[1].hp).toBe(60 - 48);
    expect(battle.enemies.every((e) => e.stunRemainingTicks > 30)).toBe(true);
    expect(battle.enemyProjectiles.length).toBe(0);

    // 3) arcane_cycle (1 mana) -> cycles remaining hand and refunds +0.5 mana
    battle.mana = 2.0;
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [902], target: { kind: 'self' } },
    });
    battle.stepTick();
    expect(battle.mana).toBeGreaterThanOrEqual(1.5);
    expect(battle.deck.getHandCards().length).toBe(5);
  });

  it('Phase 2 monsters: charger lunges from mid-range, wraith blinks across lanes, and necromancer summons skeletons', () => {
    const battle = new BattleState({
      seed: 9601,
      waves: [
        {
          waveNumber: 1,
          enemies: [
            { nameKo: '돌격 기사', archetype: 'charger', x: -0.3, d: 0.52, maxHp: 70, attackDamage: 18, moveSpeedPerSec: 0.2, windupSec: 1.0 },
            { nameKo: '유령 암살자', archetype: 'wraith', x: 0.45, d: 0.65, maxHp: 40, attackDamage: 12, moveSpeedPerSec: 0.05, windupSec: 2.0 },
            { nameKo: '심연 강령술사', archetype: 'necromancer', x: 0.0, d: 0.86, maxHp: 45, attackDamage: 12, moveSpeedPerSec: 0.05, windupSec: 3.0 },
          ],
        },
      ],
    });
    const charger = battle.enemies[0];
    const wraith = battle.enemies[1];
    const necro = battle.enemies[2];
    const initialWraithX = wraith.x;

    // Force timers close to trigger for crisp deterministic checks
    wraith.blinkTimerTicks = 2;
    necro.summonTimerTicks = 2;

    let sawDash = false;
    let sawBlink = false;
    for (let i = 0; i < 45; i++) {
      const evts = battle.stepTick();
      if (evts.some((e) => e.kind === 'charger_dashed' && e.enemyId === charger.id)) {
        sawDash = true;
      }
      if (evts.some((e) => e.kind === 'wraith_blinked' && e.enemyId === wraith.id)) {
        sawBlink = true;
      }
    }

    expect(sawDash).toBe(true);
    expect(charger.d).toBeCloseTo(0.16, 2);
    expect(sawBlink).toBe(true);
    expect(wraith.x).toBeCloseTo(-initialWraithX, 2);
    expect(battle.enemies.length).toBeGreaterThan(3); // necromancer summoned skeleton minion
  });

  it('Phase 2 bosses: Frost Queen spawns on seed%3===0 with Phase 2 chill aura, and Demon Lord spawns on A3 / final quest', () => {
    const frostWaves = buildWavesForRoom('boss_room', 2028, 'none', 0);
    expect(frostWaves[0].enemies[0].archetype).toBe('boss_frost');
    expect(frostWaves[0].enemies[0].nameKo).toBe('빙결의 여왕');

    const frostBattle = new BattleState({ seed: 2028, waves: frostWaves });
    const baseRegen = frostBattle.getEffectiveManaRegenPerSec();
    const queen = frostBattle.enemies[0];
    queen.hp = Math.floor(queen.maxHp * 0.45);
    frostBattle.stepTick();
    expect(queen.bossPhase).toBe(2);
    expect(frostBattle.getEffectiveManaRegenPerSec()).toBeCloseTo(baseRegen - 0.25, 2);

    const demonWavesA3 = buildWavesForRoom('boss_room', 2026, 'none', 3);
    expect(demonWavesA3[0].enemies[0].archetype).toBe('boss_demon_lord');
    expect(demonWavesA3[0].enemies[0].nameKo).toBe('심연의 마왕');

    const demonWavesQuest = buildWavesForRoom('boss_demon_lord', 2026, 'none', 0);
    expect(demonWavesQuest[0].enemies[0].archetype).toBe('boss_demon_lord');
  });

  it('Phase 4 guild quests: provides 4 quests including Demon Lord final quest, Guild Ranks, and node scouting info', () => {
    expect(QUEST_ORDER).toEqual([
      'goblin_mine',
      'undead_crypt',
      'frozen_citadel',
      'demon_lord_throne',
    ]);
    expect(QUEST_CATALOG.demon_lord_throne.rank).toBe('S');
    expect(QUEST_CATALOG.demon_lord_throne.bossWaveKey).toBe('boss_demon_lord');

    expect(getGuildRank(0)).toEqual({ rank: 'F', titleKo: '견습 마법사' });
    expect(getGuildRank(1).rank).toBe('E');
    expect(getGuildRank(10)).toEqual({ rank: 'S', titleKo: '마왕 토벌자' });

    const run = new RunState({ seed: 2026, questId: 'demon_lord_throne' });
    expect(run.questId).toBe('demon_lord_throne');
    const bossNode = run.getNode('boss_room');
    const scout = getNodeScoutInfo(bossNode, 'none', QUEST_CATALOG.demon_lord_throne);
    expect(scout.dangerStars).toBe('★★★');
    expect(scout.threatKo).toContain('심연의 마왕');
  });

  it('triggers quest-signature mystery events on the first event node for each quest', () => {
    const cases: Array<{ questId: 'goblin_mine' | 'undead_crypt' | 'frozen_citadel' | 'demon_lord_throne'; expectedEvt: string; choiceId: string }> = [
      { questId: 'goblin_mine', expectedEvt: 'goblin_smelter', choiceId: 'loot_ore' },
      { questId: 'undead_crypt', expectedEvt: 'crypt_reliquary', choiceId: 'learn_curse' },
      { questId: 'frozen_citadel', expectedEvt: 'frost_obelisk', choiceId: 'channel_frost' },
      { questId: 'demon_lord_throne', expectedEvt: 'demon_pact_throne', choiceId: 'seize_apocalypse' },
    ];
    for (const c of cases) {
      const run = new RunState({ seed: 7777, questId: c.questId });
      run.completeCurrentCombatRoom(95);
      run.skipReward();
      const node = run.moveToNode('event_2c');
      expect(node?.type).toBe('event');
      expect(run.activeEvent?.id).toBe(c.expectedEvt);
      const res = run.resolveEventChoice(c.choiceId);
      expect(res.ok).toBe(true);
      expect(run.activeEvent).toBeNull();
      if (c.questId === 'demon_lord_throne') {
        expect(run.deckDefinitionIds).toContain('apocalypse');
      }
    }
  });
});
