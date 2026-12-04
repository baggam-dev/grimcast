import {
  STAGE_A_CARD_DEFINITIONS,
  createStageADummyHand,
  type CardDefinition,
  type CardInstance,
  type CastCommand,
  type CastFailReason,
  type CastTarget,
} from '../domain/cards/types.ts';
import {
  INITIAL_SELECTION_STATE,
  cancelSelection,
  confirmSelectionTarget,
  selectCardInHand,
  updateSelectionPreview,
  type SelectionState,
} from '../domain/selection/SelectionStateMachine.ts';
import type { LogicalPos, PickableEnemy } from '../domain/spatial/BattleProjectionMath.ts';
import { TelemetryLogger } from '../infrastructure/TelemetryLogger.ts';

export interface DemoEnemy extends PickableEnemy {
  readonly id: number;
  readonly nameKo: string;
  x: number;
  d: number;
  readonly laneX: number;
  readonly speedPerSec: number;
  alive: boolean;
  hp: number;
  readonly maxHp: number;
  hitFlashSec: number;
  slowSec: number;
}

export interface CastVisualEvent {
  readonly command: CastCommand;
  readonly definition: CardDefinition;
  readonly resolvedLogicalPos: LogicalPos | null;
}

export interface HudSnapshot {
  readonly hp: number;
  readonly maxHp: number;
  readonly shield: number;
  readonly maxShield: number;
  readonly mana: number;
  readonly maxMana: number;
  readonly hand: readonly CardInstance[];
  readonly definitions: Readonly<Record<string, CardDefinition>>;
  readonly selection: SelectionState;
  readonly hoverLogical: LogicalPos | null;
  readonly hoverEnemyId: number | null;
  readonly statusMessage: string;
  readonly castCount: number;
  readonly uiBlockedCount: number;
}

type SnapshotListener = (snapshot: HudSnapshot) => void;
type CastListener = (event: CastVisualEvent) => void;

export class SelectionController {
  private readonly hand: readonly CardInstance[] = createStageADummyHand();
  private readonly definitions = STAGE_A_CARD_DEFINITIONS;
  private readonly telemetry = new TelemetryLogger();

  private selection: SelectionState = INITIAL_SELECTION_STATE;
  private hoverLogical: LogicalPos | null = null;
  private hoverEnemyId: number | null = null;

  private hp = 84;
  private readonly maxHp = 100;
  private shield = 24;
  private readonly maxShield = 30;
  private mana = 7.0;
  private readonly maxMana = 10;

  private statusMessage = '카드를 선택한 뒤 적 또는 바닥을 탭하세요';
  private castCount = 0;
  private uiBlockedCount = 0;

  private readonly enemies: DemoEnemy[] = [
    {
      id: 1,
      nameKo: '전열 해골',
      x: -0.06,
      d: 0.34,
      laneX: -0.06,
      speedPerSec: 0.055,
      alive: true,
      hp: 40,
      maxHp: 40,
      hitFlashSec: 0,
      slowSec: 0,
    },
    {
      id: 2,
      nameKo: '후열 해골',
      x: 0.04,
      d: 0.78,
      laneX: 0.04,
      speedPerSec: 0.045,
      alive: true,
      hp: 40,
      maxHp: 40,
      hitFlashSec: 0,
      slowSec: 0,
    },
    {
      id: 3,
      nameKo: '측면 해골',
      x: -0.58,
      d: 0.56,
      laneX: -0.58,
      speedPerSec: 0.05,
      alive: true,
      hp: 40,
      maxHp: 40,
      hitFlashSec: 0,
      slowSec: 0,
    },
    {
      id: 4,
      nameKo: '우측 해골',
      x: 0.56,
      d: 0.64,
      laneX: 0.56,
      speedPerSec: 0.048,
      alive: true,
      hp: 40,
      maxHp: 40,
      hitFlashSec: 0,
      slowSec: 0,
    },
  ];

  private readonly snapshotListeners = new Set<SnapshotListener>();
  private readonly castListeners = new Set<CastListener>();

  subscribe(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    listener(this.getSnapshot());
    return () => this.snapshotListeners.delete(listener);
  }

  onCast(listener: CastListener): () => void {
    this.castListeners.add(listener);
    return () => this.castListeners.delete(listener);
  }

  getEnemies(): readonly DemoEnemy[] {
    return this.enemies;
  }

  getSelection(): SelectionState {
    return this.selection;
  }

  getSnapshot(): HudSnapshot {
    return {
      hp: this.hp,
      maxHp: this.maxHp,
      shield: this.shield,
      maxShield: this.maxShield,
      mana: this.mana,
      maxMana: this.maxMana,
      hand: this.hand,
      definitions: this.definitions,
      selection: this.selection,
      hoverLogical: this.hoverLogical,
      hoverEnemyId: this.hoverEnemyId,
      statusMessage: this.statusMessage,
      castCount: this.castCount,
      uiBlockedCount: this.uiBlockedCount,
    };
  }

  getTelemetry() {
    return this.telemetry.getRecent(15);
  }

  /**
   * Advances Stage A demo animation: skeletons march from d=1.0 toward d=0.0
   * and loop back to the spawn arch so depth projection & targeting can be tested continuously.
   */
  stepDemo(dt: number): void {
    const prevManaInt = Math.floor(this.mana * 10);
    this.mana = Math.min(this.maxMana, this.mana + dt * 1.0);

    for (const enemy of this.enemies) {
      if (enemy.hitFlashSec > 0) {
        enemy.hitFlashSec = Math.max(0, enemy.hitFlashSec - dt);
      }
      if (enemy.slowSec > 0) {
        enemy.slowSec = Math.max(0, enemy.slowSec - dt);
      }
      const speedMult = enemy.slowSec > 0 ? 0.35 : 1.0;
      enemy.d -= enemy.speedPerSec * speedMult * dt;
      if (enemy.d <= 0.04) {
        // Loop back to the far dungeon arch (d = 1.0) in Stage A demo
        enemy.d = 1.0;
        enemy.x = enemy.laneX;
        enemy.hp = enemy.maxHp;
      }
    }

    if (Math.floor(this.mana * 10) !== prevManaInt) {
      this.emitSnapshot();
    }
  }

  handleCardTap(instanceId: number): void {
    const instance = this.hand.find((c) => c.instanceId === instanceId);
    if (!instance) return;
    const def = this.definitions[instance.definitionId];
    if (!def) return;

    const prevKind = this.selection.kind;
    const prevId = this.selection.kind === 'selected' ? this.selection.instanceId : null;
    this.selection = selectCardInHand(this.selection, instance, def);

    if (this.selection.kind === 'idle') {
      this.statusMessage = '선택이 취소되었습니다';
      this.telemetry.record('cancel', `카드 재탭 취소: ${def.nameKo}`);
    } else {
      const targetHint =
        def.targetType === 'single_enemy'
          ? '적을 탭해 시전'
          : def.targetType === 'ground_area'
            ? `바닥을 탭해 범위 시전 (R=${def.areaRadius.toFixed(2)})`
            : '중앙 확인 존을 탭해 자기 시전';
      this.statusMessage = `[${def.nameKo}] 선택됨 — ${targetHint}`;
      if (prevKind !== 'selected' || prevId !== instanceId) {
        this.telemetry.record('select', `카드 선택: ${def.nameKo} (비용 ${def.manaCost})`);
      }
    }

    this.emitSnapshot();
  }

  handleCancel(): void {
    if (this.selection.kind === 'idle') return;
    this.selection = cancelSelection();
    this.statusMessage = '선택이 취소되었습니다';
    this.telemetry.record('cancel', '명시적 선택 취소');
    this.emitSnapshot();
  }

  recordUiBlockedClick(source: string): void {
    this.uiBlockedCount += 1;
    this.telemetry.record('ui_blocked', `UI 관통 차단: ${source}`);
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
    if (this.selection.kind !== 'selected') {
      if (enemyId !== null) {
        const enemy = this.enemies.find((e) => e.id === enemyId);
        if (enemy) {
          this.statusMessage = `${enemy.nameKo} (d=${enemy.d.toFixed(2)}) — 먼저 하단 카드를 선택하세요`;
          this.emitSnapshot();
        }
      }
      return false;
    }

    const def = this.selection.definition;
    let target: CastTarget | null = null;
    if (def.targetType === 'single_enemy') {
      target = enemyId !== null ? { kind: 'enemy', enemyId } : null;
    } else if (def.targetType === 'ground_area') {
      target = groundLogical !== null ? { kind: 'ground', x: groundLogical.x, d: groundLogical.d } : null;
    } else if (def.targetType === 'self') {
      // Self-cast is confirmed via the dedicated central self-cast zone.
      target = null;
    }

    return this.tryConfirmCast(target);
  }

  handleSelfCastZoneTap(): boolean {
    if (this.selection.kind !== 'selected' || this.selection.definition.targetType !== 'self') {
      return false;
    }
    return this.tryConfirmCast({ kind: 'self' });
  }

  private tryConfirmCast(target: CastTarget | null): boolean {
    const result = confirmSelectionTarget(this.selection, target, this.mana);
    this.selection = result.nextState;

    if (!result.ok) {
      this.handleCastFailure(result.reason);
      this.emitSnapshot();
      return false;
    }

    // Commit demo cast feedback
    const { command, definition } = result;
    this.mana = Math.max(0, this.mana - definition.manaCost);
    this.castCount += 1;

    let resolvedPos: LogicalPos | null = null;
    if (command.target.kind === 'enemy') {
      const targetEnemyId = command.target.enemyId;
      const enemy = this.enemies.find((e) => e.id === targetEnemyId);
      if (enemy) {
        resolvedPos = { x: enemy.x, d: enemy.d };
        enemy.hitFlashSec = 0.25;
        if (definition.id === 'frost') {
          enemy.slowSec = 3.0;
        }
        enemy.hp = Math.max(8, enemy.hp - 12);
        this.statusMessage = `시전 완료: ${definition.nameKo} → ${enemy.nameKo} (d=${enemy.d.toFixed(2)})`;
      }
    } else if (command.target.kind === 'ground') {
      resolvedPos = { x: command.target.x, d: command.target.d };
      this.statusMessage = `시전 완료: ${definition.nameKo} → 바닥 (${command.target.x.toFixed(2)}, ${command.target.d.toFixed(2)})`;
    } else if (command.target.kind === 'self') {
      this.shield = Math.min(this.maxShield, this.shield + 6);
      this.statusMessage = `시전 완료: ${definition.nameKo} → 실드 ${this.shield}/${this.maxShield}`;
    }

    this.telemetry.record('cast_ok', this.statusMessage);

    const visualEvent: CastVisualEvent = {
      command,
      definition,
      resolvedLogicalPos: resolvedPos,
    };
    for (const listener of this.castListeners) {
      listener(visualEvent);
    }

    this.emitSnapshot();
    return true;
  }

  private handleCastFailure(reason: CastFailReason): void {
    if (reason === 'insufficient_mana' && this.selection.kind === 'selected') {
      const shortage = Math.max(0, this.selection.definition.manaCost - Math.floor(this.mana));
      this.statusMessage = `마나 부족! (${shortage} 더 필요)`;
    } else if (reason === 'invalid_or_dead_target') {
      this.statusMessage = '유효한 타겟을 지정하세요 (자원 미소비)';
    }
    this.telemetry.record('cast_fail', `시전 보류: ${reason}`);
  }

  private emitSnapshot(): void {
    const snap = this.getSnapshot();
    for (const listener of this.snapshotListeners) {
      listener(snap);
    }
  }
}
