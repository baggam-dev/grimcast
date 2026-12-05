import type { PickableEnemy } from '../spatial/BattleProjectionMath.ts';
import { SeededRng } from '../run/SeededRng.ts';

export type EnemyPhase = 'approaching' | 'winding_up' | 'recovering' | 'dead';
export type EnemyArchetype = 'skeleton' | 'goblin' | 'shieldbearer' | 'mage' | 'boss';

export type RoomModifierId = 'none' | 'oil_spill' | 'mana_surge' | 'horde_ambush';

export interface RoomModifierMeta {
  readonly id: RoomModifierId;
  readonly labelKo: string;
  readonly shortDescKo: string;
  readonly bonusGold: number;
}

export const ROOM_MODIFIER_META: Readonly<Record<RoomModifierId, RoomModifierMeta>> = Object.freeze({
  none: {
    id: 'none',
    labelKo: '',
    shortDescKo: '표준 전투',
    bonusGold: 0,
  },
  oil_spill: {
    id: 'oil_spill',
    labelKo: '🛢 기름 유출',
    shortDescKo: '전장에 기름 장판 2개 미리 배치',
    bonusGold: 10,
  },
  mana_surge: {
    id: 'mana_surge',
    labelKo: '⚡ 마나 과충전',
    shortDescKo: '마나 재생 +0.35/s · 적 공격력 +2',
    bonusGold: 15,
  },
  horde_ambush: {
    id: 'horde_ambush',
    labelKo: '💀 대군 매복',
    shortDescKo: '웨이브 적 증원 +1 · 골드 +20G',
    bonusGold: 20,
  },
});

export interface EnemyEntity extends PickableEnemy {
  readonly id: number;
  readonly nameKo: string;
  readonly archetype: EnemyArchetype;
  readonly moveImmune: boolean;
  readonly frontGuard: boolean;
  x: number;
  d: number;
  hp: number;
  readonly maxHp: number;
  alive: boolean;
  phase: EnemyPhase;
  readonly preferredRangeD: number;
  readonly moveSpeedPerTick: number;
  readonly attackDamage: number;
  windupDurationTicks: number;
  readonly recoverDurationTicks: number;
  windupProgressTicks: number;
  recoverRemainingTicks: number;
  slowRemainingTicks: number;
  slowFactor: number;
  hitFlashTicks: number;
  controlResistTicks: number;
  beingPulled: boolean;
  summonTimerTicks: number;
  bossPhase: 1 | 2;
}

export interface WaveEnemySpawnSpec {
  readonly nameKo: string;
  readonly archetype?: EnemyArchetype;
  readonly x: number;
  readonly d: number;
  readonly maxHp: number;
  readonly attackDamage: number;
  readonly moveSpeedPerSec: number;
  readonly windupSec: number;
}

export interface WaveDefinition {
  readonly waveNumber: number;
  readonly enemies: readonly WaveEnemySpawnSpec[];
}

export const TICK_RATE = 30;
export const MIN_STRIKE_STAGGER_TICKS = 18; // 0.6s minimum gap between melee strikes
export const CONTROL_RESIST_DURATION_TICKS = 90; // 3.0s control immunity after tornado pull

export const STAGE_B_WAVES: readonly WaveDefinition[] = [
  {
    waveNumber: 1,
    enemies: [
      { nameKo: '해골 병사 A', archetype: 'skeleton', x: -0.32, d: 0.78, maxHp: 34, attackDamage: 10, moveSpeedPerSec: 0.13, windupSec: 2.4 },
      { nameKo: '해골 병사 B', archetype: 'skeleton', x: 0.36, d: 0.96, maxHp: 34, attackDamage: 10, moveSpeedPerSec: 0.125, windupSec: 2.6 },
    ],
  },
  {
    waveNumber: 2,
    enemies: [
      { nameKo: '해골 돌격병', archetype: 'skeleton', x: -0.04, d: 0.72, maxHp: 38, attackDamage: 12, moveSpeedPerSec: 0.14, windupSec: 2.3 },
      { nameKo: '해골 좌측병', archetype: 'skeleton', x: -0.58, d: 0.88, maxHp: 34, attackDamage: 10, moveSpeedPerSec: 0.125, windupSec: 2.6 },
      { nameKo: '해골 우측병', archetype: 'skeleton', x: 0.56, d: 0.98, maxHp: 34, attackDamage: 10, moveSpeedPerSec: 0.12, windupSec: 2.8 },
    ],
  },
  {
    waveNumber: 3,
    enemies: [
      { nameKo: '해골 선봉장', archetype: 'skeleton', x: 0.0, d: 0.68, maxHp: 46, attackDamage: 14, moveSpeedPerSec: 0.135, windupSec: 2.4 },
      { nameKo: '해골 병사 C', archetype: 'skeleton', x: -0.46, d: 0.84, maxHp: 36, attackDamage: 10, moveSpeedPerSec: 0.13, windupSec: 2.5 },
      { nameKo: '해골 병사 D', archetype: 'skeleton', x: 0.48, d: 0.90, maxHp: 36, attackDamage: 10, moveSpeedPerSec: 0.125, windupSec: 2.7 },
      { nameKo: '해골 후열병', archetype: 'skeleton', x: -0.14, d: 1.0, maxHp: 36, attackDamage: 11, moveSpeedPerSec: 0.12, windupSec: 2.6 },
    ],
  },
];

export const STAGE_C_ROOM_WAVES: Readonly<Record<string, readonly WaveDefinition[]>> = {
  room_1: [
    {
      waveNumber: 1,
      enemies: [
        { nameKo: '해골 병사 A', archetype: 'skeleton', x: -0.34, d: 0.72, maxHp: 34, attackDamage: 10, moveSpeedPerSec: 0.13, windupSec: 2.4 },
        { nameKo: '고블린 습격병', archetype: 'goblin', x: 0.24, d: 0.86, maxHp: 24, attackDamage: 9, moveSpeedPerSec: 0.165, windupSec: 2.1 },
        { nameKo: '심연 마법사', archetype: 'mage', x: 0.52, d: 0.95, maxHp: 30, attackDamage: 12, moveSpeedPerSec: 0.09, windupSec: 2.8 },
      ],
    },
    {
      waveNumber: 2,
      enemies: [
        { nameKo: '해골 돌격병', archetype: 'skeleton', x: -0.08, d: 0.68, maxHp: 38, attackDamage: 11, moveSpeedPerSec: 0.135, windupSec: 2.3 },
        { nameKo: '고블린 척후병', archetype: 'goblin', x: -0.54, d: 0.84, maxHp: 24, attackDamage: 9, moveSpeedPerSec: 0.165, windupSec: 2.0 },
        { nameKo: '심연 마법사', archetype: 'mage', x: 0.46, d: 0.92, maxHp: 32, attackDamage: 13, moveSpeedPerSec: 0.09, windupSec: 2.7 },
      ],
    },
  ],
  room_2a: [
    {
      waveNumber: 1,
      enemies: [
        { nameKo: '기름 창고 해골 A', archetype: 'skeleton', x: -0.45, d: 0.74, maxHp: 36, attackDamage: 10, moveSpeedPerSec: 0.13, windupSec: 2.4 },
        { nameKo: '고블린 화약병', archetype: 'goblin', x: -0.08, d: 0.80, maxHp: 26, attackDamage: 10, moveSpeedPerSec: 0.165, windupSec: 2.0 },
        { nameKo: '기름 창고 해골 B', archetype: 'skeleton', x: 0.30, d: 0.84, maxHp: 36, attackDamage: 10, moveSpeedPerSec: 0.125, windupSec: 2.5 },
        { nameKo: '고블린 척후병', archetype: 'goblin', x: 0.58, d: 0.94, maxHp: 25, attackDamage: 9, moveSpeedPerSec: 0.165, windupSec: 2.2 },
      ],
    },
    {
      waveNumber: 2,
      enemies: [
        { nameKo: '해골 선봉병', archetype: 'skeleton', x: -0.26, d: 0.68, maxHp: 42, attackDamage: 12, moveSpeedPerSec: 0.135, windupSec: 2.3 },
        { nameKo: '고블린 습격병', archetype: 'goblin', x: 0.18, d: 0.76, maxHp: 26, attackDamage: 10, moveSpeedPerSec: 0.17, windupSec: 2.0 },
        { nameKo: '해골 병사', archetype: 'skeleton', x: 0.48, d: 0.84, maxHp: 36, attackDamage: 11, moveSpeedPerSec: 0.13, windupSec: 2.5 },
        { nameKo: '심연 마법사', archetype: 'mage', x: -0.52, d: 0.94, maxHp: 32, attackDamage: 13, moveSpeedPerSec: 0.09, windupSec: 2.7 },
      ],
    },
  ],
  room_3: [
    {
      waveNumber: 1,
      enemies: [
        { nameKo: '해골 호위병', archetype: 'skeleton', x: 0.0, d: 0.68, maxHp: 44, attackDamage: 12, moveSpeedPerSec: 0.13, windupSec: 2.4 },
        { nameKo: '고블린 측면병', archetype: 'goblin', x: -0.60, d: 0.82, maxHp: 26, attackDamage: 10, moveSpeedPerSec: 0.17, windupSec: 2.0 },
        { nameKo: '심연 마법사 A', archetype: 'mage', x: -0.36, d: 0.92, maxHp: 34, attackDamage: 13, moveSpeedPerSec: 0.09, windupSec: 2.7 },
        { nameKo: '심연 마법사 B', archetype: 'mage', x: 0.48, d: 0.95, maxHp: 34, attackDamage: 13, moveSpeedPerSec: 0.09, windupSec: 3.0 },
      ],
    },
    {
      waveNumber: 2,
      enemies: [
        { nameKo: '철벽 방패병', archetype: 'shieldbearer', x: 0.0, d: 0.72, maxHp: 68, attackDamage: 14, moveSpeedPerSec: 0.095, windupSec: 2.8 },
        { nameKo: '해골 돌격병', archetype: 'skeleton', x: -0.44, d: 0.80, maxHp: 38, attackDamage: 12, moveSpeedPerSec: 0.135, windupSec: 2.4 },
        { nameKo: '고블린 습격병', archetype: 'goblin', x: 0.46, d: 0.86, maxHp: 28, attackDamage: 11, moveSpeedPerSec: 0.17, windupSec: 2.0 },
        { nameKo: '심연 마법사', archetype: 'mage', x: 0.24, d: 0.96, maxHp: 36, attackDamage: 14, moveSpeedPerSec: 0.09, windupSec: 2.6 },
      ],
    },
  ],
  elite_3a: [
    {
      waveNumber: 1,
      enemies: [
        { nameKo: '정예 철벽 방패병', archetype: 'shieldbearer', x: -0.18, d: 0.70, maxHp: 76, attackDamage: 15, moveSpeedPerSec: 0.095, windupSec: 2.7 },
        { nameKo: '정예 해골 돌격병', archetype: 'skeleton', x: 0.36, d: 0.78, maxHp: 44, attackDamage: 13, moveSpeedPerSec: 0.135, windupSec: 2.4 },
        { nameKo: '정예 고블린 척후', archetype: 'goblin', x: -0.58, d: 0.84, maxHp: 28, attackDamage: 11, moveSpeedPerSec: 0.17, windupSec: 2.0 },
        { nameKo: '정예 심연 마법사', archetype: 'mage', x: -0.16, d: 0.94, maxHp: 38, attackDamage: 14, moveSpeedPerSec: 0.09, windupSec: 2.7 },
      ],
    },
    {
      waveNumber: 2,
      enemies: [
        { nameKo: '철벽 수호병 A', archetype: 'shieldbearer', x: -0.32, d: 0.70, maxHp: 74, attackDamage: 15, moveSpeedPerSec: 0.095, windupSec: 2.7 },
        { nameKo: '철벽 수호병 B', archetype: 'shieldbearer', x: 0.32, d: 0.76, maxHp: 74, attackDamage: 15, moveSpeedPerSec: 0.095, windupSec: 2.9 },
        { nameKo: '정예 심연 마법사', archetype: 'mage', x: 0.0, d: 0.96, maxHp: 40, attackDamage: 15, moveSpeedPerSec: 0.09, windupSec: 2.6 },
      ],
    },
  ],
  room_5a: [
    {
      waveNumber: 1,
      enemies: [
        { nameKo: '용광로 해골 A', archetype: 'skeleton', x: -0.52, d: 0.74, maxHp: 44, attackDamage: 12, moveSpeedPerSec: 0.13, windupSec: 2.4 },
        { nameKo: '용광로 고블린 A', archetype: 'goblin', x: -0.14, d: 0.80, maxHp: 30, attackDamage: 11, moveSpeedPerSec: 0.17, windupSec: 2.0 },
        { nameKo: '용광로 고블린 B', archetype: 'goblin', x: 0.24, d: 0.84, maxHp: 30, attackDamage: 11, moveSpeedPerSec: 0.17, windupSec: 2.1 },
        { nameKo: '용광로 해골 B', archetype: 'skeleton', x: 0.56, d: 0.90, maxHp: 44, attackDamage: 12, moveSpeedPerSec: 0.13, windupSec: 2.5 },
      ],
    },
    {
      waveNumber: 2,
      enemies: [
        { nameKo: '철벽 방패병', archetype: 'shieldbearer', x: -0.20, d: 0.72, maxHp: 76, attackDamage: 14, moveSpeedPerSec: 0.095, windupSec: 2.7 },
        { nameKo: '고블린 습격병', archetype: 'goblin', x: 0.44, d: 0.78, maxHp: 30, attackDamage: 11, moveSpeedPerSec: 0.175, windupSec: 2.0 },
        { nameKo: '심연 마법사 A', archetype: 'mage', x: -0.54, d: 0.92, maxHp: 38, attackDamage: 14, moveSpeedPerSec: 0.09, windupSec: 2.6 },
        { nameKo: '심연 마법사 B', archetype: 'mage', x: 0.16, d: 0.96, maxHp: 38, attackDamage: 14, moveSpeedPerSec: 0.09, windupSec: 2.9 },
      ],
    },
    {
      waveNumber: 3,
      enemies: [
        { nameKo: '철벽 선봉장', archetype: 'shieldbearer', x: 0.0, d: 0.70, maxHp: 82, attackDamage: 15, moveSpeedPerSec: 0.095, windupSec: 2.7 },
        { nameKo: '고블린 척후 A', archetype: 'goblin', x: -0.46, d: 0.78, maxHp: 30, attackDamage: 11, moveSpeedPerSec: 0.175, windupSec: 2.0 },
        { nameKo: '고블린 척후 B', archetype: 'goblin', x: 0.48, d: 0.82, maxHp: 30, attackDamage: 11, moveSpeedPerSec: 0.175, windupSec: 2.1 },
        { nameKo: '해골 호위병', archetype: 'skeleton', x: -0.22, d: 0.88, maxHp: 46, attackDamage: 13, moveSpeedPerSec: 0.13, windupSec: 2.4 },
        { nameKo: '심연 마법사', archetype: 'mage', x: 0.26, d: 0.96, maxHp: 40, attackDamage: 15, moveSpeedPerSec: 0.09, windupSec: 2.6 },
      ],
    },
  ],
  elite_5b: [
    {
      waveNumber: 1,
      enemies: [
        { nameKo: '그림자 고블린 A', archetype: 'goblin', x: -0.54, d: 0.74, maxHp: 32, attackDamage: 12, moveSpeedPerSec: 0.18, windupSec: 1.9 },
        { nameKo: '정예 철벽 방패병', archetype: 'shieldbearer', x: 0.0, d: 0.72, maxHp: 84, attackDamage: 16, moveSpeedPerSec: 0.095, windupSec: 2.7 },
        { nameKo: '그림자 고블린 B', archetype: 'goblin', x: 0.54, d: 0.78, maxHp: 32, attackDamage: 12, moveSpeedPerSec: 0.18, windupSec: 2.0 },
        { nameKo: '심연 대마법사', archetype: 'mage', x: -0.24, d: 0.94, maxHp: 44, attackDamage: 16, moveSpeedPerSec: 0.09, windupSec: 2.6 },
        { nameKo: '심연 마법사', archetype: 'mage', x: 0.30, d: 0.96, maxHp: 42, attackDamage: 15, moveSpeedPerSec: 0.09, windupSec: 2.9 },
      ],
    },
    {
      waveNumber: 2,
      enemies: [
        { nameKo: '정예 수호병 A', archetype: 'shieldbearer', x: -0.34, d: 0.70, maxHp: 82, attackDamage: 16, moveSpeedPerSec: 0.095, windupSec: 2.7 },
        { nameKo: '정예 수호병 B', archetype: 'shieldbearer', x: 0.34, d: 0.74, maxHp: 82, attackDamage: 16, moveSpeedPerSec: 0.095, windupSec: 2.8 },
        { nameKo: '그림자 고블린 대장', archetype: 'goblin', x: 0.0, d: 0.80, maxHp: 38, attackDamage: 13, moveSpeedPerSec: 0.18, windupSec: 1.9 },
        { nameKo: '심연 대마법사', archetype: 'mage', x: 0.0, d: 0.96, maxHp: 46, attackDamage: 16, moveSpeedPerSec: 0.09, windupSec: 2.5 },
      ],
    },
  ],
  boss_room: [
    {
      waveNumber: 1,
      enemies: [
        { nameKo: '심연의 리치 군주', archetype: 'boss', x: 0.0, d: 0.82, maxHp: 175, attackDamage: 16, moveSpeedPerSec: 0.05, windupSec: 2.8 },
        { nameKo: '리치 호위 해골 A', archetype: 'skeleton', x: -0.48, d: 0.74, maxHp: 36, attackDamage: 10, moveSpeedPerSec: 0.125, windupSec: 2.5 },
        { nameKo: '리치 호위 고블린', archetype: 'goblin', x: 0.18, d: 0.78, maxHp: 28, attackDamage: 10, moveSpeedPerSec: 0.165, windupSec: 2.1 },
        { nameKo: '리치 호위 해골 B', archetype: 'skeleton', x: 0.52, d: 0.86, maxHp: 36, attackDamage: 10, moveSpeedPerSec: 0.125, windupSec: 2.6 },
      ],
    },
  ],
};

function hashNodeSeed(nodeId: string, seed: number): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < nodeId.length; i++) {
    h = Math.imul(h ^ nodeId.charCodeAt(i), 2654435761) >>> 0;
  }
  return h;
}

/**
 * Deterministically rolls a fun tactical room modifier for mid/late combat & elite rooms.
 */
export function rollRoomModifier(nodeId: string, seed: number): RoomModifierId {
  if (nodeId === 'room_1' || nodeId === 'boss_room') return 'none';
  const rng = new SeededRng(hashNodeSeed(nodeId, seed));
  const roll = rng.next();
  if (roll < 0.28) return 'oil_spill';
  if (roll < 0.56) return 'mana_surge';
  if (roll < 0.8) return 'horde_ambush';
  return 'none';
}

/**
 * Builds seeded wave formations with horizontal jitter, goblin flanker variety,
 * and room-modifier adjustments (e.g. horde_ambush reinforcement, mana_surge +2 enemy dmg).
 */
export function buildWavesForRoom(
  waveKey: string,
  seed: number,
  modifier: RoomModifierId = 'none',
): readonly WaveDefinition[] {
  const baseWaves = STAGE_C_ROOM_WAVES[waveKey] ?? STAGE_C_ROOM_WAVES.room_1;
  const rng = new SeededRng(hashNodeSeed(`${waveKey}:${modifier}`, seed));

  return baseWaves.map((wave) => {
    const enemies: WaveEnemySpawnSpec[] = wave.enemies.map((spec) => {
      const jitterX = spec.archetype === 'boss' ? 0 : (rng.next() - 0.5) * 0.22;
      const clampedX = Math.max(-0.74, Math.min(0.74, Number((spec.x + jitterX).toFixed(2))));
      const extraDmg = modifier === 'mana_surge' ? 2 : 0;
      return {
        ...spec,
        x: clampedX,
        attackDamage: spec.attackDamage + extraDmg,
      };
    });

    if (modifier === 'horde_ambush') {
      const flankX = Number(((rng.next() > 0.5 ? 1 : -1) * (0.35 + rng.next() * 0.35)).toFixed(2));
      enemies.push({
        nameKo: '매복 고블린',
        archetype: 'goblin',
        x: flankX,
        d: 0.94,
        maxHp: 26,
        attackDamage: 10,
        moveSpeedPerSec: 0.165,
        windupSec: 2.1,
      });
    }

    return {
      waveNumber: wave.waveNumber,
      enemies,
    };
  });
}

export const ENEMY_APPROACH_SPEED_SCALE = 0.62;

export function createEnemyFromSpec(id: number, spec: WaveEnemySpawnSpec): EnemyEntity {
  const archetype: EnemyArchetype = spec.archetype ?? 'skeleton';
  const preferredRangeD =
    archetype === 'boss'
      ? 0.76
      : archetype === 'mage'
        ? 0.78
        : archetype === 'shieldbearer'
          ? 0.22
          : 0.14;
  return {
    id,
    nameKo: spec.nameKo,
    archetype,
    moveImmune: archetype === 'boss',
    frontGuard: archetype === 'shieldbearer',
    x: spec.x,
    d: spec.d,
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    alive: true,
    phase: 'approaching',
    preferredRangeD,
    moveSpeedPerTick: (spec.moveSpeedPerSec * ENEMY_APPROACH_SPEED_SCALE) / TICK_RATE,
    attackDamage: spec.attackDamage,
    windupDurationTicks: Math.round(spec.windupSec * TICK_RATE),
    recoverDurationTicks: Math.round((archetype === 'mage' ? 1.4 : 1.1) * TICK_RATE),
    windupProgressTicks: 0,
    recoverRemainingTicks: 0,
    slowRemainingTicks: 0,
    slowFactor: 0,
    hitFlashTicks: 0,
    controlResistTicks: 0,
    beingPulled: false,
    summonTimerTicks: archetype === 'boss' ? Math.round(7.5 * TICK_RATE) : 0,
    bossPhase: 1,
  };
}

export function applyDamageToEnemy(
  enemy: EnemyEntity,
  amount: number,
  options?: { isDirectProjectile?: boolean },
): { dealt: number; killed: boolean; guarded: boolean } {
  if (!enemy.alive || amount <= 0) return { dealt: 0, killed: false, guarded: false };
  const guarded = Boolean(enemy.frontGuard && options?.isDirectProjectile);
  const effectiveAmount = guarded ? Math.max(1, Math.round(amount * 0.5)) : amount;
  const dealt = Math.min(enemy.hp, effectiveAmount);
  enemy.hp -= dealt;
  enemy.hitFlashTicks = 7;
  if (enemy.hp <= 0) {
    enemy.hp = 0;
    enemy.alive = false;
    enemy.phase = 'dead';
    enemy.windupProgressTicks = 0;
    return { dealt, killed: true, guarded };
  }
  return { dealt, killed: false, guarded };
}

export function applySlowToEnemy(
  enemy: EnemyEntity,
  slowFactor: number,
  durationTicks: number,
): void {
  if (!enemy.alive) return;
  enemy.slowFactor = Math.max(enemy.slowFactor, Math.min(0.8, slowFactor));
  enemy.slowRemainingTicks = Math.max(enemy.slowRemainingTicks, durationTicks);
}

export interface EnemyTickResult {
  readonly struckPlayer: boolean;
  readonly firedReflectableProjectile: boolean;
  readonly shouldSummonMinion: boolean;
  readonly damage: number;
}

/**
 * Advances one enemy by 1 deterministic 30Hz tick.
 * - Melee enemies (skeleton, shieldbearer) pause windup while pulled by tornado; if pulled out of range, resume approaching.
 * - Ranged mages do NOT cancel casting while pulled (per WBS C-03) and fire reflectable projectiles.
 * - Boss is moveImmune and periodically summons minions while firing telegraphed reflectable bolts.
 */
export function stepEnemyStateMachine(
  enemy: EnemyEntity,
  currentTick: number,
  lastGlobalStrikeTick: number,
  extraSlowFactor = 0,
): EnemyTickResult {
  if (!enemy.alive || enemy.phase === 'dead') {
    return {
      struckPlayer: false,
      firedReflectableProjectile: false,
      shouldSummonMinion: false,
      damage: 0,
    };
  }

  let shouldSummonMinion = false;
  if (enemy.archetype === 'boss') {
    enemy.summonTimerTicks -= 1;
    if (enemy.summonTimerTicks <= 0) {
      enemy.summonTimerTicks = Math.round(9.0 * TICK_RATE);
      shouldSummonMinion = true;
    }
  }

  const activeSlow = Math.max(
    enemy.slowRemainingTicks > 0 ? enemy.slowFactor : 0,
    extraSlowFactor,
  );
  const speedScale = Math.max(0.2, 1 - activeSlow);
  const isMelee = enemy.archetype === 'skeleton' || enemy.archetype === 'shieldbearer';

  // If a melee enemy is actively pulled by a tornado, pause melee windup (do not reset)
  if (isMelee && enemy.beingPulled) {
    if (enemy.d > enemy.preferredRangeD + 0.04) {
      enemy.phase = 'approaching';
    }
    return {
      struckPlayer: false,
      firedReflectableProjectile: false,
      shouldSummonMinion,
      damage: 0,
    };
  }

  if (enemy.phase === 'approaching') {
    if (enemy.d > enemy.preferredRangeD) {
      enemy.d = Math.max(enemy.preferredRangeD, enemy.d - enemy.moveSpeedPerTick * speedScale);
    }
    if (enemy.d <= enemy.preferredRangeD + 1e-6) {
      enemy.phase = 'winding_up';
      enemy.windupProgressTicks = 0;
    }
    return {
      struckPlayer: false,
      firedReflectableProjectile: false,
      shouldSummonMinion,
      damage: 0,
    };
  }

  if (enemy.phase === 'winding_up') {
    // If melee enemy got displaced out of range, return to approaching
    if (isMelee && enemy.d > enemy.preferredRangeD + 0.04) {
      enemy.phase = 'approaching';
      return {
        struckPlayer: false,
        firedReflectableProjectile: false,
        shouldSummonMinion,
        damage: 0,
      };
    }

    enemy.windupProgressTicks += speedScale;
    if (enemy.windupProgressTicks >= enemy.windupDurationTicks) {
      if (isMelee) {
        if (currentTick - lastGlobalStrikeTick < MIN_STRIKE_STAGGER_TICKS) {
          enemy.windupProgressTicks = enemy.windupDurationTicks - 0.5;
          return {
            struckPlayer: false,
            firedReflectableProjectile: false,
            shouldSummonMinion,
            damage: 0,
          };
        }
        enemy.phase = 'recovering';
        enemy.windupProgressTicks = 0;
        enemy.recoverRemainingTicks = enemy.recoverDurationTicks;
        return {
          struckPlayer: true,
          firedReflectableProjectile: false,
          shouldSummonMinion,
          damage: enemy.attackDamage,
        };
      }

      // Mage or Boss fires a reflectable ranged projectile
      enemy.phase = 'recovering';
      enemy.windupProgressTicks = 0;
      enemy.recoverRemainingTicks = enemy.recoverDurationTicks;
      return {
        struckPlayer: false,
        firedReflectableProjectile: true,
        shouldSummonMinion,
        damage: enemy.attackDamage,
      };
    }

    return {
      struckPlayer: false,
      firedReflectableProjectile: false,
      shouldSummonMinion,
      damage: 0,
    };
  }

  if (enemy.phase === 'recovering') {
    enemy.recoverRemainingTicks -= speedScale;
    if (enemy.recoverRemainingTicks <= 0) {
      enemy.recoverRemainingTicks = 0;
      enemy.phase = enemy.d <= enemy.preferredRangeD + 1e-6 ? 'winding_up' : 'approaching';
    }
    return {
      struckPlayer: false,
      firedReflectableProjectile: false,
      shouldSummonMinion,
      damage: 0,
    };
  }

  return {
    struckPlayer: false,
    firedReflectableProjectile: false,
    shouldSummonMinion,
    damage: 0,
  };
}
