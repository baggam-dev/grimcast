import type { BattleController } from '../../application/BattleController.ts';
import type { DungeonScene } from '../scene3d/DungeonScene.ts';

/**
 * Unifies PC mouse and mobile touch via PointerEvents while guaranteeing that
 * HUD interactions NEVER bleed through to the 3D battlefield canvas.
 */
export class InputAdapter {
  private readonly canvas: HTMLCanvasElement;
  private readonly dungeon: DungeonScene;
  private readonly controller: BattleController;
  private lastPointerX: number | null = null;
  private lastPointerY: number | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    dungeon: DungeonScene,
    controller: BattleController,
  ) {
    this.canvas = canvas;
    this.dungeon = dungeon;
    this.controller = controller;
  }

  sampleAtClientPoint(clientX: number, clientY: number) {
    const rect = this.canvas.getBoundingClientRect();
    const enemies = this.controller.getEnemies();
    const enemyId = this.dungeon.projection.pickEnemyAtScreenPoint(
      clientX,
      clientY,
      rect,
      this.dungeon.camera,
      enemies,
    );
    const ground = this.dungeon.projection.screenToGround(
      clientX,
      clientY,
      rect,
      this.dungeon.camera,
    );
    return { ground, enemyId };
  }

  attach(): () => void {
    const onWindowPointerMove = (e: PointerEvent) => {
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (this.isBlockedByHud(e)) return;
      const { ground, enemyId } = this.sampleAtClientPoint(e.clientX, e.clientY);
      this.controller.handleBattlefieldHover(ground, enemyId);
    };

    const onPointerDown = (e: PointerEvent) => {
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      // Right-click cancels selection
      if (e.button === 2) {
        e.preventDefault();
        this.controller.handleCancel();
        return;
      }
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      // Strict UI click-through protection
      if (this.isBlockedByHud(e)) {
        this.controller.recordUiBlockedClick('canvas-guard');
        return;
      }

      // Active defense: when no card is selected, clicking/tapping an incoming enemy projectile deflects it!
      if (this.controller.getSnapshot().selection.kind === 'idle') {
        const rect = this.canvas.getBoundingClientRect();
        const projId = this.dungeon.projection.pickEnemyProjectileAtScreenPoint(
          e.clientX,
          e.clientY,
          rect,
          this.dungeon.camera,
          this.controller.getEnemyProjectiles(),
        );
        if (projId !== null) {
          this.controller.handleProjectileDeflect(projId);
          return;
        }
      }

      const { ground, enemyId } = this.sampleAtClientPoint(e.clientX, e.clientY);
      this.controller.handleBattlefieldHover(ground, enemyId);
      this.controller.handleBattlefieldTap(ground, enemyId);
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      this.controller.handleCancel();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.key === 'Escape') {
        this.controller.handleCancel();
        return;
      }

      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        this.controller.handleQuickParry();
        return;
      }

      if (e.key >= '1' && e.key <= '5') {
        const slotIdx = Number(e.key) - 1;
        this.controller.handleHandSlotHotkey(slotIdx);
        if (this.lastPointerX !== null && this.lastPointerY !== null) {
          const { ground, enemyId } = this.sampleAtClientPoint(
            this.lastPointerX,
            this.lastPointerY,
          );
          this.controller.handleBattlefieldHover(ground, enemyId);
        }
      }
    };

    window.addEventListener('pointermove', onWindowPointerMove);
    this.canvas.addEventListener('pointermove', onPointerMove);
    this.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      this.canvas.removeEventListener('pointermove', onPointerMove);
      this.canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
    };
  }

  private isBlockedByHud(e: PointerEvent): boolean {
    const target = e.target;
    if (!(target instanceof Element)) return true;
    if (target.closest('[data-hud-interactive="true"]')) return true;
    return target !== this.canvas;
  }
}
