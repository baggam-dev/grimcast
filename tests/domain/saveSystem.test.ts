import { describe, expect, it } from 'vitest';
import {
  SAVE_VERSION,
  parseAndValidateSaveJson,
  restoreRunState,
  serializeRunState,
} from '../../src/domain/run/RunSaveData.ts';
import { RunState } from '../../src/domain/run/RunState.ts';
import {
  BACKUP_SAVE_KEY,
  PRIMARY_SAVE_KEY,
  SaveService,
  type StorageLike,
} from '../../src/infrastructure/SaveService.ts';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

describe('Stage D-M4: SaveService & Versioned RunSaveData', () => {
  it('round-trips full RunState (HP, gold, deck, 4-slot gear, artifacts, combos, route) cleanly', () => {
    const storage = createMemoryStorage();
    const saver = new SaveService(storage);

    const run = new RunState({ seed: 7777 });
    run.completeCurrentCombatRoom(78);
    run.pickReward('rew-3');
    run.moveToNode('shop_2b');
    run.equipped.staff = 'zealot_staff';
    run.inventoryEquipmentIds.push('apprentice_staff');
    run.ownedArtifactIds.push('fusion_conduit', 'ember_ward');
    run.discoverCombo('fireball_fusion');
    run.leaveShop();

    const payload = serializeRunState(run, 'route', '2026-12-04T12:00:00.000Z');
    expect(saver.save(payload)).toBe(true);

    const outcome = saver.load();
    expect(outcome.status).toBe('loaded');
    if (outcome.status === 'loaded') {
      expect(outcome.recoveredFromBackup).toBe(false);
      expect(outcome.data.saveVersion).toBe(SAVE_VERSION);

      const restored = restoreRunState(outcome.data);
      expect(restored.seed).toBe(7777);
      expect(restored.hp).toBe(78);
      expect(restored.gold).toBe(run.gold);
      expect(restored.currentNodeId).toBe('shop_2b');
      expect(restored.deckDefinitionIds).toEqual(run.deckDefinitionIds);
      expect(restored.equipped).toEqual(run.equipped);
      expect(restored.inventoryEquipmentIds).toEqual(['apprentice_staff']);
      expect(restored.ownedArtifactIds).toEqual(['fusion_conduit', 'ember_ward']);
      expect(restored.discoveredCombos.has('fireball_fusion')).toBe(true);
    }
  });

  it('recovers automatically from .bak backup when primary save JSON is truncated/corrupted', () => {
    const storage = createMemoryStorage();
    const saver = new SaveService(storage);

    const run1 = new RunState({ seed: 8001 });
    run1.hp = 88;
    run1.gold = 95;
    expect(saver.save(serializeRunState(run1, 'route'))).toBe(true);

    const run2 = new RunState({ seed: 8001 });
    run2.hp = 72;
    run2.gold = 140;
    // Saving a second time moves run1 into BACKUP_SAVE_KEY (.bak)
    expect(saver.save(serializeRunState(run2, 'shop'))).toBe(true);
    expect(storage.store.has(BACKUP_SAVE_KEY)).toBe(true);

    // Simulate mid-write crash truncating primary save
    storage.store.set(PRIMARY_SAVE_KEY, '{"saveVersion": 1, "run": {"hp": 72');

    const outcome = saver.load();
    expect(outcome.status).toBe('loaded');
    if (outcome.status === 'loaded') {
      expect(outcome.recoveredFromBackup).toBe(true);
      expect(outcome.data.run.hp).toBe(88);
      expect(outcome.data.run.gold).toBe(95);
      expect(outcome.data.boundary).toBe('route');
    }
  });

  it('refuses saves stamped with a newer saveVersion without crashing or half-loading', () => {
    const futureJson = JSON.stringify({
      saveVersion: SAVE_VERSION + 1,
      contentVersion: '9.9.9',
      savedAtIso: '2030-01-01T00:00:00.000Z',
      boundary: 'route',
      run: {
        seed: 1,
        hp: 100,
        gold: 50,
        currentNodeId: 'room_1',
        deckDefinitionIds: ['fireball', 'fireball', 'frost', 'oil', 'shield_charge'],
      },
    });
    const res = parseAndValidateSaveJson(futureJson);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe('newer_version');
    }
  });

  it('rejects completely corrupt primary + missing backup gracefully as corrupt status', () => {
    const storage = createMemoryStorage();
    storage.store.set(PRIMARY_SAVE_KEY, 'not-valid-json{{{');
    const saver = new SaveService(storage);
    const outcome = saver.load();
    expect(outcome.status).toBe('corrupt');
  });
});
