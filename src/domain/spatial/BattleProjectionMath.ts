export interface LogicalPos {
  readonly x: number; // [-1.0, +1.0], 0 = center corridor
  readonly d: number; // [0.0, 1.0], 0 = melee line near player, 1 = deep spawn arch
}

export interface WorldGroundPos {
  readonly worldX: number;
  readonly worldZ: number;
}

export interface BattlefieldProjectionConfig {
  readonly laneHalfWidth: number;
  readonly nearZ: number;
  readonly depthSpan: number;
  readonly enemyBaseWidthWorld: number;
  readonly enemyBaseHeightWorld: number;
}

export const DEFAULT_PROJECTION_CONFIG: BattlefieldProjectionConfig = {
  laneHalfWidth: 4.2,
  nearZ: 2.5,
  depthSpan: 11.5,
  enemyBaseWidthWorld: 1.35,
  enemyBaseHeightWorld: 1.85,
};

export function logicalToWorld(
  pos: LogicalPos,
  config: BattlefieldProjectionConfig = DEFAULT_PROJECTION_CONFIG,
): WorldGroundPos {
  return {
    worldX: pos.x * config.laneHalfWidth,
    worldZ: -(config.nearZ + pos.d * config.depthSpan),
  };
}

export function worldToLogical(
  world: WorldGroundPos,
  config: BattlefieldProjectionConfig = DEFAULT_PROJECTION_CONFIG,
): LogicalPos {
  return {
    x: world.worldX / config.laneHalfWidth,
    d: (-world.worldZ - config.nearZ) / config.depthSpan,
  };
}

export function isWithinBattlefield(pos: LogicalPos, margin = 0.05): boolean {
  return (
    pos.x >= -1.0 - margin &&
    pos.x <= 1.0 + margin &&
    pos.d >= 0.0 - margin &&
    pos.d <= 1.0 + margin
  );
}

export function clampLogicalPos(pos: LogicalPos): LogicalPos {
  return {
    x: Math.max(-1.0, Math.min(1.0, pos.x)),
    d: Math.max(0.0, Math.min(1.0, pos.d)),
  };
}

/**
 * Near-player front ground zone (d <= 0.42) used for dropping/clicking
 * defensive self-cast barrier cards directly in front of the player,
 * clearing the bottom hand dock on both desktop and mobile landscape.
 */
export const SELF_CAST_ZONE_MAX_D = 0.42;

export function isInSelfCastZone(pos: LogicalPos | null): boolean {
  return pos !== null && pos.d >= -0.05 && pos.d <= SELF_CAST_ZONE_MAX_D;
}

/**
 * Converts a logical spell area radius R (expressed in normalized lane half-width units)
 * to exact 3D world radius so the 3D floor ring visually matches domain hit math 1:1.
 */
export function logicalRadiusToWorldRadius(
  logicalRadius: number,
  config: BattlefieldProjectionConfig = DEFAULT_PROJECTION_CONFIG,
): number {
  return Math.max(0, logicalRadius * config.laneHalfWidth);
}

/**
 * Computes isotropic world-space distance between two logical battlefield coordinates,
 * normalized back into lane-half-width units so circular floor AoEs match 3D circles 1:1.
 */
export function logicalGroundDistance(
  a: LogicalPos,
  b: LogicalPos,
  config: BattlefieldProjectionConfig = DEFAULT_PROJECTION_CONFIG,
): number {
  const wa = logicalToWorld(a, config);
  const wb = logicalToWorld(b, config);
  const dx = wa.worldX - wb.worldX;
  const dz = wa.worldZ - wb.worldZ;
  return Math.hypot(dx, dz) / config.laneHalfWidth;
}

export interface PickableEnemy {
  readonly id: number;
  readonly x: number;
  readonly d: number;
  readonly alive: boolean;
  /** Optional world-space hit radius override; defaults to generous depth-scaled touch radius */
  readonly hitRadiusWorld?: number;
}

/**
 * Generous world-space hit radius for enemy billboards so far-away small enemies (d > 0.7)
 * remain comfortable to tap on mobile screens without pixel-hunting.
 */
export function computeEnemyTouchRadiusWorld(
  d: number,
  config: BattlefieldProjectionConfig = DEFAULT_PROJECTION_CONFIG,
): number {
  const clampedD = Math.max(0, Math.min(1, d));
  // Far enemies get extra padding in world units so their screen-space touch target stays generous.
  return config.enemyBaseWidthWorld * (0.62 + clampedD * 0.42);
}

export interface ScreenPickCandidate {
  readonly id: number;
  readonly d: number;
  readonly alive: boolean;
  /** Screen-space bounding box center in CSS pixels */
  readonly screenX: number;
  readonly screenY: number;
  /** Generous hit half-width and half-height in CSS pixels */
  readonly halfWidthPx: number;
  readonly halfHeightPx: number;
}

/**
 * Deterministic enemy picker operating in screen space (preferred for tall billboard sprites)
 * with strict near-enemy priority (smallest d wins when overlapping) and deterministic tie-breaking.
 */
export function pickEnemyFromScreenCandidates(
  pointerX: number,
  pointerY: number,
  candidates: readonly ScreenPickCandidate[],
): number | null {
  const hits: Array<{ id: number; d: number; normDistSq: number }> = [];

  for (const c of candidates) {
    if (!c.alive) continue;
    const dx = pointerX - c.screenX;
    const dy = pointerY - c.screenY;
    const nx = dx / Math.max(1, c.halfWidthPx);
    const ny = dy / Math.max(1, c.halfHeightPx);
    const normDistSq = nx * nx + ny * ny;
    if (normDistSq <= 1.0) {
      hits.push({ id: c.id, d: c.d, normDistSq });
    }
  }

  if (hits.length === 0) return null;

  // Near enemy (smallest d) always wins when overlapping; tie-break deterministically.
  hits.sort((a, b) => {
    if (Math.abs(a.d - b.d) > 1e-4) return a.d - b.d;
    if (Math.abs(a.normDistSq - b.normDistSq) > 1e-6) return a.normDistSq - b.normDistSq;
    return a.id - b.id;
  });

  return hits[0].id;
}

/**
 * Pure domain ground-plane fallback enemy picker (also deterministic, near-enemy priority).
 */
export function pickEnemyOnGround(
  pointerLogical: LogicalPos,
  enemies: readonly PickableEnemy[],
  config: BattlefieldProjectionConfig = DEFAULT_PROJECTION_CONFIG,
): number | null {
  const pWorld = logicalToWorld(pointerLogical, config);
  const hits: Array<{ id: number; d: number; distWorld: number }> = [];

  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    const eWorld = logicalToWorld({ x: enemy.x, d: enemy.d }, config);
    const distWorld = Math.hypot(pWorld.worldX - eWorld.worldX, pWorld.worldZ - eWorld.worldZ);
    const radius = enemy.hitRadiusWorld ?? computeEnemyTouchRadiusWorld(enemy.d, config);
    if (distWorld <= radius) {
      hits.push({ id: enemy.id, d: enemy.d, distWorld });
    }
  }

  if (hits.length === 0) return null;

  hits.sort((a, b) => {
    if (Math.abs(a.d - b.d) > 1e-4) return a.d - b.d;
    if (Math.abs(a.distWorld - b.distWorld) > 1e-6) return a.distWorld - b.distWorld;
    return a.id - b.id;
  });

  return hits[0].id;
}
