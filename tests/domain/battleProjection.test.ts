import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PROJECTION_CONFIG,
  clampLogicalPos,
  computeEnemyTouchRadiusWorld,
  isWithinBattlefield,
  logicalGroundDistance,
  logicalRadiusToWorldRadius,
  logicalToWorld,
  pickEnemyFromScreenCandidates,
  pickEnemyOnGround,
  worldToLogical,
} from '../../src/domain/spatial/BattleProjectionMath.ts';

describe('BattleProjectionMath (UT-16 & Target Picking)', () => {
  it('round-trips logical (x, d) <-> 3D world ground coordinates within 1e-5', () => {
    const xs = [-1.0, -0.75, -0.33, 0.0, 0.42, 1.0];
    const ds = [0.0, 0.15, 0.5, 0.78, 1.0];

    for (const x of xs) {
      for (const d of ds) {
        const world = logicalToWorld({ x, d }, DEFAULT_PROJECTION_CONFIG);
        const back = worldToLogical(world, DEFAULT_PROJECTION_CONFIG);
        expect(Math.abs(back.x - x)).toBeLessThan(1e-5);
        expect(Math.abs(back.d - d)).toBeLessThan(1e-5);
      }
    }
  });

  it('maps d=0 to nearZ and d=1 to nearZ + depthSpan along -Z', () => {
    const near = logicalToWorld({ x: 0, d: 0 }, DEFAULT_PROJECTION_CONFIG);
    const far = logicalToWorld({ x: 0, d: 1 }, DEFAULT_PROJECTION_CONFIG);

    expect(near.worldX).toBe(0);
    expect(near.worldZ).toBeCloseTo(-DEFAULT_PROJECTION_CONFIG.nearZ, 5);
    expect(far.worldZ).toBeCloseTo(
      -(DEFAULT_PROJECTION_CONFIG.nearZ + DEFAULT_PROJECTION_CONFIG.depthSpan),
      5,
    );
  });

  it('keeps 3D floor circle radius mathematically consistent with logicalGroundDistance', () => {
    const radius = 0.35;
    const worldRadius = logicalRadiusToWorldRadius(radius, DEFAULT_PROJECTION_CONFIG);
    const center = { x: 0.1, d: 0.5 };
    const centerWorld = logicalToWorld(center, DEFAULT_PROJECTION_CONFIG);

    // Point at exact edge along +X and -Z in 3D world space
    const edgeXLogical = worldToLogical(
      { worldX: centerWorld.worldX + worldRadius, worldZ: centerWorld.worldZ },
      DEFAULT_PROJECTION_CONFIG,
    );
    const edgeZLogical = worldToLogical(
      { worldX: centerWorld.worldX, worldZ: centerWorld.worldZ - worldRadius },
      DEFAULT_PROJECTION_CONFIG,
    );

    expect(logicalGroundDistance(center, edgeXLogical)).toBeCloseTo(radius, 5);
    expect(logicalGroundDistance(center, edgeZLogical)).toBeCloseTo(radius, 5);
  });

  it('validates battlefield bounds and clamps out-of-range coordinates', () => {
    expect(isWithinBattlefield({ x: 0, d: 0.5 })).toBe(true);
    expect(isWithinBattlefield({ x: -1.0, d: 1.0 })).toBe(true);
    expect(isWithinBattlefield({ x: 1.4, d: 0.5 })).toBe(false);
    expect(isWithinBattlefield({ x: 0, d: -0.3 })).toBe(false);

    expect(clampLogicalPos({ x: -1.8, d: 1.5 })).toEqual({ x: -1.0, d: 1.0 });
    expect(clampLogicalPos({ x: 2.0, d: -0.4 })).toEqual({ x: 1.0, d: 0.0 });
  });

  it('grants larger touch radius in world space for far enemies (d > 0.7)', () => {
    const nearR = computeEnemyTouchRadiusWorld(0.1);
    const farR = computeEnemyTouchRadiusWorld(0.85);
    expect(farR).toBeGreaterThan(nearR);
  });

  it('prioritizes nearer enemy (smallest d) when screen hitboxes overlap and stays deterministic', () => {
    const candidates = [
      { id: 2, d: 0.78, alive: true, screenX: 420, screenY: 180, halfWidthPx: 32, halfHeightPx: 40 },
      { id: 1, d: 0.32, alive: true, screenX: 422, screenY: 185, halfWidthPx: 42, halfHeightPx: 54 },
      { id: 3, d: 0.15, alive: false, screenX: 420, screenY: 182, halfWidthPx: 50, halfHeightPx: 60 },
    ];

    // Repeated taps at the exact same spot always pick the nearer alive enemy (id=1)
    for (let i = 0; i < 50; i++) {
      expect(pickEnemyFromScreenCandidates(420, 182, candidates)).toBe(1);
    }
  });

  it('picks nearer alive enemy on ground plane deterministically', () => {
    const enemies = [
      { id: 10, x: 0.0, d: 0.55, alive: true },
      { id: 11, x: 0.02, d: 0.45, alive: true },
      { id: 12, x: 0.0, d: 0.35, alive: false },
    ];

    expect(pickEnemyOnGround({ x: 0.01, d: 0.5 }, enemies)).toBe(11);
    expect(pickEnemyOnGround({ x: 0.95, d: 0.95 }, enemies)).toBeNull();
  });
});
