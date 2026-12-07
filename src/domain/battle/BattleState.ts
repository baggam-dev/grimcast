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
  CONTROL_RESIST_DURATION_TICKS,
  STAGE_B_WAVES,
  TICK_RATE,
  applyDamageToEnemy,
  applySlowToEnemy,
  createEnemyFromSpec,
  isBossArchetype,
  stepEnemyStateMachine,
  type EnemyEntity,
  type RoomModifierId,
  type WaveDefinition,
} from '../enemies/EnemyStateMachine.ts';
import {
  FIRE_BURN_TICK_DAMAGE,
  FIRE_IGNITION_BURST_DAMAGE,
  FieldEffectSystem,
  OIL_SLOW_FACTOR,
} from '../field/FieldEffectSystem.ts';
import { createStarterLoadout } from '../equipment/EquipmentCatalog.ts';
import {
  calculatePlayerStats,
  getInitialShieldForStats,
  type ComputedPlayerStats,
} from '../equipment/StatCalculator.ts';
import {
  DEFAULT_BALANCE_CONFIG,
  getEffectiveMaxHpForConfig,
  type BalanceConfig,
} from '../run/BalanceConfig.ts';
import type { ComboId } from '../run/RunState.ts';
import { SeededRng } from '../run/SeededRng.ts';
import {
  clampLogicalPos,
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
  | { readonly kind: 'basic_bolt'; readonly enemyId?: number }
  | { readonly kind: 'deflect_projectile'; readonly projectileId: number }
  | { readonly kind: 'active_strike'; readonly enemyId: number }
  | { readonly kind: 'quick_parry' };

export interface ScheduledEffect {
  readonly id: number;
  readonly kind:
    | 'fireball'
    | 'inferno'
    | 'frost'
    | 'blizzard'
    | 'chain_lightning'
    | 'thunderstorm'
    | 'siphon'
    | 'soul_drain'
    | 'bash'
    | 'earthshatter'
    | 'crescendo_wave'
    | 'poison_cloud'
    | 'plague_field'
    | 'curse_burn'
    | 'mana_surge'
    | 'arcane_cycle'
    | 'apocalypse'
    | 'oil'
    | 'tornado'
    | 'shield_charge'
    | 'bastion'
    | 'reflect_barrier'
    | 'focus'
    | 'meteor'
    | 'heal'
    | 'basic_bolt';
  readonly resolveAtTick: number;
  readonly sourceCardInstanceIds: readonly number[];
  readonly target: CastTarget;
  readonly fallbackPos: LogicalPos | null;
}

export interface EnemyProjectile {
  readonly id: number;
  readonly originEnemyId: number;
  x: number;
  d: number;
  readonly damage: number;
  readonly speedPerTick: number;
  reflected: boolean;
}

export type BattleEvent =
  | {
      readonly kind: 'cast_succeeded';
      readonly tick: number;
      readonly definition: CardDefinition;
      readonly isFusion: boolean;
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
      readonly hpRestored?: number;
      readonly guarded?: boolean;
      readonly guardBroken?: boolean;
      readonly stunApplied?: boolean;
      readonly projectilesCleared?: number;
    }
  | {
      readonly kind: 'dot_tick';
      readonly tick: number;
      readonly enemyId: number;
      readonly pos: LogicalPos;
      readonly damage: number;
      readonly source: 'poison' | 'curse';
    }
  | {
      readonly kind: 'combo_triggered';
      readonly tick: number;
      readonly comboId: ComboId;
      readonly pos: LogicalPos | null;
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
      readonly kind: 'projectile_reflected';
      readonly tick: number;
      readonly projectileId: number;
      readonly originEnemyId: number;
      readonly pos?: LogicalPos;
      readonly activeDeflect?: boolean;
    }
  | {
      readonly kind: 'counter_parry';
      readonly tick: number;
      readonly enemyId: number;
      readonly pos: LogicalPos;
      readonly damage: number;
      readonly shieldRestored: number;
    }
  | {
      readonly kind: 'bomber_exploded';
      readonly tick: number;
      readonly bomberId: number;
      readonly pos: LogicalPos;
      readonly splashDamage: number;
      readonly hitCount: number;
    }
  | {
      readonly kind: 'enemy_healed';
      readonly tick: number;
      readonly healerId: number;
      readonly targetId: number;
      readonly targetNameKo: string;
      readonly amount: number;
      readonly pos: LogicalPos;
    }
  | {
      readonly kind: 'wraith_blinked';
      readonly tick: number;
      readonly enemyId: number;
      readonly pos: LogicalPos;
    }
  | {
      readonly kind: 'charger_dashed';
      readonly tick: number;
      readonly enemyId: number;
      readonly pos: LogicalPos;
    }
  | {
      readonly kind: 'boss_phase_changed';
      readonly tick: number;
      readonly bossNameKo: string;
      readonly phase: 2;
      readonly pos: LogicalPos;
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
  readonly fusionsCast: number;
  readonly ignitionsTriggered: number;
  readonly reflectionsTriggered: number;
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
const ACTIVE_BOLT_COOLDOWN_TICKS = 24; // 0.8s
const PARRY_COOLDOWN_TICKS = 66; // 2.2s
export const PARRY_TIMING_RATIO = 0.5; // final 50% of enemy windup = golden parry timing
const PARRY_COUNTER_DAMAGE = 8;
const PARRY_SHIELD_GAIN = 4;
const REFLECT_WINDOW_TICKS = 42; // 1.4s
const FOCUS_DURATION_TICKS = 240; // 8.0s (max stack 1)
export const FOCUS_MANA_REGEN_BONUS = 0.65;
const METEOR_DELAY_TICKS = 36; // 1.2s delayed overhead AoE
const REFLECTED_DAMAGE = 22;
const ENEMY_PROJECTILE_SPEED_PER_TICK = 0.72 / TICK_RATE;
const TORNADO_PULL_SPEED_PER_TICK = 0.85 / TICK_RATE;

export class BattleState {
  public readonly config: BalanceConfig;
  public readonly stats: ComputedPlayerStats;
  public readonly artifacts: ReadonlySet<string>;
  public readonly catalog: Readonly<Record<string, CardDefinition>>;
  public readonly rng: SeededRng;
  public readonly deck: DeckState;
  public readonly vitals: PlayerVitals;
  public readonly waves: readonly WaveDefinition[];
  public readonly roomModifier: RoomModifierId;
  public readonly field = new FieldEffectSystem();

  public mana: number;
  public roomStatus: RoomStatus = 'active';
  public currentWaveIndex = 0;
  public currentTick = 0;

  public discardCooldownTicks = 0;
  public basicBoltCooldownTicks = 0;
  public parryCooldownTicks = 0;
  public activeBoltCooldownTicks = 0;
  public reflectWindowTicks = 0;
  public focusBuffTicks = 0;
  public waveBreatherTicks = 0;

  public readonly enemies: EnemyEntity[] = [];
  public readonly scheduledEffects: ScheduledEffect[] = [];
  public readonly enemyProjectiles: EnemyProjectile[] = [];

  private readonly pendingCommands: BattleCommand[] = [];
  private readonly tickEvents: BattleEvent[] = [];

  private nextEnemyId = 1;
  private nextEffectId = 1;
  private nextProjectileId = 1;
  private lastGlobalStrikeTick = -999;
  private terminalEventEmitted = false;

  // Telemetry stats
  private cardsCast = 0;
  private fusionsCast = 0;
  private ignitionsTriggered = 0;
  private reflectionsTriggered = 0;
  private discardsUsed = 0;
  private basicBoltsCast = 0;
  private totalDamageDealt = 0;
  private totalShieldAbsorbed = 0;
  private totalHpLost = 0;
  private enemiesSlain = 0;

  constructor(options?: {
    config?: BalanceConfig;
    stats?: ComputedPlayerStats;
    artifactIds?: readonly string[];
    seed?: number;
    waves?: readonly WaveDefinition[];
    roomModifier?: RoomModifierId;
    catalog?: Readonly<Record<string, CardDefinition>>;
    deckDefinitionIds?: readonly string[];
    initialHp?: number;
  }) {
    this.config = options?.config ?? DEFAULT_BALANCE_CONFIG;
    this.stats = options?.stats ?? calculatePlayerStats(this.config, createStarterLoadout());
    this.artifacts = new Set(options?.artifactIds ?? []);
    this.catalog = options?.catalog ?? STAGE_B_CARD_CATALOG;
    this.waves = options?.waves ?? STAGE_B_WAVES;
    this.roomModifier = options?.roomModifier ?? 'none';
    this.rng = new SeededRng(options?.seed ?? 1337);

    const deckIds =
      options?.deckDefinitionIds ??
      getStarterDeckDefinitionIds(this.config.starterDeckPreset);
    this.deck = new DeckState(deckIds, this.rng);

    const effectiveMaxHp = getEffectiveMaxHpForConfig(this.config);
    this.vitals = {
      hp: Math.max(1, Math.min(effectiveMaxHp, options?.initialHp ?? effectiveMaxHp)),
      maxHp: effectiveMaxHp,
      shield: getInitialShieldForStats(this.config, this.stats),
      maxShield: this.stats.maxShield,
    };
    this.mana = this.config.startMana;

    if (this.roomModifier === 'oil_spill') {
      this.field.spawnZone('oil', { x: -0.32, d: 0.56 }, 0.3);
      this.field.spawnZone('oil', { x: 0.34, d: 0.62 }, 0.3);
    }

    this.spawnWave(0);
  }

  getEffectiveManaRegenPerSec(): number {
    const focusBonus = this.focusBuffTicks > 0 ? FOCUS_MANA_REGEN_BONUS : 0;
    const modBonus = this.roomModifier === 'mana_surge' ? 0.35 : 0;
    const frostChill = this.enemies.some(
      (e) => e.alive && e.archetype === 'boss_frost' && e.bossPhase === 2,
    )
      ? -0.25
      : 0;
    return Number(
      Math.max(0.5, this.stats.manaRegenPerSec + focusBonus + modBonus + frostChill).toFixed(2),
    );
  }

  enqueueCommand(cmd: BattleCommand): void {
    this.pendingCommands.push(cmd);
  }

  /**
   * Executes one deterministic 30Hz tick in strict 6-step order:
   * 1. Input command queue consumption
   * 2. Resource, field & status timer progression
   * 3. Scheduled player effects & field burns/tornado pull resolve (BEFORE enemy strikes)
   * 4. Enemy AI state machine & enemy projectiles (with reflect barrier check)
   * 5. Hand refill from draw/discard
   * 6. Wave progression & idempotent RoomCleared / Defeated check
   */
  stepTick(): readonly BattleEvent[] {
    this.tickEvents.length = 0;

    if (this.roomStatus !== 'active') {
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

    // 3. Resolve scheduled player effects + field zones (BEFORE enemy strikes!)
    this.resolveScheduledEffects();
    this.advanceFieldZones();
    this.checkBossPhaseTransition();

    // 4. Advance enemy AI & projectiles
    if (this.roomStatus === 'active') {
      this.advanceEnemies();
    }
    if (this.roomStatus === 'active') {
      this.advanceEnemyProjectiles();
      this.checkBossPhaseTransition();
    }

    // 5. Refill empty hand slots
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
      fusionsCast: this.fusionsCast,
      ignitionsTriggered: this.ignitionsTriggered,
      reflectionsTriggered: this.reflectionsTriggered,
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
      } else if (cmd.kind === 'deflect_projectile') {
        this.handleDeflectProjectileCommand(cmd.projectileId);
      } else if (cmd.kind === 'active_strike') {
        this.handleActiveStrikeCommand(cmd.enemyId);
      } else if (cmd.kind === 'quick_parry') {
        this.handleQuickParryCommand();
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

    // Atomic commit: deduct mana and move 1 or 2 card instances to limbo
    this.mana = Math.max(0, this.mana - validation.manaCost);
    for (const id of command.selectedInstanceIds) {
      this.deck.moveHandToLimbo(id);
    }
    this.cardsCast += 1;
    if (validation.isFusion) {
      this.fusionsCast += 1;
      if (this.artifacts.has('fusion_conduit')) {
        this.mana = Math.min(this.config.maxMana, this.mana + 1.0);
      }
    }

    const def = validation.definition;
    let resolvedPos: LogicalPos | null = null;
    if (command.target.kind === 'enemy') {
      const targetId = command.target.enemyId;
      const targetEnemy = this.enemies.find((e) => e.id === targetId);
      if (targetEnemy) {
        resolvedPos = { x: targetEnemy.x, d: targetEnemy.d };
      }
    } else if (command.target.kind === 'ground') {
      resolvedPos = clampLogicalPos({ x: command.target.x, d: command.target.d });
    }

    const effectKind = this.mapDefinitionToEffectKind(def.id);
    const travelTicks =
      effectKind === 'meteor'
        ? METEOR_DELAY_TICKS
        : effectKind === 'fireball'
          ? 6
          : effectKind === 'inferno' ||
              effectKind === 'blizzard' ||
              effectKind === 'thunderstorm' ||
              effectKind === 'plague_field' ||
              effectKind === 'soul_drain'
            ? 8
            : effectKind === 'frost' ||
                effectKind === 'chain_lightning' ||
                effectKind === 'siphon' ||
                effectKind === 'curse_burn' ||
                effectKind === 'crescendo_wave' ||
                effectKind === 'apocalypse'
              ? 3
              : effectKind === 'oil' ||
                  effectKind === 'tornado' ||
                  effectKind === 'poison_cloud' ||
                  effectKind === 'earthshatter'
                ? 3
                : effectKind === 'bash'
                  ? 2
                  : 0;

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
      isFusion: validation.isFusion,
      target: command.target,
      resolvedPos,
      travelTicks,
    });

    if (validation.isFusion) {
      const comboId: ComboId =
        def.id === 'blizzard'
          ? 'frost_fusion'
          : def.id === 'thunderstorm'
            ? 'lightning_fusion'
            : def.id === 'bastion'
              ? 'shield_fusion'
              : def.id === 'earthshatter'
                ? 'bash_fusion'
                : def.id === 'plague_field'
                  ? 'poison_fusion'
                  : def.id === 'soul_drain'
                    ? 'siphon_fusion'
                    : 'fireball_fusion';
      this.tickEvents.push({
        kind: 'combo_triggered',
        tick: this.currentTick,
        comboId,
        pos: resolvedPos,
      });
    }
  }

  private mapDefinitionToEffectKind(defId: string): ScheduledEffect['kind'] {
    switch (defId) {
      case 'inferno':
        return 'inferno';
      case 'frost':
        return 'frost';
      case 'blizzard':
        return 'blizzard';
      case 'chain_lightning':
        return 'chain_lightning';
      case 'thunderstorm':
        return 'thunderstorm';
      case 'siphon':
        return 'siphon';
      case 'soul_drain':
        return 'soul_drain';
      case 'bash':
        return 'bash';
      case 'earthshatter':
        return 'earthshatter';
      case 'crescendo_wave':
        return 'crescendo_wave';
      case 'poison_cloud':
        return 'poison_cloud';
      case 'plague_field':
        return 'plague_field';
      case 'curse_burn':
        return 'curse_burn';
      case 'mana_surge':
        return 'mana_surge';
      case 'arcane_cycle':
        return 'arcane_cycle';
      case 'apocalypse':
        return 'apocalypse';
      case 'oil':
        return 'oil';
      case 'tornado':
        return 'tornado';
      case 'shield_charge':
        return 'shield_charge';
      case 'bastion':
        return 'bastion';
      case 'reflect_barrier':
        return 'reflect_barrier';
      case 'focus':
        return 'focus';
      case 'meteor':
        return 'meteor';
      case 'heal':
        return 'heal';
      default:
        return 'fireball';
    }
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

    const cooldownMultiplier =
      this.discardsUsed === 0 && this.artifacts.has('quick_satchel') ? 0.5 : 1.0;
    this.discardCooldownTicks = Math.round(
      this.config.discardCooldownSec * cooldownMultiplier * TICK_RATE,
    );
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
      const alive = this.enemies
        .filter((e) => e.alive)
        .sort((a, b) => a.d - b.d || a.id - b.id);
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

  private handleDeflectProjectileCommand(projectileId: number): void {
    const proj = this.enemyProjectiles.find((p) => p.id === projectileId && !p.reflected);
    if (!proj) return;

    proj.reflected = true;
    this.reflectionsTriggered += 1;
    this.mana = Math.min(this.config.maxMana, this.mana + 0.5);
    if (this.stats.reflectShieldRestore > 0) {
      restorePlayerShield(this.vitals, this.stats.reflectShieldRestore, this.stats.shieldCap);
    }
    this.tickEvents.push({
      kind: 'projectile_reflected',
      tick: this.currentTick,
      projectileId: proj.id,
      originEnemyId: proj.originEnemyId,
      pos: { x: proj.x, d: proj.d },
      activeDeflect: true,
    });
    this.tickEvents.push({
      kind: 'combo_triggered',
      tick: this.currentTick,
      comboId: 'projectile_reflect',
      pos: { x: proj.x, d: proj.d },
    });
    this.triggerStormHeartShockwave();
  }

  private triggerStormHeartShockwave(): void {
    if (!this.artifacts.has('storm_heart')) return;
    let totalDamage = 0;
    let hitCount = 0;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const res = applyDamageToEnemy(enemy, 6, { isDirectProjectile: false });
      totalDamage += res.dealt;
      this.totalDamageDealt += res.dealt;
      hitCount += 1;
      if (res.killed) this.onEnemyKilled(enemy);
    }
    if (hitCount > 0) {
      this.tickEvents.push({
        kind: 'effect_hit',
        tick: this.currentTick,
        effectKind: 'chain_lightning',
        enemyId: null,
        pos: { x: 0, d: 0.65 },
        damage: totalDamage,
        splashHits: hitCount,
        shieldRestored: 0,
      });
    }
  }

  private handleActiveStrikeCommand(enemyId: number): void {
    const target = this.enemies.find((e) => e.id === enemyId && e.alive);
    if (!target) return;

    const windupRatio =
      target.phase === 'winding_up' && target.windupDurationTicks > 0
        ? target.windupProgressTicks / target.windupDurationTicks
        : 0;

    // 1) Just Parry Counter during enemy golden windup timing (final 40%)
    if (windupRatio >= PARRY_TIMING_RATIO && this.parryCooldownTicks === 0) {
      target.windupProgressTicks = 0;
      target.phase = 'recovering';
      target.recoverRemainingTicks = Math.round(1.6 * TICK_RATE);
      if (!target.moveImmune) {
        target.d = Math.min(0.95, target.d + 0.14);
      }
      const res = applyDamageToEnemy(target, PARRY_COUNTER_DAMAGE, { isDirectProjectile: false });
      this.totalDamageDealt += res.dealt;
      if (res.killed) this.onEnemyKilled(target);
      const shieldRestored = restorePlayerShield(this.vitals, PARRY_SHIELD_GAIN, this.stats.shieldCap);
      let cooldownTicks = PARRY_COOLDOWN_TICKS;
      const manaGain = this.artifacts.has('parry_ring') ? 2.0 : 0.5;
      this.mana = Math.min(this.config.maxMana, this.mana + manaGain);
      if (this.artifacts.has('parry_ring')) {
        cooldownTicks = Math.max(24, PARRY_COOLDOWN_TICKS - Math.round(0.6 * TICK_RATE));
      }
      this.parryCooldownTicks = cooldownTicks;
      this.tickEvents.push({
        kind: 'counter_parry',
        tick: this.currentTick,
        enemyId: target.id,
        pos: { x: target.x, d: target.d },
        damage: res.dealt,
        shieldRestored,
      });
      return;
    }

    // 2) Otherwise fire a free quick arcane bolt (0.8s cooldown) so the player is never idle
    if (this.activeBoltCooldownTicks > 0) return;
    this.activeBoltCooldownTicks = ACTIVE_BOLT_COOLDOWN_TICKS;
    this.basicBoltsCast += 1;
    this.scheduledEffects.push({
      id: this.nextEffectId++,
      kind: 'basic_bolt',
      resolveAtTick: this.currentTick + 2,
      sourceCardInstanceIds: [],
      target: { kind: 'enemy', enemyId: target.id },
      fallbackPos: { x: target.x, d: target.d },
    });
  }

  /**
   * One-button quick defense (Spacebar / Parry button tap):
   * 1) Deflects the closest incoming unreflected enemy projectile (even while a card is selected!)
   * 2) Otherwise executes a Just Parry counter on the enemy furthest into golden windup timing.
   */
  private handleQuickParryCommand(): void {
    const incoming = this.enemyProjectiles
      .filter((p) => !p.reflected)
      .sort((a, b) => a.d - b.d || a.id - b.id)[0];
    if (incoming) {
      this.handleDeflectProjectileCommand(incoming.id);
      return;
    }

    if (this.parryCooldownTicks > 0) return;
    const parryTarget = this.enemies
      .filter(
        (e) =>
          e.alive &&
          e.phase === 'winding_up' &&
          e.windupDurationTicks > 0 &&
          e.windupProgressTicks / e.windupDurationTicks >= PARRY_TIMING_RATIO,
      )
      .sort(
        (a, b) =>
          b.windupProgressTicks / b.windupDurationTicks -
            a.windupProgressTicks / a.windupDurationTicks || a.d - b.d,
      )[0];
    if (parryTarget) {
      this.handleActiveStrikeCommand(parryTarget.id);
    }
  }

  private advanceResourcesAndTimers(): void {
    this.mana = Math.min(
      this.config.maxMana,
      this.mana + this.getEffectiveManaRegenPerSec() / TICK_RATE,
    );

    if (this.discardCooldownTicks > 0) this.discardCooldownTicks -= 1;
    if (this.basicBoltCooldownTicks > 0) this.basicBoltCooldownTicks -= 1;
    if (this.parryCooldownTicks > 0) this.parryCooldownTicks -= 1;
    if (this.activeBoltCooldownTicks > 0) this.activeBoltCooldownTicks -= 1;
    if (this.reflectWindowTicks > 0) this.reflectWindowTicks -= 1;
    if (this.focusBuffTicks > 0) this.focusBuffTicks -= 1;

    for (const enemy of this.enemies) {
      if (enemy.slowRemainingTicks > 0) {
        enemy.slowRemainingTicks -= 1;
        if (enemy.slowRemainingTicks === 0) enemy.slowFactor = 0;
      }
      if (enemy.hitFlashTicks > 0) enemy.hitFlashTicks -= 1;
      if (enemy.controlResistTicks > 0) enemy.controlResistTicks -= 1;
    }
  }

  private resolveScheduledEffects(): void {
    const sp = this.stats.spellPower;
    const splashSp = Math.floor(sp * 0.5);
    const radiusBonus = this.stats.areaRadiusBonus;

    for (let i = this.scheduledEffects.length - 1; i >= 0; i--) {
      const effect = this.scheduledEffects[i];
      if (effect.resolveAtTick > this.currentTick) continue;
      this.scheduledEffects.splice(i, 1);

      for (const id of effect.sourceCardInstanceIds) {
        this.deck.moveLimboToDiscard(id);
      }

      if (effect.kind === 'focus') {
        // Max stack 1: refreshes duration to 8.0s without stacking regen multiplier
        this.focusBuffTicks = FOCUS_DURATION_TICKS;
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'focus',
          enemyId: null,
          pos: null,
          damage: 0,
          splashHits: 0,
          shieldRestored: 0,
        });
        continue;
      }

      if (effect.kind === 'meteor' && effect.fallbackPos) {
        const radius = Math.max(0.28, 0.48 + radiusBonus);
        const dmg = Math.max(1, 52 + sp);
        let totalDamage = 0;
        let hitCount = 0;
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (logicalGroundDistance(effect.fallbackPos, { x: enemy.x, d: enemy.d }) <= radius) {
            // Overhead AoE bypasses shieldbearer frontGuard
            const res = applyDamageToEnemy(enemy, dmg, { isDirectProjectile: false });
            totalDamage += res.dealt;
            this.totalDamageDealt += res.dealt;
            hitCount += 1;
            if (res.killed) this.onEnemyKilled(enemy);
          }
        }
        this.triggerOilIgnitionAt(effect.fallbackPos, radius);

        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'meteor',
          enemyId: null,
          pos: effect.fallbackPos,
          damage: totalDamage,
          splashHits: hitCount,
          shieldRestored: 0,
        });
        continue;
      }

      if (effect.kind === 'shield_charge') {
        const restored = restorePlayerShield(
          this.vitals,
          Math.max(3, 15 + this.stats.shieldRestoreBonus),
          this.stats.shieldCap,
        );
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

      if (effect.kind === 'reflect_barrier') {
        this.reflectWindowTicks = REFLECT_WINDOW_TICKS;
        const restored = restorePlayerShield(
          this.vitals,
          6 + Math.max(0, this.stats.shieldRestoreBonus),
          this.stats.shieldCap,
        );
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'reflect_barrier',
          enemyId: null,
          pos: null,
          damage: 0,
          splashHits: 0,
          shieldRestored: restored,
        });
        continue;
      }

      if (effect.kind === 'heal') {
        const beforeHp = this.vitals.hp;
        this.vitals.hp = Math.min(this.vitals.maxHp, this.vitals.hp + 18);
        const hpRestored = this.vitals.hp - beforeHp;
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'heal',
          enemyId: null,
          pos: null,
          damage: 0,
          splashHits: 0,
          shieldRestored: 0,
          hpRestored,
        });
        continue;
      }

      if (effect.kind === 'oil' && effect.fallbackPos) {
        this.field.spawnZone('oil', effect.fallbackPos, Math.max(0.18, 0.32 + radiusBonus));
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'oil',
          enemyId: null,
          pos: effect.fallbackPos,
          damage: 0,
          splashHits: 0,
          shieldRestored: 0,
        });
        continue;
      }

      if (effect.kind === 'tornado' && effect.fallbackPos) {
        this.field.spawnZone('tornado', effect.fallbackPos, Math.max(0.24, 0.42 + radiusBonus));
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'tornado',
          enemyId: null,
          pos: effect.fallbackPos,
          damage: 0,
          splashHits: 0,
          shieldRestored: 0,
        });
        continue;
      }

      if (effect.kind === 'bastion') {
        this.reflectWindowTicks = Math.max(this.reflectWindowTicks, Math.round(2.0 * TICK_RATE));
        const restored = restorePlayerShield(
          this.vitals,
          Math.max(12, 32 + this.stats.shieldRestoreBonus),
          this.stats.shieldCap,
        );
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'bastion',
          enemyId: null,
          pos: null,
          damage: 0,
          splashHits: 0,
          shieldRestored: restored,
        });
        continue;
      }

      if (effect.kind === 'blizzard' && effect.fallbackPos) {
        const radius = Math.max(0.26, 0.46 + radiusBonus + this.stats.fusionRadiusBonus);
        const dmg = Math.max(1, 24 + sp + this.stats.fusionDamageBonus);
        let totalDamage = 0;
        let hitCount = 0;
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (logicalGroundDistance(effect.fallbackPos, { x: enemy.x, d: enemy.d }) <= radius) {
            const res = applyDamageToEnemy(enemy, dmg, { isDirectProjectile: false });
            totalDamage += res.dealt;
            this.totalDamageDealt += res.dealt;
            hitCount += 1;
            if (res.killed) {
              this.onEnemyKilled(enemy);
            } else {
              applySlowToEnemy(enemy, 0.65, Math.round(5.0 * TICK_RATE));
            }
          }
        }
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'blizzard',
          enemyId: null,
          pos: effect.fallbackPos,
          damage: totalDamage,
          splashHits: hitCount,
          shieldRestored: 0,
        });
        continue;
      }

      if (effect.kind === 'thunderstorm' && effect.fallbackPos) {
        const radius = Math.max(0.28, 0.48 + radiusBonus + this.stats.fusionRadiusBonus);
        const dmg = Math.max(1, 30 + sp + this.stats.fusionDamageBonus);
        let totalDamage = 0;
        let hitCount = 0;
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (logicalGroundDistance(effect.fallbackPos, { x: enemy.x, d: enemy.d }) <= radius) {
            const res = applyDamageToEnemy(enemy, dmg, { isDirectProjectile: false });
            totalDamage += res.dealt;
            this.totalDamageDealt += res.dealt;
            hitCount += 1;
            if (res.killed) {
              this.onEnemyKilled(enemy);
            } else {
              applySlowToEnemy(enemy, 0.5, Math.round(3.0 * TICK_RATE));
            }
          }
        }
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'thunderstorm',
          enemyId: null,
          pos: effect.fallbackPos,
          damage: totalDamage,
          splashHits: hitCount,
          shieldRestored: 0,
        });
        continue;
      }

      if (effect.kind === 'chain_lightning') {
        let primary: EnemyEntity | undefined;
        let impactPos: LogicalPos | null = effect.fallbackPos;
        if (effect.target.kind === 'enemy') {
          const targetId = effect.target.enemyId;
          primary = this.enemies.find((e) => e.id === targetId && e.alive);
          if (primary) impactPos = { x: primary.x, d: primary.d };
        } else if (impactPos) {
          const snapRadius = Math.max(0.22, 0.3 + radiusBonus);
          primary = this.enemies
            .filter((e) => e.alive && logicalGroundDistance(impactPos!, { x: e.x, d: e.d }) <= snapRadius)
            .sort(
              (a, b) =>
                logicalGroundDistance(impactPos!, { x: a.x, d: a.d }) -
                  logicalGroundDistance(impactPos!, { x: b.x, d: b.d }) || a.id - b.id,
            )[0];
          if (primary) impactPos = { x: primary.x, d: primary.d };
        }

        let totalDamage = 0;
        let hitCount = 0;
        if (primary && primary.alive) {
          const primaryPos: LogicalPos = { x: primary.x, d: primary.d };
          // Lightning arcs bypass frontGuard
          const res = applyDamageToEnemy(primary, Math.max(1, 14 + sp), {
            isDirectProjectile: false,
          });
          totalDamage += res.dealt;
          this.totalDamageDealt += res.dealt;
          hitCount += 1;
          if (res.killed) this.onEnemyKilled(primary);

          const chainTargets = this.enemies
            .filter(
              (e) =>
                e.alive &&
                e.id !== primary!.id &&
                logicalGroundDistance(primaryPos, { x: e.x, d: e.d }) <= 0.58,
            )
            .sort(
              (a, b) =>
                logicalGroundDistance(primaryPos, { x: a.x, d: a.d }) -
                  logicalGroundDistance(primaryPos, { x: b.x, d: b.d }) || a.id - b.id,
            )
            .slice(0, 2);

          for (const chained of chainTargets) {
            const cRes = applyDamageToEnemy(chained, Math.max(1, 10 + sp), {
              isDirectProjectile: false,
            });
            totalDamage += cRes.dealt;
            this.totalDamageDealt += cRes.dealt;
            hitCount += 1;
            if (cRes.killed) this.onEnemyKilled(chained);
          }
        }

        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'chain_lightning',
          enemyId: primary?.id ?? null,
          pos: impactPos,
          damage: totalDamage,
          splashHits: hitCount,
          shieldRestored: 0,
        });
        continue;
      }

      if (effect.kind === 'siphon') {
        let primary: EnemyEntity | undefined;
        let impactPos: LogicalPos | null = effect.fallbackPos;
        if (effect.target.kind === 'enemy') {
          const targetId = effect.target.enemyId;
          primary = this.enemies.find((e) => e.id === targetId && e.alive);
          if (primary) impactPos = { x: primary.x, d: primary.d };
        } else if (impactPos) {
          const snapRadius = Math.max(0.2, 0.28 + radiusBonus);
          primary = this.enemies
            .filter((e) => e.alive && logicalGroundDistance(impactPos!, { x: e.x, d: e.d }) <= snapRadius)
            .sort(
              (a, b) =>
                logicalGroundDistance(impactPos!, { x: a.x, d: a.d }) -
                  logicalGroundDistance(impactPos!, { x: b.x, d: b.d }) || a.id - b.id,
            )[0];
          if (primary) impactPos = { x: primary.x, d: primary.d };
        }

        let totalDamage = 0;
        let hpRestored = 0;
        let guarded = false;
        if (primary && primary.alive) {
          const res = applyDamageToEnemy(primary, Math.max(1, 14 + sp), {
            isDirectProjectile: true,
          });
          guarded = res.guarded;
          totalDamage += res.dealt;
          this.totalDamageDealt += res.dealt;
          if (res.dealt > 0) {
            const beforeHp = this.vitals.hp;
            this.vitals.hp = Math.min(this.vitals.maxHp, this.vitals.hp + 7);
            hpRestored = this.vitals.hp - beforeHp;
          }
          if (res.killed) this.onEnemyKilled(primary);
        }

        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'siphon',
          enemyId: primary?.id ?? null,
          pos: impactPos,
          damage: totalDamage,
          splashHits: 0,
          shieldRestored: 0,
          hpRestored,
          guarded,
        });
        continue;
      }

      if (effect.kind === 'soul_drain' && effect.fallbackPos) {
        const radius = Math.max(0.24, 0.44 + radiusBonus + this.stats.fusionRadiusBonus);
        const dmg = Math.max(1, 26 + sp + this.stats.fusionDamageBonus);
        let totalDamage = 0;
        let hitCount = 0;
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (logicalGroundDistance(effect.fallbackPos, { x: enemy.x, d: enemy.d }) <= radius) {
            const res = applyDamageToEnemy(enemy, dmg, { isDirectProjectile: false });
            totalDamage += res.dealt;
            this.totalDamageDealt += res.dealt;
            hitCount += 1;
            if (res.killed) this.onEnemyKilled(enemy);
          }
        }
        const beforeHp = this.vitals.hp;
        this.vitals.hp = Math.min(this.vitals.maxHp, this.vitals.hp + 14);
        const hpRestored = this.vitals.hp - beforeHp;
        const shieldRestored = restorePlayerShield(
          this.vitals,
          14 + Math.max(0, this.stats.shieldRestoreBonus),
          this.stats.shieldCap,
        );
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'soul_drain',
          enemyId: null,
          pos: effect.fallbackPos,
          damage: totalDamage,
          splashHits: hitCount,
          shieldRestored,
          hpRestored,
        });
        continue;
      }

      if (effect.kind === 'mana_surge') {
        this.mana = Math.min(this.config.maxMana, this.mana + 2.0);
        const shieldRestored = restorePlayerShield(this.vitals, 4, this.stats.shieldCap);
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'mana_surge',
          enemyId: null,
          pos: null,
          damage: 0,
          splashHits: 0,
          shieldRestored,
        });
        continue;
      }

      if (effect.kind === 'arcane_cycle') {
        const handCopy = [...this.deck.getHandCards()];
        for (const c of handCopy) {
          this.deck.discardFromHand(c.instanceId);
        }
        this.mana = Math.min(this.config.maxMana, this.mana + 0.5);
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'arcane_cycle',
          enemyId: null,
          pos: null,
          damage: 0,
          splashHits: handCopy.length,
          shieldRestored: 0,
        });
        continue;
      }

      if (effect.kind === 'bash') {
        let primary: EnemyEntity | undefined;
        let impactPos: LogicalPos | null = effect.fallbackPos;
        if (effect.target.kind === 'enemy') {
          const targetId = effect.target.enemyId;
          primary = this.enemies.find((e) => e.id === targetId && e.alive);
          if (primary) impactPos = { x: primary.x, d: primary.d };
        } else if (impactPos) {
          const snapRadius = Math.max(0.22, 0.26 + radiusBonus);
          primary = this.enemies
            .filter((e) => e.alive && logicalGroundDistance(impactPos!, { x: e.x, d: e.d }) <= snapRadius)
            .sort(
              (a, b) =>
                logicalGroundDistance(impactPos!, { x: a.x, d: a.d }) -
                  logicalGroundDistance(impactPos!, { x: b.x, d: b.d }) || a.id - b.id,
            )[0];
          if (primary) impactPos = { x: primary.x, d: primary.d };
        }

        let totalDamage = 0;
        let guardBroken = false;
        let stunApplied = false;
        if (primary && primary.alive) {
          if (primary.frontGuard) {
            primary.frontGuard = false;
            guardBroken = true;
          }
          const res = applyDamageToEnemy(primary, Math.max(1, 8 + sp), { ignoreGuard: true });
          totalDamage += res.dealt;
          this.totalDamageDealt += res.dealt;
          if (primary.alive) {
            primary.stunRemainingTicks = Math.max(primary.stunRemainingTicks, Math.round(1.2 * TICK_RATE));
            primary.windupProgressTicks = 0;
            stunApplied = true;
            if (!primary.moveImmune) {
              primary.d = Math.min(0.95, primary.d + 0.14);
              if (primary.d > primary.preferredRangeD + 0.03) {
                primary.phase = 'approaching';
              }
            }
          }
          if (res.killed) this.onEnemyKilled(primary);
        }

        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'bash',
          enemyId: primary?.id ?? null,
          pos: impactPos,
          damage: totalDamage,
          splashHits: 0,
          shieldRestored: 0,
          guardBroken,
          stunApplied,
        });
        continue;
      }

      if (effect.kind === 'earthshatter' && effect.fallbackPos) {
        const radius = Math.max(0.24, 0.44 + radiusBonus + this.stats.fusionRadiusBonus);
        const dmg = Math.max(1, 24 + sp + this.stats.fusionDamageBonus);
        let totalDamage = 0;
        let hitCount = 0;
        let guardBroken = false;
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (logicalGroundDistance(effect.fallbackPos, { x: enemy.x, d: enemy.d }) <= radius) {
            if (enemy.frontGuard) {
              enemy.frontGuard = false;
              guardBroken = true;
            }
            const res = applyDamageToEnemy(enemy, dmg, { ignoreGuard: true });
            totalDamage += res.dealt;
            this.totalDamageDealt += res.dealt;
            hitCount += 1;
            if (enemy.alive) {
              enemy.stunRemainingTicks = Math.max(enemy.stunRemainingTicks, Math.round(1.8 * TICK_RATE));
              enemy.windupProgressTicks = 0;
              if (!enemy.moveImmune) {
                enemy.d = Math.min(0.96, enemy.d + 0.2);
                if (enemy.d > enemy.preferredRangeD + 0.03) {
                  enemy.phase = 'approaching';
                }
              }
            }
            if (res.killed) this.onEnemyKilled(enemy);
          }
        }
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'earthshatter',
          enemyId: null,
          pos: effect.fallbackPos,
          damage: totalDamage,
          splashHits: hitCount,
          shieldRestored: 0,
          guardBroken,
          stunApplied: hitCount > 0,
        });
        continue;
      }

      if (effect.kind === 'crescendo_wave' && effect.fallbackPos) {
        const halfWidth = Math.max(0.22, 0.26 + radiusBonus * 0.5);
        const dmg = Math.max(1, 18 + sp);
        const targetX = effect.fallbackPos.x;
        let totalDamage = 0;
        let hitCount = 0;
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (Math.abs(enemy.x - targetX) <= halfWidth && enemy.d >= 0.04 && enemy.d <= 1.05) {
            const res = applyDamageToEnemy(enemy, dmg, { ignoreGuard: true });
            totalDamage += res.dealt;
            this.totalDamageDealt += res.dealt;
            hitCount += 1;
            if (enemy.alive) {
              enemy.stunRemainingTicks = Math.max(enemy.stunRemainingTicks, Math.round(2.2 * TICK_RATE));
              enemy.windupProgressTicks = 0;
            }
            if (res.killed) this.onEnemyKilled(enemy);
          }
        }
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'crescendo_wave',
          enemyId: null,
          pos: { x: targetX, d: 0.55 },
          damage: totalDamage,
          splashHits: hitCount,
          shieldRestored: 0,
          stunApplied: hitCount > 0,
        });
        continue;
      }

      if (effect.kind === 'poison_cloud' && effect.fallbackPos) {
        const radius = Math.max(0.22, 0.34 + radiusBonus);
        this.field.spawnZone('poison', effect.fallbackPos, radius, Math.round(6.0 * TICK_RATE), 6);
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (logicalGroundDistance(effect.fallbackPos, { x: enemy.x, d: enemy.d }) <= radius) {
            enemy.poisonRemainingTicks = Math.max(enemy.poisonRemainingTicks, 60);
            enemy.poisonDps = Math.max(enemy.poisonDps, 6);
          }
        }
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'poison_cloud',
          enemyId: null,
          pos: effect.fallbackPos,
          damage: 0,
          splashHits: 0,
          shieldRestored: 0,
        });
        continue;
      }

      if (effect.kind === 'plague_field' && effect.fallbackPos) {
        const radius = Math.max(0.32, 0.48 + radiusBonus + this.stats.fusionRadiusBonus);
        const dmg = Math.max(1, 14 + sp + this.stats.fusionDamageBonus);
        this.field.spawnZone('poison', effect.fallbackPos, radius, Math.round(7.0 * TICK_RATE), 10);
        let totalDamage = 0;
        let hitCount = 0;
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (logicalGroundDistance(effect.fallbackPos, { x: enemy.x, d: enemy.d }) <= radius) {
            const res = applyDamageToEnemy(enemy, dmg, { ignoreGuard: true });
            totalDamage += res.dealt;
            this.totalDamageDealt += res.dealt;
            hitCount += 1;
            if (enemy.alive) {
              enemy.poisonRemainingTicks = Math.max(enemy.poisonRemainingTicks, 90);
              enemy.poisonDps = Math.max(enemy.poisonDps, 10);
              applySlowToEnemy(enemy, 0.35, 5.0);
            }
            if (res.killed) this.onEnemyKilled(enemy);
          }
        }
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'plague_field',
          enemyId: null,
          pos: effect.fallbackPos,
          damage: totalDamage,
          splashHits: hitCount,
          shieldRestored: 0,
        });
        continue;
      }

      if (effect.kind === 'curse_burn') {
        let primary: EnemyEntity | undefined;
        let impactPos: LogicalPos | null = effect.fallbackPos;
        if (effect.target.kind === 'enemy') {
          const targetId = effect.target.enemyId;
          primary = this.enemies.find((e) => e.id === targetId && e.alive);
          if (primary) impactPos = { x: primary.x, d: primary.d };
        } else if (impactPos) {
          const snapRadius = Math.max(0.2, 0.26 + radiusBonus);
          primary = this.enemies
            .filter((e) => e.alive && logicalGroundDistance(impactPos!, { x: e.x, d: e.d }) <= snapRadius)
            .sort(
              (a, b) =>
                logicalGroundDistance(impactPos!, { x: a.x, d: a.d }) -
                  logicalGroundDistance(impactPos!, { x: b.x, d: b.d }) || a.id - b.id,
            )[0];
          if (primary) impactPos = { x: primary.x, d: primary.d };
        }

        let totalDamage = 0;
        if (primary && primary.alive) {
          primary.curseRemainingTicks = Math.max(primary.curseRemainingTicks, Math.round(6.0 * TICK_RATE));
          primary.curseDps = Math.max(primary.curseDps, 7);
          primary.vulnerableRemainingTicks = Math.max(
            primary.vulnerableRemainingTicks,
            Math.round(6.0 * TICK_RATE),
          );
          const res = applyDamageToEnemy(primary, Math.max(1, 6 + sp), { ignoreGuard: true });
          totalDamage += res.dealt;
          this.totalDamageDealt += res.dealt;
          if (res.killed) this.onEnemyKilled(primary);
        }

        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'curse_burn',
          enemyId: primary?.id ?? null,
          pos: impactPos,
          damage: totalDamage,
          splashHits: 0,
          shieldRestored: 0,
        });
        continue;
      }

      if (effect.kind === 'apocalypse') {
        const dmg = Math.max(1, 48 + sp);
        let totalDamage = 0;
        let hitCount = 0;
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          const res = applyDamageToEnemy(enemy, dmg, { ignoreGuard: true });
          totalDamage += res.dealt;
          this.totalDamageDealt += res.dealt;
          hitCount += 1;
          if (enemy.alive) {
            enemy.stunRemainingTicks = Math.max(enemy.stunRemainingTicks, Math.round(1.5 * TICK_RATE));
            enemy.windupProgressTicks = 0;
          }
          if (res.killed) this.onEnemyKilled(enemy);
        }
        let projectilesCleared = 0;
        for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
          if (!this.enemyProjectiles[i].reflected) {
            this.enemyProjectiles.splice(i, 1);
            projectilesCleared += 1;
          }
        }
        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'apocalypse',
          enemyId: null,
          pos: { x: 0, d: 0.55 },
          damage: totalDamage,
          splashHits: hitCount,
          shieldRestored: 0,
          stunApplied: hitCount > 0,
          projectilesCleared,
        });
        continue;
      }

      if (effect.kind === 'inferno' && effect.fallbackPos) {
        const radius = Math.max(0.24, 0.44 + radiusBonus + this.stats.fusionRadiusBonus);
        const dmg = Math.max(1, 34 + sp + this.stats.fusionDamageBonus);
        let totalDamage = 0;
        let hitCount = 0;
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (logicalGroundDistance(effect.fallbackPos, { x: enemy.x, d: enemy.d }) <= radius) {
            const res = applyDamageToEnemy(enemy, dmg, { isDirectProjectile: false });
            totalDamage += res.dealt;
            this.totalDamageDealt += res.dealt;
            hitCount += 1;
            if (res.killed) this.onEnemyKilled(enemy);
          }
        }
        this.triggerOilIgnitionAt(effect.fallbackPos, radius);

        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: 'inferno',
          enemyId: null,
          pos: effect.fallbackPos,
          damage: totalDamage,
          splashHits: hitCount,
          shieldRestored: 0,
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
        let guarded = false;

        if (effect.kind === 'fireball') {
          const radius = Math.max(0.16, 0.24 + radiusBonus);
          if (primary && primary.alive) {
            const res = applyDamageToEnemy(primary, Math.max(1, 18 + sp), {
              isDirectProjectile: true,
            });
            guarded = res.guarded;
            totalDamage += res.dealt;
            this.totalDamageDealt += res.dealt;
            if (res.killed) this.onEnemyKilled(primary);
          }
          if (impactPos) {
            for (const other of this.enemies) {
              if (!other.alive || other.id === targetId) continue;
              if (logicalGroundDistance(impactPos, { x: other.x, d: other.d }) <= radius) {
                const res = applyDamageToEnemy(other, Math.max(1, 7 + splashSp), {
                  isDirectProjectile: false,
                });
                totalDamage += res.dealt;
                this.totalDamageDealt += res.dealt;
                splashHits += 1;
                if (res.killed) this.onEnemyKilled(other);
              }
            }
            this.triggerOilIgnitionAt(impactPos, radius);
          }
        } else if (effect.kind === 'frost') {
          if (primary && primary.alive) {
            const res = applyDamageToEnemy(primary, Math.max(1, 10 + sp), {
              isDirectProjectile: true,
            });
            guarded = res.guarded;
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
            const res = applyDamageToEnemy(primary, BASIC_BOLT_DAMAGE, {
              isDirectProjectile: true,
            });
            guarded = res.guarded;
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
          guarded,
        });
      } else if (effect.target.kind === 'ground' && effect.fallbackPos) {
        const impactPos = effect.fallbackPos;
        let totalDamage = 0;
        let hitCount = 0;
        let primaryEnemyId: number | null = null;
        let guarded = false;

        if (effect.kind === 'fireball') {
          const radius = Math.max(0.16, 0.24 + radiusBonus);
          const inRange = this.enemies
            .filter(
              (e) =>
                e.alive && logicalGroundDistance(impactPos, { x: e.x, d: e.d }) <= radius,
            )
            .sort((a, b) => {
              const da = logicalGroundDistance(impactPos, { x: a.x, d: a.d });
              const db = logicalGroundDistance(impactPos, { x: b.x, d: b.d });
              if (Math.abs(da - db) > 1e-6) return da - db;
              return a.id - b.id;
            });

          const primary = inRange[0];
          if (primary) {
            primaryEnemyId = primary.id;
            const res = applyDamageToEnemy(primary, Math.max(1, 18 + sp), {
              isDirectProjectile: true,
            });
            guarded = res.guarded;
            totalDamage += res.dealt;
            this.totalDamageDealt += res.dealt;
            if (res.killed) this.onEnemyKilled(primary);
          }
          for (let j = 1; j < inRange.length; j++) {
            const other = inRange[j];
            const res = applyDamageToEnemy(other, Math.max(1, 7 + splashSp), {
              isDirectProjectile: false,
            });
            totalDamage += res.dealt;
            this.totalDamageDealt += res.dealt;
            hitCount += 1;
            if (res.killed) this.onEnemyKilled(other);
          }
          this.triggerOilIgnitionAt(impactPos, radius);
        } else if (effect.kind === 'frost') {
          const radius = Math.max(0.16, 0.22 + radiusBonus);
          for (const enemy of this.enemies) {
            if (!enemy.alive) continue;
            if (logicalGroundDistance(impactPos, { x: enemy.x, d: enemy.d }) <= radius) {
              if (primaryEnemyId === null) primaryEnemyId = enemy.id;
              const res = applyDamageToEnemy(enemy, Math.max(1, 10 + sp), {
                isDirectProjectile: true,
              });
              if (res.guarded) guarded = true;
              totalDamage += res.dealt;
              this.totalDamageDealt += res.dealt;
              hitCount += 1;
              if (res.killed) {
                this.onEnemyKilled(enemy);
              } else {
                applySlowToEnemy(enemy, 0.45, Math.round(3.5 * TICK_RATE));
              }
            }
          }
        }

        this.tickEvents.push({
          kind: 'effect_hit',
          tick: this.currentTick,
          effectKind: effect.kind,
          enemyId: primaryEnemyId,
          pos: impactPos,
          damage: totalDamage,
          splashHits: hitCount,
          shieldRestored: 0,
          guarded,
        });
      }
    }
  }

  private checkBossPhaseTransition(): void {
    const threshold = (this.config.ascensionLevel ?? 0) >= 2 ? 0.6 : 0.5;
    for (const enemy of this.enemies) {
      if (!enemy.alive || !isBossArchetype(enemy.archetype) || enemy.bossPhase !== 1) continue;
      if (enemy.hp <= enemy.maxHp * threshold) {
        enemy.bossPhase = 2;
        enemy.windupDurationTicks = Math.max(30, Math.round(enemy.windupDurationTicks * 0.78));
        enemy.summonTimerTicks = Math.min(enemy.summonTimerTicks, Math.round(3.5 * TICK_RATE));
        this.tickEvents.push({
          kind: 'boss_phase_changed',
          tick: this.currentTick,
          bossNameKo: enemy.nameKo,
          phase: 2,
          pos: { x: enemy.x, d: enemy.d },
        });
      }
    }
  }

  private triggerOilIgnitionAt(impactPos: LogicalPos, impactRadius: number): void {
    const { ignitedZones } = this.field.tryIgniteAt(impactPos, impactRadius);
    if (ignitedZones.length === 0) return;

    this.ignitionsTriggered += ignitedZones.length;
    if (this.roomStatus === 'active' && this.artifacts.has('ember_ward')) {
      restorePlayerShield(this.vitals, 6 * ignitedZones.length, this.stats.shieldCap);
    }
    for (const z of ignitedZones) {
      for (const enemy of this.enemies) {
        if (!enemy.alive) continue;
        if (this.field.isInsideZone({ x: enemy.x, d: enemy.d }, z)) {
          const res = applyDamageToEnemy(enemy, FIRE_IGNITION_BURST_DAMAGE);
          this.totalDamageDealt += res.dealt;
          if (res.killed) this.onEnemyKilled(enemy);
        }
      }
      this.tickEvents.push({
        kind: 'combo_triggered',
        tick: this.currentTick,
        comboId: 'oil_ignition',
        pos: { x: z.x, d: z.d },
      });
    }
  }

  private advanceFieldZones(): void {
    const { burnPulses, poisonPulses } = this.field.stepTick();

    // Apply burn ticks from ignited fire zones
    for (const z of burnPulses) {
      for (const enemy of this.enemies) {
        if (!enemy.alive) continue;
        if (this.field.isInsideZone({ x: enemy.x, d: enemy.d }, z)) {
          const res = applyDamageToEnemy(enemy, FIRE_BURN_TICK_DAMAGE, { ignoreGuard: true });
          this.totalDamageDealt += res.dealt;
          if (res.killed) this.onEnemyKilled(enemy);
        }
      }
    }

    // Apply/refresh poison status from active poison clouds
    for (const z of poisonPulses) {
      const zoneDps = z.dps ?? 6;
      for (const enemy of this.enemies) {
        if (!enemy.alive) continue;
        if (this.field.isInsideZone({ x: enemy.x, d: enemy.d }, z)) {
          enemy.poisonRemainingTicks = Math.max(enemy.poisonRemainingTicks, 45);
          enemy.poisonDps = Math.max(enemy.poisonDps, zoneDps);
        }
      }
    }

    // Resolve enemy Poison & Curse DoT ticks every 0.5s (15 ticks) — bypasses frontGuard
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      if (enemy.poisonRemainingTicks <= 0 && enemy.curseRemainingTicks <= 0) {
        enemy.dotTickCounter = 0;
        continue;
      }
      enemy.dotTickCounter += 1;
      if (enemy.dotTickCounter < 15) continue;
      enemy.dotTickCounter = 0;

      if (enemy.poisonRemainingTicks > 0 && enemy.poisonDps > 0 && enemy.alive) {
        const dmg = Math.max(1, Math.round(enemy.poisonDps * 0.5));
        const res = applyDamageToEnemy(enemy, dmg, { ignoreGuard: true });
        this.totalDamageDealt += res.dealt;
        if (res.dealt > 0) {
          this.tickEvents.push({
            kind: 'dot_tick',
            tick: this.currentTick,
            enemyId: enemy.id,
            pos: { x: enemy.x, d: enemy.d },
            damage: res.dealt,
            source: 'poison',
          });
        }
        if (res.killed) this.onEnemyKilled(enemy);
      }

      if (enemy.curseRemainingTicks > 0 && enemy.curseDps > 0 && enemy.alive) {
        const dmg = Math.max(1, Math.round(enemy.curseDps * 0.5));
        const res = applyDamageToEnemy(enemy, dmg, { ignoreGuard: true });
        this.totalDamageDealt += res.dealt;
        if (res.dealt > 0) {
          this.tickEvents.push({
            kind: 'dot_tick',
            tick: this.currentTick,
            enemyId: enemy.id,
            pos: { x: enemy.x, d: enemy.d },
            damage: res.dealt,
            source: 'curse',
          });
        }
        if (res.killed) this.onEnemyKilled(enemy);
      }
    }

    // Apply tornado pull with boss immunity & control resistance (prevents perma-stunlock)
    const activeTornadoes = this.field.zones.filter((z) => z.kind === 'tornado');
    for (const enemy of this.enemies) {
      const wasPulled = enemy.beingPulled;
      enemy.beingPulled = false;

      if (!enemy.alive || enemy.moveImmune || enemy.controlResistTicks > 0) {
        continue;
      }

      for (const t of activeTornadoes) {
        if (this.field.isInsideZone({ x: enemy.x, d: enemy.d }, t)) {
          enemy.beingPulled = true;
          const dx = t.x - enemy.x;
          const dd = t.d - enemy.d;
          const dist = Math.hypot(dx, dd);
          if (dist > 0.02) {
            const step = Math.min(dist, TORNADO_PULL_SPEED_PER_TICK);
            const nextPos = clampLogicalPos({
              x: enemy.x + (dx / dist) * step,
              d: enemy.d + (dd / dist) * step,
            });
            enemy.x = nextPos.x;
            enemy.d = nextPos.d;
          }
          break;
        }
      }

      // Grant control immunity once a pull ends so enemies cannot be chained forever
      if (wasPulled && !enemy.beingPulled) {
        enemy.controlResistTicks = CONTROL_RESIST_DURATION_TICKS;
      }
    }
  }

  private onEnemyKilled(enemy: EnemyEntity): void {
    this.enemiesSlain += 1;
    if (this.roomStatus === 'active' && this.artifacts.has('blood_chalice')) {
      restorePlayerShield(this.vitals, 3, this.stats.shieldCap);
    }
    this.tickEvents.push({
      kind: 'enemy_died',
      tick: this.currentTick,
      enemyId: enemy.id,
      enemyNameKo: enemy.nameKo,
      pos: { x: enemy.x, d: enemy.d },
    });

    // Bomber volatile chain-explosion when slain by the player!
    if (enemy.archetype === 'bomber') {
      const pos: LogicalPos = { x: enemy.x, d: enemy.d };
      const blastRadius = 0.38;
      let splashDamage = 0;
      let hitCount = 0;
      for (const other of this.enemies) {
        if (!other.alive || other.id === enemy.id) continue;
        if (logicalGroundDistance(pos, { x: other.x, d: other.d }) <= blastRadius) {
          const res = applyDamageToEnemy(other, 18, { isDirectProjectile: false });
          splashDamage += res.dealt;
          this.totalDamageDealt += res.dealt;
          hitCount += 1;
          if (res.killed) this.onEnemyKilled(other);
        }
      }
      this.triggerOilIgnitionAt(pos, blastRadius);
      this.tickEvents.push({
        kind: 'bomber_exploded',
        tick: this.currentTick,
        bomberId: enemy.id,
        pos,
        splashDamage,
        hitCount,
      });
    }
  }

  private advanceEnemies(): void {
    const newSummons: EnemyEntity[] = [];

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;

      // Oil zone provides standalone slow utility even without ignition
      const inOil = this.field.zones.some(
        (z) => z.kind === 'oil' && this.field.isInsideZone({ x: enemy.x, d: enemy.d }, z),
      );
      const res = stepEnemyStateMachine(
        enemy,
        this.currentTick,
        this.lastGlobalStrikeTick,
        inOil ? OIL_SLOW_FACTOR : 0,
      );

      if (res.shouldBlink) {
        this.tickEvents.push({
          kind: 'wraith_blinked',
          tick: this.currentTick,
          enemyId: enemy.id,
          pos: { x: enemy.x, d: enemy.d },
        });
      }

      if (res.chargedDash) {
        this.tickEvents.push({
          kind: 'charger_dashed',
          tick: this.currentTick,
          enemyId: enemy.id,
          pos: { x: enemy.x, d: enemy.d },
        });
      }

      if (res.shouldSummonMinion) {
        const aliveCount = this.enemies.filter((e) => e.alive).length + newSummons.length;
        const maxCap = enemy.archetype === 'necromancer' ? 5 : 4;
        if (aliveCount < maxCap) {
          const laneX = this.rng.next() < 0.5 ? -0.46 : 0.46;
          if (enemy.archetype === 'boss_golem') {
            newSummons.push(
              createEnemyFromSpec(this.nextEnemyId++, {
                nameKo: '소환된 폭탄 고블린',
                archetype: 'bomber',
                x: laneX,
                d: 0.86,
                maxHp: 24,
                attackDamage: 18,
                moveSpeedPerSec: 0.165,
                windupSec: 2.1,
              }),
            );
          } else if (enemy.archetype === 'boss_frost') {
            newSummons.push(
              createEnemyFromSpec(this.nextEnemyId++, {
                nameKo: '소환된 서리 유령',
                archetype: 'wraith',
                x: laneX,
                d: 0.84,
                maxHp: 28,
                attackDamage: 12,
                moveSpeedPerSec: 0.165,
                windupSec: 2.2,
              }),
            );
          } else if (enemy.archetype === 'boss_demon_lord') {
            newSummons.push(
              createEnemyFromSpec(this.nextEnemyId++, {
                nameKo: '마왕군 돌격 해골',
                archetype: 'skeleton',
                x: laneX,
                d: 0.84,
                maxHp: 34,
                attackDamage: 13,
                moveSpeedPerSec: 0.145,
                windupSec: 2.3,
              }),
            );
          } else if (enemy.archetype === 'necromancer') {
            newSummons.push(
              createEnemyFromSpec(this.nextEnemyId++, {
                nameKo: '해골 하수인',
                archetype: 'skeleton',
                x: laneX,
                d: Math.max(0.55, enemy.d - 0.12),
                maxHp: 22,
                attackDamage: 9,
                moveSpeedPerSec: 0.135,
                windupSec: 2.5,
              }),
            );
          } else {
            newSummons.push(
              createEnemyFromSpec(this.nextEnemyId++, {
                nameKo: '소환된 해골',
                archetype: 'skeleton',
                x: laneX,
                d: 0.88,
                maxHp: 30,
                attackDamage: 10,
                moveSpeedPerSec: 0.13,
                windupSec: 2.5,
              }),
            );
          }
        }
      }

      if (res.shouldHealAlly) {
        const wounded = this.enemies
          .filter((e) => e.alive && e.hp < e.maxHp)
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id - b.id);
        const healTarget = wounded.find((e) => e.id !== enemy.id) ?? wounded[0];
        if (healTarget) {
          const before = healTarget.hp;
          healTarget.hp = Math.min(healTarget.maxHp, healTarget.hp + 14);
          const healed = healTarget.hp - before;
          if (healed > 0) {
            this.tickEvents.push({
              kind: 'enemy_healed',
              tick: this.currentTick,
              healerId: enemy.id,
              targetId: healTarget.id,
              targetNameKo: healTarget.nameKo,
              amount: healed,
              pos: { x: healTarget.x, d: healTarget.d },
            });
          }
        }
      }

      if (res.firedReflectableProjectile) {
        this.enemyProjectiles.push({
          id: this.nextProjectileId++,
          originEnemyId: enemy.id,
          x: enemy.x,
          d: enemy.d,
          damage: res.damage,
          speedPerTick: ENEMY_PROJECTILE_SPEED_PER_TICK,
          reflected: false,
        });
      }

      if (res.struckPlayer) {
        this.lastGlobalStrikeTick = this.currentTick;
        this.applyStrikeToPlayer(enemy.id, enemy.nameKo, res.damage);
        if (res.selfDestructed) {
          this.tickEvents.push({
            kind: 'enemy_died',
            tick: this.currentTick,
            enemyId: enemy.id,
            enemyNameKo: enemy.nameKo,
            pos: { x: enemy.x, d: enemy.d },
          });
        }
        if (this.roomStatus !== 'active') return;
      }
    }

    for (const s of newSummons) {
      this.enemies.push(s);
    }
  }

  private advanceEnemyProjectiles(): void {
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const p = this.enemyProjectiles[i];

      if (!p.reflected) {
        // Flying toward player (d -> 0)
        p.d -= p.speedPerTick;
        if (p.d <= 0.04) {
          if (this.reflectWindowTicks > 0) {
            // Reflect back to origin caster (never reflects a second time!)
            p.reflected = true;
            p.d = 0.08;
            this.reflectionsTriggered += 1;
            if (this.stats.reflectShieldRestore > 0) {
              restorePlayerShield(
                this.vitals,
                this.stats.reflectShieldRestore,
                this.stats.shieldCap,
              );
            }
            this.tickEvents.push({
              kind: 'projectile_reflected',
              tick: this.currentTick,
              projectileId: p.id,
              originEnemyId: p.originEnemyId,
            });
            this.tickEvents.push({
              kind: 'combo_triggered',
              tick: this.currentTick,
              comboId: 'projectile_reflect',
              pos: { x: p.x, d: p.d },
            });
            this.triggerStormHeartShockwave();
            continue;
          }

          // Hit player
          this.enemyProjectiles.splice(i, 1);
          const caster = this.enemies.find((e) => e.id === p.originEnemyId);
          this.applyStrikeToPlayer(p.originEnemyId, caster?.nameKo ?? '원거리 마법사', p.damage);
          if (this.roomStatus !== 'active') return;
        }
      } else {
        // Reflected projectile flying back toward original caster
        const origin = this.enemies.find((e) => e.id === p.originEnemyId);
        if (!origin || !origin.alive) {
          // Original caster died -> dissipate safely
          this.enemyProjectiles.splice(i, 1);
          continue;
        }

        const dx = origin.x - p.x;
        const dd = origin.d - p.d;
        const dist = Math.hypot(dx, dd);
        const step = p.speedPerTick * 1.45;
        if (dist <= step + 0.04) {
          this.enemyProjectiles.splice(i, 1);
          const res = applyDamageToEnemy(origin, REFLECTED_DAMAGE);
          this.totalDamageDealt += res.dealt;
          if (res.killed) this.onEnemyKilled(origin);
        } else {
          p.x += (dx / dist) * step;
          p.d += (dd / dist) * step;
        }
      }
    }
  }

  private applyStrikeToPlayer(enemyId: number, enemyNameKo: string, damage: number): void {
    const dmg = resolvePlayerDamage(this.vitals, damage);
    this.totalShieldAbsorbed += dmg.shieldAbsorbed;
    this.totalHpLost += dmg.hpLost;

    this.tickEvents.push({
      kind: 'enemy_struck_player',
      tick: this.currentTick,
      enemyId,
      enemyNameKo,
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
    while (this.deck.limbo.length > 0) {
      this.deck.discardPile.push(this.deck.limbo.pop()!);
    }
    this.scheduledEffects.length = 0;
    this.enemyProjectiles.length = 0;
    this.field.clear();
    for (const enemy of this.enemies) {
      enemy.windupProgressTicks = 0;
    }
  }
}
