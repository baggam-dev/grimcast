import { describe, expect, it } from 'vitest';
import { BattleState } from '../../src/domain/battle/BattleState.ts';
import type { WaveDefinition } from '../../src/domain/enemies/EnemyStateMachine.ts';
import {
  EQUIPMENT_CATALOG,
  createStarterLoadout,
} from '../../src/domain/equipment/EquipmentCatalog.ts';
import { calculatePlayerStats } from '../../src/domain/equipment/StatCalculator.ts';
import { DEFAULT_BALANCE_CONFIG } from '../../src/domain/run/BalanceConfig.ts';
import { RunState } from '../../src/domain/run/RunState.ts';

describe('Stage D-M1: 4-Slot Equipment & StatCalculator', () => {
  it('keeps shared EQUIPMENT_CATALOG definitions deeply frozen against runtime mutation', () => {
    expect(Object.isFrozen(EQUIPMENT_CATALOG)).toBe(true);
    for (const def of Object.values(EQUIPMENT_CATALOG)) {
      expect(Object.isFrozen(def)).toBe(true);
    }
  });

  it('computes 4-slot bonuses and enforces overshield / hard caps deterministically', () => {
    const base = calculatePlayerStats(DEFAULT_BALANCE_CONFIG, createStarterLoadout());
    expect(base.spellPower).toBe(0);
    expect(base.maxShield).toBe(30);
    expect(base.shieldCap).toBe(30);
    expect(base.manaRegenPerSec).toBe(DEFAULT_BALANCE_CONFIG.manaRegenPerSec);

    const upgraded = calculatePlayerStats(
      { ...DEFAULT_BALANCE_CONFIG, startShieldMode: 'overshield_allowed' },
      {
        staff: 'archmage_staff', // +7 sp, +0.1 regen
        robe: 'aegis_mantle', // +20 shield, +3 restore
        grimoire: 'astral_codex', // +2 sp, +0.4 regen
        trinket: 'ignition_signet', // +3 sp, +0.05 radius
      },
    );
    expect(upgraded.spellPower).toBe(12);
    expect(upgraded.maxShield).toBe(50);
    expect(upgraded.shieldCap).toBe(75);
    expect(upgraded.manaRegenPerSec).toBeCloseTo(
      DEFAULT_BALANCE_CONFIG.manaRegenPerSec + 0.5,
      2,
    );
    expect(upgraded.areaRadiusBonus).toBe(0.05);
    expect(upgraded.shieldRestoreBonus).toBe(3);
  });

  it('allows equipment purchase in shop and restricts equip swapping strictly to safe between-rooms state', () => {
    const run = new RunState({ seed: 5001 });
    run.gold = 200;
    run.completeCurrentCombatRoom(90);
    run.skipReward();
    expect(run.moveToNode('shop_2b')?.type).toBe('shop');
    expect(run.activeShopEquipment.length).toBe(2);

    const firstEq = run.activeShopEquipment[0];
    const goldBefore = run.gold;
    expect(run.buyShopEquipment(firstEq.id)).toBe(true);
    expect(run.gold).toBe(goldBefore - firstEq.price);
    expect(firstEq.purchased).toBe(true);

    // Put a different staff in bag to test swap lock
    const swapTarget = run.equipped.staff === 'ember_staff' ? 'zealot_staff' : 'ember_staff';
    run.inventoryEquipmentIds.push(swapTarget);

    // Swapping during active combat (isSafeBetweenRooms = false) MUST fail
    expect(run.equipItem(swapTarget, false)).toBe(false);
    expect(run.equipped.staff).not.toBe(swapTarget);

    // Swapping between rooms (isSafeBetweenRooms = true) MUST succeed and preserve old item in bag
    const prevStaff = run.equipped.staff;
    expect(run.equipItem(swapTarget, true)).toBe(true);
    expect(run.equipped.staff).toBe(swapTarget);
    if (prevStaff) {
      expect(run.inventoryEquipmentIds).toContain(prevStaff);
    }
  });

  it('applies computed equipment stats (spellPower, maxShield, manaRegen, shieldRestore) inside BattleState', () => {
    const stats = calculatePlayerStats(DEFAULT_BALANCE_CONFIG, {
      staff: 'ember_staff', // +4 sp
      robe: 'runed_robe', // +12 maxShield -> 42
      grimoire: 'flow_grimoire', // +0.25 manaRegen -> 1.60/s
      trinket: 'bastion_brooch', // +10 maxShield -> 52, +4 shieldRestore
    });

    const wave: WaveDefinition[] = [
      {
        waveNumber: 1,
        enemies: [
          {
            nameKo: '해골',
            archetype: 'skeleton',
            x: 0,
            d: 0.55,
            maxHp: 50,
            attackDamage: 10,
            moveSpeedPerSec: 0,
            windupSec: 3,
          },
        ],
      },
    ];

    const battle = new BattleState({ seed: 5002, stats, waves: wave });
    expect(battle.vitals.maxShield).toBe(52);
    expect(battle.vitals.shield).toBe(52);

    // Verify mana regen reflects +0.25/s over 30 ticks
    battle.mana = 5;
    for (let i = 0; i < 30; i++) battle.stepTick();
    expect(battle.mana).toBeCloseTo(5 + DEFAULT_BALANCE_CONFIG.manaRegenPerSec + 0.25, 2);

    // Fireball base 18 + spellPower 4 = 22 damage
    battle.deck.handSlots[0] = { instanceId: 801, definitionId: 'fireball' };
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [801], target: { kind: 'ground', x: 0, d: 0.55 } },
    });
    for (let i = 0; i < 7; i++) battle.stepTick();
    expect(battle.enemies[0].hp).toBe(50 - 22);

    // Shield charge base 15 + shieldRestoreBonus 4 = +19 shield
    battle.vitals.shield = 10;
    battle.deck.handSlots[1] = { instanceId: 802, definitionId: 'shield_charge' };
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [802], target: { kind: 'self' } },
    });
    battle.stepTick();
    expect(battle.vitals.shield).toBe(29);
  });

  it('D-M2: applies all 3 cursed equipment trade-offs (rift_grimoire, zealot_staff, backflow_ring)', () => {
    const stats = calculatePlayerStats(DEFAULT_BALANCE_CONFIG, {
      staff: 'zealot_staff', // -3 solo sp, +10 fusion dmg, +0.16 fusion radius
      robe: 'cloth_robe',
      grimoire: 'rift_grimoire', // +0.55 manaRegen, -12 maxShield -> 18
      trinket: 'backflow_ring', // -5 shield_charge restore, +12 shield on reflect
    });

    expect(stats.maxShield).toBe(18);
    expect(stats.manaRegenPerSec).toBeCloseTo(
      DEFAULT_BALANCE_CONFIG.manaRegenPerSec + 0.55,
      2,
    );
    expect(stats.spellPower).toBe(-3);
    expect(stats.fusionDamageBonus).toBe(10);
    expect(stats.fusionRadiusBonus).toBe(0.16);
    expect(stats.shieldRestoreBonus).toBe(-5);
    expect(stats.reflectShieldRestore).toBe(12);

    const wave: WaveDefinition[] = [
      {
        waveNumber: 1,
        enemies: [
          {
            nameKo: '마법사',
            archetype: 'mage',
            x: 0,
            d: 0.55,
            maxHp: 60,
            attackDamage: 12,
            moveSpeedPerSec: 0,
            windupSec: 3,
          },
        ],
      },
    ];
    const battle = new BattleState({ seed: 5003, stats, waves: wave });
    expect(battle.vitals.maxShield).toBe(18);

    // Solo fireball deals 18 - 3 = 15 damage
    battle.mana = 10;
    battle.deck.handSlots[0] = { instanceId: 811, definitionId: 'fireball' };
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [811], target: { kind: 'ground', x: 0, d: 0.55 } },
    });
    for (let i = 0; i < 7; i++) battle.stepTick();
    expect(battle.enemies[0].hp).toBe(60 - 15);

    // Shield charge restores 15 - 5 = 10 shield
    battle.vitals.shield = 2;
    battle.deck.handSlots[1] = { instanceId: 812, definitionId: 'shield_charge' };
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [812], target: { kind: 'self' } },
    });
    battle.stepTick();
    expect(battle.vitals.shield).toBe(12);

    // Reflect triggers backflow_ring (+12 shield, clamped to maxShield 18)
    battle.vitals.shield = 4;
    battle.reflectWindowTicks = 20;
    battle.enemyProjectiles.push({
      id: 99,
      originEnemyId: battle.enemies[0].id,
      x: 0,
      d: 0.05,
      damage: 12,
      speedPerTick: 0.03,
      reflected: false,
    });
    battle.stepTick();
    expect(battle.vitals.shield).toBe(16);
  });

  it('D-M2: triggers conditional artifacts (fusion_conduit, ember_ward, quick_satchel) while keeping hand max at 5', () => {
    const wave: WaveDefinition[] = [
      {
        waveNumber: 1,
        enemies: [
          {
            nameKo: '해골',
            archetype: 'skeleton',
            x: 0,
            d: 0.55,
            maxHp: 80,
            attackDamage: 10,
            moveSpeedPerSec: 0,
            windupSec: 3,
          },
        ],
      },
    ];
    const battle = new BattleState({
      seed: 5004,
      artifactIds: ['fusion_conduit', 'ember_ward', 'quick_satchel'],
      waves: wave,
    });

    // 1) quick_satchel: first discard cooldown is 50% (1.5s = 45 ticks), second is 100% (90 ticks)
    const firstCard = battle.deck.handSlots[0]!;
    battle.enqueueCommand({ kind: 'discard', instanceId: firstCard.instanceId });
    battle.stepTick();
    // 1 tick elapsed after setting 45 ticks -> 44 ticks remaining
    expect(battle.discardCooldownTicks).toBe(44);
    for (let i = 0; i < 45; i++) battle.stepTick();
    const secondCard = battle.deck.handSlots[0]!;
    battle.enqueueCommand({ kind: 'discard', instanceId: secondCard.instanceId });
    battle.stepTick();
    expect(battle.discardCooldownTicks).toBe(89);

    // 2) fusion_conduit: fusion cast (cost 4) immediately refunds +1 mana
    battle.mana = 6;
    battle.vitals.shield = 10;
    battle.field.spawnZone('oil', { x: 0, d: 0.55 }, 0.32);
    battle.deck.handSlots[0] = { instanceId: 901, definitionId: 'fireball' };
    battle.deck.handSlots[4] = { instanceId: 905, definitionId: 'fireball' };
    battle.enqueueCommand({
      kind: 'cast',
      command: { selectedInstanceIds: [901, 905], target: { kind: 'ground', x: 0, d: 0.55 } },
    });
    battle.stepTick();
    // 6 - 4 + 1 refund + 1/30 regen ~= 3.033
    expect(battle.mana).toBeGreaterThanOrEqual(3.0);
    expect(battle.deck.handSlots.length).toBe(5);

    // 3) ember_ward: when Inferno ignites the oil pool, player restores +6 shield
    for (let i = 0; i < 9; i++) battle.stepTick();
    expect(battle.vitals.shield).toBe(16);
  });

  it('supports trade-off starter reserve equipment in Guild Hub and carries swapped loadout into RunState', () => {
    const run = new RunState({
      seed: 5009,
      initialEquipped: { ...createStarterLoadout(), staff: 'spark_staff' },
      initialInventoryEquipmentIds: ['apprentice_staff', 'guard_robe', 'quick_grimoire'],
    });
    expect(run.equipped.staff).toBe('spark_staff');
    const st = run.getComputedStats();
    expect(st.spellPower).toBe(2);
    expect(st.maxShield).toBe(25);
    expect(run.equipItem('guard_robe', true)).toBe(true);
    expect(run.equipped.robe).toBe('guard_robe');
    expect(run.getComputedStats().maxShield).toBe(33);
  });
});
