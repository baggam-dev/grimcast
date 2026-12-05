import * as THREE from 'three';
import {
  DEFAULT_PROJECTION_CONFIG,
  clampLogicalPos,
  isWithinBattlefield,
  logicalToWorld,
  pickEnemyFromScreenCandidates,
  worldToLogical,
  type BattlefieldProjectionConfig,
  type LogicalPos,
  type PickableEnemy,
  type ScreenPickCandidate,
} from '../../domain/spatial/BattleProjectionMath.ts';

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
}

/**
 * Single Three.js projection adapter bridging logical battlefield coordinates (x, d)
 * and 3D ground raycasting / screen-space billboard picking.
 */
export class BattleProjection {
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly tmpNdc = new THREE.Vector2();
  private readonly tmpHit = new THREE.Vector3();
  private readonly tmpVec = new THREE.Vector3();

  constructor(
    public readonly config: BattlefieldProjectionConfig = DEFAULT_PROJECTION_CONFIG,
  ) {}

  logicalToWorldVector(pos: LogicalPos, y = 0): THREE.Vector3 {
    const w = logicalToWorld(pos, this.config);
    return new THREE.Vector3(w.worldX, y, w.worldZ);
  }

  worldToScreen(
    worldPos: THREE.Vector3,
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
  ): ScreenPoint {
    this.tmpVec.copy(worldPos).project(camera);
    const visible = this.tmpVec.z >= -1 && this.tmpVec.z <= 1;
    const x = (this.tmpVec.x * 0.5 + 0.5) * viewportWidth;
    const y = (-this.tmpVec.y * 0.5 + 0.5) * viewportHeight;
    return { x, y, visible };
  }

  /**
   * Intersects pointer coordinates (clientX, clientY) against the y=0 dungeon floor plane
   * and returns logical battlefield coordinates (x, d).
   */
  screenToGround(
    clientX: number,
    clientY: number,
    rect: DOMRect,
    camera: THREE.Camera,
    clampToBounds = false,
  ): LogicalPos | null {
    if (rect.width <= 0 || rect.height <= 0) return null;

    this.tmpNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.tmpNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.tmpNdc, camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.tmpHit);
    if (!hit) return null;

    const logical = worldToLogical({ worldX: hit.x, worldZ: hit.z }, this.config);
    if (!isWithinBattlefield(logical, 0.08)) {
      return clampToBounds ? clampLogicalPos(logical) : null;
    }

    return clampLogicalPos(logical);
  }

  /**
   * Builds generous screen-space touch hitboxes for enemy billboards and picks
   * deterministically with strict near-enemy priority (smallest d wins).
   */
  pickEnemyAtScreenPoint(
    clientX: number,
    clientY: number,
    rect: DOMRect,
    camera: THREE.Camera,
    enemies: readonly PickableEnemy[],
  ): number | null {
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const candidates: ScreenPickCandidate[] = [];

    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const w = logicalToWorld({ x: enemy.x, d: enemy.d }, this.config);
      const centerH = this.config.enemyBaseHeightWorld * 0.52;
      const topH = this.config.enemyBaseHeightWorld;

      const centerScreen = this.worldToScreen(
        new THREE.Vector3(w.worldX, centerH, w.worldZ),
        camera,
        rect.width,
        rect.height,
      );
      if (!centerScreen.visible) continue;

      const topScreen = this.worldToScreen(
        new THREE.Vector3(w.worldX, topH, w.worldZ),
        camera,
        rect.width,
        rect.height,
      );
      const sideScreen = this.worldToScreen(
        new THREE.Vector3(w.worldX + this.config.enemyBaseWidthWorld * 0.5, centerH, w.worldZ),
        camera,
        rect.width,
        rect.height,
      );

      // Generous hit area: 1.25x sprite size, with a minimum 26px half-width & 34px half-height
      // so far enemies (d > 0.7) remain easy to tap on iPhone landscape screens.
      const spriteHalfW = Math.abs(sideScreen.x - centerScreen.x);
      const spriteHalfH = Math.abs(centerScreen.y - topScreen.y);

      candidates.push({
        id: enemy.id,
        d: enemy.d,
        alive: enemy.alive,
        screenX: centerScreen.x,
        screenY: centerScreen.y,
        halfWidthPx: Math.max(26, spriteHalfW * 1.28),
        halfHeightPx: Math.max(34, spriteHalfH * 1.22),
      });
    }

    return pickEnemyFromScreenCandidates(localX, localY, candidates);
  }

  /**
   * Picks an incoming (non-reflected) enemy projectile near the screen click/tap point
   * with a generous 42px radius so players can reliably deflect spells mid-flight.
   */
  pickEnemyProjectileAtScreenPoint(
    clientX: number,
    clientY: number,
    rect: DOMRect,
    camera: THREE.Camera,
    projectiles: readonly { readonly id: number; readonly x: number; readonly d: number; readonly reflected: boolean }[],
  ): number | null {
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    let bestId: number | null = null;
    let bestDist = 42;

    for (const p of projectiles) {
      if (p.reflected) continue;
      const w = logicalToWorld({ x: p.x, d: p.d }, this.config);
      const sp = this.worldToScreen(
        new THREE.Vector3(w.worldX, 1.05, w.worldZ),
        camera,
        rect.width,
        rect.height,
      );
      if (!sp.visible) continue;
      const dist = Math.hypot(localX - sp.x, localY - sp.y);
      if (dist <= bestDist) {
        bestDist = dist;
        bestId = p.id;
      }
    }
    return bestId;
  }
}
