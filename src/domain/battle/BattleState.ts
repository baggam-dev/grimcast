import {
  STAGE_B_CARD_CATALOG,
  getStarterDeckDefinitionIds,
} from '../cards/CardCatalog.ts';
import { DeckState } from '../cards/DeckState.ts';
import type {
  CardDefinition,
  CastCommand,
  CastFailReason,
  CastTarget,
} from '../cards/types.ts';
import {
  STAGE_B_WAVES,
  TICK_RATE,
  applyDamageToEnemy,
  applySlowToEnemy,
  createEnemyFromSpec,
  stepEnemyStateMachine,
  type EnemyEntity,
  type WaveDefinition,
} from '../enemies/EnemyStateMachine.ts';
import {
  DEFAULT_BALANCE_CONFIG,
  getInitialShieldForConfig,
  getShieldCapForConfig,
  type BalanceConfig,
} from '../run/BalanceConfig.ts';
import { SeededRng } from '../run/SeededRng.ts';
import {
  logicalGroundDistance,
  type LogicalPos,
} from '../spatial/BattleProjectionMath.ts';
import { validateCastCommand } from './CastResolver.ts';
import {
  resolvePlayerDamage,
  restorePlayerShield,
  type PlayerVitals,
} from './DamageResolver.ts';

export type RoomStatus = 'active' | 'cleared' | 'defeated';

export type BattleCommand =
  | { readonly kind: 'cast'; readonly command: CastCommand }
  | { readonly kind: 'discard'; readonly instanceId: number }
  | { readonly kind: 'basic_bolt'; readonly enemyId?: number };

export interface ScheduledEffect {
  readonly id: number;
  readonly kind: 'fireball' | 'frost' | 'shield_charge' | 'basic_bolt';
  readonly resolveAtTick: number;
  readonly sourceCardInstanceIds: readonly number[];
  readonly target: CastTarget;
  readonly fallbackPos: LogicalPos | null;
}

export type BattleEvent =
  | {
      readonly kind: 'cast_succeeded';
      readonly tick: number;
      readonly definition: CardDefinition;
      readonly target: CastTarget;
      readonly resolvedPos: LogicalPos | null;
      readonly travelTicks: number;
    }
  | {
      readonly kind: 'cast_failed';
      readonly tick: number;
      readonly reason: CastFailReason;
    }
  | {
      readonly kind: 'discard_succeeded';
      readonly tick: number;
      readonly instanceId: number;
    }
  | {
      readonly kind: 'discard_failed';
      readonly tick: number;
      readonly reason: 'cooldown' | 'card_not_in_hand' | 'room_not_active';
    }
  | {
      readonly kind: 'effect_hit';
      readonly tick: number;
      readonly effectKind: ScheduledEffect['kind'];
      readonly enemyId: number | null;
      readonly pos: LogicalPos | null;
      readonly damage: number;
      readonly splashHits: number;
      readonly shieldRestored: number;
    }
  | {
      readonly kind: 'enemy_struck_player';
      readonly tick: number;
      readonly enemyId: number;
      readonly enemyNameKo: string;
      readonly incoming: number;
      readonly shieldAbsorbed: number;
      readonly hpLost: number;
    }
  | {
      readonly kind: 'enemy_died';
      readonly tick: number;
      readonly enemyId: number;
      readonly enemyNameKo: string;
      readonly pos: LogicalPos;
    }
  | {
      readonly kind: 'wave_started';
      readonly tick: number;
      readonly waveNumber: number;
      readonly totalWaves: number;
    }
  | {
      readonly kind: 'room_cleared';
      readonly tick: number;
      readonly stats: BattleSummaryStats;
    }
  | {
      readonly kind: 'player_defeated';
      readonly tick: number;
      readonly stats: BattleSummaryStats;
    };

export interface BattleSummaryStats {
  readonly elapsedSec: number;
  readonly cardsCast: number;
  readonly discardsUsed: number;
  readonly basicBoltsCast: number;
  readonly totalDamageDealt: number;
  readonly totalShieldAbsorbed: number;
  readonly totalHpLost: number;
  readonly enemiesSlain: number;
  readonly remainingHp: number;
  readonly remainingShield: number;
}

const WAVE_BREATHER_TICKS = 36; // 1.2s between waves
const BASIC_BOLT_COOLDOWN_TICKS = 27; // 0.9s
const BASIC_BOLT_DAMAGE = 4;

export class BattleState {
  public readonly config: BalanceConfig;
  public readonly catalog: Readonly<Record<string, CardDefinition>>;
  public readonly rng: SeededRng;
  public readonly deck: DeckState;
  public readonly vitals: PlayerVitals;
  public readonly waves: readonly WaveDefinition[];

  public mana: number;
  public roomStatus: RoomStatus = 'active';
  public currentWaveIndex = 0;
  public currentTick = 0;

  public discardCooldownTicks = 0;
  public basicBoltCooldownTicks = 0;
  public waveBreatherTicks = 0;

  public readonly enemies: EnemyEntity[] = [];
  public readonly scheduledEffects: ScheduledEffect[] = [];

  private readonly pendingCommands: BattleCommand[] = [];
  private readonly tickEvents: BattleEvent[] = [];

  private nextEnemyId = 1;
  private nextEffectId = 1;
  private lastGlobalStrikeTick = -999;
  private terminalEventEmitted = false;

  // Telemetry stats
  private cardsCast = 0;
  private discardsUsed = 0;
  private basicBoltsCast = 0;
  private totalDamageDealt = 0;
  private totalShieldAbsorbed = 0;
  private totalHpLost = 0;
  private enemiesSlain = 0;

  constructor(options?: {
    config?: BalanceConfig;
    seed?: number;
    waves?: readonly WaveDefinition[];
    catalog?: Readonly<Record<string, CardDefinition>>;
  }) {
    this.config = options?.config ?? DEFAULT_BALANCE_CONFIG;
    this.catalog = options?.catalog ?? STAGE_B_CARD_CATALOG;
    this.waves = options?.waves ?? STAGE_B_WAVES;
    this.rng = new SeededRng(options?.seed ?? 1337);

    const starterIds = getStarterDeckDefinitionIds(this.config.starterDeckPreset);
    this.deck = new DeckState(starterIds, this.rng);

    this.vitals = {
      hp: this.config.maxHp,
      maxHp: this.config.maxHp,
      shield: getInitialShieldForConfig(this.config),
      maxShield: this.config.maxShield,
    };
    this.mana = this.config.startMana;

    this.spawnWave(0);
  }

  enqueueCommand(cmd: BattleCommand): void {
    this.pendingCommands.push(cmd);
  }

  /**
   * Executes one deterministic 30Hz tick in the exact 6-step order:
   * 1. Command queue consumption
   * 2. Resource & timer progression
   * 3. Scheduled player effects resolve (BEFORE enemy strikes)
   * 4. Enemy AI state machine & staggered melee strikes
   * 5. Hand refill from draw/discard
   * 6. Wave progression & idempotent RoomCleared / Defeated check
   */
  stepTick(): readonly BattleEvent[] {
    this.tickEvents.length = 0;

    if (this.roomStatus !== 'active') {
      // Drain any late commands safely without side effects
      while (this.pendingCommands.length > 0) {
        const cmd = this.pendingCommands.shift()!;
        if (cmd.kind === 'cast') {
          this.tickEvents.push({
            kind: 'cast_failed',
            tick: this.currentTick,
            reason: 'room_already_cleared',
          });
        } else if (cmd.kind === 'discard') {
          this.tickEvents.push({
            kind: 'discard_failed',
            tick: this.currentTick,
            reason: 'room_not_active',
          });
        }
      }
      return [...this.tickEvents];
    }

    this.currentTick += 1;

    // 1. Consume queued player commands
    this.processCommands();

    // 2. Advance resources & timers
    this.advanceResourcesAndTimers();

    // 3. Resolve scheduled player effects (BEFORE enemy strikes!)
    this.resolveScheduledEffects();

    // 4. Advance enemy AI & resolve enemy strikes
    if (this.roomStatus === 'active') {
      this.advanceEnemies();
    }

    // 5. Refill empty hand slots (draw pile / seeded reshuffle)
    if (this.roomStatus === 'active') {
      this.deck.refillEmptyHandSlots(this.rng);
    }

    // 6. Wave progression & single idempotent RoomCleared check
    if (this.roomStatus === 'active') {
      this.checkWaveAndRoomClear();
    }

    return [...this.tickEvents];
  }

  getSummaryStats(): BattleSummaryStats {
    return {
      elapsedSec: Number((this.currentTick / TICK_RATE).toFixed(2)),
      cardsCast: this.cardsCast,
      discardsUsed: this.discardsUsed,
      basicBoltsCast: this.basicBoltsCast,
      totalDamageDealt: this.totalDamageDealt,
      totalShieldAbsorbed: this.totalShieldAbsorbed,
      totalHpLost: this.totalHpLost,
      enemiesSlain: this.enemiesSlain,
      remainingHp: this.vitals.hp,
      remainingShield: this.vitals.shield,
    };
  }

  private processCommands(): void {
    while (this.pendingCommands.length > 0) {
      const cmd = this.pendingCommands.shift()!;
      if (cmd.kind === 'cast') {
        this.handleCastCommand(cmd.command);
      } else if (cmd.kind === 'discard') {
        this.handleDiscardCommand(cmd.instanceId);
      } else if (cmd.kind === 'basic_bolt') {
        this.handleBasicBoltCommand(cmd.enemyId);
      }
    }
  }

  private handleCastCommand(command: CastCommand): void {
    const validation = validateCastCommand(command, {
      roomStatus: this.roomStatus,
      mana: this.mana,
      deck: this.deck,
      catalog: this.catalog,
      enemies: this.enemies,
    });

    if (!validation.ok) {
      this.tickEvents.push({
        kind: 'cast_failed',
        tick: this.currentTick,
        reason: validation.reason,
      });
      return;
    }

    // Atomic commit: deduct mana and move card(s) to limbo until resolved
    this.mana = Math.max(0, this.mana - validation.manaCost);
    for (const id of command.selectedInstanceIds) {
      this.deck.moveHandToLimbo(id);
    }
    this.cardsCast += 1;

    const def = validation.definition;
    let resolvedPos: LogicalPos | null = null;
    if (command.target.kind === 'enemy') {
      const targetId = command.target.enemyId;
      const targetEnemy = this.enemies.find((e) => e.id === targetId);
      if (targetEnemy) {
        resolvedPos = { x: targetEnemy.x, d: targetEnemy.d };
      }
    } else if (command.target.kind === 'ground') {
      resolvedPos = { x: command.target.x, d: command.target.d };
    }

    const effectKind: ScheduledEffect['kind'] =
      def.id === 'frost'
        ? 'frost'
        : def.id === 'shield_charge'
          ? 'shield_charge'
          : 'fireball';

    // Travel ticks: fireball has a short visible projectile flight (6 ticks = 0.2s),
    // frost is crisp (3 ticks = 0.1s), shield is immediate (0 ticks = same tick).
    const travelTicks =
      effectKind === 'fireball' ? 6 : effectKind === 'frost' ? 3 : 0;

    this.scheduledEffects.push({
      id: this.nextEffectId++,
      kind: effectKind,
      resolveAtTick: this.currentTick + travelTicks,
      sourceCardInstanceIds: [...command.selectedInstanceIds],
      target: command.target,
      fallbackPos: resolvedPos,
    });

    this.tickEvents.push({
      kind: 'cast_succeeded',
      tick: this.currentTick,
      definition: def,
      target: command.target,
      resolvedPos,
      travelTicks,
    });
  }

  private handleDiscardCommand(instanceId: number): void {
    if (this.roomStatus !== 'active') {
      this.tickEvents.push({
        kind: 'discard_failed',
        tick: this.currentTick,
        reason: 'room_not_active',
      });
      return;
    }
    if (this.discardCooldownTicks > 0) {
      this.tickEvents.push({
        kind: 'discard_failed',
        tick: this.currentTick,
        reason: 'cooldown',
      });
      return;
    }
    const discarded = this.deck.discardFromHand(instanceId);
    if (!discarded) {
      this.tickEvents.push({
        kind: 'discard_failed',
        tick: this.currentTick,
        reason: 'card_not_in_hand',
      });
      return;
    }

    // Discard grants 0 mana and starts cooldown (default 3s = 90 ticks)
    this.discardCooldownTicks = Math.round(this.config.discardCooldownSec * TICK_RATE);
    this.discardsUsed += 1;
    this.tickEvents.push({
      kind: 'discard_succeeded',
      tick: this.currentTick,
      instanceId,
    });
  }

  private handleBasicBoltCommand(requestedEnemyId?: number): void {
    if (!this.config.basicBoltEnabled || this.basicBoltCooldownTicks > 0) {
      return;
    }

    let target: EnemyEntity | undefined;
    if (requestedEnemyId !== undefined) {
      target = this.enemies.find((e) => e.id === requestedEnemyId && e.alive);
    }
    if (!target) {
      // Pick nearest alive enemy deterministically
      const alive = this.enemies.filter((e) => e.alive).sort((a, b) => a.d - b.d || a.id - b.id);
      target = alive[0];
    }
    if (!target) return;

    this.basicBoltCooldownTicks = BASIC_BOLT_COOLDOWN_TICKS;
    this.basicBoltsCast += 1;
    this.scheduledEffects.push({
      id: this.nextEffectId++,
      kind: 'basic_bolt',
      resolveAtTick: this.currentTick + 3,
      sourceCardInstanceIds: [],
      target: { kind: 'enemy', enemyId: target.id },
      fallbackPos: { x: target.x, d: target.d },
    });
  }

  private advanceResourcesAndTimers(): void {
    this.mana = Math.min(
      this.config.maxMana,
      this.mana + this.config.manaRegenPerSec / TICK_RATE,
    );

    if (this.discardCooldownTicks > 0) {
      this.discardCooldownTicks -= 1;
    }
    if (this.basicBoltCooldownTicks > 0) {
      this.basicBoltCooldownTicks -= 1;
    }

    for (const enemy of this.enemies) {
      if (enemy.slowRemainingTicks > 0) {
        enemy.slowRemainingTicks -= 1;
        if (enemy.slowRemainingTicks === 0) {
          enemy.slowFactor = 0;
        }
      }
      if (enemy.hitFlashTicks > 0) {
        enemy.hitFlashTicks -= 1;
      }
    }
  }

  private resolveScheduledEffects(): void {
    for (let i = this.scheduledEffects.length - 1; i >= 0; i--) {
      const effect = this.scheduledEffects[i];
      if (effect.resolveAtTick > this.currentTick) continue;
      this.scheduledEffects.splice(i, 1);

      // Release source card(s) from limbo into discardPile
      for (const id of effect.sourceCardInstanceIds) {
        this.deck.moveLimboToDiscard(id);
      }

      if (effect.kind === 'shield_charge') {
        const cap = getShieldCapForConfig(this.config);
        const restored = restorePlayerShield(this.vitals, 15, cap);
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'shield_charge',
          enemyId: null,
          pos: null,
          damage: 0,
          splashHits: 0,
          shieldRestored: restored,
        });
        continue;
      }

      if (effect.target.kind === 'enemy') {
        const targetId = effect.target.enemyId;
        const primary = this.enemies.find((e) => e.id === targetId);
        const impactPos: LogicalPos | null = primary
          ? { x: primary.x, d: primary.d }
          : effect.fallbackPos;

        let totalDamage = 0;
        let splashHits = 0;

        if (effect.kind === 'fireball') {
          if (primary && primary.alive) {
            const res = applyDamageToEnemy(primary, 18);
            totalDamage += res.dealt;
            this.totalDamageDealt += res.dealt;
            if (res.killed) this.onEnemyKilled(primary);
          }
          // Small splash around impact point (R = 0.24)
          if (impactPos) {
            for (const other of this.enemies) {
              if (!other.alive || other.id === targetId) continue;
              if (logicalGroundDistance(impactPos, { x: other.x, d: other.d }) <= 0.24) {
                const res = applyDamageToEnemy(other, 7);
                totalDamage += res.dealt;
                this.totalDamageDealt += res.dealt;
                splashHits += 1;
                if (res.killed) this.onEnemyKilled(other);
              }
            }
          }
        } else if (effect.kind === 'frost') {
          if (primary && primary.alive) {
            const res = applyDamageToEnemy(primary, 10);
            totalDamage += res.dealt;
            this.totalDamageDealt += res.dealt;
            if (res.killed) {
              this.onEnemyKilled(primary);
            } else {
              applySlowToEnemy(primary, 0.45, Math.round(3.5 * TICK_RATE));
            }
          }
        } else if (effect.kind === 'basic_bolt') {
          if (primary && primary.alive) {
            const res = applyDamageToEnemy(primary, BASIC_BOLT_DAMAGE);
            totalDamage += res.dealt;
            this.totalDamageDealt += res.dealt;
            if (res.killed) this.onEnemyKilled(primary);
          }
        }

        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: effect.kind,
          enemyId: targetId,
          pos: impactPos,
          damage: totalDamage,
          splashHits,
          shieldRestored: 0,
        });
      }
    }
  }

  private onEnemyKilled(enemy: EnemyEntity): void {
    this.enemiesSlain += 1;
    this.tickEvents.push({
      kind: 'enemy_died',
      tick: this.currentTick,
      enemyId: enemy.id,
      enemyNameKo: enemy.nameKo,
      pos: { x: enemy.x, d: enemy.d },
    });
  }

  private advanceEnemies(): void {
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const res = stepEnemyStateMachine(enemy, this.currentTick, this.lastGlobalStrikeTick);
      if (res.struckPlayer) {
        this.lastGlobalStrikeTick = this.currentTick;
        const dmg = resolvePlayerDamage(this.vitals, res.damage);
        this.totalShieldAbsorbed += dmg.shieldAbsorbed;
        this.totalHpLost += dmg.hpLost;

        this.tickEvents.push({
          kind: 'enemy_struck_player',
          tick: this.currentTick,
          enemyId: enemy.id,
          enemyNameKo: enemy.nameKo,
          incoming: dmg.incoming,
          shieldAbsorbed: dmg.shieldAbsorbed,
          hpLost: dmg.hpLost,
        });

        if (dmg.defeated && !this.terminalEventEmitted) {
          this.roomStatus = 'defeated';
          this.terminalEventEmitted = true;
          this.clearResidualCombatState();
          this.tickEvents.push({
            kind: 'player_defeated',
            tick: this.currentTick,
            stats: this.getSummaryStats(),
          });
          return;
        }
      }
    }
  }

  private checkWaveAndRoomClear(): void {
    const anyAlive = this.enemies.some((e) => e.alive);
    if (anyAlive) return;

    const nextWaveIdx = this.currentWaveIndex + 1;
    if (nextWaveIdx < this.waves.length) {
      if (this.waveBreatherTicks === 0) {
        this.waveBreatherTicks = WAVE_BREATHER_TICKS;
      } else {
        this.waveBreatherTicks -= 1;
        if (this.waveBreatherTicks === 0) {
          this.currentWaveIndex = nextWaveIdx;
          this.spawnWave(nextWaveIdx);
        }
      }
      return;
    }

    // All waves defeated -> emit RoomCleared exactly once and clear residual attacks
    if (!this.terminalEventEmitted) {
      this.roomStatus = 'cleared';
      this.terminalEventEmitted = true;
      this.clearResidualCombatState();
      this.tickEvents.push({
        kind: 'room_cleared',
        tick: this.currentTick,
        stats: this.getSummaryStats(),
      });
    }
  }

  private spawnWave(waveIdx: number): void {
    const wave = this.waves[waveIdx];
    if (!wave) return;
    this.enemies.length = 0;
    for (const spec of wave.enemies) {
      this.enemies.push(createEnemyFromSpec(this.nextEnemyId++, spec));
    }
    this.tickEvents.push({
      kind: 'wave_started',
      tick: this.currentTick,
      waveNumber: wave.waveNumber,
      totalWaves: this.waves.length,
    });
  }

  private clearResidualCombatState(): void {
    // Move any limbo cards back to discard to keep deck conservation invariant intact
    while (this.deck.limbo.length > 0) {
      this.deck.discardPile.push(this.deck.limbo.pop()!);
    }
    this.scheduledEffects.length = 0;
    for (const enemy of this.enemies) {
      enemy.windupProgressTicks = 0;
    }
  }
}
