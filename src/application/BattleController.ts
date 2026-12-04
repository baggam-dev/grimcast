import { BattleClock } from '../domain/battle/BattleClock.ts';
import {
  BattleState,
  type BattleEvent,
  type BattleSummaryStats,
  type RoomStatus,
} from '../domain/battle/BattleState.ts';
import type {
  CardDefinition,
  CardInstance,
  CastTarget,
} from '../domain/cards/types.ts';
import { TICK_RATE, type EnemyEntity } from '../domain/enemies/EnemyStateMachine.ts';
import {
  DEFAULT_BALANCE_CONFIG,
  getShieldCapForConfig,
  type BalanceConfig,
} from '../domain/run/BalanceConfig.ts';
import {
  INITIAL_SELECTION_STATE,
  cancelSelection,
  selectCardInHand,
  updateSelectionPreview,
  type SelectionState,
} from '../domain/selection/SelectionStateMachine.ts';
import type { LogicalPos } from '../domain/spatial/BattleProjectionMath.ts';
import { SoundEffects } from '../infrastructure/SoundEffects.ts';
import { TelemetryLogger } from '../infrastructure/TelemetryLogger.ts';

export type OverlayMode = 'none' | 'pause' | 'settings' | 'result';

export interface BattleHudSnapshot {
  readonly hp: number;
  readonly maxHp: number;
  readonly shield: number;
  readonly maxShield: number;
  readonly shieldCap: number;
  readonly mana: number;
  readonly maxMana: number;
  readonly manaRegenPerSec: number;
  readonly waveNumber: number;
  readonly totalWaves: number;
  readonly roomStatus: RoomStatus;
  readonly paused: boolean;
  readonly overlay: OverlayMode;
  readonly handSlots: readonly (CardInstance | null)[];
  readonly drawCount: number;
  readonly discardCount: number;
  readonly discardCooldownSec: number;
  readonly basicBoltEnabled: boolean;
  readonly basicBoltCooldownSec: number;
  readonly catalog: Readonly<Record<string, CardDefinition>>;
  readonly selection: SelectionState;
  readonly hoverLogical: LogicalPos | null;
  readonly hoverEnemyId: number | null;
  readonly statusMessage: string;
  readonly manaShortageWarning: string | null;
  readonly config: BalanceConfig;
  readonly summaryStats: BattleSummaryStats;
  readonly castCount: number;
  readonly uiBlockedCount: number;
}

type SnapshotListener = (snapshot: BattleHudSnapshot) => void;
type EventListener = (event: BattleEvent) => void;

export class BattleController {
  private config: BalanceConfig = { ...DEFAULT_BALANCE_CONFIG };
  private clock = new BattleClock();
  private battle = new BattleState({ config: this.config, seed: 2026 });
  private selection: SelectionState = INITIAL_SELECTION_STATE;

  private overlay: OverlayMode = 'none';
  private hoverLogical: LogicalPos | null = null;
  private hoverEnemyId: number | null = null;
  private statusMessage = '카드를 선택한 뒤 적을 탭해 시전하세요';
  private manaShortageWarning: string | null = null;
  private manaWarningTimerSec = 0;

  private castCount = 0;
  private uiBlockedCount = 0;
  private runSeed = 2026;

  public readonly sound = new SoundEffects();
  private readonly telemetry = new TelemetryLogger();
  private readonly snapshotListeners = new Set<SnapshotListener>();
  private readonly eventListeners = new Set<EventListener>();

  subscribe(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    listener(this.getSnapshot());
    return () => this.snapshotListeners.delete(listener);
  }

  onBattleEvent(listener: EventListener): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  getEnemies(): readonly EnemyEntity[] {
    return this.battle.enemies;
  }

  getSelection(): SelectionState {
    return this.selection;
  }

  getBattleState(): BattleState {
    return this.battle;
  }

  getSnapshot(): BattleHudSnapshot {
    return {
      hp: this.battle.vitals.hp,
      maxHp: this.battle.vitals.maxHp,
      shield: this.battle.vitals.shield,
      maxShield: this.battle.vitals.maxShield,
      shieldCap: getShieldCapForConfig(this.config),
      mana: this.battle.mana,
      maxMana: this.config.maxMana,
      manaRegenPerSec: this.config.manaRegenPerSec,
      waveNumber: this.battle.currentWaveIndex + 1,
      totalWaves: this.battle.waves.length,
      roomStatus: this.battle.roomStatus,
      paused: this.clock.isPaused(),
      overlay: this.overlay,
      handSlots: this.battle.deck.handSlots,
      drawCount: this.battle.deck.drawPile.length,
      discardCount: this.battle.deck.discardPile.length,
      discardCooldownSec: this.battle.discardCooldownTicks / TICK_RATE,
      basicBoltEnabled: this.config.basicBoltEnabled,
      basicBoltCooldownSec: this.battle.basicBoltCooldownTicks / TICK_RATE,
      catalog: this.battle.catalog,
      selection: this.selection,
      hoverLogical: this.hoverLogical,
      hoverEnemyId: this.hoverEnemyId,
      statusMessage: this.statusMessage,
      manaShortageWarning: this.manaShortageWarning,
      config: this.config,
      summaryStats: this.battle.getSummaryStats(),
      castCount: this.castCount,
      uiBlockedCount: this.uiBlockedCount,
    };
  }

  stepFrame(dtSec: number): void {
    let dirty = false;

    if (this.manaWarningTimerSec > 0) {
      this.manaWarningTimerSec = Math.max(0, this.manaWarningTimerSec - dtSec);
      if (this.manaWarningTimerSec === 0 && this.manaShortageWarning !== null) {
        this.manaShortageWarning = null;
        dirty = true;
      }
    }

    const prevManaTenth = Math.floor(this.battle.mana * 10);
    const prevDiscardTenth = Math.ceil((this.battle.discardCooldownTicks / TICK_RATE) * 10);
    const prevBoltTenth = Math.ceil((this.battle.basicBoltCooldownTicks / TICK_RATE) * 10);

    const { steps } = this.clock.advance(dtSec, () => {
      const events = this.battle.stepTick();
      for (const evt of events) {
        this.handleDomainEvent(evt);
        dirty = true;
      }
    });

    if (
      steps > 0 &&
      (Math.floor(this.battle.mana * 10) !== prevManaTenth ||
        Math.ceil((this.battle.discardCooldownTicks / TICK_RATE) * 10) !== prevDiscardTenth ||
        Math.ceil((this.battle.basicBoltCooldownTicks / TICK_RATE) * 10) !== prevBoltTenth)
    ) {
      dirty = true;
    }

    // Clear selection if the selected card is no longer in hand
    if (
      this.selection.kind === 'selected' &&
      this.battle.deck.findHandSlotIndex(this.selection.instanceId) === -1
    ) {
      this.selection = INITIAL_SELECTION_STATE;
      dirty = true;
    }

    if (dirty) {
      this.emitSnapshot();
    }
  }

  handleCardTap(instanceId: number): void {
    this.sound.unlock();
    if (this.clock.isPaused() || this.battle.roomStatus !== 'active') return;

    const slotIdx = this.battle.deck.findHandSlotIndex(instanceId);
    if (slotIdx === -1) return;
    const instance = this.battle.deck.handSlots[slotIdx]!;
    const def = this.battle.catalog[instance.definitionId];
    if (!def) return;

    this.selection = selectCardInHand(this.selection, instance, def);
    this.sound.playSelect();

    if (this.selection.kind === 'idle') {
      this.statusMessage = '선택 취소됨';
    } else {
      const shortage = Math.max(0, def.manaCost - Math.floor(this.battle.mana));
      if (shortage > 0) {
        this.setManaShortage(`마나 ${shortage} 부족 (비용 ${def.manaCost})`);
      } else {
        this.manaShortageWarning = null;
      }
      this.statusMessage =
        def.targetType === 'self'
          ? `[${def.nameKo}] 중앙 확인 존을 탭해 실드 회복`
          : `[${def.nameKo}] 적을 탭해 시전 (비용 ${def.manaCost})`;
    }

    this.emitSnapshot();
  }

  handleDiscardSelected(): void {
    this.sound.unlock();
    if (this.clock.isPaused() || this.battle.roomStatus !== 'active') return;
    if (this.selection.kind !== 'selected') {
      this.statusMessage = '버릴 카드를 먼저 선택하세요';
      this.emitSnapshot();
      return;
    }

    const instanceId = this.selection.instanceId;
    this.battle.enqueueCommand({ kind: 'discard', instanceId });
    this.selection = INITIAL_SELECTION_STATE;
    this.emitSnapshot();
  }

  handleBasicBoltTap(): void {
    this.sound.unlock();
    if (this.clock.isPaused() || this.battle.roomStatus !== 'active') return;
    if (!this.config.basicBoltEnabled) return;
    this.battle.enqueueCommand({
      kind: 'basic_bolt',
      enemyId: this.hoverEnemyId ?? undefined,
    });
    this.sound.playSelect();
  }

  handleCancel(): void {
    if (this.overlay === 'pause' || this.overlay === 'settings') {
      this.resumeBattle();
      return;
    }
    if (this.selection.kind === 'idle') return;
    this.selection = cancelSelection();
    this.statusMessage = '선택 취소됨';
    this.emitSnapshot();
  }

  handleBattlefieldHover(groundLogical: LogicalPos | null, enemyId: number | null): void {
    this.hoverLogical = groundLogical;
    this.hoverEnemyId = enemyId;

    if (this.selection.kind === 'selected') {
      const targetType = this.selection.definition.targetType;
      let preview: CastTarget | null = null;
      if (targetType === 'single_enemy' && enemyId !== null) {
        preview = { kind: 'enemy', enemyId };
      } else if (targetType === 'ground_area' && groundLogical !== null) {
        preview = { kind: 'ground', x: groundLogical.x, d: groundLogical.d };
      } else if (targetType === 'self') {
        preview = { kind: 'self' };
      }
      this.selection = updateSelectionPreview(this.selection, preview);
    }

    this.emitSnapshot();
  }

  handleBattlefieldTap(groundLogical: LogicalPos | null, enemyId: number | null): boolean {
    this.sound.unlock();
    if (this.clock.isPaused() || this.battle.roomStatus !== 'active') return false;
    if (this.selection.kind !== 'selected') return false;

    const def = this.selection.definition;
    let target: CastTarget | null = null;
    if (def.targetType === 'single_enemy') {
      target = enemyId !== null ? { kind: 'enemy', enemyId } : null;
    } else if (def.targetType === 'ground_area') {
      target = groundLogical !== null ? { kind: 'ground', x: groundLogical.x, d: groundLogical.d } : null;
    }

    if (!target) {
      this.statusMessage = '유효한 적을 탭하세요 (자원 미소비)';
      this.emitSnapshot();
      return false;
    }

    if (this.battle.mana < def.manaCost) {
      const shortage = Math.max(1, Math.ceil(def.manaCost - this.battle.mana));
      this.setManaShortage(`마나 ${shortage} 부족!`);
      this.emitSnapshot();
      return false;
    }

    this.battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [this.selection.instanceId],
        target,
      },
    });
    this.selection = INITIAL_SELECTION_STATE;
    this.emitSnapshot();
    return true;
  }

  handleSelfCastZoneTap(): boolean {
    this.sound.unlock();
    if (this.clock.isPaused() || this.battle.roomStatus !== 'active') return false;
    if (this.selection.kind !== 'selected' || this.selection.definition.targetType !== 'self') {
      return false;
    }

    const def = this.selection.definition;
    if (this.battle.mana < def.manaCost) {
      const shortage = Math.max(1, Math.ceil(def.manaCost - this.battle.mana));
      this.setManaShortage(`마나 ${shortage} 부족!`);
      this.emitSnapshot();
      return false;
    }

    this.battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [this.selection.instanceId],
        target: { kind: 'self' },
      },
    });
    this.selection = INITIAL_SELECTION_STATE;
    this.emitSnapshot();
    return true;
  }

  recordUiBlockedClick(source: string): void {
    this.uiBlockedCount += 1;
    this.telemetry.record('ui_blocked', source);
    this.emitSnapshot();
  }

  openPauseMenu(reason?: string): void {
    if (this.battle.roomStatus !== 'active') return;
    this.clock.setPaused(true);
    this.overlay = 'pause';
    if (reason) {
      this.statusMessage = reason;
    }
    this.emitSnapshot();
  }

  openSettingsModal(): void {
    this.clock.setPaused(true);
    this.overlay = 'settings';
    this.emitSnapshot();
  }

  resumeBattle(): void {
    if (this.battle.roomStatus !== 'active') {
      this.overlay = 'result';
    } else {
      this.overlay = 'none';
      this.clock.setPaused(false);
    }
    this.emitSnapshot();
  }

  updateBalanceConfigAndRestart(partial: Partial<BalanceConfig>): void {
    this.config = { ...this.config, ...partial };
    this.restartRoom();
  }

  restartRoom(): void {
    this.runSeed += 1;
    this.clock = new BattleClock();
    this.battle = new BattleState({ config: this.config, seed: this.runSeed });
    this.selection = INITIAL_SELECTION_STATE;
    this.overlay = 'none';
    this.manaShortageWarning = null;
    this.statusMessage = '방 재시작 — 카드를 선택해 전투를 시작하세요';
    this.emitSnapshot();
  }

  private setManaShortage(msg: string): void {
    this.manaShortageWarning = msg;
    this.manaWarningTimerSec = 1.4;
    this.statusMessage = msg;
  }

  private handleDomainEvent(evt: BattleEvent): void {
    switch (evt.kind) {
      case 'cast_succeeded':
        this.castCount += 1;
        this.manaShortageWarning = null;
        if (evt.definition.id === 'fireball') this.sound.playFireball();
        else if (evt.definition.id === 'frost') this.sound.playFrost();
        else if (evt.definition.id === 'shield_charge') this.sound.playShield();
        this.statusMessage = `${evt.definition.nameKo} 시전!`;
        break;
      case 'cast_failed':
        if (evt.reason === 'insufficient_mana') {
          this.setManaShortage('마나가 부족합니다!');
        } else if (evt.reason === 'invalid_or_dead_target') {
          this.statusMessage = '대상이 이미 처치됨 — 다시 지정하세요';
        }
        break;
      case 'discard_succeeded':
        this.statusMessage = '카드 1장 버리기 완료 (3초 쿨타임)';
        break;
      case 'discard_failed':
        if (evt.reason === 'cooldown') {
          this.statusMessage = '버리기 쿨타임 대기 중';
        }
        break;
      case 'enemy_struck_player':
        this.sound.playEnemyHit(evt.hpLost);
        this.statusMessage =
          evt.hpLost > 0
            ? `${evt.enemyNameKo} 타격! 실드 -${evt.shieldAbsorbed}, HP -${evt.hpLost}`
            : `${evt.enemyNameKo} 공격 방어! 실드 -${evt.shieldAbsorbed}`;
        break;
      case 'wave_started':
        this.statusMessage = `WAVE ${evt.waveNumber} / ${evt.totalWaves} 출현!`;
        break;
      case 'room_cleared':
        this.clock.setPaused(true);
        this.overlay = 'result';
        this.sound.playVictory();
        this.statusMessage = 'ROOM 01 클리어!';
        this.telemetry.record('cast_ok', JSON.stringify(evt.stats));
        break;
      case 'player_defeated':
        this.clock.setPaused(true);
        this.overlay = 'result';
        this.statusMessage = '전투 패배 — 전략을 조정해 다시 도전하세요';
        this.telemetry.record('cast_fail', JSON.stringify(evt.stats));
        break;
    }

    for (const listener of this.eventListeners) {
      listener(evt);
    }
  }

  private emitSnapshot(): void {
    const snap = this.getSnapshot();
    for (const listener of this.snapshotListeners) {
      listener(snap);
    }
  }
}
