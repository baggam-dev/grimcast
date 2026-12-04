import type {
  BattleController,
  BattleHudSnapshot,
} from '../../application/BattleController.ts';
import type { BattleEvent } from '../../domain/battle/BattleState.ts';
import type { CardDefinition } from '../../domain/cards/types.ts';
import type {
  BalanceConfig,
  StartShieldMode,
  StarterDeckPreset,
} from '../../domain/run/BalanceConfig.ts';

function getCardSvg(theme: CardDefinition['theme']): string {
  switch (theme) {
    case 'fire':
      return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none"><path d="M12 2c2 4 6 6 6 11a6 6 0 1 1-12 0c0-2.5 1.5-5 3-6.5 0 2 1.2 3 2.5 3.5C11 7 11.5 4.5 12 2Z" fill="#ff7b29" stroke="#ffd27d" stroke-width="1.3"/></svg>`;
    case 'frost':
      return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none"><path d="M12 2v20M2 12h20M5 5l14 14M19 5 5 19" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="3" fill="#e0f2fe"/></svg>`;
    case 'oil':
      return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none"><path d="M12 3c3.5 5.2 6 8.2 6 11.5a6 6 0 1 1-12 0C6 11.2 8.5 8.2 12 3Z" fill="#2c241b" stroke="#d4a259" stroke-width="1.6"/></svg>`;
    case 'wind':
      return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none"><path d="M4 7h14a2 2 0 1 0-2-2M3 12h16a2 2 0 1 1-2 2M6 17h9" stroke="#5eead4" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'shield':
      return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none"><path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6l-7-3Z" fill="#2563eb" stroke="#93c5fd" stroke-width="1.6"/><path d="M12 7v8M8 11h8" stroke="#e0f2fe" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  }
}

export class BattleHud {
  private readonly root: HTMLElement;
  private readonly controller: BattleController;

  private vignetteEl!: HTMLElement;
  private hpFillEl!: HTMLElement;
  private hpNumEl!: HTMLElement;
  private shieldFillEl!: HTMLElement;
  private shieldNumEl!: HTMLElement;
  private roomBannerEl!: HTMLElement;
  private promptEl!: HTMLElement;
  private selfCastZoneEl!: HTMLButtonElement;
  private manaLabelEl!: HTMLElement;
  private manaPipsEl!: HTMLElement;
  private manaRegenEl!: HTMLElement;
  private manaWarnEl!: HTMLElement;
  private drawCountEl!: HTMLElement;
  private discardCountEl!: HTMLElement;
  private cardsRowEl!: HTMLElement;
  private discardBtnEl!: HTMLButtonElement;
  private cancelBtnEl!: HTMLButtonElement;
  private basicBoltBtnEl!: HTMLButtonElement;

  private pauseOverlayEl!: HTMLElement;
  private settingsOverlayEl!: HTMLElement;
  private resultOverlayEl!: HTMLElement;
  private resultTitleEl!: HTMLElement;
  private resultStatsEl!: HTMLElement;

  private draftConfig: BalanceConfig;
  private lastHandSignature = '';
  private unsubSnap: (() => void) | null = null;
  private unsubEvents: (() => void) | null = null;
  private vignetteTimeout: number | null = null;

  constructor(root: HTMLElement, controller: BattleController) {
    this.root = root;
    this.controller = controller;
    this.draftConfig = { ...controller.getSnapshot().config };
    this.buildDom();
    this.unsubSnap = this.controller.subscribe((snap) => this.render(snap));
    this.unsubEvents = this.controller.onBattleEvent((evt) => this.onBattleEvent(evt));
  }

  private buildDom(): void {
    this.root.innerHTML = `
      <div class="hit-vignette" data-el="vignette"></div>

      <header class="hud-top" data-hud-interactive="true">
        <div class="vitals-stack" data-hud-interactive="true">
          <div class="vital-row">
            <span class="vital-label">HP</span>
            <div class="vital-bar">
              <div class="vital-fill hp" data-el="hp-fill"></div>
              <span class="vital-num" data-el="hp-num"></span>
            </div>
          </div>
          <div class="vital-row">
            <span class="vital-label">실드</span>
            <div class="vital-bar">
              <div class="vital-fill shield" data-el="shield-fill"></div>
              <span class="vital-num" data-el="shield-num"></span>
            </div>
          </div>
        </div>

        <div class="top-center-stack">
          <div class="room-banner" data-el="room-banner" data-hud-interactive="true">ROOM 01 · WAVE 1 / 3</div>
          <div class="prompt-strip" data-el="prompt" data-testid="prompt-strip"></div>
        </div>

        <div class="top-actions" data-hud-interactive="true">
          <button type="button" class="icon-btn" data-hud-interactive="true" data-testid="pause-btn" data-el="pause-btn" title="일시정지">⏸</button>
          <button type="button" class="icon-btn" data-hud-interactive="true" data-testid="settings-btn" data-el="settings-btn" title="밸런스 토글">⚙️</button>
        </div>
      </header>

      <div class="hud-mid">
        <button
          type="button"
          class="self-cast-zone"
          data-hud-interactive="true"
          data-testid="self-cast-zone"
          data-el="self-cast-zone"
        >
          <span class="self-cast-title">✦ 자기 시전 확인 존 ✦</span>
          <span class="self-cast-sub">여기를 탭하여 실드 +15 회복</span>
        </button>
      </div>

      <footer class="hud-bottom" data-hud-interactive="true" data-testid="hud-bottom">
        <div class="mana-row" data-hud-interactive="true">
          <div class="mana-strip" data-hud-interactive="true">
            <span class="mana-label" data-el="mana-label"></span>
            <div class="mana-pips" data-el="mana-pips"></div>
            <span class="mana-regen" data-el="mana-regen"></span>
          </div>
          <span class="mana-warn" data-el="mana-warn"></span>
        </div>

        <div class="hand-dock" data-hud-interactive="true">
          <div class="left-controls" data-hud-interactive="true">
            <div class="side-pile" data-hud-interactive="true">
              <span>드로우</span>
              <strong data-el="draw-count" data-testid="draw-count">5</strong>
            </div>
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
            <div class="side-pile compact" data-hud-interactive="true">
              <span>버림 <strong data-el="discard-count" data-testid="discard-count">0</strong></span>
            </div>
          </div>
        </div>
      </footer>

      <!-- Pause Modal -->
      <div class="modal-backdrop" data-el="pause-overlay" data-testid="pause-overlay" data-hud-interactive="true">
        <div class="modal-card" data-hud-interactive="true">
          <h3>일시정지</h3>
          <p class="modal-sub">전투 시계(30Hz)가 정지되었습니다.</p>
          <div class="modal-actions">
            <button type="button" class="primary-btn" data-el="resume-btn" data-testid="resume-btn" data-hud-interactive="true">계속하기</button>
            <button type="button" class="secondary-btn" data-el="pause-restart-btn" data-hud-interactive="true">방 재시작</button>
            <button type="button" class="secondary-btn" data-el="pause-settings-btn" data-hud-interactive="true">⚙️ 밸런스 설정</button>
          </div>
        </div>
      </div>

      <!-- BalanceConfig Debug Toggle Modal (DEC-004) -->
      <div class="modal-backdrop" data-el="settings-overlay" data-testid="settings-overlay" data-hud-interactive="true">
        <div class="modal-card wide" data-hud-interactive="true">
          <h3>⚙️ BalanceConfig 실험 토글</h3>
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
              <button type="button" data-val="balanced_4_3">화염구4·실드3</button>
              <button type="button" data-val="aggressive_5_2">화염구5·실드2</button>
            </div>
          </div>
          <div class="setting-row">
            <span>마나 회복</span>
            <div class="seg-group" data-group="manaRegenPerSec">
              <button type="button" data-val="0.8">0.8/s</button>
              <button type="button" data-val="1">1.0/s</button>
              <button type="button" data-val="1.25">1.25/s</button>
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
            <button type="button" class="primary-btn" data-el="apply-settings-btn" data-testid="apply-settings-btn" data-hud-interactive="true">적용 & 방 재시작</button>
            <button type="button" class="secondary-btn" data-el="close-settings-btn" data-testid="close-settings-btn" data-hud-interactive="true">닫기</button>
          </div>
        </div>
      </div>

      <!-- Result Modal -->
      <div class="modal-backdrop" data-el="result-overlay" data-testid="result-overlay" data-hud-interactive="true">
        <div class="modal-card" data-hud-interactive="true">
          <h3 data-el="result-title">ROOM 01 클리어!</h3>
          <div class="result-stats" data-el="result-stats"></div>
          <div class="modal-actions">
            <button type="button" class="primary-btn" data-el="result-restart-btn" data-testid="result-restart-btn" data-hud-interactive="true">다시 도전</button>
          </div>
        </div>
      </div>
    `;

    this.vignetteEl = this.query('[data-el="vignette"]');
    this.hpFillEl = this.query('[data-el="hp-fill"]');
    this.hpNumEl = this.query('[data-el="hp-num"]');
    this.shieldFillEl = this.query('[data-el="shield-fill"]');
    this.shieldNumEl = this.query('[data-el="shield-num"]');
    this.roomBannerEl = this.query('[data-el="room-banner"]');
    this.promptEl = this.query('[data-el="prompt"]');
    this.selfCastZoneEl = this.query('[data-el="self-cast-zone"]') as HTMLButtonElement;
    this.manaLabelEl = this.query('[data-el="mana-label"]');
    this.manaPipsEl = this.query('[data-el="mana-pips"]');
    this.manaRegenEl = this.query('[data-el="mana-regen"]');
    this.manaWarnEl = this.query('[data-el="mana-warn"]');
    this.drawCountEl = this.query('[data-el="draw-count"]');
    this.discardCountEl = this.query('[data-el="discard-count"]');
    this.cardsRowEl = this.query('[data-el="cards-row"]');
    this.discardBtnEl = this.query('[data-el="discard-btn"]') as HTMLButtonElement;
    this.cancelBtnEl = this.query('[data-el="cancel-btn"]') as HTMLButtonElement;
    this.basicBoltBtnEl = this.query('[data-el="basic-bolt-btn"]') as HTMLButtonElement;

    this.pauseOverlayEl = this.query('[data-el="pause-overlay"]');
    this.settingsOverlayEl = this.query('[data-el="settings-overlay"]');
    this.resultOverlayEl = this.query('[data-el="result-overlay"]');
    this.resultTitleEl = this.query('[data-el="result-title"]');
    this.resultStatsEl = this.query('[data-el="result-stats"]');

    // Block all HUD pointerdowns from bleeding into the 3D battlefield canvas
    this.root.querySelectorAll<HTMLElement>('[data-hud-interactive="true"]').forEach((el) => {
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (el.dataset.testid === 'hud-bottom' && e.target === el) {
          this.controller.recordUiBlockedClick('hud-bottom-empty');
        }
      });
    });

    // Top controls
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

    // Combat actions
    this.selfCastZoneEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.handleSelfCastZoneTap();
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

    // Pause overlay actions
    this.query('[data-el="resume-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.resumeBattle();
    });
    this.query('[data-el="pause-restart-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.restartRoom();
    });
    this.query('[data-el="pause-settings-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.draftConfig = { ...this.controller.getSnapshot().config };
      this.syncSettingsButtons();
      this.controller.openSettingsModal();
    });

    // Settings overlay segmented buttons
    this.settingsOverlayEl.querySelectorAll<HTMLButtonElement>('.seg-group button').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const group = btn.parentElement?.dataset.group;
        const val = btn.dataset.val;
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

    // Result overlay
    this.query('[data-el="result-restart-btn"]').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.restartRoom();
    });

    // Build 10 mana pips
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
    this.settingsOverlayEl.querySelectorAll<HTMLElement>('.seg-group').forEach((grp) => {
      const key = grp.dataset.group as keyof BalanceConfig | undefined;
      if (!key) return;
      const current = String(this.draftConfig[key]);
      grp.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.val === current);
      });
    });
  }

  private onBattleEvent(evt: BattleEvent): void {
    if (evt.kind === 'enemy_struck_player') {
      this.flashVignette(evt.hpLost > 0 ? 'hp' : 'shield');
    }
  }

  private flashVignette(kind: 'hp' | 'shield'): void {
    this.vignetteEl.classList.remove('flash-hp', 'flash-shield');
    void this.vignetteEl.offsetWidth;
    this.vignetteEl.classList.add(kind === 'hp' ? 'flash-hp' : 'flash-shield');
    if (this.vignetteTimeout !== null) {
      window.clearTimeout(this.vignetteTimeout);
    }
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
    // Vitals
    this.hpFillEl.style.width = `${(snap.hp / snap.maxHp) * 100}%`;
    this.hpNumEl.textContent = `${snap.hp} / ${snap.maxHp}`;
    this.shieldFillEl.style.width = `${Math.min(100, (snap.shield / snap.maxShield) * 100)}%`;
    this.shieldFillEl.classList.toggle('overshield', snap.shield > snap.maxShield);
    this.shieldNumEl.textContent = `${snap.shield} / ${snap.maxShield}`;

    // Wave & Prompt
    this.roomBannerEl.textContent = `ROOM 01 · WAVE ${snap.waveNumber} / ${snap.totalWaves}`;
    this.promptEl.textContent = snap.statusMessage;

    // Mana bar
    const wholeMana = Math.floor(snap.mana);
    this.manaLabelEl.textContent = `마나 ${wholeMana}/${snap.maxMana}`;
    this.manaRegenEl.textContent = `+${snap.manaRegenPerSec.toFixed(1)}/s`;
    this.manaWarnEl.textContent = snap.manaShortageWarning ?? '';
    this.manaWarnEl.classList.toggle('visible', snap.manaShortageWarning !== null);

    const pips = this.manaPipsEl.children;
    for (let i = 0; i < pips.length; i++) {
      const fill = pips[i].firstElementChild as HTMLElement;
      const pct = Math.max(0, Math.min(1, snap.mana - i)) * 100;
      fill.style.width = `${pct}%`;
    }

    // Pile counts
    this.drawCountEl.textContent = String(snap.drawCount);
    this.discardCountEl.textContent = String(snap.discardCount);

    // Basic bolt button
    this.basicBoltBtnEl.classList.toggle('visible', snap.basicBoltEnabled);
    if (snap.basicBoltEnabled) {
      this.basicBoltBtnEl.disabled = snap.basicBoltCooldownSec > 0;
      this.basicBoltBtnEl.textContent =
        snap.basicBoltCooldownSec > 0 ? `마탄 ${snap.basicBoltCooldownSec.toFixed(1)}s` : '마탄 (0)';
    }

    // Hand slots rebuild only when instance composition changes
    const handSig = snap.handSlots.map((c) => (c ? `${c.instanceId}:${c.definitionId}` : 'empty')).join('|');
    if (handSig !== this.lastHandSignature) {
      this.lastHandSignature = handSig;
      this.rebuildHandDom(snap);
    }

    // Update card selection & mana affordability classes
    const selectedId = snap.selection.kind === 'selected' ? snap.selection.instanceId : null;
    this.cardsRowEl.querySelectorAll<HTMLButtonElement>('.spell-card').forEach((btn) => {
      const id = Number(btn.dataset.instanceId);
      const defId = btn.dataset.cardId ?? '';
      const def = snap.catalog[defId];
      if (!def) return;
      btn.classList.toggle('selected', selectedId === id);
      btn.classList.toggle('insufficient', snap.mana < def.manaCost);
    });

    // Discard & Cancel buttons
    const canDiscard = snap.selection.kind === 'selected' && snap.discardCooldownSec <= 0;
    this.discardBtnEl.classList.toggle('ready', canDiscard);
    this.discardBtnEl.disabled = snap.discardCooldownSec > 0;
    this.discardBtnEl.textContent =
      snap.discardCooldownSec > 0 ? `버리기 ${snap.discardCooldownSec.toFixed(1)}s` : '버리기';
    this.cancelBtnEl.classList.toggle('active', snap.selection.kind === 'selected');

    // Self-cast confirm zone
    const isSelfSelected =
      snap.selection.kind === 'selected' &&
      snap.selection.definition.targetType === 'self' &&
      snap.overlay === 'none';
    this.selfCastZoneEl.classList.toggle('visible', isSelfSelected);

    // Overlays
    this.pauseOverlayEl.classList.toggle('visible', snap.overlay === 'pause');
    this.settingsOverlayEl.classList.toggle('visible', snap.overlay === 'settings');
    this.resultOverlayEl.classList.toggle('visible', snap.overlay === 'result');

    if (snap.overlay === 'result') {
      const s = snap.summaryStats;
      this.resultTitleEl.textContent =
        snap.roomStatus === 'cleared' ? '✦ ROOM 01 클리어! ✦' : '전투 패배';
      this.resultStatsEl.innerHTML = `
        <div><span>경과 시간</span><strong>${s.elapsedSec.toFixed(1)}초</strong></div>
        <div><span>카드 시전 / 버리기</span><strong>${s.cardsCast}회 / ${s.discardsUsed}회</strong></div>
        <div><span>총 가한 피해</span><strong>${s.totalDamageDealt}</strong></div>
        <div><span>실드 방어 / HP 피해</span><strong>${s.totalShieldAbsorbed} / ${s.totalHpLost}</strong></div>
        <div><span>남은 HP / 실드</span><strong>${s.remainingHp} / ${s.remainingShield}</strong></div>
      `;
    }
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
      btn.innerHTML = `
        <span class="card-cost">${def.manaCost}</span>
        <span class="card-icon">${getCardSvg(def.theme)}</span>
        <span class="card-name">${def.nameKo}</span>
        <span class="card-tag">${def.shortDescKo}</span>
      `;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.controller.handleCardTap(card.instanceId);
      });
      this.cardsRowEl.appendChild(btn);
    });
  }

  dispose(): void {
    this.unsubSnap?.();
    this.unsubEvents?.();
  }
}
