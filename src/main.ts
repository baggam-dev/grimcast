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
const input = new InputAdapter(canvas, dungeon, controller);
new BattleHud(
  hudRoot,
  controller,
  (x, y) => input.sampleAtClientPoint(x, y),
  (pos) => {
    const rect = canvas.getBoundingClientRect();
    const worldPos = projection.logicalToWorldVector(
      pos,
      projection.config.enemyBaseHeightWorld * 0.72,
    );
    const sp = projection.worldToScreen(worldPos, dungeon.camera, rect.width, rect.height);
    return { x: rect.left + sp.x, y: rect.top + sp.y };
  },
);
input.attach();

controller.onBattleEvent((event) => {
  dungeon.handleBattleEvent(event);
});

window.addEventListener('resize', () => {
  dungeon.resize();
});

window.addEventListener('blur', () => {
  controller.openPauseMenu('포커스 이탈로 자동 일시정지됨');
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    controller.openPauseMenu('백그라운드 전환으로 자동 일시정지됨');
  }
});

if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore SW registration failure on unsupported or restricted contexts
    });
  });
}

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
      setupFusionDemo: () => void;
      forceClearCurrentRoom: () => void;
      jumpToBoss: () => void;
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
  setupFusionDemo: () => {
    const b = controller.getBattleState();
    b.mana = 8;
    b.deck.handSlots[0] = { instanceId: 901, definitionId: 'fireball' };
    b.deck.handSlots[4] = { instanceId: 905, definitionId: 'fireball' };
    b.field.spawnZone('oil', { x: 0.0, d: 0.52 }, 0.32);
    // Trigger mage windup so [◎] ranged telegraph is also visible
    const mage = b.enemies.find((e) => e.archetype === 'mage');
    if (mage) {
      mage.d = mage.preferredRangeD;
      mage.phase = 'winding_up';
      mage.windupProgressTicks = Math.round(mage.windupDurationTicks * 0.65);
    }
  },
  forceClearCurrentRoom: () => {
    const b = controller.getBattleState();
    b.currentWaveIndex = b.waves.length - 1;
    for (const e of b.enemies) {
      e.hp = 0;
      e.alive = false;
      e.phase = 'dead';
    }
  },
  jumpToBoss: () => {
    const run = controller.getRunState();
    run.currentNodeId = 'rest_6a';
    controller.selectNextRouteNode('boss_room');
    const boss = controller.getEnemies().find((e) => e.archetype === 'boss');
    if (boss) {
      boss.phase = 'winding_up';
      boss.windupProgressTicks = Math.round(boss.windupDurationTicks * 0.7);
    }
  },
};

let lastTimeMs = performance.now();
dungeon.renderer.setAnimationLoop(() => {
  const nowMs = performance.now();
  const dt = Math.min(Math.max((nowMs - lastTimeMs) / 1000, 0), 0.1);
  lastTimeMs = nowMs;

  controller.stepFrame(dt);
  const snap = controller.getSnapshot();
  const b = controller.getBattleState();
  const inTitle = snap.overlay === 'title';
  if (inTitle) {
    dungeon.setDungeonTheme('standard');
  } else {
    if (snap.isBossRoom) {
      const hasDemonLord = b.enemies.some((e) => e.archetype === 'boss_demon_lord');
      const hasFrost = b.enemies.some((e) => e.archetype === 'boss_frost');
      const hasGolem = b.enemies.some((e) => e.archetype === 'boss_golem');
      dungeon.setDungeonTheme(
        hasDemonLord
          ? 'boss_demon_lord'
          : hasFrost
            ? 'boss_frost'
            : hasGolem
              ? 'boss_golem'
              : 'boss_lich',
      );
    } else if (snap.isEliteRoom) {
      dungeon.setDungeonTheme('elite');
    } else if (snap.currentNodeId === 'room_5a') {
      dungeon.setDungeonTheme('forge');
    } else {
      dungeon.setDungeonTheme('standard');
    }

    dungeon.syncEnemies(b.enemies, snap.selection, snap.hoverEnemyId);
    dungeon.syncFieldZones(b.field.zones);
    dungeon.syncEnemyProjectiles(b.enemyProjectiles);
    dungeon.syncGroundPreview(
      snap.selection,
      snap.hoverLogical,
      snap.computedStats.areaRadiusBonus,
      snap.computedStats.fusionRadiusBonus,
    );
  }
  dungeon.setTitleMode(inTitle);
  dungeon.render(dt);
});
