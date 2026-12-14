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
import {
  ROOM_MODIFIER_META,
  TICK_RATE,
  buildWavesForRoom,
  isBossArchetype,
  type EnemyEntity,
  type RoomModifierId,
} from '../domain/enemies/EnemyStateMachine.ts';
import type { ArtifactId } from '../domain/equipment/ArtifactCatalog.ts';
import {
  STARTER_RESERVE_EQUIPMENT_IDS,
  createStarterLoadout,
  type EquipmentSlot,
  type EquippedLoadout,
} from '../domain/equipment/EquipmentCatalog.ts';
import type { ComputedPlayerStats } from '../domain/equipment/StatCalculator.ts';
import {
  DEFAULT_BALANCE_CONFIG,
  type AscensionLevel,
  type BalanceConfig,
} from '../domain/run/BalanceConfig.ts';
import {
  QUEST_CATALOG,
  getGuildRank,
  type GuildRankInfo,
  type QuestDefinition,
  type QuestId,
} from '../domain/run/QuestCatalog.ts';
import {
  COMBO_CODEX_CATALOG,
  RunState,
  STAGE_C_ROUTE_GRAPH,
  type ComboId,
  type MysteryEvent,
  type RewardOption,
  type RouteNode,
  type RunTelemetryTotals,
  type ShopArtifactItem,
  type ShopEquipmentItem,
  type ShopItem,
} from '../domain/run/RunState.ts';
import {
  restoreRunState,
  serializeRunState,
  type RunSaveBoundary,
  type RunSaveData,
} from '../domain/run/RunSaveData.ts';
import {
  StarterDeckDraft,
  type StarterDeckDraftState,
} from '../domain/run/StarterDeckDraft.ts';
import {
  INITIAL_SELECTION_STATE,
  cancelSelection,
  selectCardInHand,
  updateSelectionPreview,
  type SelectionState,
} from '../domain/selection/SelectionStateMachine.ts';
import {
  isInSelfCastZone,
  type LogicalPos,
} from '../domain/spatial/BattleProjectionMath.ts';
import {
  RunStatsService,
  type RunStats,
} from '../infrastructure/RunStatsService.ts';
import { SaveService } from '../infrastructure/SaveService.ts';
import {
  SettingsService,
  type UserSettings,
} from '../infrastructure/SettingsService.ts';
import { SoundEffects } from '../infrastructure/SoundEffects.ts';
import { TelemetryLogger } from '../infrastructure/TelemetryLogger.ts';

export type OverlayMode =
  | 'none'
  | 'title'
  | 'prologue'
  | 'rank_up'
  | 'guild_hub'
  | 'quest_board'
  | 'draft'
  | 'deck'
  | 'guide'
  | 'continue'
  | 'pause'
  | 'settings'
  | 'reward'
  | 'route'
  | 'shop'
  | 'event'
  | 'codex'
  | 'equipment'
  | 'result';

export type DeckViewTab = 'draw' | 'discard' | 'all';

export interface GuildRankUpInfo {
  readonly fromRank: GuildRankInfo['rank'];
  readonly toRank: GuildRankInfo['rank'];
  readonly titleKo: string;
  readonly quoteKo: string;
}

export interface PrologueLineSnapshot {
  readonly speakerKo: string;
  readonly roleKo: string;
  readonly textKo: string;
  readonly stepIndex: number;
  readonly totalSteps: number;
}

const PROLOGUE_SEEN_KEY = 'grimcast_prologue_seen_v1';

const PROLOGUE_LINES: readonly { readonly speakerKo: string; readonly roleKo: string; readonly textKo: string }[] = [
  {
    speakerKo: '접수원 리아',
    roleKo: '모험가 길드 안내원',
    textKo: '어서 오세요! 모험가 길드에 처음 등록하러 오신 신입 마법사님이시군요.',
  },
  {
    speakerKo: '접수원 리아',
    roleKo: '모험가 길드 안내원',
    textKo: '최근 붉은 달이 떠오르면서 마왕성의 봉인이 흔들리고 있어요. 왕국 곳곳에서 몬스터 토벌 의뢰가 밀려들고 있답니다.',
  },
  {
    speakerKo: '접수원 리아',
    roleKo: '모험가 길드 안내원',
    textKo: '초급 모험가시니 먼저 [고블린 광산] 같은 기초 의뢰부터 맡아보시는 걸 추천드려요. 의뢰를 완수할수록 길드 랭크가 올라갑니다!',
  },
  {
    speakerKo: '접수원 리아',
    roleKo: '모험가 길드 안내원',
    textKo: '출정 전에는 마법 덱(10장)을 정비하고, 전투에서 얻은 골드와 장비로 마법사님을 강화할 수 있어요. 같은 주문 두 장을 고르면 강력한 합성 마법도 시전된답니다!',
  },
  {
    speakerKo: '접수원 리아',
    roleKo: '모험가 길드 안내원',
    textKo: '자, 이제 의뢰 게시판으로 안내해 드릴게요. 무사히 돌아오시길 길드에서 기다리고 있겠습니다!',
  },
];

export interface SavedRunPreview {
  readonly roomNameKo: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly gold: number;
  readonly deckSize: number;
  readonly roomsCleared: number;
  readonly boundary: RunSaveBoundary;
  readonly recoveredFromBackup: boolean;
}

export interface BattleHudSnapshot {
  readonly hp: number;
  readonly maxHp: number;
  readonly shield: number;
  readonly maxShield: number;
  readonly shieldCap: number;
  readonly mana: number;
  readonly maxMana: number;
  readonly manaRegenPerSec: number;
  readonly gold: number;
  readonly roomNameKo: string;
  readonly currentNodeId: string;
  readonly isBossRoom: boolean;
  readonly isEliteRoom: boolean;
  readonly waveNumber: number;
  readonly totalWaves: number;
  readonly roomStatus: RoomStatus;
  readonly isRunVictory: boolean;
  readonly paused: boolean;
  readonly overlay: OverlayMode;
  readonly lastRunOutcome: 'none' | 'victory' | 'defeated';
  readonly prologueLine: PrologueLineSnapshot | null;
  readonly rankUpInfo: GuildRankUpInfo | null;
  readonly savedRunPreview: SavedRunPreview | null;
  readonly userSettings: UserSettings;
  readonly runStats: RunStats;
  readonly activeQuest: QuestDefinition;
  readonly starterDraft: StarterDeckDraftState | null;
  readonly handSlots: readonly (CardInstance | null)[];
  readonly drawCount: number;
  readonly discardCount: number;
  readonly drawPileIds: readonly string[];
  readonly discardPileIds: readonly string[];
  readonly deckViewTab: DeckViewTab;
  readonly discardCooldownSec: number;
  readonly reflectWindowSec: number;
  readonly focusBuffSec: number;
  readonly basicBoltEnabled: boolean;
  readonly basicBoltCooldownSec: number;
  readonly parryCooldownSec: number;
  readonly bossStatus: {
    readonly nameKo: string;
    readonly hp: number;
    readonly maxHp: number;
    readonly phase: 1 | 2;
  } | null;
  readonly enemyStatuses: readonly {
    readonly id: number;
    readonly x: number;
    readonly d: number;
    readonly frontGuard: boolean;
    readonly stunned: boolean;
    readonly slowed: boolean;
    readonly poisoned: boolean;
    readonly cursed: boolean;
    readonly vulnerable: boolean;
  }[];
  readonly catalog: Readonly<Record<string, CardDefinition>>;
  readonly selection: SelectionState;
  readonly isDraggingCard: boolean;
  readonly isTacticalSlowMo: boolean;
  readonly hoverLogical: LogicalPos | null;
  readonly hoverEnemyId: number | null;
  readonly statusMessage: string;
  readonly manaShortageWarning: string | null;
  readonly config: BalanceConfig;
  readonly summaryStats: BattleSummaryStats;
  readonly runTotals: RunTelemetryTotals;
  readonly deckDefinitionIds: readonly string[];
  readonly equipped: EquippedLoadout;
  readonly inventoryEquipmentIds: readonly string[];
  readonly ownedArtifactIds: readonly ArtifactId[];
  readonly computedStats: ComputedPlayerStats;
  readonly canSwapEquipment: boolean;
  readonly activeRewards: readonly RewardOption[];
  readonly activeEvent: MysteryEvent | null;
  readonly activeShopItems: readonly ShopItem[];
  readonly activeShopEquipment: readonly ShopEquipmentItem[];
  readonly activeShopArtifact: ShopArtifactItem | null;
  readonly shopRemoveUsed: boolean;
  readonly shopHealUsed: boolean;
  readonly routeGraph: readonly RouteNode[];
  readonly clearedNodeIds: readonly string[];
  readonly availableNextNodeIds: readonly string[];
  readonly discoveredCombos: readonly ComboId[];
  readonly runSeed: number;
  readonly roomModifier: RoomModifierId;
  readonly nodeModifiers: Readonly<Record<string, RoomModifierId>>;
  readonly castCount: number;
  readonly uiBlockedCount: number;
}

type SnapshotListener = (snapshot: BattleHudSnapshot) => void;
type EventListener = (event: BattleEvent) => void;

export class BattleController {
  private config: BalanceConfig = { ...DEFAULT_BALANCE_CONFIG };
  private runSeed = 2026;
  private run = new RunState({ seed: this.runSeed, config: this.config });
  private clock = new BattleClock();
  private battle!: BattleState;
  private selection: SelectionState = INITIAL_SELECTION_STATE;
  private isDraggingCard = false;

  private overlay: OverlayMode = 'title';
  private returnOverlay: OverlayMode = 'none';
  private prologueStep = 0;
  private prologueReturnToTitle = false;
  private deckViewTab: DeckViewTab = 'draw';
  private pendingSave: { data: RunSaveData; recoveredFromBackup: boolean } | null = null;
  private userSettings: UserSettings;
  private runStats: RunStats;
  private selectedQuestId: QuestId = 'goblin_mine';
  private starterDraft: StarterDeckDraft | null = null;
  private lobbyEquipped: Record<EquipmentSlot, string | null> = createStarterLoadout();
  private lobbyInventoryIds: string[] = [...STARTER_RESERVE_EQUIPMENT_IDS];
  private isRunVictory = false;
  private lastRunOutcome: 'none' | 'victory' | 'defeated' = 'none';
  private pendingRankUp: GuildRankUpInfo | null = null;
  private hoverLogical: LogicalPos | null = null;
  private hoverEnemyId: number | null = null;
  private statusMessage = 'GRIMCAST — 던전에 입장하거나 저장된 런을 이어서 시작하세요';
  private manaShortageWarning: string | null = null;
  private manaWarningTimerSec = 0;

  private castCount = 0;
  private uiBlockedCount = 0;

  public readonly sound = new SoundEffects();
  private readonly saveService: SaveService;
  private readonly settingsService: SettingsService;
  private readonly runStatsService: RunStatsService;
  private readonly telemetry = new TelemetryLogger();
  private readonly snapshotListeners = new Set<SnapshotListener>();
  private readonly eventListeners = new Set<EventListener>();

  constructor(
    saveService?: SaveService,
    settingsService?: SettingsService,
    runStatsService?: RunStatsService,
  ) {
    this.saveService = saveService ?? new SaveService();
    this.settingsService = settingsService ?? new SettingsService();
    this.runStatsService = runStatsService ?? new RunStatsService();
    this.userSettings = this.settingsService.load();
    this.runStats = this.runStatsService.load();
    this.sound.setVolume(this.userSettings.sfxVolume);
    this.sound.setMuted(this.userSettings.sfxMuted);
    this.sound.setBgmVolume(this.userSettings.bgmVolume);
    this.sound.setBgmMuted(this.userSettings.bgmMuted);
    this.sound.setBgmTrack('title');

    // Prepare 3D dungeon backdrop, then pause on the Main Title Screen
    this.startBattleForCurrentNode();
    this.clock.setPaused(true);
    this.overlay = 'title';
    this.refreshPendingSave();
  }

  private refreshPendingSave(): void {
    const loaded = this.saveService.load();
    if (loaded.status === 'loaded') {
      this.pendingSave = {
        data: loaded.data,
        recoveredFromBackup: loaded.recoveredFromBackup,
      };
      this.statusMessage = loaded.recoveredFromBackup
        ? '백업 저장본(.bak)에서 런을 복구할 수 있습니다'
        : '저장된 런이 있습니다 — 이어하기 또는 새 런 시작';
    } else if (loaded.status === 'corrupt') {
      this.pendingSave = null;
      this.saveService.clear();
      this.statusMessage =
        loaded.reason === 'newer_version'
          ? '상위 버전 저장 데이터 감지 — 새 런으로 시작하세요'
          : '손상된 저장 데이터를 정리했습니다 — 새 런으로 시작하세요';
    } else {
      this.pendingSave = null;
    }
  }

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

  getBattleState(): BattleState {
    return this.battle;
  }

  getRunState(): RunState {
    return this.run;
  }

  getSnapshot(): BattleHudSnapshot {
    const node = this.run.getCurrentNode();
    const computedStats = this.run.getComputedStats();
    let savedRunPreview: SavedRunPreview | null = null;
    if (this.pendingSave) {
      const sData = this.pendingSave.data;
      const savedNode = STAGE_C_ROUTE_GRAPH.find((n) => n.id === sData.run.currentNodeId);
      savedRunPreview = {
        roomNameKo: savedNode?.nameKo ?? sData.run.currentNodeId,
        hp: sData.run.hp,
        maxHp: sData.config.maxHp,
        gold: sData.run.gold,
        deckSize: sData.run.deckDefinitionIds.length,
        roomsCleared: sData.run.totals.roomsCleared,
        boundary: sData.boundary,
        recoveredFromBackup: this.pendingSave.recoveredFromBackup,
      };
    }
    const nodeModifiers: Record<string, RoomModifierId> = {};
    for (const rn of STAGE_C_ROUTE_GRAPH) {
      nodeModifiers[rn.id] = this.run.getModifierForNode(rn.id);
    }

    const bossEntity =
      this.battle.enemies.find((e) => isBossArchetype(e.archetype) && e.alive) ?? null;

    const currentPrologue =
      this.overlay === 'prologue' && PROLOGUE_LINES[this.prologueStep]
        ? {
            speakerKo: PROLOGUE_LINES[this.prologueStep].speakerKo,
            roleKo: PROLOGUE_LINES[this.prologueStep].roleKo,
            textKo: PROLOGUE_LINES[this.prologueStep].textKo,
            stepIndex: this.prologueStep,
            totalSteps: PROLOGUE_LINES.length,
          }
        : null;

    return {
      hp: this.battle.vitals.hp,
      maxHp: this.battle.vitals.maxHp,
      shield: this.battle.vitals.shield,
      maxShield: this.battle.vitals.maxShield,
      shieldCap: this.battle.stats.shieldCap,
      mana: this.battle.mana,
      maxMana: this.config.maxMana,
      manaRegenPerSec: this.battle.getEffectiveManaRegenPerSec(),
      gold: this.run.gold,
      roomNameKo: node.type === 'boss' && bossEntity ? bossEntity.nameKo : node.nameKo,
      currentNodeId: node.id,
      isBossRoom: node.type === 'boss',
      isEliteRoom: node.type === 'elite',
      waveNumber: this.battle.currentWaveIndex + 1,
      totalWaves: this.battle.waves.length,
      roomStatus: this.battle.roomStatus,
      isRunVictory: this.isRunVictory,
      paused: this.clock.isPaused(),
      overlay: this.overlay,
      lastRunOutcome: this.lastRunOutcome,
      prologueLine: currentPrologue,
      rankUpInfo: this.overlay === 'rank_up' ? this.pendingRankUp : null,
      savedRunPreview,
      userSettings: { ...this.userSettings },
      runStats: { ...this.runStats },
      activeQuest:
        QUEST_CATALOG[
          this.overlay === 'guild_hub' || this.overlay === 'quest_board' || this.overlay === 'draft'
            ? this.selectedQuestId
            : this.run.questId
        ],
      starterDraft: this.starterDraft ? this.starterDraft.getState() : null,
      handSlots: this.battle.deck.handSlots,
      drawCount: this.battle.deck.drawPile.length,
      discardCount: this.battle.deck.discardPile.length,
      drawPileIds: this.battle.deck.drawPile.map((c) => c.definitionId),
      discardPileIds: this.battle.deck.discardPile.map((c) => c.definitionId),
      deckViewTab: this.deckViewTab,
      discardCooldownSec: this.battle.discardCooldownTicks / TICK_RATE,
      reflectWindowSec: this.battle.reflectWindowTicks / TICK_RATE,
      focusBuffSec: this.battle.focusBuffTicks / TICK_RATE,
      basicBoltEnabled: this.config.basicBoltEnabled,
      basicBoltCooldownSec: this.battle.basicBoltCooldownTicks / TICK_RATE,
      parryCooldownSec: this.battle.parryCooldownTicks / TICK_RATE,
      bossStatus: bossEntity
        ? {
            nameKo: bossEntity.nameKo,
            hp: bossEntity.hp,
            maxHp: bossEntity.maxHp,
            phase: bossEntity.bossPhase,
          }
        : null,
      enemyStatuses: this.battle.enemies
        .filter((e) => e.alive)
        .map((e) => ({
          id: e.id,
          x: e.x,
          d: e.d,
          frontGuard: e.frontGuard,
          stunned: e.stunRemainingTicks > 0,
          slowed: e.slowRemainingTicks > 0,
          poisoned: e.poisonRemainingTicks > 0,
          cursed: e.curseRemainingTicks > 0,
          vulnerable: e.vulnerableRemainingTicks > 0,
        })),
      catalog: this.battle.catalog,
      selection: this.selection,
      isDraggingCard: this.isDraggingCard,
      isTacticalSlowMo:
        this.overlay === 'none' &&
        !this.clock.isPaused() &&
        this.battle.roomStatus === 'active' &&
        (this.selection.kind === 'selected' || this.isDraggingCard),
      hoverLogical: this.hoverLogical,
      hoverEnemyId: this.hoverEnemyId,
      statusMessage: this.statusMessage,
      manaShortageWarning: this.manaShortageWarning,
      config: this.config,
      summaryStats: this.battle.getSummaryStats(),
      runTotals: { ...this.run.totals },
      deckDefinitionIds: [...this.run.deckDefinitionIds],
      equipped: { ...this.run.equipped },
      inventoryEquipmentIds: [...this.run.inventoryEquipmentIds],
      ownedArtifactIds: [...this.run.ownedArtifactIds],
      computedStats,
      canSwapEquipment:
        this.battle.roomStatus !== 'active' ||
        this.overlay === 'guild_hub' ||
        this.returnOverlay === 'guild_hub',
      activeRewards: this.run.activeRewards,
      activeEvent: this.run.activeEvent,
      activeShopItems: this.run.activeShopItems,
      activeShopEquipment: this.run.activeShopEquipment,
      activeShopArtifact: this.run.activeShopArtifact,
      shopRemoveUsed: this.run.shopRemoveUsed,
      shopHealUsed: this.run.shopHealUsed,
      routeGraph: STAGE_C_ROUTE_GRAPH,
      clearedNodeIds: [...this.run.clearedNodeIds],
      availableNextNodeIds: this.run.getAvailableNextNodes().map((n) => n.id),
      discoveredCombos: Array.from(this.run.discoveredCombos),
      runSeed: this.overlay === 'draft' ? this.runSeed : this.run.seed,
      roomModifier: this.battle.roomModifier,
      nodeModifiers,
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
    const prevReflectTenth = Math.ceil((this.battle.reflectWindowTicks / TICK_RATE) * 10);
    const prevFocusTenth = Math.ceil((this.battle.focusBuffTicks / TICK_RATE) * 10);
    const prevParryTenth = Math.ceil((this.battle.parryCooldownTicks / TICK_RATE) * 10);

    const isAimingSlowMo =
      this.overlay === 'none' &&
      this.battle.roomStatus === 'active' &&
      (this.selection.kind === 'selected' || this.isDraggingCard);
    const effectiveDtSec = isAimingSlowMo ? dtSec * 0.35 : dtSec;

    const { steps } = this.clock.advance(effectiveDtSec, () => {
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
        Math.ceil((this.battle.reflectWindowTicks / TICK_RATE) * 10) !== prevReflectTenth ||
        Math.ceil((this.battle.focusBuffTicks / TICK_RATE) * 10) !== prevFocusTenth ||
        Math.ceil((this.battle.parryCooldownTicks / TICK_RATE) * 10) !== prevParryTenth)
    ) {
      dirty = true;
    }

    if (
      this.selection.kind === 'selected' &&
      this.selection.selectedInstanceIds.some((id) => this.battle.deck.findHandSlotIndex(id) === -1)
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
    if (this.clock.isPaused() || this.battle.roomStatus !== 'active' || this.overlay !== 'none') {
      return;
    }

    const slotIdx = this.battle.deck.findHandSlotIndex(instanceId);
    if (slotIdx === -1) return;
    const instance = this.battle.deck.handSlots[slotIdx]!;
    const def = this.battle.catalog[instance.definitionId];
    if (!def) return;

    const handLookup = (id: number) => {
      const idx = this.battle.deck.findHandSlotIndex(id);
      if (idx === -1) return null;
      const inst = this.battle.deck.handSlots[idx]!;
      return { instance: inst, definition: this.battle.catalog[inst.definitionId] };
    };

    this.selection = selectCardInHand(
      this.selection,
      instance,
      def,
      this.battle.catalog,
      handLookup,
    );
    this.sound.playSelect();

    if (this.selection.kind === 'idle') {
      this.statusMessage = '선택 취소됨';
    } else {
      this.updateStatusForActiveSelection(false);
      this.refreshSelectionPreviewFromHover();
    }

    this.emitSnapshot();
  }

  handleHandSlotHotkey(slotIndex: number): void {
    if (this.clock.isPaused() || this.battle.roomStatus !== 'active' || this.overlay !== 'none') {
      return;
    }
    if (slotIndex < 0 || slotIndex >= this.battle.deck.handSlots.length) return;
    const card = this.battle.deck.handSlots[slotIndex];
    if (!card) return;
    this.handleCardTap(card.instanceId);
  }

  beginCardDrag(instanceId: number): boolean {
    this.sound.unlock();
    if (this.clock.isPaused() || this.battle.roomStatus !== 'active' || this.overlay !== 'none') {
      return false;
    }

    const slotIdx = this.battle.deck.findHandSlotIndex(instanceId);
    if (slotIdx === -1) return false;
    const instance = this.battle.deck.handSlots[slotIdx]!;
    const def = this.battle.catalog[instance.definitionId];
    if (!def) return false;

    const keepFusion =
      this.selection.kind === 'selected' &&
      this.selection.isFusion &&
      this.selection.selectedInstanceIds.includes(instanceId);

    if (!keepFusion) {
      this.selection = {
        kind: 'selected',
        instanceId: instance.instanceId,
        selectedInstanceIds: [instance.instanceId],
        definition: def,
        isFusion: false,
        previewTarget: null,
      };
    }

    this.isDraggingCard = true;
    this.sound.playSelect();
    this.updateStatusForActiveSelection(true);
    this.refreshSelectionPreviewFromHover();
    this.emitSnapshot();
    return true;
  }

  endCardDragCancel(reasonMessage = '드래그 취소됨'): void {
    if (!this.isDraggingCard && this.selection.kind === 'idle') return;
    this.isDraggingCard = false;
    this.selection = INITIAL_SELECTION_STATE;
    this.statusMessage = reasonMessage;
    this.emitSnapshot();
  }

  commitCardDrag(groundLogical: LogicalPos | null, enemyId: number | null): boolean {
    this.isDraggingCard = false;
    if (this.clock.isPaused() || this.battle.roomStatus !== 'active' || this.overlay !== 'none') {
      this.selection = INITIAL_SELECTION_STATE;
      this.emitSnapshot();
      return false;
    }
    return this.tryCastSelectedAt(groundLogical, enemyId, true);
  }

  private updateStatusForActiveSelection(isDrag: boolean): void {
    if (this.selection.kind !== 'selected') return;
    const activeDef = this.selection.definition;
    const shortage = Math.max(0, activeDef.manaCost - Math.floor(this.battle.mana));
    if (shortage > 0) {
      this.setManaShortage(`마나 ${shortage} 부족 (비용 ${activeDef.manaCost})`);
    } else {
      this.manaShortageWarning = null;
    }

    if (this.selection.isFusion) {
      this.statusMessage = isDrag
        ? `★ 합성 드래그: ${activeDef.nameKo} (비용 ${activeDef.manaCost}) — 바닥에 드롭해 광역 시전`
        : `★ 합성 준비: ${activeDef.nameKo} (비용 ${activeDef.manaCost}) — 바닥을 클릭/드롭해 광역 시전`;
    } else if (activeDef.targetType === 'self') {
      this.statusMessage = isDrag
        ? `[${activeDef.nameKo}] 내 바로 앞쪽 파란 방어 영역에 드롭하세요`
        : `[${activeDef.nameKo}] 내 바로 앞쪽 파란 방어 영역을 클릭/드롭해 시전`;
    } else if (activeDef.targetType === 'ground_area' || activeDef.targetType === 'enemy_or_ground') {
      this.statusMessage = isDrag
        ? `[${activeDef.nameKo}] 원하는 바닥 지점에 드롭해 시전 (R=${activeDef.areaRadius.toFixed(2)})`
        : `[${activeDef.nameKo}] 원하는 바닥 지점을 클릭해 시전 (R=${activeDef.areaRadius.toFixed(2)})`;
    } else {
      this.statusMessage = `[${activeDef.nameKo}] 적을 클릭해 시전`;
    }
  }

  private refreshSelectionPreviewFromHover(): void {
    if (this.selection.kind !== 'selected') return;
    const targetType = this.selection.definition.targetType;
    const preview = this.resolveTargetForSelection(
      targetType,
      this.hoverLogical,
      this.hoverEnemyId,
    );
    this.selection = updateSelectionPreview(this.selection, preview);
  }

  private resolveTargetForSelection(
    targetType: CardDefinition['targetType'],
    groundLogical: LogicalPos | null,
    enemyId: number | null,
  ): CastTarget | null {
    if (targetType === 'single_enemy') {
      return enemyId !== null ? { kind: 'enemy', enemyId } : null;
    }
    if (targetType === 'ground_area') {
      return groundLogical !== null
        ? { kind: 'ground', x: groundLogical.x, d: groundLogical.d }
        : null;
    }
    if (targetType === 'enemy_or_ground') {
      if (groundLogical !== null) {
        return { kind: 'ground', x: groundLogical.x, d: groundLogical.d };
      }
      if (enemyId !== null) {
        const enemy = this.battle.enemies.find((e) => e.id === enemyId && e.alive);
        if (enemy) return { kind: 'ground', x: enemy.x, d: enemy.d };
      }
      return null;
    }
    if (targetType === 'self') {
      return isInSelfCastZone(groundLogical) ? { kind: 'self' } : null;
    }
    return null;
  }

  handleDiscardSelected(): void {
    this.sound.unlock();
    if (this.clock.isPaused() || this.battle.roomStatus !== 'active') return;
    if (this.selection.kind !== 'selected') {
      this.statusMessage = '버릴 카드를 먼저 선택하세요';
      this.emitSnapshot();
      return;
    }
    // Discard is disabled during fusion selection per design doc
    if (this.selection.isFusion) {
      this.statusMessage = '합성 준비 중에는 버릴 수 없습니다 (먼저 선택 해제)';
      this.emitSnapshot();
      return;
    }

    const instanceId = this.selection.instanceId;
    this.battle.enqueueCommand({ kind: 'discard', instanceId });
    this.selection = INITIAL_SELECTION_STATE;
    this.isDraggingCard = false;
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
    if (
      this.overlay === 'pause' ||
      this.overlay === 'settings' ||
      this.overlay === 'codex' ||
      this.overlay === 'equipment' ||
      this.overlay === 'guide'
    ) {
      this.resumeBattle();
      return;
    }
    if (this.selection.kind === 'idle' && !this.isDraggingCard) return;
    this.isDraggingCard = false;
    this.selection = cancelSelection();
    this.statusMessage = '선택 취소됨';
    this.emitSnapshot();
  }

  handleBattlefieldHover(groundLogical: LogicalPos | null, enemyId: number | null): void {
    this.hoverLogical = groundLogical;
    this.hoverEnemyId = enemyId;

    if (this.selection.kind === 'selected') {
      this.refreshSelectionPreviewFromHover();
    }

    this.emitSnapshot();
  }

  getEnemyProjectiles() {
    return this.battle.enemyProjectiles;
  }

  handleProjectileDeflect(projectileId: number): boolean {
    this.sound.unlock();
    if (this.clock.isPaused() || this.battle.roomStatus !== 'active' || this.overlay !== 'none') {
      return false;
    }
    this.battle.enqueueCommand({ kind: 'deflect_projectile', projectileId });
    this.emitSnapshot();
    return true;
  }

  handleBattlefieldTap(groundLogical: LogicalPos | null, enemyId: number | null): boolean {
    this.sound.unlock();
    if (this.clock.isPaused() || this.battle.roomStatus !== 'active' || this.overlay !== 'none') {
      return false;
    }
    if (this.selection.kind === 'idle') {
      if (enemyId !== null) {
        this.battle.enqueueCommand({ kind: 'active_strike', enemyId });
        this.sound.playSelect();
        this.emitSnapshot();
        return true;
      }
      return false;
    }
    return this.tryCastSelectedAt(groundLogical, enemyId, false);
  }

  private tryCastSelectedAt(
    groundLogical: LogicalPos | null,
    enemyId: number | null,
    fromDrag: boolean,
  ): boolean {
    if (this.selection.kind !== 'selected') return false;

    const def = this.selection.definition;
    const target = this.resolveTargetForSelection(def.targetType, groundLogical, enemyId);

    if (!target) {
      if (def.targetType === 'self') {
        this.statusMessage = fromDrag
          ? '내 앞쪽 파란 방어 영역에 드롭해야 시전됩니다 (취소됨)'
          : '내 앞쪽 파란 방어 영역을 클릭해 시전하세요 (자원 미소비)';
      } else if (def.targetType === 'ground_area' || def.targetType === 'enemy_or_ground') {
        this.statusMessage = fromDrag
          ? '전장 바닥 위에 드롭해야 시전됩니다 (취소됨)'
          : '전장 바닥을 클릭해 시전하세요 (자원 미소비)';
      } else {
        this.statusMessage = '유효한 적을 클릭하세요 (자원 미소비)';
      }
      if (fromDrag) {
        this.selection = INITIAL_SELECTION_STATE;
      }
      this.emitSnapshot();
      return false;
    }

    if (this.battle.mana < def.manaCost) {
      const shortage = Math.max(1, Math.ceil(def.manaCost - this.battle.mana));
      this.setManaShortage(`마나 ${shortage} 부족!`);
      if (fromDrag) {
        this.selection = INITIAL_SELECTION_STATE;
      }
      this.emitSnapshot();
      return false;
    }

    this.battle.enqueueCommand({
      kind: 'cast',
      command: {
        selectedInstanceIds: [...this.selection.selectedInstanceIds],
        target,
      },
    });
    this.selection = INITIAL_SELECTION_STATE;
    this.isDraggingCard = false;
    this.emitSnapshot();
    return true;
  }

  handleQuickParry(): void {
    this.sound.unlock();
    if (this.clock.isPaused() || this.battle.roomStatus !== 'active' || this.overlay !== 'none') {
      return;
    }
    this.battle.enqueueCommand({ kind: 'quick_parry' });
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
        selectedInstanceIds: [...this.selection.selectedInstanceIds],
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

  // ---- Save & Continue (D-M4) ----

  private hasSeenPrologue(): boolean {
    try {
      return typeof globalThis.localStorage !== 'undefined' &&
        globalThis.localStorage.getItem(PROLOGUE_SEEN_KEY) === '1';
    } catch {
      return false;
    }
  }

  private markPrologueSeen(): void {
    try {
      if (typeof globalThis.localStorage !== 'undefined') {
        globalThis.localStorage.setItem(PROLOGUE_SEEN_KEY, '1');
      }
    } catch {
      // ignore storage quota / privacy errors
    }
  }

  enterNewRunFromTitle(): void {
    this.sound.unlock();
    this.sound.playSelect();
    this.pendingSave = null;
    this.saveService.clear();
    if (!this.hasSeenPrologue()) {
      this.clock.setPaused(true);
      this.prologueStep = 0;
      this.prologueReturnToTitle = false;
      this.overlay = 'prologue';
      this.statusMessage = '📜 모험가 길드 접수원 리아의 안내';
      this.emitSnapshot();
      return;
    }
    this.openGuildHub();
  }

  replayPrologue(): void {
    this.sound.unlock();
    this.sound.playSelect();
    this.clock.setPaused(true);
    this.prologueStep = 0;
    this.prologueReturnToTitle = true;
    this.overlay = 'prologue';
    this.statusMessage = '📜 모험가 길드 프롤로그 다시보기';
    this.emitSnapshot();
  }

  advancePrologue(): void {
    if (this.overlay !== 'prologue') return;
    this.sound.unlock();
    this.sound.playSelect();
    if (this.prologueStep + 1 < PROLOGUE_LINES.length) {
      this.prologueStep += 1;
      this.emitSnapshot();
      return;
    }
    this.finishPrologue();
  }

  skipPrologue(): void {
    if (this.overlay !== 'prologue') return;
    this.sound.unlock();
    this.sound.playSelect();
    this.finishPrologue();
  }

  private finishPrologue(): void {
    this.markPrologueSeen();
    if (this.prologueReturnToTitle) {
      this.prologueReturnToTitle = false;
      this.overlay = 'title';
      this.emitSnapshot();
      return;
    }
    this.openGuildHub();
  }

  openGuildHub(): void {
    this.clock.setPaused(true);
    if (!this.starterDraft) {
      this.runSeed = ((Date.now() & 0xffff) ^ Math.floor(Math.random() * 0x7fffff)) + 1;
      this.starterDraft = new StarterDeckDraft(this.runSeed);
    }
    this.run.equipped = { ...this.lobbyEquipped };
    this.run.inventoryEquipmentIds = [...this.lobbyInventoryIds];
    this.selection = INITIAL_SELECTION_STATE;
    this.isDraggingCard = false;
    this.returnOverlay = 'none';
    if (this.pendingRankUp) {
      this.sound.playVictory();
      this.overlay = 'rank_up';
      this.statusMessage = `🏅 길드 ${this.pendingRankUp.toRank}랭크 승급 축하!`;
      this.emitSnapshot();
      return;
    }
    this.overlay = 'guild_hub';
    this.statusMessage = '🏰 왕도 모험가 길드 — 의뢰·덱·장비를 정비하고 출정하세요';
    this.emitSnapshot();
  }

  dismissRankUp(): void {
    this.sound.unlock();
    this.sound.playSelect();
    this.pendingRankUp = null;
    this.overlay = 'guild_hub';
    this.statusMessage = '🏰 왕도 모험가 길드 — 의뢰·덱·장비를 정비하고 출정하세요';
    this.emitSnapshot();
  }

  openQuestBoard(): void {
    this.sound.unlock();
    this.sound.playSelect();
    this.clock.setPaused(true);
    this.returnOverlay = 'guild_hub';
    this.overlay = 'quest_board';
    this.statusMessage = '📜 모험가 길드 의뢰 게시판 — 수행할 토벌 의뢰를 선택하세요';
    this.emitSnapshot();
  }

  openStarterDraft(): void {
    this.sound.unlock();
    this.sound.playSelect();
    this.clock.setPaused(true);
    if (!this.starterDraft) {
      this.runSeed = ((Date.now() & 0xffff) ^ Math.floor(Math.random() * 0x7fffff)) + 1;
      this.starterDraft = new StarterDeckDraft(this.runSeed);
    }
    this.selection = INITIAL_SELECTION_STATE;
    this.isDraggingCard = false;
    this.returnOverlay = 'guild_hub';
    this.overlay = 'draft';
    this.statusMessage = '🃏 출발 마법 덱 구성 — 전체 리롤(3회) 또는 카드 탭 후 3택1 교체(3회)';
    this.emitSnapshot();
  }

  launchRunFromGuildHub(): void {
    this.sound.unlock();
    this.sound.playSelect();
    if (!this.starterDraft) {
      this.runSeed = ((Date.now() & 0xffff) ^ Math.floor(Math.random() * 0x7fffff)) + 1;
      this.starterDraft = new StarterDeckDraft(this.runSeed);
    }
    const deckIds = this.starterDraft.getState().deckDefinitionIds;
    this.starterDraft = null;
    this.startNewRun(deckIds, this.runSeed);
  }

  rerollStarterDraft(): void {
    if (!this.starterDraft || this.overlay !== 'draft') return;
    if (this.starterDraft.rerollAll()) {
      this.sound.playSelect();
      this.emitSnapshot();
    }
  }

  setAscensionLevel(level: AscensionLevel): void {
    if ((this.config.ascensionLevel ?? 0) === level) return;
    this.config = { ...this.config, ascensionLevel: level };
    this.sound.playSelect();
    this.emitSnapshot();
  }

  applyDraftSeed(seedText: string): void {
    if (this.overlay !== 'draft') return;
    const trimmed = seedText.trim();
    if (!trimmed) return;
    const parsed = Number.parseInt(trimmed.replace(/^#/, ''), 10);
    let nextSeed: number;
    if (Number.isFinite(parsed) && parsed > 0) {
      nextSeed = parsed & 0x7fffffff;
    } else {
      let h = 2166136261;
      for (let i = 0; i < trimmed.length; i++) {
        h = Math.imul(h ^ trimmed.charCodeAt(i), 16777619) >>> 0;
      }
      nextSeed = (h & 0x7fffffff) || 1;
    }
    this.runSeed = nextSeed;
    this.starterDraft = new StarterDeckDraft(this.runSeed);
    this.sound.playSelect();
    this.statusMessage = `🎲 커스텀 시드 #${this.runSeed} 적용!`;
    this.emitSnapshot();
  }

  selectDraftSlot(slotIndex: number): void {
    if (!this.starterDraft || this.overlay !== 'draft') return;
    if (this.starterDraft.selectSlotForSwap(slotIndex)) {
      this.sound.playSelect();
      this.emitSnapshot();
    }
  }

  cancelDraftSwap(): void {
    if (!this.starterDraft || this.overlay !== 'draft') return;
    this.starterDraft.cancelSwapSelection();
    this.emitSnapshot();
  }

  applyDraftSwap(candidateId: string): void {
    if (!this.starterDraft || this.overlay !== 'draft') return;
    if (this.starterDraft.applySwapChoice(candidateId)) {
      this.sound.playCombo();
      this.emitSnapshot();
    }
  }

  selectQuest(questId: QuestId): void {
    if (!QUEST_CATALOG[questId]) return;
    this.selectedQuestId = questId;
    this.sound.playSelect();
    this.emitSnapshot();
  }

  confirmStarterDraft(): void {
    if (!this.starterDraft || this.overlay !== 'draft') return;
    this.sound.playSelect();
    const deckIds = this.starterDraft.getState().deckDefinitionIds;
    this.starterDraft = null;
    this.startNewRun(deckIds, this.runSeed);
  }

  returnToTitle(): void {
    this.clock.setPaused(true);
    this.starterDraft = null;
    this.selection = INITIAL_SELECTION_STATE;
    this.isDraggingCard = false;
    this.returnOverlay = 'none';
    this.overlay = 'title';
    this.refreshPendingSave();
    this.emitSnapshot();
  }

  continueSavedRun(): boolean {
    this.sound.unlock();
    if (!this.pendingSave) return false;
    const { data, recoveredFromBackup } = this.pendingSave;
    this.pendingSave = null;

    this.config = { ...data.config };
    this.runSeed = data.run.seed;
    this.run = restoreRunState(data);
    this.isRunVictory = false;

    // Prepare idle cleared BattleState reflecting restored HP & stats for HUD backdrop
    this.clock = new BattleClock();
    this.clock.setPaused(true);
    this.battle = new BattleState({
      config: this.config,
      stats: this.run.getComputedStats(),
      artifactIds: this.run.ownedArtifactIds,
      seed: this.runSeed + this.run.clearedNodeIds.length * 37,
      waves: buildWavesForRoom('room_1', this.run.seed, 'none'),
      deckDefinitionIds: this.run.deckDefinitionIds,
      initialHp: this.run.hp,
    });
    this.battle.roomStatus = 'cleared';
    this.selection = INITIAL_SELECTION_STATE;
    this.isDraggingCard = false;
    this.returnOverlay = 'none';
    this.overlay = data.boundary;
    this.sound.playSelect();
    this.statusMessage = recoveredFromBackup
      ? '💾 백업(.bak)에서 마지막 방 경계로 복구했습니다'
      : `💾 저장된 런 재개 (${this.run.getCurrentNode().nameKo})`;
    this.emitSnapshot();
    return true;
  }

  discardSavedRunAndStartNew(): void {
    this.enterNewRunFromTitle();
  }

  private persistAtSafeBoundary(boundary: RunSaveBoundary): void {
    const payload = serializeRunState(this.run, boundary);
    this.saveService.save(payload);
  }

  // ---- Run Loop Actions (Reward / Route / Shop / Codex) ----

  pickRewardOption(optionId: string): void {
    if (!this.run.pickReward(optionId)) return;
    this.overlay = 'route';
    this.persistAtSafeBoundary('route');
    this.statusMessage = '💾 자동 저장됨 — 다음 이동할 방을 선택하세요';
    this.emitSnapshot();
  }

  skipReward(): void {
    this.run.skipReward();
    this.overlay = 'route';
    this.persistAtSafeBoundary('route');
    this.statusMessage = '💾 자동 저장됨 — 보상을 건너뛰고 경로를 선택합니다';
    this.emitSnapshot();
  }

  selectNextRouteNode(nodeId: string): void {
    const node = this.run.moveToNode(nodeId);
    if (!node) return;

    if (node.type === 'shop') {
      this.clock.setPaused(true);
      this.overlay = 'shop';
      this.persistAtSafeBoundary('shop');
      this.statusMessage = `💾 ${node.nameKo} 입장 — 골드 ${this.run.gold}G`;
      this.emitSnapshot();
      return;
    }

    if (node.type === 'rest') {
      this.clock.setPaused(true);
      this.overlay = 'route';
      this.persistAtSafeBoundary('route');
      this.statusMessage = `💾 모닥불 휴식! HP +30 회복 (현재 ${this.run.hp}/${this.run.maxHp})`;
      this.emitSnapshot();
      return;
    }

    if (node.type === 'event') {
      this.clock.setPaused(true);
      this.overlay = 'event';
      this.sound.playSelect();
      this.statusMessage = `❓ ${node.nameKo} — 선택지를 고르세요`;
      this.emitSnapshot();
      return;
    }

    this.startBattleForCurrentNode();
    this.emitSnapshot();
  }

  pickEventChoice(choiceId: string): void {
    const res = this.run.resolveEventChoice(choiceId);
    if (!res.ok) {
      this.statusMessage = res.messageKo;
      this.emitSnapshot();
      return;
    }
    this.battle.vitals.hp = this.run.hp;
    this.sound.playHeal();
    this.overlay = 'route';
    this.persistAtSafeBoundary('route');
    this.statusMessage = `💾 ${res.messageKo}`;
    this.emitSnapshot();
  }

  buyShopCard(itemId: string): void {
    if (this.run.buyShopCard(itemId)) {
      this.sound.playSelect();
      this.persistAtSafeBoundary('shop');
      this.emitSnapshot();
    }
  }

  buyShopEquipment(shopEquipId: string): void {
    if (this.run.buyShopEquipment(shopEquipId)) {
      this.sound.playShield();
      this.persistAtSafeBoundary('shop');
      this.statusMessage = '장비 구입 완료! 다음 전투 방 시작 시 최대 실드·능력치가 반영됩니다';
      this.emitSnapshot();
    }
  }

  buyShopArtifact(shopArtifactId: string): void {
    if (this.run.buyShopArtifact(shopArtifactId)) {
      this.sound.playShield();
      this.persistAtSafeBoundary('shop');
      this.statusMessage = '✨ 아티팩트 획득! 다음 전투부터 조건부 시너지가 발동합니다';
      this.emitSnapshot();
    }
  }

  equipFromInventory(equipmentId: string): boolean {
    const inGuildHub = this.overlay === 'guild_hub' || this.returnOverlay === 'guild_hub';
    const isSafe = inGuildHub || this.battle.roomStatus !== 'active';
    if (!this.run.equipItem(equipmentId, isSafe)) {
      this.statusMessage = isSafe
        ? '장착할 수 없는 장비입니다'
        : '전투 중에는 장비를 교체할 수 없습니다 (방 사이 안전 구간에서 교체)';
      this.emitSnapshot();
      return false;
    }
    this.sound.playSelect();
    if (inGuildHub) {
      this.lobbyEquipped = { ...this.run.equipped };
      this.lobbyInventoryIds = [...this.run.inventoryEquipmentIds];
      this.statusMessage = '출발 장비 교체 완료! 출정 시 즉시 적용됩니다';
      this.emitSnapshot();
      return true;
    }
    const boundary: RunSaveBoundary =
      this.returnOverlay === 'shop' ? 'shop' : this.returnOverlay === 'reward' ? 'reward' : 'route';
    this.persistAtSafeBoundary(boundary);
    this.statusMessage = '장비 교체 완료! (다음 전투 방 진입 시 반영)';
    this.emitSnapshot();
    return true;
  }

  removeShopCard(deckIndex: number): void {
    if (this.run.removeCardAtShop(deckIndex)) {
      this.sound.playSelect();
      this.persistAtSafeBoundary('shop');
      this.emitSnapshot();
    }
  }

  buyShopHeal(): void {
    if (this.run.buyShopHeal()) {
      this.sound.playShield();
      this.persistAtSafeBoundary('shop');
      this.emitSnapshot();
    }
  }

  leaveShop(): void {
    this.run.leaveShop();
    this.overlay = 'route';
    this.persistAtSafeBoundary('route');
    this.statusMessage = '💾 상점을 나섰습니다 — 다음 방을 선택하세요';
    this.emitSnapshot();
  }

  openDeckModal(tab: DeckViewTab = 'draw'): void {
    if (this.overlay === 'title' || this.overlay === 'draft') return;
    if (this.overlay !== 'deck' && this.overlay !== 'codex' && this.overlay !== 'equipment') {
      this.returnOverlay = this.overlay;
    }
    this.deckViewTab = tab;
    this.clock.setPaused(true);
    this.overlay = 'deck';
    this.sound.playSelect();
    this.emitSnapshot();
  }

  setDeckViewTab(tab: DeckViewTab): void {
    if (this.deckViewTab === tab) return;
    this.deckViewTab = tab;
    this.sound.playSelect();
    this.emitSnapshot();
  }

  openCodexModal(): void {
    if (this.overlay !== 'codex' && this.overlay !== 'equipment') {
      this.returnOverlay = this.overlay;
    }
    this.clock.setPaused(true);
    this.overlay = 'codex';
    this.emitSnapshot();
  }

  openEquipmentModal(): void {
    if (this.overlay !== 'equipment' && this.overlay !== 'codex') {
      this.returnOverlay = this.overlay;
    }
    this.clock.setPaused(true);
    this.overlay = 'equipment';
    this.emitSnapshot();
  }

  openPauseMenu(reason?: string): void {
    if (this.overlay !== 'none' || this.battle.roomStatus !== 'active') return;
    this.clock.setPaused(true);
    this.returnOverlay = 'none';
    this.overlay = 'pause';
    if (reason) this.statusMessage = reason;
    this.emitSnapshot();
  }

  openGuideModal(): void {
    if (this.overlay !== 'guide') {
      this.returnOverlay = this.overlay;
    }
    this.clock.setPaused(true);
    this.overlay = 'guide';
    this.emitSnapshot();
  }

  openSettingsModal(): void {
    if (this.overlay !== 'settings') {
      this.returnOverlay = this.overlay;
    }
    this.clock.setPaused(true);
    this.overlay = 'settings';
    this.emitSnapshot();
  }

  updateUserSettings(partial: Partial<UserSettings>): void {
    this.sound.unlock();
    this.userSettings = {
      ...this.userSettings,
      ...partial,
      sfxVolume:
        partial.sfxVolume !== undefined
          ? Math.max(0, Math.min(1, partial.sfxVolume))
          : this.userSettings.sfxVolume,
      bgmVolume:
        partial.bgmVolume !== undefined
          ? Math.max(0, Math.min(1, partial.bgmVolume))
          : this.userSettings.bgmVolume,
    };
    this.sound.setVolume(this.userSettings.sfxVolume);
    this.sound.setMuted(this.userSettings.sfxMuted);
    this.sound.setBgmVolume(this.userSettings.bgmVolume);
    this.sound.setBgmMuted(this.userSettings.bgmMuted);
    this.settingsService.save(this.userSettings);
    this.emitSnapshot();
  }

  resumeBattle(): void {
    if (this.returnOverlay === 'title') {
      this.overlay = 'title';
      this.returnOverlay = 'none';
      this.clock.setPaused(true);
    } else if (this.returnOverlay === 'guild_hub') {
      this.overlay = 'guild_hub';
      this.returnOverlay = 'none';
      this.clock.setPaused(true);
    } else if (this.battle.roomStatus !== 'active') {
      if (
        this.returnOverlay === 'shop' ||
        this.returnOverlay === 'reward' ||
        this.returnOverlay === 'route'
      ) {
        this.overlay = this.returnOverlay;
      } else {
        this.overlay = this.isRunVictory || this.battle.roomStatus === 'defeated' ? 'result' : 'route';
      }
      this.returnOverlay = 'none';
    } else {
      this.overlay = 'none';
      this.returnOverlay = 'none';
      this.clock.setPaused(false);
    }
    this.emitSnapshot();
  }

  updateBalanceConfigAndRestart(partial: Partial<BalanceConfig>): void {
    this.config = { ...this.config, ...partial };
    this.startNewRun();
  }

  startNewRun(deckDefinitionIds?: readonly string[], fixedSeed?: number): void {
    this.pendingSave = null;
    this.saveService.clear();
    this.runSeed =
      fixedSeed ?? (((Date.now() & 0xffff) ^ Math.floor(Math.random() * 0x7fffff)) + 1);
    this.run = new RunState({
      seed: this.runSeed,
      config: this.config,
      deckDefinitionIds,
      questId: this.selectedQuestId,
      initialEquipped: this.lobbyEquipped,
      initialInventoryEquipmentIds: this.lobbyInventoryIds,
    });
    this.isRunVictory = false;
    this.startBattleForCurrentNode();
    this.emitSnapshot();
  }

  private startBattleForCurrentNode(): void {
    const node = this.run.getCurrentNode();
    const modifier = this.run.getModifierForNode(node.id);
    const asc = this.config.ascensionLevel ?? 0;
    const quest = QUEST_CATALOG[this.run.questId];
    let waveKey = node.waveKey ?? 'room_1';
    let waveSeed = this.run.seed;
    if (node.type === 'boss') {
      waveKey = quest.bossWaveKey;
      if (quest.bossSeedMod3 !== null) {
        const rem = ((waveSeed % 3) + 3) % 3;
        const delta = (quest.bossSeedMod3 - rem + 3) % 3;
        waveSeed += delta;
      }
    }
    const waves = buildWavesForRoom(waveKey, waveSeed, modifier, asc);
    this.clock = new BattleClock();
    this.battle = new BattleState({
      config: this.config,
      stats: this.run.getComputedStats(),
      artifactIds: this.run.ownedArtifactIds,
      seed: this.run.seed + this.run.clearedNodeIds.length * 37,
      waves,
      roomModifier: modifier,
      deckDefinitionIds: this.run.deckDefinitionIds,
      initialHp: this.run.hp,
    });
    this.selection = INITIAL_SELECTION_STATE;
    this.isDraggingCard = false;
    this.overlay = 'none';
    this.returnOverlay = 'none';
    this.manaShortageWarning = null;
    const modMeta = ROOM_MODIFIER_META[modifier];
    const modSuffix = modifier !== 'none' ? ` · ${modMeta.labelKo} (${modMeta.shortDescKo})` : '';
    this.statusMessage =
      node.type === 'boss'
        ? `보스전! [${quest.targetBossNameKo}] 출현`
        : `${node.nameKo} 입장${modSuffix}`;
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
        this.run.totals.cardsCast += 1;
        if (evt.isFusion) this.run.totals.fusionsCast += 1;
        this.manaShortageWarning = null;
        if (evt.isFusion || evt.definition.id === 'meteor') this.sound.playInferno();
        else if (evt.definition.theme === 'fire') this.sound.playFireball();
        else if (evt.definition.theme === 'frost' || evt.definition.theme === 'wind')
          this.sound.playFrost();
        else if (evt.definition.theme === 'heal') this.sound.playHeal();
        else this.sound.playShield();
        this.statusMessage = evt.isFusion
          ? `★ 합성 시전: ${evt.definition.nameKo}!`
          : `${evt.definition.nameKo} 시전!`;
        break;
      case 'cast_failed':
        if (evt.reason === 'insufficient_mana') {
          this.setManaShortage('마나가 부족합니다!');
        } else if (evt.reason === 'invalid_or_dead_target') {
          this.statusMessage = '대상이 이미 처치됨 — 다시 지정하세요';
        }
        break;
      case 'combo_triggered': {
        this.sound.playCombo();
        const newlyFound = this.run.discoverCombo(evt.comboId);
        if (evt.comboId === 'oil_ignition') this.run.totals.ignitionsTriggered += 1;
        if (evt.comboId === 'projectile_reflect') this.run.totals.reflectionsTriggered += 1;
        const entry = COMBO_CODEX_CATALOG[evt.comboId];
        this.statusMessage = newlyFound
          ? `📖 새 조합 발견: [${entry.titleKo}]!`
          : `✦ 연계 발동: ${entry.titleKo}!`;
        break;
      }
      case 'projectile_reflected':
        this.sound.playReflect();
        if (evt.activeDeflect) {
          this.statusMessage = '✨ 투사체 직접 쳐내기 성공! (+0.5 마나)';
        }
        break;
      case 'counter_parry':
        this.sound.playReflect();
        this.statusMessage = `⚡ 저스트 패링 성공! 공격 차단 · 피해 ${evt.damage} · 실드 +${evt.shieldRestored}`;
        break;
      case 'boss_phase_changed':
        this.sound.playInferno();
        this.statusMessage = `🔥 ${evt.bossNameKo} 2페이즈 각성! 공격·소환 가속!`;
        break;
      case 'bomber_exploded':
        this.sound.playInferno();
        this.statusMessage =
          evt.hitCount > 0
            ? `💥 폭탄 고블린 연쇄 폭발! 주변 적 ${evt.hitCount}체에게 ${evt.splashDamage} 피해!`
            : '💥 폭탄 고블린 폭파!';
        break;
      case 'enemy_healed':
        this.sound.playHeal();
        this.statusMessage = `✚ 심연 사제가 ${evt.targetNameKo}의 체력을 +${evt.amount} 회복!`;
        break;
      case 'enemy_died':
        this.sound.playEnemyDie();
        break;
      case 'discard_succeeded':
        this.statusMessage = '카드 1장 버리기 완료 (3초 쿨타임)';
        break;
      case 'enemy_struck_player':
        this.sound.playEnemyHit(evt.hpLost);
        this.run.totals.totalHpLost += evt.hpLost;
        this.statusMessage =
          evt.hpLost > 0
            ? `${evt.enemyNameKo} 타격! 실드 -${evt.shieldAbsorbed}, HP -${evt.hpLost}`
            : `${evt.enemyNameKo} 공격 방어! 실드 -${evt.shieldAbsorbed}`;
        break;
      case 'wave_started':
        this.statusMessage = `WAVE ${evt.waveNumber} / ${evt.totalWaves} 출현!`;
        break;
      case 'room_cleared': {
        this.clock.setPaused(true);
        this.sound.playVictory();
        this.run.totals.totalDamageDealt += evt.stats.totalDamageDealt;
        const bossEnemy = this.battle.enemies.find((e) => isBossArchetype(e.archetype));
        const res = this.run.completeCurrentCombatRoom(evt.stats.remainingHp);
        if (res.isRunVictory) {
          this.isRunVictory = true;
          this.lastRunOutcome = 'victory';
          this.overlay = 'result';
          this.saveService.clear();
          const bossTitle = bossEnemy?.nameKo ?? '심연의 군주';
          const prevRank = getGuildRank(this.runStats.victories);
          this.runStats = this.runStatsService.recordRunEnd({
            victory: true,
            roomsCleared: this.run.totals.roomsCleared,
            totalDamageDealt: this.run.totals.totalDamageDealt,
            bossNameKo: bossTitle,
          });
          const nextRank = getGuildRank(this.runStats.victories);
          if (nextRank.rank !== prevRank.rank) {
            this.pendingRankUp = {
              fromRank: prevRank.rank,
              toRank: nextRank.rank,
              titleKo: nextRank.titleKo,
              quoteKo: `축하드려요! [${bossTitle}] 토벌 공적을 인정받아 모험가 길드 ${nextRank.rank}랭크 [${nextRank.titleKo}]로 정식 승급하셨어요! 앞으로도 멋진 활약 기대할게요!`,
            };
          }
          this.statusMessage = `✦ ${bossTitle} 격파 — 런 클리어! ✦`;
        } else {
          this.overlay = 'reward';
          this.persistAtSafeBoundary('reward');
          this.statusMessage = res.artifactAwarded
            ? `💾 정예 격파! (+${res.goldAwarded}G · ✨ 아티팩트 획득) 카드 보상을 선택하세요`
            : `💾 전투 승리! (+${res.goldAwarded}G · 자동 저장됨) 보상을 선택하세요`;
        }
        break;
      }
      case 'player_defeated':
        this.clock.setPaused(true);
        this.run.totals.totalDamageDealt += evt.stats.totalDamageDealt;
        this.isRunVictory = false;
        this.lastRunOutcome = 'defeated';
        this.overlay = 'result';
        this.saveService.clear();
        this.runStats = this.runStatsService.recordRunEnd({
          victory: false,
          roomsCleared: this.run.totals.roomsCleared,
          totalDamageDealt: this.run.totals.totalDamageDealt,
        });
        this.statusMessage = '전투 패배 — 새 런으로 다시 도전하세요';
        break;
    }

    for (const listener of this.eventListeners) {
      listener(evt);
    }
  }

  private emitSnapshot(): void {
    const snap = this.getSnapshot();
    const desiredTrack =
      snap.overlay === 'title' ||
      snap.overlay === 'prologue' ||
      snap.overlay === 'rank_up' ||
      snap.overlay === 'guild_hub' ||
      snap.overlay === 'quest_board' ||
      snap.overlay === 'draft'
        ? 'title'
        : snap.isBossRoom
          ? 'boss'
          : 'battle';
    this.sound.setBgmTrack(desiredTrack);
    for (const listener of this.snapshotListeners) {
      listener(snap);
    }
  }
}
