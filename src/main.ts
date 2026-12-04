import './presentation/hud/styles.css';
import { SelectionController } from './application/SelectionController.ts';
import { BattleHud } from './presentation/hud/BattleHud.ts';
import { InputAdapter } from './presentation/input/InputAdapter.ts';
import { BattleProjection } from './presentation/scene3d/BattleProjection.ts';
import { DungeonScene } from './presentation/scene3d/DungeonScene.ts';

const canvas = document.getElementById('battlefield-canvas') as HTMLCanvasElement | null;
const hudRoot = document.getElementById('hud-root');

if (!canvas || !hudRoot) {
  throw new Error('Grimcast mount elements (#battlefield-canvas, #hud-root) not found');
}

const projection = new BattleProjection();
const controller = new SelectionController();
const dungeon = new DungeonScene(canvas, projection);
new BattleHud(hudRoot, controller);
const input = new InputAdapter(canvas, dungeon, controller);
input.attach();

controller.onCast((event) => {
  dungeon.triggerCastFeedback(event);
});

window.addEventListener('resize', () => {
  dungeon.resize();
});

// Expose debug handle for automated Playwright QA & Three.js smoke checks
declare global {
  interface Window {
    renderer: typeof dungeon.renderer;
    scene: typeof dungeon.scene;
    __GRIMCAST_DEBUG__: {
      getSnapshot: () => ReturnType<SelectionController['getSnapshot']>;
      getEnemies: () => ReturnType<SelectionController['getEnemies']>;
      getBufferSize: () => ReturnType<DungeonScene['getBufferSize']>;
      getEnemyScreenPos: (enemyId: number) => { x: number; y: number } | null;
      getGroundScreenPos: (x: number, d: number) => { x: number; y: number };
    };
  }
}

window.renderer = dungeon.renderer;
window.scene = dungeon.scene;
window.__GRIMCAST_DEBUG__ = {
  getSnapshot: () => controller.getSnapshot(),
  getEnemies: () => controller.getEnemies(),
  getBufferSize: () => dungeon.getBufferSize(),
  getEnemyScreenPos: (enemyId: number) => {
    const enemy = controller.getEnemies().find((e) => e.id === enemyId);
    if (!enemy) return null;
    const rect = canvas.getBoundingClientRect();
    const worldPos = projection.logicalToWorldVector(
      { x: enemy.x, d: enemy.d },
      projection.config.enemyBaseHeightWorld * 0.55,
    );
    const sp = projection.worldToScreen(worldPos, dungeon.camera, rect.width, rect.height);
    return { x: rect.left + sp.x, y: rect.top + sp.y };
  },
  getGroundScreenPos: (x: number, d: number) => {
    const rect = canvas.getBoundingClientRect();
    const worldPos = projection.logicalToWorldVector({ x, d }, 0);
    const sp = projection.worldToScreen(worldPos, dungeon.camera, rect.width, rect.height);
    return { x: rect.left + sp.x, y: rect.top + sp.y };
  },
};

let lastTimeMs = performance.now();
dungeon.renderer.setAnimationLoop(() => {
  const nowMs = performance.now();
  const dt = Math.min(Math.max((nowMs - lastTimeMs) / 1000, 0), 0.1);
  lastTimeMs = nowMs;

  controller.stepDemo(dt);
  const snap = controller.getSnapshot();
  dungeon.syncEnemies(controller.getEnemies(), snap.selection, snap.hoverEnemyId);
  dungeon.syncGroundPreview(snap.selection, snap.hoverLogical);
  dungeon.render(dt);
});
