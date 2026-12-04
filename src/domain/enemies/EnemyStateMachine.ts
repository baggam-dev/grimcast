import type { PickableEnemy } from '../spatial/BattleProjectionMath.ts';

export type EnemyPhase = 'approaching' | 'winding_up' | 'recovering' | 'dead';

export interface EnemyEntity extends PickableEnemy {
  readonly id: number;
  readonly nameKo: string;
  x: number;
  d: number;
  hp: number;
  readonly maxHp: number;
  alive: boolean;
  phase: EnemyPhase;
  readonly meleeRangeD: number;
  readonly moveSpeedPerTick: number;
  readonly attackDamage: number;
  readonly windupDurationTicks: number;
  readonly recoverDurationTicks: number;
  windupProgressTicks: number;
  recoverRemainingTicks: number;
  slowRemainingTicks: number;
  slowFactor: number; // e.g. 0.45 => 55% speed
  hitFlashTicks: number;
}

export interface WaveEnemySpawnSpec {
  readonly nameKo: string;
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
export const MIN_STRIKE_STAGGER_TICKS = 18; // 0.6s minimum gap between enemy hits

export const STAGE_B_WAVES: readonly WaveDefinition[] = [
  {
    waveNumber: 1,
    enemies: [
      { nameKo: '해골 병사 A', x: -0.32, d: 0.78, maxHp: 34, attackDamage: 10, moveSpeedPerSec: 0.13, windupSec: 2.4 },
      { nameKo: '해골 병사 B', x: 0.36, d: 0.96, maxHp: 34, attackDamage: 10, moveSpeedPerSec: 0.125, windupSec: 2.6 },
    ],
  },
  {
    waveNumber: 2,
    enemies: [
      { nameKo: '해골 돌격병', x: -0.04, d: 0.72, maxHp: 38, attackDamage: 12, moveSpeedPerSec: 0.14, windupSec: 2.3 },
      { nameKo: '해골 좌측병', x: -0.58, d: 0.88, maxHp: 34, attackDamage: 10, moveSpeedPerSec: 0.125, windupSec: 2.6 },
      { nameKo: '해골 우측병', x: 0.56, d: 0.98, maxHp: 34, attackDamage: 10, moveSpeedPerSec: 0.12, windupSec: 2.8 },
    ],
  },
  {
    waveNumber: 3,
    enemies: [
      { nameKo: '해골 선봉장', x: 0.0, d: 0.68, maxHp: 46, attackDamage: 14, moveSpeedPerSec: 0.135, windupSec: 2.4 },
      { nameKo: '해골 병사 C', x: -0.46, d: 0.84, maxHp: 36, attackDamage: 10, moveSpeedPerSec: 0.13, windupSec: 2.5 },
      { nameKo: '해골 병사 D', x: 0.48, d: 0.90, maxHp: 36, attackDamage: 10, moveSpeedPerSec: 0.125, windupSec: 2.7 },
      { nameKo: '해골 후열병', x: -0.14, d: 1.0, maxHp: 36, attackDamage: 11, moveSpeedPerSec: 0.12, windupSec: 2.6 },
    ],
  },
];

export function createEnemyFromSpec(id: number, spec: WaveEnemySpawnSpec): EnemyEntity {
  return {
    id,
    nameKo: spec.nameKo,
    x: spec.x,
    d: spec.d,
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    alive: true,
    phase: 'approaching',
    meleeRangeD: 0.14,
    moveSpeedPerTick: spec.moveSpeedPerSec / TICK_RATE,
    attackDamage: spec.attackDamage,
    windupDurationTicks: Math.round(spec.windupSec * TICK_RATE),
    recoverDurationTicks: Math.round(1.1 * TICK_RATE),
    windupProgressTicks: 0,
    recoverRemainingTicks: 0,
    slowRemainingTicks: 0,
    slowFactor: 0,
    hitFlashTicks: 0,
  };
}

export function applyDamageToEnemy(
  enemy: EnemyEntity,
  amount: number,
): { dealt: number; killed: boolean } {
  if (!enemy.alive || amount <= 0) return { dealt: 0, killed: false };
  const dealt = Math.min(enemy.hp, amount);
  enemy.hp -= dealt;
  enemy.hitFlashTicks = 7;
  if (enemy.hp <= 0) {
    enemy.hp = 0;
    enemy.alive = false;
    enemy.phase = 'dead';
    enemy.windupProgressTicks = 0;
    return { dealt, killed: true };
  }
  return { dealt, killed: false };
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
  readonly damage: number;
}

/**
 * Advances one enemy by 1 deterministic 30Hz tick.
 * Slow affects BOTH approach speed AND windup preparation speed.
 * Staggering ensures no two skeletons strike within MIN_STRIKE_STAGGER_TICKS.
 */
export function stepEnemyStateMachine(
  enemy: EnemyEntity,
  currentTick: number,
  lastGlobalStrikeTick: number,
): EnemyTickResult {
  if (!enemy.alive || enemy.phase === 'dead') {
    return { struckPlayer: false, damage: 0 };
  }

  const speedScale = enemy.slowRemainingTicks > 0 ? 1 - enemy.slowFactor : 1.0;

  if (enemy.phase === 'approaching') {
    enemy.d = Math.max(enemy.meleeRangeD, enemy.d - enemy.moveSpeedPerTick * speedScale);
    if (enemy.d <= enemy.meleeRangeD + 1e-6) {
      enemy.phase = 'winding_up';
      enemy.windupProgressTicks = 0;
    }
    return { struckPlayer: false, damage: 0 };
  }

  if (enemy.phase === 'winding_up') {
    enemy.windupProgressTicks += speedScale;
    if (enemy.windupProgressTicks >= enemy.windupDurationTicks) {
      // Attack slot staggering: hold at 98% windup if another enemy struck too recently
      if (currentTick - lastGlobalStrikeTick < MIN_STRIKE_STAGGER_TICKS) {
        enemy.windupProgressTicks = enemy.windupDurationTicks - 0.5;
        return { struckPlayer: false, damage: 0 };
      }

      // Execute melee strike!
      enemy.phase = 'recovering';
      enemy.windupProgressTicks = 0;
      enemy.recoverRemainingTicks = enemy.recoverDurationTicks;
      return { struckPlayer: true, damage: enemy.attackDamage };
    }
    return { struckPlayer: false, damage: 0 };
  }

  if (enemy.phase === 'recovering') {
    enemy.recoverRemainingTicks -= speedScale;
    if (enemy.recoverRemainingTicks <= 0) {
      enemy.recoverRemainingTicks = 0;
      enemy.phase = enemy.d <= enemy.meleeRangeD + 1e-6 ? 'winding_up' : 'approaching';
    }
    return { struckPlayer: false, damage: 0 };
  }

  return { struckPlayer: false, damage: 0 };
}
