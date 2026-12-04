import type { SelectionController } from '../../application/SelectionController.ts';
import type { DungeonScene } from '../scene3d/DungeonScene.ts';

/**
 * Unifies PC mouse and mobile touch via PointerEvents while guaranteeing that
 * HUD interactions NEVER bleed through to the 3D battlefield canvas.
 */
export class InputAdapter {
  private readonly canvas: HTMLCanvasElement;
  private readonly dungeon: DungeonScene;
  private readonly controller: SelectionController;

  constructor(
    canvas: HTMLCanvasElement,
    dungeon: DungeonScene,
    controller: SelectionController,
  ) {
    this.canvas = canvas;
    this.dungeon = dungeon;
    this.controller = controller;
  }

  attach(): () => void {
    const onPointerMove = (e: PointerEvent) => {
      if (this.isBlockedByHud(e)) return;
      const { ground, enemyId } = this.sampleBattlefield(e.clientX, e.clientY);
      this.controller.handleBattlefieldHover(ground, enemyId);
    };

    const onPointerDown = (e: PointerEvent) => {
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

      const { ground, enemyId } = this.sampleBattlefield(e.clientX, e.clientY);
      this.controller.handleBattlefieldHover(ground, enemyId);
      this.controller.handleBattlefieldTap(ground, enemyId);
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      this.controller.handleCancel();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        this.controller.handleCancel();
      }
    };

    this.canvas.addEventListener('pointermove', onPointerMove);
    this.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);

    return () => {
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

  private sampleBattlefield(clientX: number, clientY: number) {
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
}
