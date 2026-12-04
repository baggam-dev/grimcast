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
    expect(base.manaRegenPerSec).toBe(1.0);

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
    expect(upgraded.manaRegenPerSec).toBe(1.5);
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

    // Put another staff in bag to test swap lock
    run.inventoryEquipmentIds.push('ember_staff');

    // Swapping during active combat (isSafeBetweenRooms = false) MUST fail
    expect(run.equipItem('ember_staff', false)).toBe(false);
    expect(run.equipped.staff).not.toBe('ember_staff');

    // Swapping between rooms (isSafeBetweenRooms = true) MUST succeed and preserve old item in bag
    const prevStaff = run.equipped.staff;
    expect(run.equipItem('ember_staff', true)).toBe(true);
    expect(run.equipped.staff).toBe('ember_staff');
    if (prevStaff) {
      expect(run.inventoryEquipmentIds).toContain(prevStaff);
    }
  });

  it('applies computed equipment stats (spellPower, maxShield, manaRegen, shieldRestore) inside BattleState', () => {
    const stats = calculatePlayerStats(DEFAULT_BALANCE_CONFIG, {
      staff: 'ember_staff', // +4 sp
      robe: 'runed_robe', // +12 maxShield -> 42
      grimoire: 'flow_grimoire', // +0.25 manaRegen -> 1.25/s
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

    // Verify mana regen reflects +0.25/s (1.25/s over 30 ticks = +1.25 mana)
    battle.mana = 5;
    for (let i = 0; i < 30; i++) battle.stepTick();
    expect(battle.mana).toBeCloseTo(6.25, 2);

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
});
