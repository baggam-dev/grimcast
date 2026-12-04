import type { HudSnapshot, SelectionController } from '../../application/SelectionController.ts';
import type { CardDefinition } from '../../domain/cards/types.ts';

function getTargetBadgeKo(targetType: CardDefinition['targetType']): string {
  switch (targetType) {
    case 'single_enemy':
      return '단일 적';
    case 'ground_area':
      return '바닥 범위';
    case 'enemy_or_ground':
      return '적 / 바닥';
    case 'self':
      return '자기 시전';
  }
}

function getCardSvg(theme: CardDefinition['theme']): string {
  switch (theme) {
    case 'fire':
      return `<svg viewBox="0 0 24 24" width="24" height="24" fill="none"><path d="M12 2c2 4 6 6 6 11a6 6 0 1 1-12 0c0-2.5 1.5-5 3-6.5 0 2 1.2 3 2.5 3.5C11 7 11.5 4.5 12 2Z" fill="#ff7b29" stroke="#ffd27d" stroke-width="1.3"/></svg>`;
    case 'frost':
      return `<svg viewBox="0 0 24 24" width="24" height="24" fill="none"><path d="M12 2v20M2 12h20M5 5l14 14M19 5 5 19" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="3" fill="#e0f2fe"/></svg>`;
    case 'oil':
      return `<svg viewBox="0 0 24 24" width="24" height="24" fill="none"><path d="M12 3c3.5 5.2 6 8.2 6 11.5a6 6 0 1 1-12 0C6 11.2 8.5 8.2 12 3Z" fill="#2c241b" stroke="#d4a259" stroke-width="1.6"/><path d="M9.5 15.5a2.5 2.5 0 0 0 2.5 2.5" stroke="#eab66a" stroke-width="1.4" stroke-linecap="round"/></svg>`;
    case 'wind':
      return `<svg viewBox="0 0 24 24" width="24" height="24" fill="none"><path d="M4 7h14a2 2 0 1 0-2-2M3 12h16a2 2 0 1 1-2 2M6 17h9" stroke="#5eead4" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'shield':
      return `<svg viewBox="0 0 24 24" width="24" height="24" fill="none"><path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6l-7-3Z" fill="#2563eb" stroke="#93c5fd" stroke-width="1.6"/><path d="M12 7v8M8 11h8" stroke="#e0f2fe" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  }
}

/**
 * Event-driven high-resolution Korean HTML/CSS HUD.
 * All interactive regions mark data-hud-interactive="true" and stop pointer propagation
 * so clicks/taps on cards, cancel button, or HUD chrome NEVER reach the 3D battlefield.
 */
export class BattleHud {
  private readonly root: HTMLElement;
  private readonly controller: SelectionController;

  private hpFillEl!: HTMLElement;
  private hpNumEl!: HTMLElement;
  private shieldFillEl!: HTMLElement;
  private shieldNumEl!: HTMLElement;
  private telemetryEl!: HTMLElement;
  private selfCastZoneEl!: HTMLButtonElement;
  private promptEl!: HTMLElement;
  private manaLabelEl!: HTMLElement;
  private manaPipsEl!: HTMLElement;
  private cardsRowEl!: HTMLElement;
  private cancelBtnEl!: HTMLButtonElement;

  private readonly cardButtons = new Map<number, HTMLButtonElement>();
  private unsubscribe: (() => void) | null = null;

  constructor(root: HTMLElement, controller: SelectionController) {
    this.root = root;
    this.controller = controller;
    this.buildDom();
    this.unsubscribe = this.controller.subscribe((snap) => this.render(snap));
  }

  private buildDom(): void {
    this.root.innerHTML = `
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
          <div class="room-banner" data-hud-interactive="true">ROOM 01 · STAGE A 검증</div>
          <div class="prompt-strip" data-el="prompt" data-testid="prompt-strip"></div>
        </div>

        <div class="telemetry-box" data-hud-interactive="true" data-el="telemetry"></div>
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
          <span class="self-cast-sub">여기를 탭하여 실드 충전 시전</span>
        </button>
      </div>

      <footer class="hud-bottom" data-hud-interactive="true" data-testid="hud-bottom">
        <div class="mana-strip" data-hud-interactive="true">
          <span class="mana-label" data-el="mana-label"></span>
          <div class="mana-pips" data-el="mana-pips"></div>
          <span class="mana-regen">+1.0/s</span>
        </div>

        <div class="hand-dock" data-hud-interactive="true">
          <div class="side-pile" data-hud-interactive="true">
            <span>드로우</span>
            <strong>5</strong>
          </div>

          <div class="cards-row" data-el="cards-row" data-hud-interactive="true"></div>

          <div class="right-controls" data-hud-interactive="true">
            <button
              type="button"
              class="cancel-btn"
              data-hud-interactive="true"
              data-testid="cancel-btn"
              data-el="cancel-btn"
            >
              취소
            </button>
            <div class="side-pile" data-hud-interactive="true">
              <span>버림</span>
              <strong>0</strong>
            </div>
          </div>
        </div>
      </footer>
    `;

    this.hpFillEl = this.query('[data-el="hp-fill"]');
    this.hpNumEl = this.query('[data-el="hp-num"]');
    this.shieldFillEl = this.query('[data-el="shield-fill"]');
    this.shieldNumEl = this.query('[data-el="shield-num"]');
    this.telemetryEl = this.query('[data-el="telemetry"]');
    this.selfCastZoneEl = this.query('[data-el="self-cast-zone"]') as HTMLButtonElement;
    this.promptEl = this.query('[data-el="prompt"]');
    this.manaLabelEl = this.query('[data-el="mana-label"]');
    this.manaPipsEl = this.query('[data-el="mana-pips"]');
    this.cardsRowEl = this.query('[data-el="cards-row"]');
    this.cancelBtnEl = this.query('[data-el="cancel-btn"]') as HTMLButtonElement;

    // Prevent ANY pointerdown inside interactive HUD bars from reaching the 3D canvas
    const blockTargets = this.root.querySelectorAll<HTMLElement>('[data-hud-interactive="true"]');
    blockTargets.forEach((el) => {
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (el.dataset.testid === 'hud-bottom' && e.target === el) {
          this.controller.recordUiBlockedClick('hud-bottom-empty');
        }
      });
    });

    this.selfCastZoneEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.handleSelfCastZoneTap();
    });

    this.cancelBtnEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.controller.handleCancel();
    });

    // Build 10 mana pips once
    for (let i = 0; i < 10; i++) {
      const pip = document.createElement('div');
      pip.className = 'mana-pip';
      const fill = document.createElement('div');
      fill.className = 'mana-pip-fill';
      pip.appendChild(fill);
      this.manaPipsEl.appendChild(pip);
    }

    // Build 5 card buttons once
    const initial = this.controller.getSnapshot();
    for (const card of initial.hand) {
      const def = initial.definitions[card.definitionId];
      if (!def) continue;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `spell-card theme-${def.theme}`;
      btn.dataset.hudInteractive = 'true';
      btn.dataset.testid = `card-slot-${card.instanceId}`;
      btn.dataset.cardId = def.id;
      btn.innerHTML = `
        <span class="card-cost">${def.manaCost}</span>
        <span class="card-icon">${getCardSvg(def.theme)}</span>
        <span class="card-name">${def.nameKo}</span>
        <span class="card-tag">${getTargetBadgeKo(def.targetType)}</span>
      `;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.controller.handleCardTap(card.instanceId);
      });

      this.cardsRowEl.appendChild(btn);
      this.cardButtons.set(card.instanceId, btn);
    }
  }

  private query(selector: string): HTMLElement {
    const el = this.root.querySelector<HTMLElement>(selector);
    if (!el) throw new Error(`HUD element missing: ${selector}`);
    return el;
  }

  private render(snap: HudSnapshot): void {
    const hpPct = (snap.hp / snap.maxHp) * 100;
    const shieldPct = (snap.shield / snap.maxShield) * 100;
    this.hpFillEl.style.width = `${hpPct}%`;
    this.hpNumEl.textContent = `${snap.hp} / ${snap.maxHp}`;
    this.shieldFillEl.style.width = `${shieldPct}%`;
    this.shieldNumEl.textContent = `${snap.shield} / ${snap.maxShield}`;

    const coordText = snap.hoverLogical
      ? `(${snap.hoverLogical.x.toFixed(2)}, ${snap.hoverLogical.d.toFixed(2)})`
      : '(--, --)';
    this.telemetryEl.innerHTML = `
      <div>좌표 <strong>${coordText}</strong></div>
      <div>시전 <strong>${snap.castCount}</strong> · 차단 <strong>${snap.uiBlockedCount}</strong></div>
    `;

    this.promptEl.textContent = snap.statusMessage;

    const wholeMana = Math.floor(snap.mana);
    this.manaLabelEl.textContent = `마나 ${wholeMana}/${snap.maxMana}`;
    const pips = this.manaPipsEl.children;
    for (let i = 0; i < pips.length; i++) {
      const fill = pips[i].firstElementChild as HTMLElement;
      const pct = Math.max(0, Math.min(1, snap.mana - i)) * 100;
      fill.style.width = `${pct}%`;
    }

    const selectedId = snap.selection.kind === 'selected' ? snap.selection.instanceId : null;
    for (const card of snap.hand) {
      const btn = this.cardButtons.get(card.instanceId);
      const def = snap.definitions[card.definitionId];
      if (!btn || !def) continue;
      btn.classList.toggle('selected', selectedId === card.instanceId);
      btn.classList.toggle('insufficient', snap.mana < def.manaCost);
    }

    const isSelfSelected =
      snap.selection.kind === 'selected' && snap.selection.definition.targetType === 'self';
    this.selfCastZoneEl.classList.toggle('visible', isSelfSelected);
    this.cancelBtnEl.classList.toggle('active', snap.selection.kind === 'selected');
  }

  dispose(): void {
    this.unsubscribe?.();
  }
}
