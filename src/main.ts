import './presentation/hud/styles.css';
import { BattleController } from './application/BattleController.ts';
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
const controller = new BattleController();
const dungeon = new DungeonScene(canvas, projection);
new BattleHud(hudRoot, controller);
const input = new InputAdapter(canvas, dungeon, controller);
input.attach();

controller.onBattleEvent((event) => {
  dungeon.handleBattleEvent(event);
});

window.addEventListener('resize', () => {
  dungeon.resize();
});

// B-08: Automatic pause safety on window blur or mobile tab backgrounding
window.addEventListener('blur', () => {
  controller.openPauseMenu('포커스 이탈로 자동 일시정지됨');
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    controller.openPauseMenu('백그라운드 전환으로 자동 일시정지됨');
  }
});

declare global {
  interface Window {
    renderer: typeof dungeon.renderer;
    scene: typeof dungeon.scene;
    __GRIMCAST_DEBUG__: {
      getSnapshot: () => ReturnType<BattleController['getSnapshot']>;
      getEnemies: () => ReturnType<BattleController['getEnemies']>;
      getBufferSize: () => ReturnType<DungeonScene['getBufferSize']>;
      getEnemyScreenPos: (enemyId: number) => { x: number; y: number } | null;
      getGroundScreenPos: (x: number, d: number) => { x: number; y: number };
      forceEnemyWindup: (enemyId: number, ratio?: number) => void;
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
    const enemy = controller.getEnemies().find((e) => e.id === enemyId && e.alive);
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
  forceEnemyWindup: (enemyId: number, ratio = 0.72) => {
    const enemy = controller.getEnemies().find((e) => e.id === enemyId && e.alive);
    if (!enemy) return;
    enemy.d = enemy.meleeRangeD;
    enemy.phase = 'winding_up';
    enemy.windupProgressTicks = Math.round(enemy.windupDurationTicks * ratio);
  },
};

let lastTimeMs = performance.now();
dungeon.renderer.setAnimationLoop(() => {
  const nowMs = performance.now();
  const dt = Math.min(Math.max((nowMs - lastTimeMs) / 1000, 0), 0.1);
  lastTimeMs = nowMs;

  controller.stepFrame(dt);
  const snap = controller.getSnapshot();
  dungeon.syncEnemies(controller.getEnemies(), snap.selection, snap.hoverEnemyId);
  dungeon.syncGroundPreview(snap.selection, snap.hoverLogical);
  dungeon.render(dt);
});
