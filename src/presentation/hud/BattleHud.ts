import type {
  BattleController,
  BattleHudSnapshot,
} from '../../application/BattleController.ts';
import type { BattleEvent } from '../../domain/battle/BattleState.ts';
import type { CardDefinition } from '../../domain/cards/types.ts';
import { ROOM_MODIFIER_META } from '../../domain/enemies/EnemyStateMachine.ts';
import {
  ASCENSION_META,
  type AscensionLevel,
  type BalanceConfig,
  type StartShieldMode,
  type StarterDeckPreset,
} from '../../domain/run/BalanceConfig.ts';
import { ARTIFACT_CATALOG } from '../../domain/equipment/ArtifactCatalog.ts';
import {
  EQUIPMENT_CATALOG,
  EQUIPMENT_SLOTS,
  EQUIPMENT_SLOT_LABELS_KO,
} from '../../domain/equipment/EquipmentCatalog.ts';
import {
  QUEST_CATALOG,
  QUEST_ORDER,
  getGuildRank,
  getNodeScoutInfo,
} from '../../domain/run/QuestCatalog.ts';
import {
  COMBO_CODEX_CATALOG,
  SHOP_HEAL_PRICE,
  SHOP_REMOVE_PRICE,
  type ComboId,
} from '../../domain/run/RunState.ts';
import {
  isInSelfCastZone,
  type LogicalPos,
} from '../../domain/spatial/BattleProjectionMath.ts';
import {
  getArtifactIconSvg,
  getEquipmentIconSvg,
} from './ItemPixelIcons.ts';
import {
  renderGuildInteriorCanvas,
  renderTitleSceneCanvas,
} from './PixelSceneCanvas.ts';
import {
  PIXEL_ICONS,
  renderFirstPersonStaffSvg,
  renderTitleLogoSvg,
} from './TitlePixelArt.ts';

export type BattlefieldSampler = (
  clientX: number,
  clientY: number,
) => { ground: LogicalPos | null; enemyId: number | null };

export type LogicalProjector = (pos: LogicalPos) => { x: number; y: number };

const DRAG_THRESHOLD_PX = 10;

const LIA_GUILD_TIPS: readonly string[] = [
  '리아: "같은 주문 카드 두 장을 차례로 누르면 강력한 [★합성 마법]을 시전할 수 있어요!"',
  '리아: "적이 투사체를 날릴 때 [Space]나 패링 버튼을 누르면 멋지게 반사할 수 있답니다."',
  '리아: "바닥에 [기름]을 뿌린 뒤 [화염구]나 [메테오]를 맞추면 화염 연쇄 폭발이 일어나요!"',
  '리아: "길드 랭크가 오르면 S랭크 [마왕 토벌] 최종 의뢰에도 꼭 도전해 보세요!"',
];

function getCardSvg(theme: CardDefinition['theme'], cardId?: string): string {
  if (cardId === 'meteor') return PIXEL_ICONS.meteor;
  if (cardId === 'chain_lightning' || cardId === 'thunderstorm') return PIXEL_ICONS.lightning;
  if (cardId === 'siphon' || cardId === 'soul_drain') return PIXEL_ICONS.siphon;
  if (cardId === 'bash' || cardId === 'earthshatter') return PIXEL_ICONS.bash;
  if (cardId === 'crescendo_wave') return PIXEL_ICONS.crescendo;
  if (cardId === 'poison_cloud' || cardId === 'plague_field') return PIXEL_ICONS.poison;
  if (cardId === 'curse_burn') return PIXEL_ICONS.curse;
  if (cardId === 'mana_surge') return PIXEL_ICONS.manaSurge;
  if (cardId === 'arcane_cycle') return PIXEL_ICONS.cycle;
  if (cardId === 'apocalypse') return PIXEL_ICONS.apocalypse;
  switch (theme) {
    case 'fire':
      return PIXEL_ICONS.fire;
    case 'frost':
      return PIXEL_ICONS.frost;
    case 'oil':
      return PIXEL_ICONS.oil;
    case 'wind':
      return PIXEL_ICONS.wind;
    case 'shield':
      return PIXEL_ICONS.shield;
    case 'heal':
      return PIXEL_ICONS.heal;
    case 'arcane':
      return PIXEL_ICONS.arcane;
    case 'poison':
      return PIXEL_ICONS.poison;
    case 'legendary':
      return PIXEL_ICONS.apocalypse;
  }
}

export class BattleHud {
  private readonly root: HTMLElement;
  private readonly controller: BattleController;
  private readonly sampleBattlefield: BattlefieldSampler;
  private readonly projectLogical: LogicalProjector;

  private vignetteEl!: HTMLElement;
  private floatingLayerEl!: HTMLElement;
  private enemyStatusLayerEl!: HTMLElement;
  private roomTransitionEl!: HTMLElement;
  private fpStaffEl!: HTMLElement;
  private dragGhostEl!: HTMLElement;
  private hudBottomEl!: HTMLElement;
  private hpGhostEl!: HTMLElement;
  private hpFillEl!: HTMLElement;
  private hpNumEl!: HTMLElement;
  private shieldGhostEl!: HTMLElement;
  private shieldFillEl!: HTMLElement;
  private shieldNumEl!: HTMLElement;
  private miniVitalsEl!: HTMLElement;
  private slowmoChipEl!: HTMLElement;
  private lastRenderedShield = -1;
  private codexTab: 'combos' | 'cards' | 'monsters' = 'combos';
  private goldNumEl!: HTMLElement;
  private equipStripEl!: HTMLButtonElement;
  private roomBannerEl!: HTMLElement;
  private bossHpBarEl!: HTMLElement;
  private bossNameEl!: HTMLElement;
  private bossPhaseTagEl!: HTMLElement;
  private bossHpFillEl!: HTMLElement;
  private bossHpNumEl!: HTMLElement;
  private promptEl!: HTMLElement;
  private reflectBannerEl!: HTMLElement;
  private selfCastZoneEl!: HTMLElement;
  private selfCastSubEl!: HTMLElement;
  private fusionBannerEl!: HTMLElement;
  private manaLabelEl!: HTMLElement;
  private manaPipsEl!: HTMLElement;
  private manaRegenEl!: HTMLElement;
  private parryBadgeEl!: HTMLElement;
  private manaWarnEl!: HTMLElement;
  private drawCountEl!: HTMLElement;
  private discardCountEl!: HTMLElement;
  private cardsRowEl!: HTMLElement;
  private discardBtnEl!: HTMLButtonElement;
  private cancelBtnEl!: HTMLButtonElement;
  private basicBoltBtnEl!: HTMLButtonElement;

  private titleOverlayEl!: HTMLElement;
  private titleSceneCanvasEl!: HTMLCanvasElement;
  private titleStatsEl!: HTMLElement;
  private titleSaveBoxEl!: HTMLElement;
  private titleContinueBtnEl!: HTMLButtonElement;
  private titleStartBtnEl!: HTMLButtonElement;
  private prologueOverlayEl!: HTMLElement;
  private prologueSceneCanvasEl!: HTMLCanvasElement;
  private prologueSpeakerEl!: HTMLElement;
  private prologueRoleEl!: HTMLElement;
  private prologueTextEl!: HTMLElement;
  private prologueStepEl!: HTMLElement;
  private prologueNextLabelEl!: HTMLElement;
  private rankupOverlayEl!: HTMLElement;
  private rankupBadgeEl!: HTMLElement;
  private rankupQuoteEl!: HTMLElement;
  private guildHubOverlayEl!: HTMLElement;
  private guildHubSceneCanvasEl!: HTMLCanvasElement;
  private guildHubRankEl!: HTMLElement;
  private guildHubRecordEl!: HTMLElement;
  private guildHubStatsEl!: HTMLElement;
  private guildHubQuestCardEl!: HTMLButtonElement;
  private guildHubLiaQuoteEl!: HTMLElement;
  private questBoardOverlayEl!: HTMLElement;
  private draftOverlayEl!: HTMLElement;
  private questBoardEl!: HTMLElement;
  private questNpcQuoteEl!: HTMLElement;
  private draftAscGroupEl!: HTMLElement;
  private draftAscDescEl!: HTMLElement;
  private draftSeedInputEl!: HTMLInputElement;
  private draftGridEl!: HTMLElement;
  private draftRerollBtnEl!: HTMLButtonElement;
  private draftSwapCountEl!: HTMLElement;
  private draftSwapBarEl!: HTMLElement;
  private draftSwapChoicesEl!: HTMLElement;
  private deckOverlayEl!: HTMLElement;
  private deckTabsEl!: HTMLElement;
  private deckGridEl!: HTMLElement;
  private deckEmptyEl!: HTMLElement;
  private guideOverlayEl!: HTMLElement;
  private continueOverlayEl!: HTMLElement;
  private continueSummaryEl!: HTMLElement;
  private pauseOverlayEl!: HTMLElement;
  private pauseSubEl!: HTMLElement;
  private settingsOverlayEl!: HTMLElement;
  private rewardOverlayEl!: HTMLElement;
  private rewardGridEl!: HTMLElement;
  private routeOverlayEl!: HTMLElement;
  private routeMapEl!: HTMLElement;
  private shopOverlayEl!: HTMLElement;
  private shopBodyEl!: HTMLElement;
  private eventOverlayEl!: HTMLElement;
  private eventTitleEl!: HTMLElement;
  private eventLoreEl!: HTMLElement;
  private eventChoicesEl!: HTMLElement;
  private codexOverlayEl!: HTMLElement;
  private codexListEl!: HTMLElement;
  private equipOverlayEl!: HTMLElement;
  private equipBodyEl!: HTMLElement;
  private resultOverlayEl!: HTMLElement;
  private resultTitleEl!: HTMLElement;
  private resultStatsEl!: HTMLElement;

  private draftConfig: BalanceConfig;
  private lastHandSignature = '';
  private lastModalSignature = '';
  private lastTransitionNodeId = '';
  private unsubSnap: (() => void) | null = null;
  private unsubEvents: (() => void) | null = null;
  private vignetteTimeout: number | null = null;
  private roomTransitionTimeout: number | null = null;
  private staffRecoilTimeout: number | null = null;
  private cutinTimeout: number | null = null;
  private cinematicCutinEl!: HTMLElement;
  private spellPreviewEl!: HTMLElement;
  private activeDragCleanup: (() => void) | null = null;
  private sceneAnimRafId: number | null = null;
  private activeSceneCanvasMode: 'none' | 'title' | 'prologue' | 'guild_hub' = 'none';
  private lastSceneRenderMs = 0;
  private prologueTypeTimer: number | null = null;
  private lastPrologueKey = '';
  private prologueFullText = '';
  private prologueTypingDone = true;
  private liaTipIndex = -1;

  constructor(
    root: HTMLElement,
    controller: BattleController,
    sampleBattlefield?: BattlefieldSampler,
    projectLogical?: LogicalProjector,
  ) {
    this.root = root;
    this.controller = controller;
    this.sampleBattlefield = sampleBattlefield ?? (() => ({ ground: null, enemyId: null }));
    this.projectLogical =
      projectLogical ?? (() => ({ x: window.innerWidth * 0.5, y: window.innerHeight * 0.42 }));
    this.draftConfig = { ...controller.getSnapshot().config };
    this.buildDom();
    this.unsubSnap = this.controller.subscribe((snap) => this.render(snap));
    this.unsubEvents = this.controller.onBattleEvent((evt) => this.onBattleEvent(evt));
  }

  private buildDom(): void {
    this.root.innerHTML = `
      <div class="hit-vignette" data-el="vignette"></div>
      <div class="floating-text-layer" data-el="floating-layer" data-testid="floating-layer"></div>
      <div class="room-transition-banner" data-el="room-transition"></div>
      <div class="cinematic-cutin" data-el="cinematic-cutin" aria-hidden="true"></div>
      <div class="enemy-status-layer" data-el="enemy-status-layer"></div>
      <div class="fp-staff-rig" data-el="fp-staff" data-testid="fp-staff">${renderFirstPersonStaffSvg()}</div>
      <div class="drag-card-ghost" data-el="drag-ghost" data-testid="drag-ghost"></div>

      <header class="hud-top" data-hud-interactive="true">
        <div class="vitals-stack" data-hud-interactive="true">
          <div class="vital-row">
            <span class="vital-label">HP</span>
            <div class="vital-bar hp-bar">
              <div class="vital-ghost hp" data-el="hp-ghost"></div>
              <div class="vital-fill hp" data-el="hp-fill"></div>
              <span class="vital-num" data-el="hp-num"></span>
            </div>
          </div>
          <div class="vital-row">
            <span class="vital-label">실드</span>
            <div class="vital-bar shield-bar">
              <div class="vital-ghost shield" data-el="shield-ghost"></div>
              <div class="vital-fill shield" data-el="shield-fill"></div>
              <span class="vital-num" data-el="shield-num"></span>
            </div>
          </div>
          <div class="gold-row">
            <span class="gold-label">${PIXEL_ICONS.coin} 골드</span>
            <strong data-el="gold-num">50G</strong>
          </div>
          <button
            type="button"
            class="equip-strip"
            data-el="equip-strip"
            data-testid="equip-strip"
            data-hud-interactive="true"
            title="장비 4슬롯 및 능력치"
          ></button>
        </div>

        <div class="top-center-stack">
          <div class="room-banner" data-el="room-banner" data-hud-interactive="true"></div>
          <div class="boss-hp-bar" data-el="boss-hp-bar" data-testid="boss-hp-bar">
            <div class="boss-hp-meta">
              <span class="boss-hp-name" data-el="boss-name"></span>
              <span class="boss-phase-tag" data-el="boss-phase-tag">PHASE 1</span>
            </div>
            <div class="boss-hp-track">
              <div class="boss-hp-fill" data-el="boss-hp-fill"></div>
              <span class="boss-hp-num" data-el="boss-hp-num"></span>
            </div>
          </div>
          <div class="prompt-strip" data-el="prompt" data-testid="prompt-strip"></div>
          <div class="reflect-banner" data-el="reflect-banner">🛡 반사 장막 활성</div>
        </div>

        <div class="top-actions" data-hud-interactive="true">
          <button type="button" class="icon-btn" data-hud-interactive="true" data-testid="equip-btn" data-el="equip-btn" title="장비 4슬롯">${PIXEL_ICONS.bag}</button>
          <button type="button" class="icon-btn" data-hud-interactive="true" data-testid="codex-btn" data-el="codex-btn" title="조합 사전">${PIXEL_ICONS.grimoire}</button>
          <button type="button" class="icon-btn" data-hud-interactive="true" data-testid="pause-btn" data-el="pause-btn" title="일시정지">${PIXEL_ICONS.pause}</button>
          <button type="button" class="icon-btn" data-hud-interactive="true" data-testid="settings-btn" data-el="settings-btn" title="사운드 및 설정">${PIXEL_ICONS.gear}</button>
        </div>
      </header>

      <div class="hud-mid">
        <div
          class="self-cast-zone"
          data-testid="self-cast-zone"
          data-el="self-cast-zone"
        >
          <span class="self-cast-title">🛡 전방 방어 영역</span>
          <span class="self-cast-sub" data-el="self-cast-sub">내 바로 앞 파란 영역에 드롭 / 클릭하여 시전</span>
        </div>
      </div>

      <footer class="hud-bottom" data-el="hud-bottom" data-hud-interactive="true" data-testid="hud-bottom">
        <div class="fusion-banner" data-el="fusion-banner" data-testid="fusion-banner">
          ★ 합성 준비: 인페르노 (비용 4) ★
        </div>
        <div class="spell-preview-chip" data-el="spell-preview" data-testid="spell-preview"></div>

        <div class="mana-row" data-hud-interactive="true">
          <div class="mini-vitals" data-el="mini-vitals" data-testid="mini-vitals"></div>
          <div class="mana-strip" data-hud-interactive="true">
            <span class="mana-label" data-el="mana-label"></span>
            <div class="mana-pips" data-el="mana-pips"></div>
            <span class="mana-regen" data-el="mana-regen"></span>
          </div>
          <button
            type="button"
            class="parry-badge ready"
            data-el="parry-badge"
            data-testid="parry-badge"
            data-hud-interactive="true"
            title="Space 키 또는 탭으로 즉시 패링/투사체 쳐내기"
          >
            ⚡ 패링 [Space]
          </button>
          <span class="slowmo-chip" data-el="slowmo-chip">⏱ 0.35×</span>
          <span class="mana-warn" data-el="mana-warn"></span>
        </div>

        <div class="hand-dock" data-hud-interactive="true">
          <div class="left-controls" data-hud-interactive="true">
            <button
              type="button"
              class="side-pile side-pile-btn"
              data-el="draw-pile-btn"
              data-testid="draw-pile-btn"
              data-hud-interactive="true"
              title="드로우 더미 보기"
            >
              <span>드로우</span>
              <strong data-el="draw-count" data-testid="draw-count">5</strong>
            </button>
            <button
              type="button"
              class="bolt-btn"
              data-hud-interactive="true"
              data-testid="basic-bolt-btn"
              data-el="basic-bolt-btn"
            >
              마탄
            </button>
          </div>

          <div class="cards-row" data-el="cards-row" data-hud-interactive="true"></div>

          <div class="right-controls" data-hud-interactive="true">
            <div class="right-btn-pair" data-hud-interactive="true">
              <button
                type="button"
                class="discard-btn"
                data-hud-interactive="true"
                data-testid="discard-btn"
                data-el="discard-btn"
              >
                버리기
              </button>
              <button
                type="button"
                class="cancel-btn"
                data-hud-interactive="true"
                data-testid="cancel-btn"
                data-el="cancel-btn"
              >
                취소
              </button>
            </div>
            <button
              type="button"
              class="side-pile compact side-pile-btn"
              data-el="discard-pile-btn"
              data-testid="discard-pile-btn"
              data-hud-interactive="true"
              title="버림 더미 보기"
            >
              <span>버림 <strong data-el="discard-count" data-testid="discard-count">0</strong></span>
            </button>
          </div>
        </div>
      </footer>

      <!-- Main Title Screen Overlay (32-bit Pixel Art Blood Moon & Demon Castle + Live Embers) -->
      <div class="title-overlay" data-el="title-overlay" data-testid="title-overlay" data-hud-interactive="true">
        <img class="pixel-scene-bg" src="./assets/art/title_bg.png" alt="" aria-hidden="true" />
        <canvas class="pixel-scene-canvas title-scene-canvas" data-el="title-scene-canvas" aria-hidden="true"></canvas>
        <div class="title-vignette-scrim" aria-hidden="true"></div>
        <div class="title-stage" data-hud-interactive="true">
          <div class="title-hero">
            ${renderTitleLogoSvg()}
            <p class="title-subtitle">마왕의 그림자가 드리운 대륙 · 견습 마법사의 모험가 길드 의뢰</p>
            <div class="title-stats-pill" data-el="title-stats" data-testid="title-stats"></div>
          </div>

          <div class="title-menu-stack" data-hud-interactive="true">
            <div class="title-continue-row" data-el="title-continue-row">
              <button
                type="button"
                class="px-menu-bar continue-bar title-continue-btn"
                data-el="title-continue-btn"
                data-testid="title-continue-btn"
                data-hud-interactive="true"
              >
                <span class="px-icon-slot">${PIXEL_ICONS.hourglass}</span>
                <span class="px-menu-text">
                  <strong>저장된 런 이어하기</strong>
                  <span class="title-save-box" data-el="title-save-box" data-testid="title-save-box"></span>
                </span>
              </button>
            </div>

            <button
              type="button"
              class="px-menu-bar start-bar title-start-btn"
              data-el="title-start-btn"
              data-testid="title-start-btn"
              data-hud-interactive="true"
            >
              <span class="px-icon-slot">${PIXEL_ICONS.staff}</span>
              <span class="px-menu-text">
                <strong data-el="title-start-label">길드 입장 · 모험 시작</strong>
                <span class="px-menu-sub">접수원 리아의 안내 · 4종 의뢰 &amp; 마왕 토벌</span>
              </span>
            </button>

            <div class="title-icon-row">
              <button
                type="button"
                class="px-icon-tile"
                data-el="title-prologue-btn"
                data-testid="title-prologue-btn"
                data-hud-interactive="true"
              >
                <span class="px-tile-box">${PIXEL_ICONS.scroll}</span>
                <span class="px-tile-label">프롤로그</span>
              </button>
              <button
                type="button"
                class="px-icon-tile"
                data-el="title-codex-btn"
                data-testid="title-codex-btn"
                data-hud-interactive="true"
              >
                <span class="px-tile-box">${PIXEL_ICONS.apocalypse}</span>
                <span class="px-tile-label">모험가 도감</span>
              </button>
              <button
                type="button"
                class="px-icon-tile"
                data-el="title-guide-btn"
                data-testid="title-guide-btn"
                data-hud-interactive="true"
              >
                <span class="px-tile-box">${PIXEL_ICONS.grimoire}</span>
                <span class="px-tile-label">조작 가이드</span>
              </button>
              <button
                type="button"
                class="px-icon-tile"
                data-el="title-settings-btn"
                data-testid="title-settings-btn"
                data-hud-interactive="true"
              >
                <span class="px-tile-box">${PIXEL_ICONS.audio}</span>
                <span class="px-tile-label">사운드 / 설정</span>
              </button>
            </div>
          </div>
        </div>
        <span class="title-ver-tag">GRIMCAST v2.1 · ADVENTURER'S GUILD</span>
      </div>

      <!-- Story Prologue NPC Dialogue Cutscene Overlay -->
      <div class="prologue-overlay" data-el="prologue-overlay" data-testid="prologue-overlay" data-hud-interactive="true">
        <img class="pixel-scene-bg" src="./assets/art/guild_bg.png" alt="" aria-hidden="true" />
        <canvas class="pixel-scene-canvas prologue-scene-canvas" data-el="prologue-scene-canvas" aria-hidden="true"></canvas>
        <div class="prologue-vignette-scrim" aria-hidden="true"></div>
        <button
          type="button"
          class="prologue-skip-btn"
          data-el="prologue-skip-btn"
          data-testid="prologue-skip-btn"
          data-hud-interactive="true"
        >
          SKIP ▶
        </button>
        <div class="prologue-location-pill">🏰 왕도 모험가 길드 접수처</div>
        <div class="prologue-lia-stage" aria-hidden="true">
          <img class="lia-portrait-img" src="./assets/art/lia_portrait.png" alt="접수원 리아" />
        </div>
        <div
          class="prologue-dialogue-box"
          data-el="prologue-box"
          data-testid="prologue-next-btn"
          data-hud-interactive="true"
          role="button"
          tabindex="0"
        >
          <div class="prologue-nameplate-row">
            <span class="prologue-nameplate" data-el="prologue-speaker">접수원 리아</span>
            <span class="prologue-role-tag" data-el="prologue-role">모험가 길드 안내원</span>
            <span class="prologue-step-pill" data-el="prologue-step">1 / 5</span>
          </div>
          <p class="prologue-text" data-el="prologue-text"></p>
          <div class="prologue-footer-row">
            <span class="prologue-tap-hint">화면을 탭하여 계속</span>
            <span class="prologue-next-chip" data-el="prologue-next-label">다음 ▶</span>
          </div>
        </div>
      </div>

      <!-- Mobile Portrait Orientation Guard (#5) -->
      <div class="portrait-rotate-guard" data-hud-interactive="true" aria-live="polite">
        <div class="portrait-guard-card">
          <div class="portrait-phone-icon">📱↻</div>
          <strong>가로 화면으로 회전해 주세요</strong>
          <p>GRIMCAST는 가로(Landscape) 1인칭 전투에 최적화되어 있습니다.</p>
        </div>
      </div>

      <!-- Guild Rank Promotion Celebration Cutscene (#4) -->
      <div class="rankup-overlay" data-el="rankup-overlay" data-testid="rankup-overlay" data-hud-interactive="true">
        <img class="pixel-scene-bg" src="./assets/art/guild_bg.png" alt="" aria-hidden="true" />
        <div class="prologue-vignette-scrim" aria-hidden="true"></div>
        <div class="prologue-location-pill">🏅 모험가 길드 랭크 승급식</div>
        <div class="rankup-emblem-stage" data-el="rankup-badge"></div>
        <div class="prologue-lia-stage" aria-hidden="true">
          <img class="lia-portrait-img" src="./assets/art/lia_portrait.png" alt="접수원 리아" />
        </div>
        <div
          class="prologue-dialogue-box"
          data-el="rankup-confirm-btn"
          data-testid="rankup-confirm-btn"
          data-hud-interactive="true"
          role="button"
          tabindex="0"
        >
          <div class="prologue-nameplate-row">
            <span class="prologue-nameplate">접수원 리아</span>
            <span class="prologue-role-tag">길드 승급 축하</span>
            <span class="prologue-step-pill">RANK UP!</span>
          </div>
          <p class="prologue-text" data-el="rankup-quote"></p>
          <div class="prologue-footer-row">
            <span class="prologue-tap-hint">축하 인사를 확인했습니다</span>
            <span class="prologue-next-chip">길드 홀로 이동 ▶</span>
          </div>
        </div>
      </div>

      <!-- Adventurer's Guild Home Hub (M2: Central Town/Lobby connecting Quest, Deck, Equipment, Codex, and Launch) -->
      <div class="guild-hub-overlay" data-el="guild-hub-overlay" data-testid="guild-hub-overlay" data-hud-interactive="true">
        <img class="pixel-scene-bg" src="./assets/art/guild_bg.png" alt="" aria-hidden="true" />
        <canvas class="pixel-scene-canvas guild-hub-scene-canvas" data-el="guild-hub-scene-canvas" aria-hidden="true"></canvas>
        <div class="guild-hub-vignette" aria-hidden="true"></div>

        <header class="guild-hub-topbar" data-hud-interactive="true">
          <button
            type="button"
            class="guild-mini-btn"
            data-el="guild-title-btn"
            data-testid="guild-title-btn"
            data-hud-interactive="true"
          >
            ← 타이틀
          </button>
          <div class="guild-rank-badge" data-el="guild-hub-rank" data-testid="guild-hub-rank">
            🏅 F랭크 · 견습 마법사
          </div>
          <div class="guild-record-pill" data-el="guild-hub-record">
            의뢰 완수 0회
          </div>
          <button
            type="button"
            class="guild-mini-btn"
            data-el="guild-settings-btn"
            data-testid="guild-settings-btn"
            data-hud-interactive="true"
          >
            ⚙ 설정
          </button>
        </header>

        <button
          type="button"
          class="guild-board-hotspot"
          data-el="guild-board-hotspot"
          data-testid="guild-board-hotspot"
          data-hud-interactive="true"
          title="의뢰 게시판 열기"
        >
          <span class="gbh-tag">📜 의뢰 게시판</span>
        </button>

        <main class="guild-hub-stage" data-hud-interactive="true">
          <div class="guild-hero-col">
            <button
              type="button"
              class="guild-mage-btn"
              data-el="guild-mage-btn"
              data-testid="guild-mage-btn"
              data-hud-interactive="true"
              title="장비 관리 열기"
            >
              <img class="guild-mage-sprite" src="./assets/art/mage_avatar.png" alt="견습 마법사" />
              <span class="guild-mage-hint">🎒 장비 정비</span>
            </button>
            <div class="guild-hero-stats" data-el="guild-hub-stats" data-testid="guild-hub-stats">
              HP 100 · 실드 30 · 덱 10장
            </div>
          </div>

          <div class="guild-info-col">
            <button
              type="button"
              class="guild-active-quest-card"
              data-el="guild-hub-quest-card"
              data-testid="guild-hub-quest-card"
              data-hud-interactive="true"
            >
              <span class="gaq-kicker">수주 중인 의뢰 (탭하여 변경)</span>
              <strong class="gaq-title">고블린 광산 소탕</strong>
              <span class="gaq-sub">F랭크 · 보스: 고블린 왕</span>
            </button>

            <button
              type="button"
              class="guild-lia-card clickable"
              data-el="guild-lia-btn"
              data-testid="guild-lia-btn"
              data-hud-interactive="true"
              title="리아와 대화하기"
            >
              <img class="guild-lia-mini" src="./assets/art/lia_portrait.png" alt="접수원 리아" />
              <div class="guild-lia-bubble">
                <div class="guild-lia-head">
                  <span class="guild-lia-name">접수원 리아</span>
                  <span class="guild-lia-tap">💬 대화</span>
                </div>
                <p data-el="guild-hub-lia-quote">준비가 끝나면 언제든 출정 버튼을 눌러 던전으로 향하세요!</p>
              </div>
            </button>
          </div>
        </main>

        <nav class="guild-hub-dock" data-hud-interactive="true">
          <button
            type="button"
            class="guild-dock-btn"
            data-el="guild-quest-btn"
            data-testid="guild-quest-btn"
            data-hud-interactive="true"
          >
            <span class="gd-icon">${PIXEL_ICONS.scroll}</span>
            <span class="gd-label">의뢰 선택</span>
          </button>
          <button
            type="button"
            class="guild-dock-btn"
            data-el="guild-deck-btn"
            data-testid="guild-deck-btn"
            data-hud-interactive="true"
          >
            <span class="gd-icon">${PIXEL_ICONS.grimoire}</span>
            <span class="gd-label">덱 구성</span>
          </button>
          <button
            type="button"
            class="guild-dock-btn"
            data-el="guild-equip-btn"
            data-testid="guild-equip-btn"
            data-hud-interactive="true"
          >
            <span class="gd-icon">${PIXEL_ICONS.shield}</span>
            <span class="gd-label">장비 관리</span>
          </button>
          <button
            type="button"
            class="guild-dock-btn"
            data-el="guild-codex-btn"
            data-testid="guild-codex-btn"
            data-hud-interactive="true"
          >
            <span class="gd-icon">${PIXEL_ICONS.apocalypse}</span>
            <span class="gd-label">모험가 도감</span>
          </button>
          <button
            type="button"
            class="guild-launch-btn"
            data-el="guild-launch-btn"
            data-testid="guild-launch-btn"
            data-hud-interactive="true"
          >
            <span class="gl-icon">${PIXEL_ICONS.staff}</span>
            <span class="gl-text">
              <strong>⚔️ 출정하기</strong>
              <small>던전 입장</small>
            </span>
          </button>
        </nav>
      </div>

      <!-- Dedicated Guild Quest Board Modal (M2: Separated from Deck Prep) -->
      <div class="modal-backdrop" data-el="quest-board-overlay" data-testid="quest-board-overlay" data-hud-interactive="true">
        <div class="modal-card xwide quest-board-modal" data-hud-interactive="true">
          <div class="draft-header">
            <div class="draft-title-col">
              <h3>📜 모험가 길드 의뢰 게시판</h3>
              <span class="draft-sub">토벌할 던전 의뢰를 선택하세요 · 랭크가 높을수록 강력한 보스가 기다립니다</span>
            </div>
          </div>

          <div class="npc-dialogue-bar lia" data-hud-interactive="true">
            <img class="guild-lia-mini" src="./assets/art/lia_portrait.png" alt="접수원 리아" />
            <span class="npc-speech" data-el="quest-npc-quote"></span>
          </div>

          <div class="quest-board-grid" data-el="quest-board" data-testid="quest-board" data-hud-interactive="true"></div>

          <div class="modal-actions horizontal draft-footer">
            <button
              type="button"
              class="secondary-btn"
              data-el="quest-board-back-btn"
              data-testid="quest-board-back-btn"
              data-hud-interactive="true"
            >
              ← 길드 홈으로
            </button>
            <button
              type="button"
              class="primary-btn"
              data-el="quest-board-launch-btn"
              data-testid="quest-board-launch-btn"
              data-hud-interactive="true"
            >
              ⚔️ 선택한 의뢰로 바로 출정
            </button>
          </div>
        </div>
      </div>

      <!-- Dedicated Starter Deck Prep Modal (M2: Separated from Quest Board) -->
      <div class="modal-backdrop" data-el="draft-overlay" data-testid="draft-overlay" data-hud-interactive="true">
        <div class="modal-card xwide draft-modal-card" data-hud-interactive="true">
          <div class="draft-header">
            <div class="draft-title-col">
              <h3>🃏 출발 마법 덱 구성 (10장)</h3>
              <span class="draft-sub">전체 리롤(3회) 또는 카드 탭 후 3택1 교체(3회)로 시작 덱을 정비하세요</span>
            </div>
            <div class="draft-controls">
              <span class="draft-swap-pill" data-el="draft-swap-count" data-testid="draft-swap-count">교체 3/3</span>
              <button
                type="button"
                class="secondary-btn draft-reroll-btn"
                data-el="draft-reroll-btn"
                data-testid="draft-reroll-btn"
                data-hud-interactive="true"
              >
                🎲 전체 리롤 (3/3)
              </button>
            </div>
          </div>

          <div class="draft-meta-row" data-hud-interactive="true">
            <div class="asc-bar">
              <div class="asc-group" data-el="draft-asc-group">
                <button type="button" class="asc-btn" data-asc="0" data-testid="asc-btn-0" data-hud-interactive="true">일반</button>
                <button type="button" class="asc-btn" data-asc="1" data-testid="asc-btn-1" data-hud-interactive="true">A1</button>
                <button type="button" class="asc-btn" data-asc="2" data-testid="asc-btn-2" data-hud-interactive="true">A2</button>
                <button type="button" class="asc-btn" data-asc="3" data-testid="asc-btn-3" data-hud-interactive="true">A3</button>
              </div>
              <span class="asc-desc" data-el="draft-asc-desc">표준 던전 난이도</span>
            </div>
            <div class="draft-seed-box">
              <span class="draft-seed-label">시드</span>
              <input
                type="text"
                class="draft-seed-input"
                data-el="draft-seed-input"
                data-testid="draft-seed-input"
                data-hud-interactive="true"
                maxlength="12"
                placeholder="#2026"
              />
              <button
                type="button"
                class="secondary-btn draft-seed-apply"
                data-el="draft-seed-apply"
                data-testid="draft-seed-apply"
                data-hud-interactive="true"
              >
                적용
              </button>
            </div>
          </div>

          <div class="draft-grid" data-el="draft-grid" data-testid="draft-grid"></div>

          <div class="draft-swap-bar" data-el="draft-swap-bar" data-testid="draft-swap-bar">
            <span class="draft-swap-label">교체할 카드 선택:</span>
            <div class="draft-swap-choices" data-el="draft-swap-choices"></div>
            <button
              type="button"
              class="secondary-btn draft-swap-cancel"
              data-el="draft-swap-cancel"
              data-hud-interactive="true"
            >
              취소
            </button>
          </div>

          <div class="modal-actions horizontal draft-footer">
            <button
              type="button"
              class="secondary-btn"
              data-el="draft-back-btn"
              data-testid="draft-back-btn"
              data-hud-interactive="true"
            >
              ← 길드 홈으로
            </button>
            <button
              type="button"
              class="primary-btn"
              data-el="draft-confirm-btn"
              data-testid="draft-confirm-btn"
              data-hud-interactive="true"
            >
              ⚔️ 이 덱으로 출정하기
            </button>
          </div>
        </div>
      </div>

      <!-- In-Battle Draw / Discard / Full Deck Viewer Modal -->
      <div class="modal-backdrop" data-el="deck-overlay" data-testid="deck-overlay" data-hud-interactive="true">
        <div class="modal-card xwide deck-modal-card" data-hud-interactive="true">
          <h3>🃏 내 덱 &amp; 더미 확인</h3>
          <div class="deck-tabs" data-el="deck-tabs">
            <button type="button" class="deck-tab-btn" data-deck-tab="draw" data-testid="deck-tab-draw" data-hud-interactive="true">드로우 더미</button>
            <button type="button" class="deck-tab-btn" data-deck-tab="discard" data-testid="deck-tab-discard" data-hud-interactive="true">버림 더미</button>
            <button type="button" class="deck-tab-btn" data-deck-tab="all" data-testid="deck-tab-all" data-hud-interactive="true">전체 덱</button>
          </div>
          <div class="deck-grid" data-el="deck-grid" data-testid="deck-grid"></div>
          <div class="deck-empty" data-el="deck-empty">이 더미에 남은 카드가 없습니다.</div>
          <div class="modal-actions horizontal">
            <button type="button" class="primary-btn" data-el="close-deck-btn" data-testid="close-deck-btn" data-hud-interactive="true">닫기 (전투 재개)</button>
          </div>
        </div>
      </div>

      <!-- Controls Guide Modal (E-M1) -->
      <div class="modal-backdrop" data-el="guide-overlay" data-testid="guide-overlay" data-hud-interactive="true">
        <div class="modal-card xwide" data-hud-interactive="true">
          <h3>📖 Grimcast 조작 &amp; 전투 가이드</h3>
          <div class="guide-grid">
            <div class="guide-card">
              <strong>1. 전술 슬로모션 &amp; 숫자키(1~5)</strong>
              <p>카드를 선택·드래그하는 동안 <b>시간이 0.35배로 느려져</b> 여유롭게 조준할 수 있습니다. 드래그 또는 <b>1~5</b>키 후 목표 클릭으로 시전하세요.</p>
            </div>
            <div class="guide-card">
              <strong>2. 원버튼 패링 [Space] &amp; 투사체 쳐내기</strong>
              <p><b>Space 키</b> 또는 하단 <b>⚡ 패링</b> 버튼을 누르면 카드를 든 상태에서도 즉시 투사체를 쳐내거나 <b>황금 경고</b> 적을 <b>저스트 패링</b>(차단+넉백+실드+마나 0.5)합니다.</p>
            </div>
            <div class="guide-card">
              <strong>3. 비인접 동일 카드 합성 (★합성)</strong>
              <p>손패에 같은 카드가 2장 모이면 <b>★합성</b> 배지가 빛납니다. 두 카드를 연속 선택하면 <b>인페르노·뇌전 폭풍</b> 등 상위 주문으로 합성됩니다.</p>
            </div>
            <div class="guide-card">
              <strong>4. 원소 연계 &amp; 방패병 파훼</strong>
              <p><b>기름→화염</b>(점화 폭발), <b>기름+불→회오리</b>(화염 폭풍). 정면 <b>방패병</b>은 직격 50% 반감하므로 광역/메테오가 효과적입니다.</p>
            </div>
          </div>
          <div class="modal-actions horizontal">
            <button type="button" class="primary-btn" data-el="close-guide-btn" data-testid="close-guide-btn" data-hud-interactive="true">확인 (닫기)</button>
          </div>
        </div>
      </div>

      <!-- Continue Saved Run Modal (D-M4 fallback) -->
      <div class="modal-backdrop" data-el="continue-overlay" data-testid="continue-overlay" data-hud-interactive="true">
        <div class="modal-card" data-hud-interactive="true">
          <h3>💾 저장된 런 이어하기</h3>
          <div class="result-stats" data-el="continue-summary"></div>
          <div class="modal-actions horizontal">
            <button type="button" class="primary-btn" data-el="continue-run-btn" data-testid="continue-run-btn" data-hud-interactive="true">▶ 이어하기</button>
            <button type="button" class="secondary-btn" data-el="discard-save-btn" data-testid="discard-save-btn" data-hud-interactive="true">새 런 시작</button>
          </div>
        </div>
      </div>

      <!-- Pause Modal -->
      <div class="modal-backdrop" data-el="pause-overlay" data-testid="pause-overlay" data-hud-interactive="true">
        <div class="modal-card" data-hud-interactive="true">
          <h3>일시정지</h3>
          <p class="modal-sub" data-el="pause-sub">전투 시계(30Hz)가 정지되었습니다.</p>
          <div class="modal-actions">
            <button type="button" class="primary-btn" data-el="resume-btn" data-testid="resume-btn" data-hud-interactive="true">계속하기</button>
            <button type="button" class="secondary-btn" data-el="pause-guide-btn" data-testid="pause-guide-btn" data-hud-interactive="true">📖 조작 가이드</button>
            <button type="button" class="secondary-btn" data-el="pause-settings-btn" data-hud-interactive="true">🔊 사운드 / 밸런스 설정</button>
            <button type="button" class="secondary-btn" data-el="pause-restart-btn" data-hud-interactive="true">새 런 시작</button>
            <button type="button" class="secondary-btn" data-el="pause-title-btn" data-testid="pause-title-btn" data-hud-interactive="true">🏠 타이틀로</button>
          </div>
        </div>
      </div>

      <!-- Settings Modal (Audio/Accessibility + BalanceConfig) -->
      <div class="modal-backdrop" data-el="settings-overlay" data-testid="settings-overlay" data-hud-interactive="true">
        <div class="modal-card wide settings-modal-card" data-hud-interactive="true">
          <h3>⚙️ 사운드 · 접근성 · 밸런스 설정</h3>
          <div class="settings-section-title">🔊 오디오 &amp; 접근성 (즉시 적용)</div>
          <div class="setting-row">
            <span>효과음 음량</span>
            <div class="seg-group" data-user-setting="sfxVolume">
              <button type="button" data-val="mute" data-testid="sfx-mute-btn">음소거</button>
              <button type="button" data-val="0.4">40%</button>
              <button type="button" data-val="0.8">80%</button>
              <button type="button" data-val="1">100%</button>
            </div>
          </div>
          <div class="setting-row">
            <span>배경음(BGM)</span>
            <div class="seg-group" data-user-setting="bgmVolume">
              <button type="button" data-val="mute" data-testid="bgm-mute-btn">음소거</button>
              <button type="button" data-val="0.3">30%</button>
              <button type="button" data-val="0.45">45%</button>
              <button type="button" data-val="0.8">80%</button>
            </div>
          </div>
          <div class="setting-row">
            <span>고대비 시인성</span>
            <div class="seg-group" data-user-setting="highContrast">
              <button type="button" data-val="false">OFF</button>
              <button type="button" data-val="true" data-testid="high-contrast-on-btn">ON</button>
            </div>
          </div>
          <div class="setting-row">
            <span>조작 힌트 표시</span>
            <div class="seg-group" data-user-setting="showControlHints">
              <button type="button" data-val="true">ON</button>
              <button type="button" data-val="false">OFF</button>
            </div>
          </div>
          <div class="settings-section-title">🧪 BalanceConfig 실험 토글 (새 런 적용)</div>
          <div class="setting-row">
            <span>방 시작 실드</span>
            <div class="seg-group" data-group="startShieldMode">
              <button type="button" data-val="full_30">30/30</button>
              <button type="button" data-val="partial_15">15/30</button>
              <button type="button" data-val="overshield_allowed">오버실드(45)</button>
            </div>
          </div>
          <div class="setting-row">
            <span>시작 덱 비율</span>
            <div class="seg-group" data-group="starterDeckPreset">
              <button type="button" data-val="balanced_4_3">균형 덱</button>
              <button type="button" data-val="aggressive_5_2">화염 집중 덱</button>
            </div>
          </div>
          <div class="setting-row">
            <span>마나 회복</span>
            <div class="seg-group" data-group="manaRegenPerSec">
              <button type="button" data-val="1">1.0/s</button>
              <button type="button" data-val="1.35">1.35/s</button>
              <button type="button" data-val="1.7">1.7/s</button>
            </div>
          </div>
          <div class="setting-row">
            <span>기본 마탄(무료)</span>
            <div class="seg-group" data-group="basicBoltEnabled">
              <button type="button" data-val="false">OFF (원안)</button>
              <button type="button" data-val="true">ON</button>
            </div>
          </div>
          <div class="modal-actions horizontal">
            <button type="button" class="primary-btn" data-el="apply-settings-btn" data-testid="apply-settings-btn" data-hud-interactive="true">밸런스 적용 &amp; 새 런</button>
            <button type="button" class="secondary-btn" data-el="close-settings-btn" data-testid="close-settings-btn" data-hud-interactive="true">닫기</button>
          </div>
        </div>
      </div>

      <!-- Card Reward Modal (C-07) -->
      <div class="modal-backdrop" data-el="reward-overlay" data-testid="reward-overlay" data-hud-interactive="true">
        <div class="modal-card wide" data-hud-interactive="true">
          <h3>✦ 전투 승리 — 카드 보상 (3택 1) ✦</h3>
          <div class="reward-grid" data-el="reward-grid"></div>
          <div class="modal-actions horizontal">
            <button type="button" class="secondary-btn" data-el="skip-reward-btn" data-testid="skip-reward-btn" data-hud-interactive="true">건너뛰기 (덱 압축 유지)</button>
          </div>
        </div>
      </div>

      <!-- Branching Route Select Modal (C-06) -->
      <div class="modal-backdrop" data-el="route-overlay" data-testid="route-overlay" data-hud-interactive="true">
        <div class="modal-card xwide" data-hud-interactive="true">
          <h3>🗺 던전 분기 경로 선택</h3>
          <div class="route-map" data-el="route-map"></div>
          <div class="modal-actions horizontal">
            <button type="button" class="secondary-btn" data-el="route-equip-btn" data-testid="route-equip-btn" data-hud-interactive="true">🎒 장비 교체 (방 사이 안전)</button>
          </div>
        </div>
      </div>

      <!-- Fixed-Price Shop Modal (C-08 + D-M1 Equipment) -->
      <div class="modal-backdrop" data-el="shop-overlay" data-testid="shop-overlay" data-hud-interactive="true">
        <div class="modal-card xwide" data-hud-interactive="true">
          <h3>🪙 던전 상점</h3>
          <div class="shop-body" data-el="shop-body"></div>
          <div class="modal-actions horizontal">
            <button type="button" class="secondary-btn" data-el="shop-equip-btn" data-testid="shop-equip-btn" data-hud-interactive="true">🎒 장비 교체</button>
            <button type="button" class="primary-btn" data-el="leave-shop-btn" data-testid="leave-shop-btn" data-hud-interactive="true">상점 나가기 → 경로 선택</button>
          </div>
        </div>
      </div>

      <!-- Mystery Event Modal (Expansion M2) -->
      <div class="modal-backdrop" data-el="event-overlay" data-testid="event-overlay" data-hud-interactive="true">
        <div class="modal-card wide" data-hud-interactive="true">
          <h3 data-el="event-title">❓ 미지의 제단</h3>
          <p class="event-lore" data-el="event-lore"></p>
          <div class="event-choices" data-el="event-choices"></div>
        </div>
      </div>

      <!-- Discovery Combo Codex Modal (C-10) -->
      <div class="modal-backdrop" data-el="codex-overlay" data-testid="codex-overlay" data-hud-interactive="true">
        <div class="modal-card wide" data-hud-interactive="true">
          <h3>📖 발견형 조합 사전</h3>
          <div class="codex-list" data-el="codex-list"></div>
          <div class="modal-actions horizontal">
            <button type="button" class="secondary-btn" data-el="close-codex-btn" data-hud-interactive="true">닫기</button>
          </div>
        </div>
      </div>

      <!-- 4-Slot Equipment & StatCalculator Modal (D-M1) -->
      <div class="modal-backdrop" data-el="equip-overlay" data-testid="equip-overlay" data-hud-interactive="true">
        <div class="modal-card xwide" data-hud-interactive="true">
          <h3>🎒 장비 4슬롯 및 능력치</h3>
          <div class="equip-body" data-el="equip-body"></div>
          <div class="modal-actions horizontal">
            <button type="button" class="secondary-btn" data-el="close-equip-btn" data-testid="close-equip-btn" data-hud-interactive="true">닫기</button>
          </div>
        </div>
      </div>

      <!-- Run Result Modal (C-10) -->
      <div class="modal-backdrop" data-el="result-overlay" data-testid="result-overlay" data-hud-interactive="true">
        <div class="modal-card" data-hud-interactive="true">
          <h3 data-el="result-title">✦ 런 클리어! ✦</h3>
          <div class="result-stats" data-el="result-stats"></div>
          <div class="modal-actions horizontal">
            <button type="button" class="primary-btn" data-el="result-guild-btn" data-testid="result-guild-btn" data-hud-interactive="true">🏰 길드 홈으로</button>
            <button type="button" class="secondary-btn" data-el="result-restart-btn" data-testid="result-restart-btn" data-hud-interactive="true">바로 재도전</button>
            <button type="button" class="secondary-btn" data-el="result-title-btn" data-testid="result-title-btn" data-hud-interactive="true">🏠 타이틀로</button>
          </div>
        </div>
      </div>
    `;

    this.vignetteEl = this.query('[data-el="vignette"]');
    this.floatingLayerEl = this.query('[data-el="floating-layer"]');
    this.enemyStatusLayerEl = this.query('[data-el="enemy-status-layer"]');
    this.roomTransitionEl = this.query('[data-el="room-transition"]');
    this.cinematicCutinEl = this.query('[data-el="cinematic-cutin"]');
    this.spellPreviewEl = this.query('[data-el="spell-preview"]');
    this.fpStaffEl = this.query('[data-el="fp-staff"]');
    this.dragGhostEl = this.query('[data-el="drag-ghost"]');
    this.hudBottomEl = this.query('[data-el="hud-bottom"]');
    this.hpGhostEl = this.query('[data-el="hp-ghost"]');
    this.hpFillEl = this.query('[data-el="hp-fill"]');
    this.hpNumEl = this.query('[data-el="hp-num"]');
    this.shieldGhostEl = this.query('[data-el="shield-ghost"]');
    this.shieldFillEl = this.query('[data-el="shield-fill"]');
    this.shieldNumEl = this.query('[data-el="shield-num"]');
    this.miniVitalsEl = this.query('[data-el="mini-vitals"]');
    this.slowmoChipEl = this.query('[data-el="slowmo-chip"]');
    this.goldNumEl = this.query('[data-el="gold-num"]');
    this.equipStripEl = this.query('[data-el="equip-strip"]') as HTMLButtonElement;
    this.roomBannerEl = this.query('[data-el="room-banner"]');
    this.bossHpBarEl = this.query('[data-el="boss-hp-bar"]');
    this.bossNameEl = this.query('[data-el="boss-name"]');
    this.bossPhaseTagEl = this.query('[data-el="boss-phase-tag"]');
    this.bossHpFillEl = this.query('[data-el="boss-hp-fill"]');
    this.bossHpNumEl = this.query('[data-el="boss-hp-num"]');
    this.promptEl = this.query('[data-el="prompt"]');
    this.reflectBannerEl = this.query('[data-el="reflect-banner"]');
    this.selfCastZoneEl = this.query('[data-el="self-cast-zone"]');
    this.selfCastSubEl = this.query('[data-el="self-cast-sub"]');
    this.fusionBannerEl = this.query('[data-el="fusion-banner"]');
    this.manaLabelEl = this.query('[data-el="mana-label"]');
    this.manaPipsEl = this.query('[data-el="mana-pips"]');
    this.manaRegenEl = this.query('[data-el="mana-regen"]');
    this.parryBadgeEl = this.query('[data-el="parry-badge"]');
    this.manaWarnEl = this.query('[data-el="mana-warn"]');
    this.drawCountEl = this.query('[data-el="draw-count"]');
    this.discardCountEl = this.query('[data-el="discard-count"]');
    this.cardsRowEl = this.query('[data-el="cards-row"]');
    this.discardBtnEl = this.query('[data-el="discard-btn"]') as HTMLButtonElement;
    this.cancelBtnEl = this.query('[data-el="cancel-btn"]') as HTMLButtonElement;
    this.basicBoltBtnEl = this.query('[data-el="basic-bolt-btn"]') as HTMLButtonElement;

    this.titleOverlayEl = this.query('[data-el="title-overlay"]');
    this.titleSceneCanvasEl = this.query('[data-el="title-scene-canvas"]') as HTMLCanvasElement;
    this.titleStatsEl = this.query('[data-el="title-stats"]');
    this.titleSaveBoxEl = this.query('[data-el="title-save-box"]');
    this.titleContinueBtnEl = this.query('[data-el="title-continue-btn"]') as HTMLButtonElement;
    this.titleStartBtnEl = this.query('[data-el="title-start-btn"]') as HTMLButtonElement;
    this.prologueOverlayEl = this.query('[data-el="prologue-overlay"]');
    this.prologueSceneCanvasEl = this.query('[data-el="prologue-scene-canvas"]') as HTMLCanvasElement;
    this.prologueSpeakerEl = this.query('[data-el="prologue-speaker"]');
    this.prologueRoleEl = this.query('[data-el="prologue-role"]');
    this.prologueTextEl = this.query('[data-el="prologue-text"]');
    this.prologueStepEl = this.query('[data-el="prologue-step"]');
    this.prologueNextLabelEl = this.query('[data-el="prologue-next-label"]');
    this.rankupOverlayEl = this.query('[data-el="rankup-overlay"]');
    this.rankupBadgeEl = this.query('[data-el="rankup-badge"]');
    this.rankupQuoteEl = this.query('[data-el="rankup-quote"]');
    this.guildHubOverlayEl = this.query('[data-el="guild-hub-overlay"]');
    this.guildHubSceneCanvasEl = this.query('[data-el="guild-hub-scene-canvas"]') as HTMLCanvasElement;
    this.guildHubRankEl = this.query('[data-el="guild-hub-rank"]');
    this.guildHubRecordEl = this.query('[data-el="guild-hub-record"]');
    this.guildHubStatsEl = this.query('[data-el="guild-hub-stats"]');
    this.guildHubQuestCardEl = this.query('[data-el="guild-hub-quest-card"]') as HTMLButtonElement;
    this.guildHubLiaQuoteEl = this.query('[data-el="guild-hub-lia-quote"]');
    this.questBoardOverlayEl = this.query('[data-el="quest-board-overlay"]');
    this.draftOverlayEl = this.query('[data-el="draft-overlay"]');
    this.questBoardEl = this.query('[data-el="quest-board"]');
    this.questNpcQuoteEl = this.query('[data-el="quest-npc-quote"]');
    this.draftAscGroupEl = this.query('[data-el="draft-asc-group"]');
    this.draftAscDescEl = this.query('[data-el="draft-asc-desc"]');
    this.draftSeedInputEl = this.query('[data-el="draft-seed-input"]') as HTMLInputElement;
    this.draftGridEl = this.query('[data-el="draft-grid"]');
    this.draftRerollBtnEl = this.query('[data-el="draft-reroll-btn"]') as HTMLButtonElement;
    this.draftSwapCountEl = this.query('[data-el="draft-swap-count"]');
    this.draftSwapBarEl = this.query('[data-el="draft-swap-bar"]');
    this.draftSwapChoicesEl = this.query('[data-el="draft-swap-choices"]');
    this.deckOverlayEl = this.query('[data-el="deck-overlay"]');
    this.deckTabsEl = this.query('[data-el="deck-tabs"]');
    this.deckGridEl = this.query('[data-el="deck-grid"]');
    this.deckEmptyEl = this.query('[data-el="deck-empty"]');
    this.guideOverlayEl = this.query('[data-el="guide-overlay"]');
    this.continueOverlayEl = this.query('[data-el="continue-overlay"]');
    this.continueSummaryEl = this.query('[data-el="continue-summary"]');
    this.pauseOverlayEl = this.query('[data-el="pause-overlay"]');
    this.pauseSubEl = this.query('[data-el="pause-sub"]');
    this.settingsOverlayEl = this.query('[data-el="settings-overlay"]');
    this.rewardOverlayEl = this.query('[data-el="reward-overlay"]');
    this.rewardGridEl = this.query('[data-el="reward-grid"]');
    this.routeOverlayEl = this.query('[data-el="route-overlay"]');
    this.routeMapEl = this.query('[data-el="route-map"]');
    this.shopOverlayEl = this.query('[data-el="shop-overlay"]');
    this.shopBodyEl = this.query('[data-el="shop-body"]');
    this.eventOverlayEl = this.query('[data-el="event-overlay"]');
    this.eventTitleEl = this.query('[data-el="event-title"]');
    this.eventLoreEl = this.query('[data-el="event-lore"]');
    this.eventChoicesEl = this.query('[data-el="event-choices"]');
    this.codexOverlayEl = this.query('[data-el="codex-overlay"]');
    this.codexListEl = this.query('[data-el="codex-list"]');
    this.equipOverlayEl = this.query('[data-el="equip-overlay"]');
    this.equipBodyEl = this.query('[data-el="equip-body"]');
    this.resultOverlayEl = this.query('[data-el="result-overlay"]');
    this.resultTitleEl = this.query('[data-el="result-title"]');
    this.resultStatsEl = this.query('[data-el="result-stats"]');

    this.root.querySelectorAll<HTMLElement>('[data-hud-interactive="true"]').forEach((el) => {
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (el.dataset.testid === 'hud-bottom' && e.target === el) {
          this.controller.recordUiBlockedClick('hud-bottom-empty');
        }
      });
    });

    this.parryBadgeEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.handleQuickParry();
    });

    this.query('[data-el="draw-pile-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openDeckModal('draw');
    });
    this.query('[data-el="discard-pile-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openDeckModal('discard');
    });
    this.deckTabsEl.querySelectorAll<HTMLButtonElement>('[data-deck-tab]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const tab = btn.dataset.deckTab as 'draw' | 'discard' | 'all' | undefined;
        if (tab) this.controller.setDeckViewTab(tab);
      });
    });
    this.query('[data-el="close-deck-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.resumeBattle();
    });

    this.titleContinueBtnEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.continueSavedRun();
    });
    this.titleStartBtnEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.enterNewRunFromTitle();
    });
    this.draftAscGroupEl.querySelectorAll<HTMLButtonElement>('[data-asc]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const level = Number(btn.dataset.asc) as AscensionLevel;
        if (level === 0 || level === 1 || level === 2 || level === 3) {
          this.controller.setAscensionLevel(level);
        }
      });
    });
    this.draftSeedInputEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        this.controller.applyDraftSeed(this.draftSeedInputEl.value);
      }
    });
    this.query('[data-el="draft-seed-apply"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.applyDraftSeed(this.draftSeedInputEl.value);
    });
    this.draftRerollBtnEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.rerollStarterDraft();
    });
    this.query('[data-el="draft-swap-cancel"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.cancelDraftSwap();
    });
    this.query('[data-el="draft-back-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openGuildHub();
    });
    this.query('[data-el="draft-confirm-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.confirmStarterDraft();
    });
    this.query('[data-el="guild-title-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.returnToTitle();
    });
    this.query('[data-el="guild-settings-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.draftConfig = { ...this.controller.getSnapshot().config };
      this.syncSettingsButtons();
      this.controller.openSettingsModal();
    });
    this.guildHubQuestCardEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openQuestBoard();
    });
    this.query('[data-el="guild-board-hotspot"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openQuestBoard();
    });
    this.query('[data-el="guild-mage-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openEquipmentModal();
    });
    this.query('[data-el="guild-lia-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.liaTipIndex = (this.liaTipIndex + 1) % LIA_GUILD_TIPS.length;
      this.guildHubLiaQuoteEl.textContent = LIA_GUILD_TIPS[this.liaTipIndex];
      this.controller.sound.playSelect();
    });
    this.query('[data-el="guild-quest-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openQuestBoard();
    });
    this.query('[data-el="guild-deck-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openStarterDraft();
    });
    this.query('[data-el="guild-equip-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openEquipmentModal();
    });
    this.query('[data-el="guild-codex-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openCodexModal();
    });
    this.query('[data-el="guild-launch-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.launchRunFromGuildHub();
    });
    this.query('[data-el="quest-board-back-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openGuildHub();
    });
    this.query('[data-el="quest-board-launch-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.launchRunFromGuildHub();
    });
    this.query('[data-el="result-guild-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openGuildHub();
    });
    this.query('[data-el="rankup-confirm-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.dismissRankUp();
    });
    this.rankupOverlayEl.addEventListener('pointerdown', (e) => {
      if (e.target === this.rankupOverlayEl) {
        e.stopPropagation();
        this.controller.dismissRankUp();
      }
    });
    this.query('[data-el="title-prologue-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.replayPrologue();
    });
    this.query('[data-el="prologue-skip-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.stopPrologueTyping();
      this.controller.skipPrologue();
    });
    const onPrologueAdvance = (e: Event) => {
      e.stopPropagation();
      if (!this.prologueTypingDone) {
        this.finishPrologueTypingNow();
        return;
      }
      this.controller.advancePrologue();
    };
    this.query('[data-el="prologue-box"]').addEventListener('pointerdown', onPrologueAdvance);
    this.prologueOverlayEl.addEventListener('pointerdown', (e) => {
      if (e.target === this.prologueOverlayEl) {
        onPrologueAdvance(e);
      }
    });
    this.query('[data-el="title-codex-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openCodexModal();
    });
    this.query('[data-el="title-guide-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openGuideModal();
    });
    this.query('[data-el="title-settings-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.draftConfig = { ...this.controller.getSnapshot().config };
      this.syncSettingsButtons();
      this.controller.openSettingsModal();
    });
    this.query('[data-el="close-guide-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.resumeBattle();
    });

    this.query('[data-el="continue-run-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.continueSavedRun();
    });
    this.query('[data-el="discard-save-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.discardSavedRunAndStartNew();
    });

    this.query('[data-el="equip-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openEquipmentModal();
    });
    this.equipStripEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openEquipmentModal();
    });
    this.query('[data-el="route-equip-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openEquipmentModal();
    });
    this.query('[data-el="shop-equip-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openEquipmentModal();
    });
    this.query('[data-el="close-equip-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.resumeBattle();
    });

    this.query('[data-el="codex-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openCodexModal();
    });
    this.query('[data-el="pause-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openPauseMenu();
    });
    this.query('[data-el="settings-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.draftConfig = { ...this.controller.getSnapshot().config };
      this.syncSettingsButtons();
      this.controller.openSettingsModal();
    });

    this.discardBtnEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.handleDiscardSelected();
    });
    this.cancelBtnEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.handleCancel();
    });
    this.basicBoltBtnEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.handleBasicBoltTap();
    });

    this.query('[data-el="resume-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.resumeBattle();
    });
    this.query('[data-el="pause-guide-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.openGuideModal();
    });
    this.query('[data-el="pause-restart-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.startNewRun();
    });
    this.query('[data-el="pause-settings-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.draftConfig = { ...this.controller.getSnapshot().config };
      this.syncSettingsButtons();
      this.controller.openSettingsModal();
    });
    this.query('[data-el="pause-title-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.returnToTitle();
    });

    this.settingsOverlayEl.querySelectorAll<HTMLButtonElement>('.seg-group button').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const userSetting = btn.parentElement?.dataset.userSetting;
        const val = btn.dataset.val;
        if (userSetting && val) {
          if (userSetting === 'sfxVolume') {
            if (val === 'mute') {
              this.controller.updateUserSettings({ sfxMuted: true });
            } else {
              this.controller.updateUserSettings({ sfxMuted: false, sfxVolume: Number(val) });
            }
          } else if (userSetting === 'bgmVolume') {
            if (val === 'mute') {
              this.controller.updateUserSettings({ bgmMuted: true });
            } else {
              this.controller.updateUserSettings({ bgmMuted: false, bgmVolume: Number(val) });
            }
          } else if (userSetting === 'highContrast') {
            this.controller.updateUserSettings({ highContrast: val === 'true' });
          } else if (userSetting === 'showControlHints') {
            this.controller.updateUserSettings({ showControlHints: val === 'true' });
          }
          this.syncSettingsButtons();
          return;
        }

        const group = btn.parentElement?.dataset.group;
        if (!group || !val) return;
        if (group === 'startShieldMode') {
          this.draftConfig = { ...this.draftConfig, startShieldMode: val as StartShieldMode };
        } else if (group === 'starterDeckPreset') {
          this.draftConfig = { ...this.draftConfig, starterDeckPreset: val as StarterDeckPreset };
        } else if (group === 'manaRegenPerSec') {
          this.draftConfig = { ...this.draftConfig, manaRegenPerSec: Number(val) };
        } else if (group === 'basicBoltEnabled') {
          this.draftConfig = { ...this.draftConfig, basicBoltEnabled: val === 'true' };
        }
        this.syncSettingsButtons();
      });
    });

    this.query('[data-el="apply-settings-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.updateBalanceConfigAndRestart(this.draftConfig);
    });
    this.query('[data-el="close-settings-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.resumeBattle();
    });

    this.query('[data-el="skip-reward-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.skipReward();
    });
    this.query('[data-el="leave-shop-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.leaveShop();
    });
    this.query('[data-el="close-codex-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.resumeBattle();
    });
    this.query('[data-el="result-restart-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.startNewRun();
    });
    this.query('[data-el="result-title-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.returnToTitle();
    });

    for (let i = 0; i < 10; i++) {
      const pip = document.createElement('div');
      pip.className = 'mana-pip';
      const fill = document.createElement('div');
      fill.className = 'mana-pip-fill';
      pip.appendChild(fill);
      this.manaPipsEl.appendChild(pip);
    }

    this.syncSettingsButtons();
  }

  private syncSettingsButtons(): void {
    const userSettings = this.controller.getSnapshot().userSettings;
    this.settingsOverlayEl.querySelectorAll<HTMLElement>('.seg-group').forEach((grp) => {
      const userKey = grp.dataset.userSetting;
      if (userKey) {
        let current = '';
        if (userKey === 'sfxVolume') {
          if (userSettings.sfxMuted) {
            current = 'mute';
          } else if (userSettings.sfxVolume <= 0.5) {
            current = '0.4';
          } else if (userSettings.sfxVolume <= 0.9) {
            current = '0.8';
          } else {
            current = '1';
          }
        } else if (userKey === 'bgmVolume') {
          if (userSettings.bgmMuted) {
            current = 'mute';
          } else if (userSettings.bgmVolume <= 0.36) {
            current = '0.3';
          } else if (userSettings.bgmVolume <= 0.6) {
            current = '0.45';
          } else {
            current = '0.8';
          }
        } else if (userKey === 'highContrast') {
          current = String(userSettings.highContrast);
        } else if (userKey === 'showControlHints') {
          current = String(userSettings.showControlHints);
        }
        grp.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.val === current);
        });
        return;
      }

      const key = grp.dataset.group as keyof BalanceConfig | undefined;
      if (!key) return;
      const current = String(this.draftConfig[key]);
      grp.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.val === current);
      });
    });
  }

  private onBattleEvent(evt: BattleEvent): void {
    if (evt.kind === 'cast_succeeded') {
      this.triggerStaffRecoil(evt.definition.theme);
      if (evt.definition.id === 'apocalypse') {
        this.triggerCinematicCutin(
          '✦ 종말의 심판 · APOCALYPSE ✦',
          '전장 전체 심판 · 모든 적 투사체 소멸',
          'legendary',
        );
      } else if (evt.definition.id === 'meteor') {
        this.triggerCinematicCutin(
          '☄️ 메테오 낙하 · METEOR',
          '1.2초 후 광역 대폭발 · 기름 지대 연쇄 점화',
          'fire',
        );
      } else if (evt.definition.id === 'crescendo_wave') {
        this.triggerCinematicCutin(
          '🎵 공명 파동 · CRESCENDO',
          '직선 관통 음파 · 2.2초 광역 기절',
          'arcane',
        );
      }
    } else if (evt.kind === 'dot_tick') {
      const pt = this.projectLogical(evt.pos);
      const label = evt.source === 'poison' ? `☠ -${evt.damage}` : `✦ -${evt.damage}`;
      this.spawnFloatingText(label, pt.x, pt.y - 14, evt.source === 'poison' ? 'heal' : 'combo');
    } else if (evt.kind === 'effect_hit') {
      if (evt.effectKind === 'mana_surge') {
        this.spawnFloatingText(
          `⚡ 마나 +2 · 실드 +${evt.shieldRestored}`,
          window.innerWidth * 0.5,
          window.innerHeight * 0.6,
          'combo',
        );
      } else if (evt.effectKind === 'arcane_cycle') {
        this.spawnFloatingText(
          `🔄 손패 ${evt.splashHits}장 교체 · 마나 +0.5`,
          window.innerWidth * 0.5,
          window.innerHeight * 0.6,
          'combo',
        );
      } else if (evt.damage > 0 && evt.pos) {
        const pt = this.projectLogical(evt.pos);
        if (evt.guarded) {
          this.spawnFloatingText(`🛡 방패 반감! -${evt.damage}`, pt.x, pt.y - 16, 'shield');
        } else if (evt.effectKind === 'apocalypse') {
          const projNote =
            evt.projectilesCleared && evt.projectilesCleared > 0
              ? ` · 투사체 ${evt.projectilesCleared} 소멸`
              : '';
          this.spawnFloatingText(
            `✦ 종말의 심판! -${evt.damage} ×${evt.splashHits}${projNote}`,
            window.innerWidth * 0.5,
            window.innerHeight * 0.36,
            'heavy',
          );
        } else if (evt.effectKind === 'crescendo_wave') {
          this.spawnFloatingText(
            `🎵 공명 파동! -${evt.damage} (2.2초 기절)`,
            pt.x,
            pt.y - 18,
            'combo',
          );
        } else {
          const isHeavy =
            evt.effectKind === 'inferno' ||
            evt.effectKind === 'blizzard' ||
            evt.effectKind === 'thunderstorm' ||
            evt.effectKind === 'earthshatter' ||
            evt.effectKind === 'plague_field' ||
            evt.effectKind === 'soul_drain' ||
            evt.effectKind === 'meteor';
          const isFrost = evt.effectKind === 'frost' || evt.effectKind === 'blizzard';
          const isLightning =
            evt.effectKind === 'chain_lightning' || evt.effectKind === 'thunderstorm';
          const cls = isHeavy ? 'heavy' : isFrost ? 'frost' : isLightning ? 'combo' : 'dmg';
          const prefix = isLightning
            ? '⚡ '
            : isHeavy
              ? isFrost
                ? '❄️ '
                : '🔥 '
              : isFrost
                ? '❄️ '
                : '';
          const suffix = evt.splashHits > 1 ? ` ×${evt.splashHits}` : '';
          this.spawnFloatingText(`${prefix}-${evt.damage}${suffix}`, pt.x, pt.y - 12, cls);
        }
        if (evt.guardBroken) {
          this.spawnFloatingText('💥 방패 파괴!', pt.x, pt.y - 32, 'combo');
        } else if (evt.stunApplied && evt.effectKind !== 'crescendo_wave' && evt.effectKind !== 'apocalypse') {
          this.spawnFloatingText('💫 기절!', pt.x, pt.y - 30, 'combo');
        }
        if (evt.hpRestored && evt.hpRestored > 0) {
          this.spawnFloatingText(
            `+${evt.hpRestored} HP 흡수`,
            window.innerWidth * 0.5,
            window.innerHeight * 0.6,
            'heal',
          );
        }
        if (evt.shieldRestored > 0) {
          this.spawnFloatingText(
            `+${evt.shieldRestored} 실드`,
            window.innerWidth * 0.5,
            window.innerHeight * 0.64,
            'shield',
          );
        }
      } else if (evt.shieldRestored > 0) {
        this.spawnFloatingText(
          `+${evt.shieldRestored} 실드`,
          window.innerWidth * 0.5,
          window.innerHeight * 0.62,
          'shield',
        );
      } else if (evt.hpRestored && evt.hpRestored > 0) {
        this.spawnFloatingText(
          `+${evt.hpRestored} HP`,
          window.innerWidth * 0.5,
          window.innerHeight * 0.6,
          'heal',
        );
      }
    } else if (evt.kind === 'wraith_blinked') {
      const pt = this.projectLogical(evt.pos);
      this.spawnFloatingText('👻 위상 이동!', pt.x, pt.y - 22, 'frost');
    } else if (evt.kind === 'charger_dashed') {
      const pt = this.projectLogical(evt.pos);
      this.spawnFloatingText('⚔ 돌진 강타!', pt.x, pt.y - 24, 'heavy');
    } else if (evt.kind === 'boss_phase_changed') {
      this.triggerCinematicCutin(
        `🔥 ${evt.bossNameKo} · 2페이즈 각성!`,
        '보스의 공격과 소환이 가속됩니다',
        'boss',
      );
    } else if (evt.kind === 'bomber_exploded') {
      const pt = this.projectLogical(evt.pos);
      const label =
        evt.hitCount > 0 ? `💥 연쇄 폭발! -${evt.splashDamage} ×${evt.hitCount}` : '💥 폭파!';
      this.spawnFloatingText(label, pt.x, pt.y - 24, 'heavy');
    } else if (evt.kind === 'enemy_healed') {
      const pt = this.projectLogical(evt.pos);
      this.spawnFloatingText(`✚ +${evt.amount} 치유`, pt.x, pt.y - 22, 'heal');
    } else if (evt.kind === 'combo_triggered') {
      const pt = evt.pos
        ? this.projectLogical(evt.pos)
        : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.36 };
      const label = `✦ ${COMBO_CODEX_CATALOG[evt.comboId].titleKo}!`;
      this.spawnFloatingText(label, pt.x, pt.y - 32, 'combo');
    } else if (evt.kind === 'projectile_reflected') {
      const pt = evt.pos
        ? this.projectLogical(evt.pos)
        : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.48 };
      this.spawnFloatingText(
        evt.activeDeflect ? '✨ 쳐내기 반사! +0.5 마나' : '✨ 반사!',
        pt.x,
        pt.y - 18,
        'combo',
      );
      this.triggerStaffRecoil('frost');
    } else if (evt.kind === 'counter_parry') {
      const pt = this.projectLogical(evt.pos);
      this.spawnFloatingText(
        `⚡ 패링! -${evt.damage} · 실드 +${evt.shieldRestored}`,
        pt.x,
        pt.y - 24,
        'combo',
      );
      this.triggerStaffRecoil('shield');
    } else if (evt.kind === 'enemy_died') {
      const pt = this.projectLogical(evt.pos);
      this.spawnFloatingText('처치!', pt.x, pt.y - 26, 'kill');
    } else if (evt.kind === 'enemy_struck_player') {
      this.flashVignette(evt.hpLost > 0 ? 'hp' : 'shield');
      const label =
        evt.hpLost > 0 ? `-${evt.hpLost} HP` : `🛡 -${evt.shieldAbsorbed} 방어`;
      this.spawnFloatingText(
        label,
        window.innerWidth * 0.24,
        window.innerHeight * 0.28,
        evt.hpLost > 0 ? 'player-hit' : 'shield',
      );
    }
  }

  private spawnFloatingText(
    text: string,
    x: number,
    y: number,
    variant: 'dmg' | 'heavy' | 'frost' | 'shield' | 'heal' | 'combo' | 'kill' | 'player-hit',
  ): void {
    const el = document.createElement('div');
    el.className = `float-combat-text variant-${variant}`;
    el.textContent = text;
    const jitterX = (Math.random() - 0.5) * 18;
    const clampedX = Math.max(56, Math.min(window.innerWidth - 56, x + jitterX));
    const clampedY = Math.max(48, Math.min(window.innerHeight - 96, y));
    el.style.left = `${Math.round(clampedX)}px`;
    el.style.top = `${Math.round(clampedY)}px`;
    this.floatingLayerEl.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, 820);
  }

  private triggerStaffRecoil(theme: CardDefinition['theme']): void {
    this.fpStaffEl.dataset.theme = theme;
    this.fpStaffEl.classList.remove('casting');
    void this.fpStaffEl.offsetWidth;
    this.fpStaffEl.classList.add('casting');
    if (this.staffRecoilTimeout !== null) window.clearTimeout(this.staffRecoilTimeout);
    this.staffRecoilTimeout = window.setTimeout(() => {
      this.fpStaffEl.classList.remove('casting');
    }, 240);
  }

  private triggerRoomTransition(title: string, isBoss: boolean): void {
    this.roomTransitionEl.textContent = title;
    this.roomTransitionEl.classList.toggle('boss', isBoss);
    this.roomTransitionEl.classList.remove('visible');
    void this.roomTransitionEl.offsetWidth;
    this.roomTransitionEl.classList.add('visible');
    if (this.roomTransitionTimeout !== null) window.clearTimeout(this.roomTransitionTimeout);
    this.roomTransitionTimeout = window.setTimeout(() => {
      this.roomTransitionEl.classList.remove('visible');
    }, 1500);
  }

  private flashVignette(kind: 'hp' | 'shield'): void {
    this.vignetteEl.classList.remove('flash-hp', 'flash-shield');
    void this.vignetteEl.offsetWidth;
    this.vignetteEl.classList.add(kind === 'hp' ? 'flash-hp' : 'flash-shield');
    if (this.vignetteTimeout !== null) window.clearTimeout(this.vignetteTimeout);
    this.vignetteTimeout = window.setTimeout(() => {
      this.vignetteEl.classList.remove('flash-hp', 'flash-shield');
    }, 260);
  }

  private query(selector: string): HTMLElement {
    const el = this.root.querySelector<HTMLElement>(selector);
    if (!el) throw new Error(`HUD element missing: ${selector}`);
    return el;
  }

  private render(snap: BattleHudSnapshot): void {
    const hpPct = (snap.hp / snap.maxHp) * 100;
    const shieldPct = Math.min(100, (snap.shield / snap.maxShield) * 100);
    this.hpFillEl.style.width = `${hpPct}%`;
    this.hpGhostEl.style.width = `${hpPct}%`;
    this.hpNumEl.textContent = `${snap.hp} / ${snap.maxHp}`;
    this.shieldFillEl.style.width = `${shieldPct}%`;
    this.shieldGhostEl.style.width = `${shieldPct}%`;
    this.shieldFillEl.classList.toggle('overshield', snap.shield > snap.maxShield);
    this.shieldNumEl.textContent = `${snap.shield} / ${snap.maxShield}`;
    this.goldNumEl.textContent = `${snap.gold}G`;

    const isLowHp = snap.overlay === 'none' && snap.hp > 0 && snap.hp / snap.maxHp <= 0.35;
    this.root.classList.toggle('is-low-hp', isLowHp);
    this.miniVitalsEl.classList.toggle('low-hp', isLowHp);
    this.miniVitalsEl.innerHTML = `<span class="mv-hp">❤ ${snap.hp}</span><span class="mv-shield">🛡 ${snap.shield}</span>`;
    this.slowmoChipEl.classList.toggle('visible', snap.isTacticalSlowMo);

    if (this.lastRenderedShield > 0 && snap.shield === 0 && snap.overlay === 'none') {
      this.spawnFloatingText(
        '💔 실드 파괴!',
        window.innerWidth * 0.5,
        window.innerHeight * 0.44,
        'heavy',
      );
    }
    this.lastRenderedShield = snap.shield;

    // Render projected enemy status badges (Guard / Stun / Slow / Poison / Curse / Vulnerable)
    if (snap.overlay === 'none' && snap.enemyStatuses.length > 0) {
      const clusters: string[] = [];
      for (const es of snap.enemyStatuses) {
        const icons: string[] = [];
        if (es.frontGuard) icons.push('<span class="es-badge" title="정면 방패 반감">🛡</span>');
        if (es.stunned) icons.push('<span class="es-badge" title="기절">💫</span>');
        if (es.slowed) icons.push('<span class="es-badge" title="둔화">❄️</span>');
        if (es.poisoned) icons.push('<span class="es-badge" title="중독">☠️</span>');
        if (es.cursed) icons.push('<span class="es-badge" title="부식 저주">✦</span>');
        if (es.vulnerable) icons.push('<span class="es-badge" title="취약 +25%">💥</span>');
        if (icons.length === 0) continue;
        const pt = this.projectLogical({ x: es.x, d: es.d });
        clusters.push(
          `<div class="enemy-status-cluster" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y - 34)}px">${icons.join('')}</div>`,
        );
      }
      this.enemyStatusLayerEl.innerHTML = clusters.join('');
    } else if (this.enemyStatusLayerEl.innerHTML !== '') {
      this.enemyStatusLayerEl.innerHTML = '';
    }

    const slotIcons = EQUIPMENT_SLOTS.map((slot) => {
      const id = snap.equipped[slot];
      const def = id ? EQUIPMENT_CATALOG[id] : null;
      const cls = def?.isCursed
        ? 'cursed'
        : def && !def.isStarter
          ? 'upgraded'
          : '';
      return `<span class="eq-mini ${cls}" title="${EQUIPMENT_SLOT_LABELS_KO[slot]}: ${def ? def.nameKo : '비어 있음'}">${getEquipmentIconSvg(id)}</span>`;
    }).join('');
    const artIcons = snap.ownedArtifactIds
      .map((id) => {
        const a = ARTIFACT_CATALOG[id];
        return `<span class="eq-mini artifact" title="${a.nameKo}: ${a.shortDescKo}">${getArtifactIconSvg(id)}</span>`;
      })
      .join('');
    const spBadge =
      snap.computedStats.spellPower !== 0
        ? `<span class="eq-sp-tag">${snap.computedStats.spellPower > 0 ? `+${snap.computedStats.spellPower}` : snap.computedStats.spellPower}</span>`
        : '';
    this.equipStripEl.innerHTML = `${slotIcons}${artIcons}${spBadge}`;

    const modLabel =
      snap.roomModifier !== 'none' ? ` · ${ROOM_MODIFIER_META[snap.roomModifier].labelKo}` : '';
    this.roomBannerEl.textContent = snap.isBossRoom
      ? `👑 보스전 · ${snap.roomNameKo}`
      : snap.isEliteRoom
        ? `🔥 정예 · ${snap.roomNameKo}${modLabel} · WAVE ${snap.waveNumber}/${snap.totalWaves}`
        : `${snap.roomNameKo}${modLabel} · WAVE ${snap.waveNumber}/${snap.totalWaves}`;

    const showBossBar = snap.bossStatus !== null && snap.overlay !== 'title';
    this.bossHpBarEl.classList.toggle('visible', showBossBar);
    if (showBossBar && snap.bossStatus) {
      const pct = Math.max(0, Math.min(100, (snap.bossStatus.hp / snap.bossStatus.maxHp) * 100));
      this.bossHpBarEl.classList.toggle('phase-2', snap.bossStatus.phase === 2);
      this.bossNameEl.textContent = `👑 ${snap.bossStatus.nameKo}`;
      this.bossPhaseTagEl.textContent =
        snap.bossStatus.phase === 2 ? '🔥 PHASE 2' : 'PHASE 1';
      this.bossHpFillEl.style.width = `${pct}%`;
      this.bossHpNumEl.textContent = `${snap.bossStatus.hp} / ${snap.bossStatus.maxHp}`;
    }

    this.promptEl.textContent = snap.statusMessage;

    const showBuffBanner = snap.reflectWindowSec > 0 || snap.focusBuffSec > 0;
    this.reflectBannerEl.classList.toggle('visible', showBuffBanner);
    if (showBuffBanner) {
      const parts: string[] = [];
      if (snap.reflectWindowSec > 0) {
        parts.push(`🛡 반사 장막 (${snap.reflectWindowSec.toFixed(1)}s)`);
      }
      if (snap.focusBuffSec > 0) {
        parts.push(`✨ 집중 +0.65/s (${snap.focusBuffSec.toFixed(1)}s)`);
      }
      this.reflectBannerEl.textContent = parts.join('  ·  ');
    }

    const wholeMana = Math.floor(snap.mana);
    this.manaLabelEl.textContent = `마나 ${wholeMana}/${snap.maxMana}`;
    this.manaRegenEl.textContent = `+${snap.manaRegenPerSec.toFixed(2)}/s`;
    const parryReady = snap.parryCooldownSec <= 0;
    this.parryBadgeEl.classList.toggle('ready', parryReady);
    this.parryBadgeEl.textContent = parryReady
      ? '⚡ 패링 [Space]'
      : `⚡ 패링 ${snap.parryCooldownSec.toFixed(1)}s`;
    this.manaWarnEl.textContent = snap.manaShortageWarning ?? '';
    this.manaWarnEl.classList.toggle('visible', snap.manaShortageWarning !== null);

    const pips = this.manaPipsEl.children;
    for (let i = 0; i < pips.length; i++) {
      const fill = pips[i].firstElementChild as HTMLElement;
      const pct = Math.max(0, Math.min(1, snap.mana - i)) * 100;
      fill.style.width = `${pct}%`;
    }

    this.drawCountEl.textContent = String(snap.drawCount);
    this.discardCountEl.textContent = String(snap.discardCount);

    this.basicBoltBtnEl.classList.toggle('visible', snap.basicBoltEnabled);
    if (snap.basicBoltEnabled) {
      this.basicBoltBtnEl.disabled = snap.basicBoltCooldownSec > 0;
      this.basicBoltBtnEl.textContent =
        snap.basicBoltCooldownSec > 0 ? `마탄 ${snap.basicBoltCooldownSec.toFixed(1)}s` : '마탄 (0)';
    }

    const handSig = snap.handSlots
      .map((c) => (c ? `${c.instanceId}:${c.definitionId}` : 'empty'))
      .join('|');
    if (handSig !== this.lastHandSignature) {
      this.lastHandSignature = handSig;
      this.rebuildHandDom(snap);
    }

    const selectedIds =
      snap.selection.kind === 'selected' ? snap.selection.selectedInstanceIds : [];
    const isFusion = snap.selection.kind === 'selected' && snap.selection.isFusion;

    this.fusionBannerEl.classList.toggle('visible', isFusion);
    if (isFusion && snap.selection.kind === 'selected') {
      this.fusionBannerEl.textContent = `★ 합성 준비: ${snap.selection.definition.nameKo} (비용 ${snap.selection.definition.manaCost}) ★`;
    }

    const showSpellPreview = snap.overlay === 'none' && snap.selection.kind === 'selected';
    this.spellPreviewEl.classList.toggle('visible', showSpellPreview);
    if (showSpellPreview && snap.selection.kind === 'selected') {
      const def = snap.selection.definition;
      const fusionDef =
        !isFusion && def.fusionResultId ? snap.catalog[def.fusionResultId] ?? null : null;
      const fusionHint = fusionDef
        ? `<span class="sp-fusion">★ 2장 합성 → ${fusionDef.nameKo}(${fusionDef.manaCost}): ${fusionDef.shortDescKo}</span>`
        : '';
      this.spellPreviewEl.innerHTML = `
        <strong class="sp-name">${def.nameKo} (${def.manaCost}마나)</strong>
        <span class="sp-desc">${def.shortDescKo}</span>
        ${fusionHint}
      `;
    }

    const handCounts = new Map<string, number>();
    for (const slot of snap.handSlots) {
      if (!slot) continue;
      handCounts.set(slot.definitionId, (handCounts.get(slot.definitionId) ?? 0) + 1);
    }

    this.cardsRowEl.querySelectorAll<HTMLButtonElement>('.spell-card').forEach((btn) => {
      const id = Number(btn.dataset.instanceId);
      const defId = btn.dataset.cardId ?? '';
      const def = snap.catalog[defId];
      if (!def) return;
      const isSel = selectedIds.includes(id);
      const canFusePair = Boolean(def.fusionResultId && (handCounts.get(defId) ?? 0) >= 2);
      btn.classList.toggle('selected', isSel);
      btn.classList.toggle('fused', isSel && isFusion);
      btn.classList.toggle('fusion-pair-ready', canFusePair);
      btn.classList.toggle('insufficient', snap.mana < def.manaCost);
    });

    const canDiscard =
      snap.selection.kind === 'selected' && !isFusion && snap.discardCooldownSec <= 0;
    this.discardBtnEl.classList.toggle('ready', canDiscard);
    this.discardBtnEl.disabled = snap.discardCooldownSec > 0 || isFusion;
    this.discardBtnEl.textContent =
      snap.discardCooldownSec > 0 ? `버리기 ${snap.discardCooldownSec.toFixed(1)}s` : '버리기';
    this.cancelBtnEl.classList.toggle('active', snap.selection.kind === 'selected');

    const isSelfSelected =
      snap.selection.kind === 'selected' &&
      snap.selection.definition.targetType === 'self' &&
      snap.overlay === 'none';
    const inFrontZone = isSelfSelected && isInSelfCastZone(snap.hoverLogical);
    this.selfCastZoneEl.classList.toggle('visible', isSelfSelected);
    this.selfCastZoneEl.classList.toggle('in-zone', inFrontZone);
    if (isSelfSelected && snap.selection.kind === 'selected') {
      this.selfCastSubEl.textContent = inFrontZone
        ? `지금 놓거나 클릭하여 [${snap.selection.definition.nameKo}] 전개!`
        : `내 바로 앞 파란 영역에 드롭/클릭해 [${snap.selection.definition.nameKo}] 시전`;
    }

    this.root.classList.toggle(
      'is-title-mode',
      snap.overlay === 'title' ||
        snap.overlay === 'prologue' ||
        snap.overlay === 'rank_up' ||
        snap.overlay === 'guild_hub' ||
        snap.overlay === 'quest_board' ||
        snap.overlay === 'draft',
    );
    this.root.classList.toggle('is-slowmo', snap.isTacticalSlowMo);
    this.root.classList.toggle('high-contrast', snap.userSettings.highContrast);
    this.promptEl.classList.toggle(
      'hints-hidden',
      !snap.userSettings.showControlHints && snap.selection.kind === 'idle',
    );

    if (snap.selection.kind === 'selected') {
      this.fpStaffEl.dataset.theme = snap.selection.definition.theme;
      this.fpStaffEl.classList.add('aiming');
    } else {
      delete this.fpStaffEl.dataset.theme;
      this.fpStaffEl.classList.remove('aiming');
    }

    if (
      snap.overlay === 'title' ||
      snap.overlay === 'prologue' ||
      snap.overlay === 'rank_up' ||
      snap.overlay === 'guild_hub'
    ) {
      this.lastTransitionNodeId = '';
    } else if (snap.overlay === 'none' && snap.currentNodeId !== this.lastTransitionNodeId) {
      this.lastTransitionNodeId = snap.currentNodeId;
      const bannerTitle = snap.isBossRoom
        ? `👑 보스 출현 · ${snap.roomNameKo}`
        : snap.isEliteRoom
          ? `🔥 정예 전투 · ${snap.roomNameKo}`
          : `⚔️ ${snap.roomNameKo}`;
      this.triggerRoomTransition(bannerTitle, snap.isBossRoom);
    }

    // Overlays visibility
    this.titleOverlayEl.classList.toggle('visible', snap.overlay === 'title');
    this.prologueOverlayEl.classList.toggle('visible', snap.overlay === 'prologue');
    this.rankupOverlayEl.classList.toggle('visible', snap.overlay === 'rank_up');
    this.guildHubOverlayEl.classList.toggle('visible', snap.overlay === 'guild_hub');
    if (snap.overlay === 'rank_up' && snap.rankUpInfo) {
      const ru = snap.rankUpInfo;
      this.rankupBadgeEl.innerHTML = `
        <span class="rankup-kicker">GUILD RANK PROMOTION</span>
        <div class="rankup-from-to">
          <span class="rankup-old">${ru.fromRank}</span>
          <span class="rankup-arrow">▶</span>
          <span class="rankup-new">${ru.toRank}</span>
        </div>
        <strong class="rankup-title">${ru.toRank}랭크 · ${ru.titleKo}</strong>
      `;
      this.rankupQuoteEl.textContent = ru.quoteKo;
    }
    this.questBoardOverlayEl.classList.toggle('visible', snap.overlay === 'quest_board');
    this.draftOverlayEl.classList.toggle('visible', snap.overlay === 'draft');
    this.deckOverlayEl.classList.toggle('visible', snap.overlay === 'deck');
    this.guideOverlayEl.classList.toggle('visible', snap.overlay === 'guide');
    this.continueOverlayEl.classList.toggle('visible', snap.overlay === 'continue');
    this.pauseOverlayEl.classList.toggle('visible', snap.overlay === 'pause');
    this.settingsOverlayEl.classList.toggle('visible', snap.overlay === 'settings');
    this.rewardOverlayEl.classList.toggle('visible', snap.overlay === 'reward');
    this.routeOverlayEl.classList.toggle('visible', snap.overlay === 'route');
    this.shopOverlayEl.classList.toggle('visible', snap.overlay === 'shop');
    this.eventOverlayEl.classList.toggle('visible', snap.overlay === 'event');
    this.codexOverlayEl.classList.toggle('visible', snap.overlay === 'codex');
    this.equipOverlayEl.classList.toggle('visible', snap.overlay === 'equipment');
    this.resultOverlayEl.classList.toggle('visible', snap.overlay === 'result');

    this.syncPixelSceneAnimation(
      snap.overlay === 'title'
        ? 'title'
        : snap.overlay === 'prologue'
          ? 'prologue'
          : snap.overlay === 'guild_hub'
            ? 'guild_hub'
            : 'none',
    );

    if (snap.overlay === 'prologue' && snap.prologueLine) {
      const line = snap.prologueLine;
      const key = `${line.stepIndex}:${line.textKo}`;
      if (key !== this.lastPrologueKey) {
        this.lastPrologueKey = key;
        this.prologueSpeakerEl.textContent = line.speakerKo;
        this.prologueRoleEl.textContent = line.roleKo;
        this.prologueStepEl.textContent = `${line.stepIndex + 1} / ${line.totalSteps}`;
        this.prologueNextLabelEl.textContent =
          line.stepIndex + 1 >= line.totalSteps ? '길드 입장 ▶' : '다음 ▶';
        this.startPrologueTyping(line.textKo);
      }
    } else if (this.lastPrologueKey !== '') {
      this.lastPrologueKey = '';
      this.stopPrologueTyping();
    }

    if (snap.overlay === 'title') {
      const rs = snap.runStats;
      const guildRank = getGuildRank(rs.victories);
      this.titleStatsEl.classList.add('visible');
      this.titleStatsEl.textContent =
        rs.totalRuns > 0
          ? `🏅 길드 ${guildRank.rank}랭크 [${guildRank.titleKo}] · 의뢰 완수 ${rs.victories}회 · 최고 ${rs.bestRoomsCleared}방`
          : `🏅 길드 ${guildRank.rank}랭크 [${guildRank.titleKo}] · 첫 의뢰를 수주하세요`;

      const p = snap.savedRunPreview;
      this.titleContinueBtnEl.classList.toggle('visible', p !== null);
      this.titleSaveBoxEl.classList.toggle('visible', p !== null);
      const startLabel = this.titleStartBtnEl.querySelector<HTMLElement>('[data-el="title-start-label"]');
      if (startLabel) {
        startLabel.textContent = p !== null ? '새 모험 시작' : '길드 입장 · 모험 시작';
      }
      if (p) {
        const boundaryLabel =
          p.boundary === 'shop'
            ? '상점'
            : p.boundary === 'reward'
              ? '전투 보상'
              : '경로 선택';
        this.titleSaveBoxEl.textContent = `${p.roomNameKo} (${boundaryLabel}) · HP ${p.hp}/${p.maxHp} · ${p.gold}G · ${p.deckSize}장`;
      }
    }

    if (snap.overlay === 'settings') {
      this.syncSettingsButtons();
    }

    if (snap.overlay === 'continue' && snap.savedRunPreview) {
      const p = snap.savedRunPreview;
      const boundaryLabel =
        p.boundary === 'shop'
          ? '상점 방문 중'
          : p.boundary === 'reward'
            ? '전투 보상 선택'
            : '분기 경로 선택';
      this.continueSummaryEl.innerHTML = `
        <div><span>저장 위치</span><strong>${p.roomNameKo} (${boundaryLabel})</strong></div>
        <div><span>HP / 골드</span><strong>${p.hp}/${p.maxHp} · ${p.gold}G</strong></div>
        <div><span>덱 / 돌파 방</span><strong>${p.deckSize}장 · ${p.roomsCleared}방</strong></div>
        ${p.recoveredFromBackup ? '<div><span>복구 상태</span><strong>백업(.bak)에서 복구됨</strong></div>' : ''}
      `;
    }

    if (snap.overlay === 'pause') {
      const asc = (snap.config.ascensionLevel ?? 0) as AscensionLevel;
      this.pauseSubEl.textContent = `시드 #${snap.runSeed} · ${ASCENSION_META[asc].labelKo} · 전투 시계 정지`;
    }

    const draftSig = snap.starterDraft
      ? `${snap.starterDraft.deckDefinitionIds.join(',')}|${snap.starterDraft.rerollsRemaining}|${snap.starterDraft.swapsRemaining}|${snap.starterDraft.selectedSlotIndex}|${snap.starterDraft.swapCandidates.join(',')}|${snap.config.ascensionLevel ?? 0}|${snap.runSeed}`
      : '';
    const deckSig =
      snap.overlay === 'deck'
        ? `${snap.deckViewTab}:${snap.drawPileIds.join(',')}:${snap.discardPileIds.join(',')}:${snap.deckDefinitionIds.join(',')}`
        : '';
    const equipSig = `${EQUIPMENT_SLOTS.map((s) => snap.equipped[s] ?? '').join(',')}|${snap.inventoryEquipmentIds.join(',')}|${snap.ownedArtifactIds.join(',')}|${snap.canSwapEquipment}|${snap.activeShopEquipment.map((e) => `${e.id}:${e.purchased}`).join(',')}|${snap.activeShopArtifact ? `${snap.activeShopArtifact.id}:${snap.activeShopArtifact.purchased}` : ''}`;
    const modalSig = `${snap.overlay}:${snap.activeQuest.id}:${snap.gold}:${snap.hp}:${snap.deckDefinitionIds.length}:${snap.currentNodeId}:${snap.discoveredCombos.join(',')}:${snap.shopRemoveUsed}:${snap.shopHealUsed}:${equipSig}:${draftSig}:${deckSig}`;
    if (modalSig !== this.lastModalSignature) {
      this.lastModalSignature = modalSig;
      if (snap.overlay === 'guild_hub') this.renderGuildHub(snap);
      if (snap.overlay === 'quest_board') this.renderQuestBoardModal(snap);
      if (snap.overlay === 'draft') this.renderDraftModal(snap);
      if (snap.overlay === 'deck') this.renderDeckModal(snap);
      if (snap.overlay === 'reward') this.renderRewardModal(snap);
      if (snap.overlay === 'route') this.renderRouteModal(snap);
      if (snap.overlay === 'shop') this.renderShopModal(snap);
      if (snap.overlay === 'event') this.renderEventModal(snap);
      if (snap.overlay === 'codex') this.renderCodexModal(snap);
      if (snap.overlay === 'equipment') this.renderEquipmentModal(snap);
      if (snap.overlay === 'result') this.renderResultModal(snap);
    }
  }

  private renderGuildHub(snap: BattleHudSnapshot): void {
    const rs = snap.runStats;
    const guildRank = getGuildRank(rs.victories);
    this.guildHubRankEl.textContent = `🏅 길드 ${guildRank.rank}랭크 · ${guildRank.titleKo}`;
    this.guildHubRecordEl.textContent =
      rs.totalRuns > 0
        ? `의뢰 완수 ${rs.victories}회 · 최고 ${rs.bestRoomsCleared}방`
        : '신입 모험가 · 첫 출정 준비';

    const stats = snap.computedStats;
    const deckCount = snap.starterDraft?.deckDefinitionIds.length ?? snap.deckDefinitionIds.length;
    const asc = (snap.config.ascensionLevel ?? 0) as AscensionLevel;
    const ascTag = asc > 0 ? ` · A${asc}` : '';
    this.guildHubStatsEl.textContent = `HP ${snap.maxHp} · 실드 ${stats.maxShield} · 마나 +${stats.manaRegenPerSec.toFixed(2)}/s · 덱 ${deckCount}장${ascTag}`;

    const q = snap.activeQuest;
    this.guildHubQuestCardEl.className = `guild-active-quest-card rank-${q.rank}`;
    this.guildHubQuestCardEl.innerHTML = `
      <div class="gaq-top">
        <span class="quest-rank-tag">${q.rank}</span>
        <span class="gaq-kicker">수주 중인 의뢰 · 탭하여 변경</span>
      </div>
      <strong class="gaq-title">${q.titleKo}</strong>
      <span class="gaq-sub">${q.regionKo} · 보스: ${q.targetBossNameKo}</span>
    `;
    this.liaTipIndex = -1;
    if (snap.lastRunOutcome === 'victory') {
      this.guildHubLiaQuoteEl.textContent =
        '리아: "🎉 의뢰 완수를 축하드려요! 길드 명성이 한층 높아졌어요. 다음 의뢰를 확인해 보실래요?"';
    } else if (snap.lastRunOutcome === 'defeated') {
      this.guildHubLiaQuoteEl.textContent =
        '리아: "무사히 돌아오셨군요! 벽난로 앞에서 덱과 장비를 정비하고 다시 도전해 봐요."';
    } else {
      this.guildHubLiaQuoteEl.textContent = q.npcQuoteKo;
    }
  }

  private renderQuestBoardModal(snap: BattleHudSnapshot): void {
    this.questBoardEl.innerHTML = '';
    for (const qid of QUEST_ORDER) {
      const q = QUEST_CATALOG[qid];
      const isSel = snap.activeQuest.id === qid;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `quest-board-card rank-${q.rank}${isSel ? ' selected' : ''}`;
      btn.dataset.hudInteractive = 'true';
      btn.dataset.testid = `quest-${qid}`;
      btn.innerHTML = `
        <div class="qbc-head">
          <span class="quest-rank-tag">${q.rank}</span>
          <strong>${q.titleKo}</strong>
          ${isSel ? '<span class="qbc-selected-pill">선택됨</span>' : ''}
        </div>
        <p class="qbc-desc">📍 ${q.regionKo} · 클리어 보너스 +${q.rewardGoldBonus}G</p>
        <div class="qbc-foot">
          <span>${q.typeLabelKo}</span>
          <span>👑 ${q.targetBossNameKo}</span>
        </div>
      `;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.controller.selectQuest(qid);
      });
      this.questBoardEl.appendChild(btn);
    }
    this.questNpcQuoteEl.textContent = snap.activeQuest.npcQuoteKo;
  }

  private renderDeckModal(snap: BattleHudSnapshot): void {
    const drawTab = this.deckTabsEl.querySelector<HTMLButtonElement>('[data-deck-tab="draw"]');
    const discardTab = this.deckTabsEl.querySelector<HTMLButtonElement>('[data-deck-tab="discard"]');
    const allTab = this.deckTabsEl.querySelector<HTMLButtonElement>('[data-deck-tab="all"]');
    if (drawTab) {
      drawTab.textContent = `드로우 더미 (${snap.drawPileIds.length})`;
      drawTab.classList.toggle('active', snap.deckViewTab === 'draw');
    }
    if (discardTab) {
      discardTab.textContent = `버림 더미 (${snap.discardPileIds.length})`;
      discardTab.classList.toggle('active', snap.deckViewTab === 'discard');
    }
    if (allTab) {
      allTab.textContent = `전체 덱 (${snap.deckDefinitionIds.length})`;
      allTab.classList.toggle('active', snap.deckViewTab === 'all');
    }

    const ids =
      snap.deckViewTab === 'draw'
        ? snap.drawPileIds
        : snap.deckViewTab === 'discard'
          ? snap.discardPileIds
          : snap.deckDefinitionIds;

    const counts = new Map<string, number>();
    for (const id of ids) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }

    this.deckGridEl.innerHTML = '';
    this.deckEmptyEl.classList.toggle('visible', counts.size === 0);

    for (const [defId, count] of counts.entries()) {
      const def = snap.catalog[defId];
      if (!def) continue;
      const isPair = Boolean(def.fusionResultId && count >= 2);
      const card = document.createElement('div');
      card.className = `draft-card theme-${def.theme} ${isPair ? 'paired' : ''}`;
      card.innerHTML = `
        <span class="deck-card-count">×${count}</span>
        <span class="draft-card-cost">${def.manaCost}</span>
        <div class="card-icon">${getCardSvg(def.theme, def.id)}</div>
        <strong>${def.nameKo}</strong>
        <span class="draft-card-desc">${def.shortDescKo}</span>
      `;
      this.deckGridEl.appendChild(card);
    }
  }

  private renderDraftModal(snap: BattleHudSnapshot): void {
    const draft = snap.starterDraft;
    if (!draft) return;

    const asc = (snap.config.ascensionLevel ?? 0) as AscensionLevel;
    this.draftAscGroupEl.querySelectorAll<HTMLButtonElement>('[data-asc]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.asc) === asc);
    });
    this.draftAscDescEl.textContent = ASCENSION_META[asc].descKo;
    if (document.activeElement !== this.draftSeedInputEl) {
      this.draftSeedInputEl.value = String(snap.runSeed);
    }

    this.draftRerollBtnEl.disabled = draft.rerollsRemaining <= 0;
    this.draftRerollBtnEl.textContent = `🎲 전체 리롤 (${draft.rerollsRemaining}/3)`;
    this.draftSwapCountEl.textContent = `개별 교체 ${draft.swapsRemaining}/3`;

    // Count duplicate fusion-eligible cards to highlight synergy pairs
    const counts = new Map<string, number>();
    for (const id of draft.deckDefinitionIds) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }

    this.draftGridEl.innerHTML = '';
    draft.deckDefinitionIds.forEach((defId, idx) => {
      const def = snap.catalog[defId];
      if (!def) return;
      const isSelected = draft.selectedSlotIndex === idx;
      const isFusionPair = Boolean(def.fusionResultId && (counts.get(defId) ?? 0) >= 2);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `draft-card theme-${def.theme} ${isSelected ? 'selected' : ''} ${isFusionPair ? 'paired' : ''}`;
      btn.disabled = draft.swapsRemaining <= 0;
      btn.dataset.hudInteractive = 'true';
      btn.dataset.testid = `draft-slot-${idx}`;
      btn.innerHTML = `
        <span class="draft-card-cost">${def.manaCost}</span>
        <div class="card-icon">${getCardSvg(def.theme, def.id)}</div>
        <strong>${def.nameKo}</strong>
        <span class="draft-card-desc">${def.shortDescKo}</span>
      `;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.controller.selectDraftSlot(idx);
      });
      this.draftGridEl.appendChild(btn);
    });

    const showSwapBar =
      draft.selectedSlotIndex !== null &&
      draft.swapCandidates.length > 0 &&
      draft.swapsRemaining > 0;
    this.draftSwapBarEl.classList.toggle('visible', showSwapBar);
    if (showSwapBar) {
      this.draftSwapChoicesEl.innerHTML = '';
      draft.swapCandidates.forEach((candId, cIdx) => {
        const def = snap.catalog[candId];
        if (!def) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'draft-choice-btn';
        btn.dataset.hudInteractive = 'true';
        btn.dataset.testid = `draft-choice-${cIdx}`;
        btn.innerHTML = `
          <div class="card-icon">${getCardSvg(def.theme, def.id)}</div>
          <div class="draft-choice-meta">
            <strong>${def.nameKo} (${def.manaCost})</strong>
            <span>${def.shortDescKo}</span>
          </div>
        `;
        btn.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          this.controller.applyDraftSwap(candId);
        });
        this.draftSwapChoicesEl.appendChild(btn);
      });
    }
  }

  private renderEventModal(snap: BattleHudSnapshot): void {
    const evt = snap.activeEvent;
    if (!evt) return;
    this.eventTitleEl.textContent = evt.titleKo;
    this.eventLoreEl.textContent = evt.loreKo;
    this.eventChoicesEl.innerHTML = '';
    for (const ch of evt.choices) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'event-choice-btn';
      btn.dataset.hudInteractive = 'true';
      btn.dataset.testid = `event-choice-${ch.id}`;
      const cantAffordGold = Boolean(ch.goldCost && snap.gold < ch.goldCost);
      const cantAffordHp = Boolean(ch.hpCost && snap.hp <= ch.hpCost);
      btn.disabled = cantAffordGold || cantAffordHp;
      btn.innerHTML = `
        <strong>${ch.labelKo}</strong>
        <span>${ch.descKo}</span>
      `;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.controller.pickEventChoice(ch.id);
      });
      this.eventChoicesEl.appendChild(btn);
    }
  }

  private renderRewardModal(snap: BattleHudSnapshot): void {
    this.rewardGridEl.innerHTML = '';
    for (const opt of snap.activeRewards) {
      const def = snap.catalog[opt.cardDefinitionId];
      if (!def) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `reward-card ${opt.kind === 'duplicate_owned' ? 'duplicate' : ''}`;
      btn.dataset.hudInteractive = 'true';
      btn.dataset.testid = `reward-${opt.id}`;
      btn.innerHTML = `
        <span class="reward-badge">${opt.labelKo}</span>
        <div class="card-icon">${getCardSvg(def.theme, def.id)}</div>
        <strong>${def.nameKo} (마나 ${def.manaCost})</strong>
        <span class="reward-desc">${def.shortDescKo}</span>
      `;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.controller.pickRewardOption(opt.id);
      });
      this.rewardGridEl.appendChild(btn);
    }
  }

  private renderRouteModal(snap: BattleHudSnapshot): void {
    this.routeMapEl.innerHTML = '';
    const q = snap.activeQuest;
    const questHeader = document.createElement('div');
    questHeader.className = 'route-quest-banner';
    questHeader.innerHTML = `
      <span>📜 <strong>[${q.rank}랭크 · ${q.typeLabelKo}] ${q.titleKo}</strong> (${q.regionKo})</span>
      <span class="rq-target">🎯 목표: ${q.targetBossNameKo}</span>
    `;
    this.routeMapEl.appendChild(questHeader);

    const tiersWrap = document.createElement('div');
    tiersWrap.className = 'route-tiers-row';

    const tiers = [1, 2, 3, 4, 5, 6, 7];
    for (const tier of tiers) {
      const col = document.createElement('div');
      col.className = 'route-tier';
      const nodes = snap.routeGraph.filter((n) => n.tier === tier);
      for (const node of nodes) {
        const isCurrent = node.id === snap.currentNodeId;
        const isCleared = snap.clearedNodeIds.includes(node.id);
        const isAvailable = snap.availableNextNodeIds.includes(node.id);
        const modId = snap.nodeModifiers[node.id] ?? 'none';
        const scout = getNodeScoutInfo(node, modId, q);
        const modBadge =
          modId !== 'none'
            ? `<span class="route-mod-pill">${ROOM_MODIFIER_META[modId].labelKo}</span>`
            : '';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `route-node type-${node.type} ${isCurrent ? 'current' : ''} ${isCleared ? 'cleared' : ''} ${isAvailable ? 'available' : ''}`;
        btn.disabled = !isAvailable;
        btn.dataset.hudInteractive = 'true';
        btn.dataset.testid = `route-${node.id}`;
        btn.title = `${scout.threatKo} | ${scout.lootKo}`;
        const icon =
          node.type === 'boss'
            ? '👑'
            : node.type === 'elite'
              ? '💀'
              : node.type === 'shop'
                ? '🪙'
                : node.type === 'rest'
                  ? '🔥'
                  : node.type === 'event'
                    ? '❓'
                    : '⚔️';
        btn.innerHTML = `
          <span class="route-title">${icon} ${node.nameKo}</span>
          <span class="route-scout-meta"><em class="route-danger">${scout.dangerStars}</em> · ${scout.threatKo}</span>
          <span class="route-loot">${scout.lootKo}</span>
          ${modBadge}
        `;
        if (isAvailable) {
          btn.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            this.controller.selectNextRouteNode(node.id);
          });
        }
        col.appendChild(btn);
      }
      tiersWrap.appendChild(col);
    }
    this.routeMapEl.appendChild(tiersWrap);
  }

  private renderShopModal(snap: BattleHudSnapshot): void {
    this.shopBodyEl.innerHTML = '';

    const npcBar = document.createElement('div');
    npcBar.className = 'npc-dialogue-bar merchant';
    npcBar.innerHTML = `
      <img class="guild-lia-mini" src="./assets/art/barto_portrait.png" alt="상인 바르토" />
      <span class="npc-speech"><strong>떠돌이 상인 바르토:</strong> "어서 오게, 견습 마법사! 소굴 깊숙이 가기 전에 좋은 장비와 주문을 챙겨두라고."</span>
    `;
    this.shopBodyEl.appendChild(npcBar);

    const topRow = document.createElement('div');
    topRow.className = 'shop-items-row';
    for (const item of snap.activeShopItems) {
      const def = snap.catalog[item.cardDefinitionId];
      if (!def) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'reward-card';
      btn.disabled = item.purchased || snap.gold < item.price;
      btn.dataset.hudInteractive = 'true';
      btn.dataset.testid = `shop-buy-${item.id}`;
      btn.innerHTML = `
        <span class="reward-badge">${item.purchased ? '구매 완료' : `${item.price}G`}</span>
        <strong>${def.nameKo}</strong>
        <span class="reward-desc">${def.shortDescKo}</span>
      `;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.controller.buyShopCard(item.id);
      });
      topRow.appendChild(btn);
    }
    this.shopBodyEl.appendChild(topRow);

    if (snap.activeShopEquipment.length > 0 || snap.activeShopArtifact) {
      const eqRow = document.createElement('div');
      eqRow.className = 'shop-equip-row';
      for (const eq of snap.activeShopEquipment) {
        const def = EQUIPMENT_CATALOG[eq.equipmentId];
        if (!def) continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `reward-card ${def.isCursed ? 'cursed-shop-card' : 'equip-shop-card'}`;
        btn.disabled = eq.purchased || snap.gold < eq.price;
        btn.dataset.hudInteractive = 'true';
        btn.dataset.testid = `shop-buy-${eq.id}`;
        const badgeText = eq.purchased
          ? '구매 완료'
          : def.isCursed
            ? `☠️ 저주 · ${EQUIPMENT_SLOT_LABELS_KO[def.slot]} · ${eq.price}G`
            : `${EQUIPMENT_SLOT_LABELS_KO[def.slot]} · ${eq.price}G`;
        btn.innerHTML = `
          <span class="reward-badge">${badgeText}</span>
          <strong class="shop-item-title">${getEquipmentIconSvg(eq.equipmentId)} ${def.nameKo}</strong>
          <span class="reward-desc">${def.shortDescKo}</span>
        `;
        btn.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          this.controller.buyShopEquipment(eq.id);
        });
        eqRow.appendChild(btn);
      }

      if (snap.activeShopArtifact) {
        const art = snap.activeShopArtifact;
        const aDef = ARTIFACT_CATALOG[art.artifactId];
        if (aDef) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'reward-card artifact-shop-card';
          btn.disabled = art.purchased || snap.gold < art.price;
          btn.dataset.hudInteractive = 'true';
          btn.dataset.testid = `shop-buy-${art.id}`;
          btn.innerHTML = `
            <span class="reward-badge">${art.purchased ? '보유 중' : `✨ 아티팩트 · ${art.price}G`}</span>
            <strong class="shop-item-title">${getArtifactIconSvg(art.artifactId)} ${aDef.nameKo}</strong>
            <span class="reward-desc">${aDef.shortDescKo}</span>
          `;
          btn.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            this.controller.buyShopArtifact(art.id);
          });
          eqRow.appendChild(btn);
        }
      }

      this.shopBodyEl.appendChild(eqRow);
    }

    const services = document.createElement('div');
    services.className = 'shop-services';

    const healBtn = document.createElement('button');
    healBtn.type = 'button';
    healBtn.className = 'secondary-btn';
    healBtn.disabled = snap.shopHealUsed || snap.gold < SHOP_HEAL_PRICE || snap.hp >= snap.maxHp;
    healBtn.textContent = snap.shopHealUsed ? '회복 완료' : `HP +25 회복 (${SHOP_HEAL_PRICE}G)`;
    healBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.buyShopHeal();
    });

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'secondary-btn';
    removeBtn.disabled =
      snap.shopRemoveUsed || snap.gold < SHOP_REMOVE_PRICE || snap.deckDefinitionIds.length <= 5;
    removeBtn.textContent = snap.shopRemoveUsed
      ? '카드 제거 완료'
      : `덱 1장 압축 제거 (${SHOP_REMOVE_PRICE}G · 현재 ${snap.deckDefinitionIds.length}장)`;
    removeBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.removeShopCard(0);
    });

    services.appendChild(healBtn);
    services.appendChild(removeBtn);
    this.shopBodyEl.appendChild(services);
  }

  private renderCodexModal(snap: BattleHudSnapshot): void {
    this.codexListEl.innerHTML = '';

    const tabBar = document.createElement('div');
    tabBar.className = 'codex-tabs';
    const tabs: Array<{ id: 'combos' | 'cards' | 'monsters'; label: string }> = [
      { id: 'combos', label: '✦ 합성 & 연계 (9)' },
      { id: 'cards', label: `🃏 마법 도감 (${Object.keys(snap.catalog).length})` },
      { id: 'monsters', label: '👹 몬스터 도감 (13)' },
    ];
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `deck-tab-btn${this.codexTab === t.id ? ' active' : ''}`;
      btn.dataset.hudInteractive = 'true';
      btn.textContent = t.label;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.codexTab = t.id;
        this.renderCodexModal(snap);
      });
      tabBar.appendChild(btn);
    }
    this.codexListEl.appendChild(tabBar);

    if (this.codexTab === 'combos') {
      const ids: ComboId[] = [
        'fireball_fusion',
        'frost_fusion',
        'lightning_fusion',
        'shield_fusion',
        'bash_fusion',
        'poison_fusion',
        'siphon_fusion',
        'oil_ignition',
        'projectile_reflect',
      ];
      for (const id of ids) {
        const entry = COMBO_CODEX_CATALOG[id];
        const discovered = snap.discoveredCombos.includes(id);
        const row = document.createElement('div');
        row.className = `codex-row ${discovered ? 'discovered' : ''}`;
        row.innerHTML = discovered
          ? `<strong>✦ ${entry.titleKo}</strong><p>${entry.ruleKo}</p>`
          : `<strong>??? (${entry.titleKo.split('→')[0].trim()} · 미발견)</strong><p>전투 중 연계를 발동하면 상세 규칙이 기록됩니다.</p>`;
        this.codexListEl.appendChild(row);
      }
      return;
    }

    if (this.codexTab === 'cards') {
      const grid = document.createElement('div');
      grid.className = 'codex-card-grid';
      for (const def of Object.values(snap.catalog)) {
        const el = document.createElement('div');
        el.className = `codex-card-tile theme-${def.theme}`;
        el.innerHTML = `
          <span class="cct-cost">${def.manaCost}</span>
          <span class="cct-icon">${getCardSvg(def.theme, def.id)}</span>
          <div class="cct-body">
            <strong>${def.nameKo}${def.rarity === 'legendary' ? ' ★' : ''}</strong>
            <small>${def.shortDescKo}</small>
          </div>
        `;
        grid.appendChild(el);
      }
      this.codexListEl.appendChild(grid);
      return;
    }

    const bestiary: Array<{ name: string; tag: string; tip: string }> = [
      { name: '해골 병사', tag: '근접', tip: '전방으로 전진해 근접 타격. 황금 경고 시 Space 패링 유효.' },
      { name: '고블린 척후', tag: '고속 근접', tip: '빠르게 접근해 타격. 서리·회오리·배쉬로 템포 차단.' },
      { name: '폭탄 고블린', tag: '자폭 / 연쇄폭발', tip: '처치 시 폭발해 주변 적에게 18 광역 피해! 먼저 저격하면 역이용 가능.' },
      { name: '철벽 방패병', tag: '정면 방어', tip: '직격 투사체 50% 반감. 배쉬(방패 파괴)·독안개·광역 주문이 핵심.' },
      { name: '돌격 기사', tag: '중거리 돌진', tip: '중거리에서 힘을 모은 뒤 순간 돌진 강타! 배쉬·공명 파동·패링으로 끊기.' },
      { name: '유령 암살자', tag: '위상 이동', tip: '3.6초마다 반대 레인으로 순간이동. 연쇄 번개·광역·독 장판이 유효.' },
      { name: '심연 마법사', tag: '원거리', tip: '반사 가능한 마력탄 발사. Space 쳐내기로 +0.5 마나 & 역반사!' },
      { name: '심연 사제', tag: '치유 지원', tip: '주기적으로 아군 HP +14 치유. 공명 파동으로 후열까지 동시 저격.' },
      { name: '심연 강령술사', tag: '소환사', tip: '후열에서 해골 하수인을 계속 소환. 최우선 제거 대상.' },
      { name: '👑 심연의 리치 군주', tag: '보스 · 지하묘지', tip: '해골 소환 + 원거리 탄막. 2페이즈 각성 시 공격 속도 가속.' },
      { name: '👑 용암 골렘 군주', tag: '보스 · 용암 광산', tip: '정면 방패 보유! 배쉬로 방패를 깨거나 독/저주/광역으로 공략.' },
      { name: '👑 빙결의 여왕', tag: '보스 · 빙결 성채', tip: '유령 소환 + 2페이즈 시 마나 회복 -0.25/s 한기 오라 전개.' },
      { name: '👑 심연의 마왕', tag: '최종 의뢰 보스', tip: '마왕성 옥좌의 지배자. 친위 돌격기사·강령술사와 함께 압박.' },
    ];
    const bGrid = document.createElement('div');
    bGrid.className = 'codex-bestiary-grid';
    for (const m of bestiary) {
      const row = document.createElement('div');
      row.className = 'codex-row discovered';
      row.innerHTML = `<strong>${m.name} <em>[${m.tag}]</em></strong><p>${m.tip}</p>`;
      bGrid.appendChild(row);
    }
    this.codexListEl.appendChild(bGrid);
  }

  private startEquipmentDrag(
    e: PointerEvent,
    eqId: string,
    sourceBtn: HTMLButtonElement,
    canSwap: boolean,
  ): void {
    if (!canSwap) return;
    const def = EQUIPMENT_CATALOG[eqId];
    if (!def) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const pointerId = e.pointerId;
    let isDragging = false;
    let ghostEl: HTMLElement | null = null;
    const targetSlotEl = this.equipBodyEl.querySelector<HTMLElement>(
      `[data-drop-slot="${def.slot}"]`,
    );

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      sourceBtn.classList.remove('dragging');
      targetSlotEl?.classList.remove('drop-ready', 'drop-hover');
      ghostEl?.remove();
      ghostEl = null;
    };

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!isDragging && Math.hypot(dx, dy) > 8) {
        isDragging = true;
        sourceBtn.classList.add('dragging');
        targetSlotEl?.classList.add('drop-ready');
        ghostEl = document.createElement('div');
        ghostEl.className = `item-drag-ghost${def.isCursed ? ' cursed' : ''}`;
        ghostEl.innerHTML = `${getEquipmentIconSvg(eqId)}<span>${def.nameKo}</span>`;
        document.body.appendChild(ghostEl);
      }
      if (isDragging && ghostEl) {
        ghostEl.style.transform = `translate3d(${Math.round(ev.clientX)}px, ${Math.round(ev.clientY)}px, 0) translate(-50%, -60%)`;
        if (targetSlotEl) {
          const r = targetSlotEl.getBoundingClientRect();
          const over =
            ev.clientX >= r.left - 18 &&
            ev.clientX <= r.right + 18 &&
            ev.clientY >= r.top - 18 &&
            ev.clientY <= r.bottom + 18;
          targetSlotEl.classList.toggle('drop-hover', over);
        }
      }
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const wasDragging = isDragging;
      const hitTarget =
        wasDragging && targetSlotEl
          ? (() => {
              const r = targetSlotEl.getBoundingClientRect();
              return (
                ev.clientX >= r.left - 24 &&
                ev.clientX <= r.right + 24 &&
                ev.clientY >= r.top - 24 &&
                ev.clientY <= r.bottom + 24
              );
            })()
          : false;
      cleanup();
      if (!wasDragging || hitTarget) {
        this.controller.equipFromInventory(eqId);
      }
    };

    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  }

  private renderEquipmentModal(snap: BattleHudSnapshot): void {
    this.equipBodyEl.innerHTML = '';
    const st = snap.computedStats;

    const statsBar = document.createElement('div');
    statsBar.className = 'equip-stats-bar';
    statsBar.innerHTML = `
      <div><span>주문 공격력</span><strong>${st.spellPower >= 0 ? `+${st.spellPower}` : st.spellPower}</strong></div>
      <div><span>최대 실드</span><strong>${st.maxShield}</strong></div>
      <div><span>마나 재생</span><strong>+${st.manaRegenPerSec.toFixed(2)}/s</strong></div>
      <div><span>주문 범위</span><strong>${st.areaRadiusBonus >= 0 ? '+' : ''}${st.areaRadiusBonus.toFixed(2)}</strong></div>
    `;
    this.equipBodyEl.appendChild(statsBar);

    const paperdollRow = document.createElement('div');
    paperdollRow.className = 'equip-paperdoll-row';

    const avatarBox = document.createElement('div');
    avatarBox.className = 'equip-avatar-card';
    const rankInfo = getGuildRank(snap.runStats.victories);
    avatarBox.innerHTML = `
      <img class="equip-mage-avatar" src="./assets/art/mage_avatar.png" alt="견습 마법사" />
      <span class="equip-avatar-rank">${rankInfo.rank}랭크</span>
      <small>${rankInfo.titleKo}</small>
    `;
    paperdollRow.appendChild(avatarBox);

    const slotsGrid = document.createElement('div');
    slotsGrid.className = 'equip-slots-grid';
    for (const slot of EQUIPMENT_SLOTS) {
      const equipId = snap.equipped[slot];
      const def = equipId ? EQUIPMENT_CATALOG[equipId] : null;
      const card = document.createElement('div');
      const stateCls = def?.isCursed
        ? 'cursed'
        : def && !def.isStarter
          ? 'upgraded'
          : '';
      card.className = `equip-slot-card ${stateCls}`;
      card.dataset.testid = `equip-slot-${slot}`;
      card.dataset.dropSlot = slot;
      card.innerHTML = `
        <span class="equip-slot-label">${EQUIPMENT_SLOT_LABELS_KO[slot]}${def?.isCursed ? ' · ☠️ 저주' : ''}</span>
        <div class="equip-slot-main">
          <span class="equip-icon-frame">${getEquipmentIconSvg(equipId)}</span>
          <div class="equip-slot-text">
            <strong class="equip-item-name">${def ? def.nameKo : '— 비어 있음 —'}</strong>
            <span class="equip-item-desc">${def ? def.shortDescKo : '장비를 드래그하거나 탭해 장착'}</span>
          </div>
        </div>
      `;
      slotsGrid.appendChild(card);
    }
    paperdollRow.appendChild(slotsGrid);
    this.equipBodyEl.appendChild(paperdollRow);

    if (snap.ownedArtifactIds.length > 0) {
      const artRow = document.createElement('div');
      artRow.className = 'artifact-pill-row';
      for (const id of snap.ownedArtifactIds) {
        const a = ARTIFACT_CATALOG[id];
        const pill = document.createElement('div');
        pill.className = 'artifact-pill';
        pill.innerHTML = `<span class="art-icon-mini">${getArtifactIconSvg(id)}</span><div><strong>${a.nameKo}</strong><span>${a.shortDescKo}</span></div>`;
        artRow.appendChild(pill);
      }
      this.equipBodyEl.appendChild(artRow);
    }

    const bagSection = document.createElement('div');
    bagSection.className = 'equip-bag-section';
    const bagTitle = document.createElement('div');
    bagTitle.className = 'equip-bag-header';
    bagTitle.innerHTML = `
      <span>보유 장비 가방 (${snap.inventoryEquipmentIds.length})</span>
      <span class="equip-lock-note ${snap.canSwapEquipment ? 'unlocked' : ''}">
        ${snap.canSwapEquipment ? '✓ 안전 구간 — 드래그 또는 탭으로 장착 교체' : '🔒 전투 중 교체 불가 (방 사이 안전 구간에서 교체)'}
      </span>
    `;
    bagSection.appendChild(bagTitle);

    const bagList = document.createElement('div');
    bagList.className = 'equip-bag-list';
    if (snap.inventoryEquipmentIds.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'equip-bag-empty';
      empty.textContent = '교체 대기 중인 장비가 없습니다.';
      bagList.appendChild(empty);
    } else {
      snap.inventoryEquipmentIds.forEach((eqId, idx) => {
        const def = EQUIPMENT_CATALOG[eqId];
        if (!def) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `equip-bag-item ${def.isCursed ? 'cursed' : ''}`;
        btn.disabled = !snap.canSwapEquipment;
        btn.dataset.hudInteractive = 'true';
        btn.dataset.testid = `equip-bag-${eqId}-${idx}`;
        btn.innerHTML = `
          <span class="equip-bag-left">
            <span class="equip-icon-frame sm">${getEquipmentIconSvg(eqId)}</span>
            <span><strong>${def.nameKo}</strong> (${EQUIPMENT_SLOT_LABELS_KO[def.slot]}) — ${def.shortDescKo}</span>
          </span>
          <span class="equip-swap-cta">${snap.canSwapEquipment ? '드래그/탭' : '잠김'}</span>
        `;
        btn.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          this.startEquipmentDrag(e, eqId, btn, snap.canSwapEquipment);
        });
        bagList.appendChild(btn);
      });
    }
    bagSection.appendChild(bagList);
    this.equipBodyEl.appendChild(bagSection);
  }

  private renderResultModal(snap: BattleHudSnapshot): void {
    const t = snap.runTotals;
    const asc = (snap.config.ascensionLevel ?? 0) as AscensionLevel;
    const rankInfo = getGuildRank(snap.runStats.victories);
    const q = snap.activeQuest;
    this.resultTitleEl.textContent = snap.isRunVictory
      ? `✦ [${q.rank}랭크] ${q.titleKo} 완수! ✦`
      : `의뢰 실패 — ${q.titleKo}`;
    this.resultStatsEl.innerHTML = `
      <div><span>모험가 길드 랭크</span><strong>${rankInfo.rank}랭크 · ${rankInfo.titleKo}</strong></div>
      <div><span>수행 의뢰 / 목표</span><strong>[${q.rank}] ${q.targetBossNameKo}</strong></div>
      <div><span>런 시드 / 난이도</span><strong>#${snap.runSeed} · ${ASCENSION_META[asc].labelKo}</strong></div>
      <div><span>돌파한 전투방</span><strong>${t.roomsCleared}방</strong></div>
      <div><span>총 카드 시전 / 합성</span><strong>${t.cardsCast}회 / ${t.fusionsCast}회</strong></div>
      <div><span>총 가한 피해 / 최종 골드</span><strong>${t.totalDamageDealt} · ${snap.gold}G</strong></div>
    `;
  }

  private isPointInsideHandDock(clientX: number, clientY: number): boolean {
    const rect = this.hudBottomEl.getBoundingClientRect();
    return (
      clientX >= rect.left - 8 &&
      clientX <= rect.right + 8 &&
      clientY >= rect.top - 4 &&
      clientY <= rect.bottom + 8
    );
  }

  private showDragGhost(
    def: CardDefinition,
    isFusion: boolean,
    x: number,
    y: number,
    isTouch = false,
  ): void {
    this.dragGhostEl.className = `drag-card-ghost visible theme-${def.theme}${isFusion ? ' fused' : ''}`;
    this.dragGhostEl.innerHTML = `
      <span class="card-cost">${def.manaCost}</span>
      <span class="card-icon">${getCardSvg(def.theme, def.id)}</span>
      <span class="card-name">${isFusion ? `★ ${def.nameKo}` : def.nameKo}</span>
    `;
    this.moveDragGhost(x, y, isTouch);
  }

  private moveDragGhost(x: number, y: number, isTouch = false): void {
    const yOffset = isTouch ? '-120%' : '-88%';
    this.dragGhostEl.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, ${yOffset})`;
  }

  private hideDragGhost(): void {
    this.dragGhostEl.className = 'drag-card-ghost';
    this.dragGhostEl.innerHTML = '';
  }

  private startCardPointerInteraction(
    e: PointerEvent,
    instanceId: number,
    cardEl: HTMLButtonElement,
  ): void {
    if (e.button === 2) {
      this.controller.handleCancel();
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    this.activeDragCleanup?.();

    const pointerId = e.pointerId;
    const isTouch = e.pointerType === 'touch';
    const startX = e.clientX;
    const startY = e.clientY;
    let isDragging = false;
    let activeDef: CardDefinition | null = null;

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      cardEl.classList.remove('dragging-source');
      this.hideDragGhost();
      if (this.activeDragCleanup === cleanup) {
        this.activeDragCleanup = null;
      }
    };

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;

      if (!isDragging) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < DRAG_THRESHOLD_PX) {
          return;
        }
        if (!this.controller.beginCardDrag(instanceId)) {
          cleanup();
          return;
        }
        isDragging = true;
        cardEl.classList.add('dragging-source');
        const snap = this.controller.getSnapshot();
        if (snap.selection.kind === 'selected') {
          activeDef = snap.selection.definition;
          this.showDragGhost(activeDef, snap.selection.isFusion, ev.clientX, ev.clientY, isTouch);
        }
      }

      this.moveDragGhost(ev.clientX, ev.clientY, isTouch);

      if (this.isPointInsideHandDock(ev.clientX, ev.clientY)) {
        this.dragGhostEl.classList.add('cancel-zone');
        this.dragGhostEl.classList.remove('ready-zone');
        this.controller.handleBattlefieldHover(null, null);
        return;
      }

      this.dragGhostEl.classList.remove('cancel-zone');
      const { ground, enemyId } = this.sampleBattlefield(ev.clientX, ev.clientY);
      this.controller.handleBattlefieldHover(ground, enemyId);

      const isReady =
        activeDef?.targetType === 'self'
          ? isInSelfCastZone(ground)
          : ground !== null || enemyId !== null;
      this.dragGhostEl.classList.toggle('ready-zone', isReady);
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();

      if (!isDragging) {
        this.controller.handleCardTap(instanceId);
        return;
      }

      if (this.isPointInsideHandDock(ev.clientX, ev.clientY)) {
        this.controller.endCardDragCancel('손패로 되돌려 취소됨');
        return;
      }

      const { ground, enemyId } = this.sampleBattlefield(ev.clientX, ev.clientY);
      this.controller.commitCardDrag(ground, enemyId);
    };

    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
      if (isDragging) {
        this.controller.endCardDragCancel();
      }
    };

    this.activeDragCleanup = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  }

  private rebuildHandDom(snap: BattleHudSnapshot): void {
    this.cardsRowEl.innerHTML = '';
    snap.handSlots.forEach((card, slotIdx) => {
      if (!card) {
        const empty = document.createElement('div');
        empty.className = 'spell-card empty';
        empty.dataset.testid = `card-slot-${slotIdx + 1}`;
        empty.textContent = '비어 있음';
        this.cardsRowEl.appendChild(empty);
        return;
      }

      const def = snap.catalog[card.definitionId];
      if (!def) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `spell-card theme-${def.theme}`;
      btn.dataset.hudInteractive = 'true';
      btn.dataset.testid = `card-slot-${slotIdx + 1}`;
      btn.dataset.instanceId = String(card.instanceId);
      btn.dataset.cardId = def.id;
      btn.title = `${def.nameKo} (비용 ${def.manaCost}) — ${def.shortDescKo}`;
      btn.innerHTML = `
        <span class="card-hotkey">${slotIdx + 1}</span>
        <span class="card-fusion-tag">★합성</span>
        <span class="card-cost">${def.manaCost}</span>
        <span class="card-icon">${getCardSvg(def.theme, def.id)}</span>
        <span class="card-name">${def.nameKo}</span>
        <span class="card-tag">${def.shortDescKo}</span>
      `;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.startCardPointerInteraction(e, card.instanceId, btn);
      });
      this.cardsRowEl.appendChild(btn);
    });
  }

  private syncPixelSceneAnimation(mode: 'none' | 'title' | 'prologue' | 'guild_hub'): void {
    if (this.activeSceneCanvasMode === mode) return;
    this.activeSceneCanvasMode = mode;
    if (mode === 'none') {
      if (this.sceneAnimRafId !== null) {
        cancelAnimationFrame(this.sceneAnimRafId);
        this.sceneAnimRafId = null;
      }
      return;
    }

    // Immediate first frame draw so screenshots & first paint are instant
    const nowSec = performance.now() / 1000;
    if (mode === 'title') {
      renderTitleSceneCanvas(this.titleSceneCanvasEl, nowSec);
    } else if (mode === 'prologue') {
      renderGuildInteriorCanvas(this.prologueSceneCanvasEl, nowSec);
    } else {
      renderGuildInteriorCanvas(this.guildHubSceneCanvasEl, nowSec);
    }
    this.lastSceneRenderMs = performance.now();

    if (this.sceneAnimRafId === null) {
      const tick = (nowMs: number) => {
        if (this.activeSceneCanvasMode === 'none') {
          this.sceneAnimRafId = null;
          return;
        }
        // Throttle pixel-art scene redraws to ~20fps for authentic retro feel & low CPU
        if (nowMs - this.lastSceneRenderMs >= 48) {
          this.lastSceneRenderMs = nowMs;
          const tSec = nowMs / 1000;
          if (this.activeSceneCanvasMode === 'title') {
            renderTitleSceneCanvas(this.titleSceneCanvasEl, tSec);
          } else if (this.activeSceneCanvasMode === 'prologue') {
            renderGuildInteriorCanvas(this.prologueSceneCanvasEl, tSec);
          } else if (this.activeSceneCanvasMode === 'guild_hub') {
            renderGuildInteriorCanvas(this.guildHubSceneCanvasEl, tSec);
          }
        }
        this.sceneAnimRafId = requestAnimationFrame(tick);
      };
      this.sceneAnimRafId = requestAnimationFrame(tick);
    }
  }

  private startPrologueTyping(fullText: string): void {
    this.stopPrologueTyping();
    this.prologueFullText = fullText;
    this.prologueTypingDone = false;
    let charIdx = 0;
    this.prologueTextEl.textContent = '';
    this.prologueTypeTimer = window.setInterval(() => {
      charIdx += 2;
      if (charIdx >= this.prologueFullText.length) {
        this.finishPrologueTypingNow();
      } else {
        this.prologueTextEl.textContent = this.prologueFullText.slice(0, charIdx);
      }
    }, 22);
  }

  private finishPrologueTypingNow(): void {
    this.stopPrologueTyping();
    this.prologueTypingDone = true;
    this.prologueTextEl.textContent = this.prologueFullText;
  }

  private stopPrologueTyping(): void {
    if (this.prologueTypeTimer !== null) {
      window.clearInterval(this.prologueTypeTimer);
      this.prologueTypeTimer = null;
    }
  }

  private triggerCinematicCutin(
    title: string,
    subtitle: string,
    tone: 'legendary' | 'fire' | 'arcane' | 'boss',
  ): void {
    if (this.cutinTimeout !== null) {
      window.clearTimeout(this.cutinTimeout);
      this.cutinTimeout = null;
    }
    this.cinematicCutinEl.className = `cinematic-cutin tone-${tone}`;
    this.cinematicCutinEl.innerHTML = `
      <div class="cutin-band">
        <strong class="cutin-title">${title}</strong>
        <span class="cutin-sub">${subtitle}</span>
      </div>
    `;
    void this.cinematicCutinEl.offsetWidth;
    this.cinematicCutinEl.classList.add('active');
    this.cutinTimeout = window.setTimeout(() => {
      this.cinematicCutinEl.classList.remove('active');
      this.cutinTimeout = null;
    }, 1150);
  }

  dispose(): void {
    if (this.cutinTimeout !== null) {
      window.clearTimeout(this.cutinTimeout);
      this.cutinTimeout = null;
    }
    this.stopPrologueTyping();
    this.syncPixelSceneAnimation('none');
    this.activeDragCleanup?.();
    this.unsubSnap?.();
    this.unsubEvents?.();
  }
}
