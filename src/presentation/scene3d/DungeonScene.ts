import * as THREE from 'three';
import type {
  BattleEvent,
  EnemyProjectile,
} from '../../domain/battle/BattleState.ts';
import {
  TICK_RATE,
  isBossArchetype,
  type EnemyArchetype,
  type EnemyEntity,
} from '../../domain/enemies/EnemyStateMachine.ts';
import type { FieldZone } from '../../domain/field/FieldEffectSystem.ts';
import type { SelectionState } from '../../domain/selection/SelectionStateMachine.ts';
import {
  SELF_CAST_ZONE_MAX_D,
  isInSelfCastZone,
  logicalRadiusToWorldRadius,
  logicalToWorld,
  type LogicalPos,
} from '../../domain/spatial/BattleProjectionMath.ts';
import { BattleProjection } from './BattleProjection.ts';
import {
  createBannerNormalTexture,
  createBannerTexture,
  createBomberSpriteTexture,
  createBossLichSpriteTexture,
  createBrazierFlameTexture,
  createBrazierStandTexture,
  createChargerSpriteTexture,
  createDemonLordBossSpriteTexture,
  createEmissiveFromAlbedo,
  createFrostQueenBossSpriteTexture,
  createGoblinSpriteTexture,
  createLavaGolemBossSpriteTexture,
  createMageSpriteTexture,
  createNecromancerSpriteTexture,
  createPriestSpriteTexture,
  createRangedTelegraphTexture,
  createRuneCircleTexture,
  createShieldbearerSpriteTexture,
  createSkeletonSpriteTexture,
  createSpriteNormalFromAlbedo,
  createStoneFloorNormalTexture,
  createStoneFloorTexture,
  createStoneWallNormalTexture,
  createStoneWallTexture,
  createSurfaceNormalFromAlbedo,
  createTelegraphIconTexture,
  createTitlePortalArchTexture,
  createTorchFlameTexture,
  createWraithSpriteTexture,
} from './PixelTextures.ts';

interface SpriteTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

export type DungeonTheme =
  | 'standard'
  | 'elite'
  | 'forge'
  | 'boss_lich'
  | 'boss_golem'
  | 'boss_frost'
  | 'boss_demon_lord';

interface EnemyVisual {
  readonly id: number;
  readonly archetype: EnemyArchetype;
  readonly group: THREE.Group;
  readonly spriteMesh: THREE.Mesh;
  readonly spriteMat: THREE.MeshStandardMaterial;
  readonly emissiveMat: THREE.MeshBasicMaterial;
  readonly haloMesh: THREE.Mesh;
  readonly bossAuraMesh?: THREE.Mesh;
  readonly hpFillMesh: THREE.Mesh;
  readonly telegraphGroup: THREE.Group;
  readonly telegraphFillMesh: THREE.Mesh;
  readonly telegraphFillMat: THREE.MeshBasicMaterial;
  readonly telegraphIconMesh: THREE.Mesh;
}

interface ActiveProjectile {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  readonly startPos: THREE.Vector3;
  readonly endPos: THREE.Vector3;
  elapsedSec: number;
  readonly durationSec: number;
}

interface ActiveBurst {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  remainingSec: number;
  readonly totalSec: number;
}

interface ActiveParticle {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  readonly gravity: number;
  remainingSec: number;
  readonly totalSec: number;
}

interface ActiveShockwave {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  readonly maxScale: number;
  remainingSec: number;
  readonly totalSec: number;
}

const BASE_CAMERA_POS = new THREE.Vector3(0, 2.35, 1.3);
const BASE_CAMERA_LOOK = new THREE.Vector3(0, 0.25, -8.5);
const CAST_ORIGIN_WORLD = new THREE.Vector3(0.65, 1.25, -0.35);
const PIXEL_BUFFER_HEIGHT = 360;

export class DungeonScene {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly projection: BattleProjection;

  private readonly canvas: HTMLCanvasElement;
  private readonly enemyVisuals = new Map<number, EnemyVisual>();
  private readonly fieldZoneVisuals = new Map<
    number,
    { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; kind: FieldZone['kind'] }
  >();
  private readonly enemyProjVisuals = new Map<
    number,
    { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }
  >();

  private readonly torchLights: Array<{
    light: THREE.PointLight;
    flame: THREE.Mesh;
    baseIntensity: number;
    phase: number;
  }> = [];

  private readonly aoePreviewGroup: THREE.Group;
  private readonly aoePreviewMesh: THREE.Mesh;
  private readonly aoePreviewMat: THREE.MeshBasicMaterial;
  private readonly linePreviewGroup: THREE.Group;
  private readonly selfZoneGroup: THREE.Group;
  private readonly selfZoneFillMat: THREE.MeshBasicMaterial;
  private readonly selfZoneBorderMat: THREE.MeshBasicMaterial;
  private readonly oilRuneTex: THREE.CanvasTexture;
  private readonly windRuneTex: THREE.CanvasTexture;
  private readonly fireRuneTex: THREE.CanvasTexture;
  private readonly frostRuneTex: THREE.CanvasTexture;
  private readonly poisonRuneTex: THREE.CanvasTexture;
  private readonly legendaryRuneTex: THREE.CanvasTexture;
  private readonly meleeTelegraphTex: THREE.CanvasTexture;
  private readonly rangedTelegraphTex: THREE.CanvasTexture;
  private readonly skeletonTex: SpriteTextureSet;
  private readonly goblinTex: SpriteTextureSet;
  private readonly bomberTex: SpriteTextureSet;
  private readonly shieldbearerTex: SpriteTextureSet;
  private readonly mageTex: SpriteTextureSet;
  private readonly priestTex: SpriteTextureSet;
  private readonly bossTex: SpriteTextureSet;
  private readonly bossGolemTex: SpriteTextureSet;
  private readonly chargerTex: SpriteTextureSet;
  private readonly wraithTex: SpriteTextureSet;
  private readonly necromancerTex: SpriteTextureSet;
  private readonly bossFrostTex: SpriteTextureSet;
  private readonly bossDemonLordTex: SpriteTextureSet;

  private readonly activeProjectiles: ActiveProjectile[] = [];
  private readonly activeBursts: ActiveBurst[] = [];
  private readonly activeParticles: ActiveParticle[] = [];
  private readonly activeShockwaves: ActiveShockwave[] = [];
  private readonly spellFlashLight = new THREE.PointLight(0xff6b24, 0, 12, 1.6);
  private spellFlashBaseIntensity = 0;
  private spellFlashRemainingSec = 0;
  private spellFlashTotalSec = 0.3;
  private readonly sparkGeo = new THREE.PlaneGeometry(0.11, 0.11);
  private readonly shockwaveGeo = new THREE.RingGeometry(0.35, 0.56, 20);

  private readonly titlePortalGroup = new THREE.Group();
  private readonly titleBraziers: Array<{
    light: THREE.PointLight;
    flame: THREE.Mesh;
    baseIntensity: number;
    phase: number;
  }> = [];
  private readonly titleEmbers: Array<{
    mesh: THREE.Mesh;
    baseX: number;
    baseY: number;
    baseZ: number;
    speed: number;
    phase: number;
    drift: number;
  }> = [];
  private titleRuneLight: THREE.PointLight | null = null;
  private titleArchMat: THREE.MeshStandardMaterial | null = null;
  private isTitleMode = false;

  private readonly enemyHitFlash = new Map<number, number>();
  private hitstopSec = 0;

  private elapsedSec = 0;
  private trauma = 0;
  private shakeTime = 0;

  constructor(canvas: HTMLCanvasElement, projection: BattleProjection) {
    this.canvas = canvas;
    this.projection = projection;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0f1e);
    this.scene.fog = new THREE.FogExp2(0x0b0f1e, 0.048);

    const aspect = Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight);
    this.camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 45);
    this.camera.position.copy(BASE_CAMERA_POS);
    this.camera.lookAt(BASE_CAMERA_LOOK);

    this.oilRuneTex = createRuneCircleTexture('#d4a24c');
    this.windRuneTex = createRuneCircleTexture('#5eead4');
    this.fireRuneTex = createRuneCircleTexture('#ff5e2b');
    this.frostRuneTex = createRuneCircleTexture('#7dd3fc');
    this.poisonRuneTex = createRuneCircleTexture('#4ade80');
    this.legendaryRuneTex = createRuneCircleTexture('#fbbf24');
    this.meleeTelegraphTex = createTelegraphIconTexture();
    this.rangedTelegraphTex = createRangedTelegraphTexture();

    const buildSpriteSet = (map: THREE.CanvasTexture): SpriteTextureSet => ({
      map,
      normalMap: createSpriteNormalFromAlbedo(map, 1.65),
      emissiveMap: createEmissiveFromAlbedo(map),
    });

    this.skeletonTex = buildSpriteSet(createSkeletonSpriteTexture());
    this.goblinTex = buildSpriteSet(createGoblinSpriteTexture());
    this.bomberTex = buildSpriteSet(createBomberSpriteTexture());
    this.shieldbearerTex = buildSpriteSet(createShieldbearerSpriteTexture());
    this.mageTex = buildSpriteSet(createMageSpriteTexture());
    this.priestTex = buildSpriteSet(createPriestSpriteTexture());
    this.bossTex = buildSpriteSet(createBossLichSpriteTexture());
    this.bossGolemTex = buildSpriteSet(createLavaGolemBossSpriteTexture());
    this.chargerTex = buildSpriteSet(createChargerSpriteTexture());
    this.wraithTex = buildSpriteSet(createWraithSpriteTexture());
    this.necromancerTex = buildSpriteSet(createNecromancerSpriteTexture());
    this.bossFrostTex = buildSpriteSet(createFrostQueenBossSpriteTexture());
    this.bossDemonLordTex = buildSpriteSet(createDemonLordBossSpriteTexture());

    // Upgrade the 4 boss archetypes to dedicated 96x96 32-bit pixel-art sprites
    // with PixelCore-style derived normalMap (NoColorSpace) and emissiveMap (SRGB).
    this.loadBossSpritePng('./assets/art/boss_lich.png', this.bossTex, 'boss');
    this.loadBossSpritePng('./assets/art/boss_golem.png', this.bossGolemTex, 'boss_golem');
    this.loadBossSpritePng('./assets/art/boss_frost.png', this.bossFrostTex, 'boss_frost');
    this.loadBossSpritePng('./assets/art/boss_demon_lord.png', this.bossDemonLordTex, 'boss_demon_lord');

    this.buildLighting();
    this.buildDungeonArchitecture();

    this.aoePreviewGroup = new THREE.Group();
    this.aoePreviewMat = new THREE.MeshBasicMaterial({
      map: this.oilRuneTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const previewGeo = new THREE.PlaneGeometry(2, 2);
    previewGeo.rotateX(-Math.PI / 2);
    this.aoePreviewMesh = new THREE.Mesh(previewGeo, this.aoePreviewMat);
    this.aoePreviewGroup.add(this.aoePreviewMesh);
    this.aoePreviewGroup.position.y = 0.032;
    this.aoePreviewGroup.visible = false;
    this.scene.add(this.aoePreviewGroup);

    // Linear piercing skillshot preview corridor (e.g., crescendo_wave)
    this.linePreviewGroup = new THREE.Group();
    const lineFillGeo = new THREE.PlaneGeometry(1, 1);
    lineFillGeo.rotateX(-Math.PI / 2);
    const lineFillMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    const lineFillMesh = new THREE.Mesh(lineFillGeo, lineFillMat);
    const lineEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(lineFillGeo),
      new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92 }),
    );
    this.linePreviewGroup.add(lineFillMesh, lineEdges);
    this.linePreviewGroup.visible = false;
    this.scene.add(this.linePreviewGroup);

    // Near-player front barrier drop zone (d in [0.14, SELF_CAST_ZONE_MAX_D])
    const nearPos = logicalToWorld({ x: 0, d: 0.14 }, this.projection.config);
    const farPos = logicalToWorld({ x: 0, d: SELF_CAST_ZONE_MAX_D }, this.projection.config);
    const zoneDepth = Math.abs(nearPos.worldZ - farPos.worldZ);
    const zoneWidth = this.projection.config.laneHalfWidth * 1.95;
    const zoneCenterZ = (nearPos.worldZ + farPos.worldZ) * 0.5;

    this.selfZoneGroup = new THREE.Group();
    this.selfZoneFillMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const fillGeo = new THREE.PlaneGeometry(zoneWidth, zoneDepth);
    fillGeo.rotateX(-Math.PI / 2);
    const fillMesh = new THREE.Mesh(fillGeo, this.selfZoneFillMat);
    fillMesh.position.set(0, 0.026, zoneCenterZ);
    this.selfZoneGroup.add(fillMesh);

    this.selfZoneBorderMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const borderGeo = new THREE.PlaneGeometry(zoneWidth, 0.14);
    borderGeo.rotateX(-Math.PI / 2);
    const farBorder = new THREE.Mesh(borderGeo, this.selfZoneBorderMat);
    farBorder.position.set(0, 0.03, farPos.worldZ);
    this.selfZoneGroup.add(farBorder);

    const nearBorder = new THREE.Mesh(borderGeo, this.selfZoneBorderMat);
    nearBorder.position.set(0, 0.03, nearPos.worldZ);
    this.selfZoneGroup.add(nearBorder);

    this.selfZoneGroup.visible = false;
    this.scene.add(this.selfZoneGroup);

    this.buildTitlePortal();
    this.resize();
  }

  private buildTitlePortal(): void {
    const portalTex = createTitlePortalArchTexture();
    const brazierTex = createBrazierStandTexture();
    const flameTex = createBrazierFlameTexture();

    // Gothic Rune Archway Portal wall framing the dark dungeon entrance
    const portalNormalTex = createSurfaceNormalFromAlbedo(portalTex, 1.85);
    const portalEmissiveTex = createEmissiveFromAlbedo(portalTex);
    const archMat = new THREE.MeshStandardMaterial({
      map: portalTex,
      normalMap: portalNormalTex,
      normalScale: new THREE.Vector2(0.85, 0.85),
      emissiveMap: portalEmissiveTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.25,
      roughness: 0.84,
      metalness: 0.08,
    });
    this.titleArchMat = archMat;
    const archMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 6.2), archMat);
    archMesh.position.set(0, 3.02, -5.45);
    this.titlePortalGroup.add(archMesh);

    // Subtle pulsing cyan rune glow near the archway
    const runeLight = new THREE.PointLight(0x38bdf8, 2.2, 7.5, 1.8);
    runeLight.position.set(0, 2.55, -4.65);
    this.titlePortalGroup.add(runeLight);
    this.titleRuneLight = runeLight;

    // Two tall wrought-iron braziers with flickering pixel flames & rising embers
    const emberGeo = new THREE.PlaneGeometry(0.065, 0.065);
    const emberMats = [
      new THREE.MeshBasicMaterial({ color: 0xfb923c, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide }),
    ];

    [-2.55, 2.55].forEach((bx, idx) => {
      const stand = new THREE.Mesh(
        new THREE.PlaneGeometry(1.18, 1.78),
        new THREE.MeshStandardMaterial({
          map: brazierTex,
          transparent: true,
          alphaTest: 0.4,
          roughness: 0.72,
          metalness: 0.28,
        }),
      );
      stand.position.set(bx, 0.89, -4.25);
      this.titlePortalGroup.add(stand);

      const flame = new THREE.Mesh(
        new THREE.PlaneGeometry(1.06, 1.24),
        new THREE.MeshBasicMaterial({
          map: flameTex,
          transparent: true,
          depthWrite: false,
        }),
      );
      flame.position.set(bx, 1.88, -4.16);
      this.titlePortalGroup.add(flame);

      const light = new THREE.PointLight(0xff7a24, 6.4, 10.5, 1.65);
      light.position.set(bx, 2.25, -3.75);
      this.titlePortalGroup.add(light);

      this.titleBraziers.push({
        light,
        flame,
        baseIntensity: 6.4,
        phase: idx * 2.1 + 0.4,
      });

      // 8 rising pixel embers per brazier
      for (let e = 0; e < 8; e++) {
        const mesh = new THREE.Mesh(emberGeo, emberMats[e % emberMats.length]);
        const baseX = bx + ((e % 3) - 1) * 0.22;
        const baseY = 2.05;
        const baseZ = -4.08 + (e % 2) * 0.08;
        mesh.position.set(baseX, baseY, baseZ);
        this.titlePortalGroup.add(mesh);
        this.titleEmbers.push({
          mesh,
          baseX,
          baseY,
          baseZ,
          speed: 0.65 + (e % 4) * 0.22,
          phase: e * 0.91 + idx * 1.7,
          drift: 0.14 + (e % 3) * 0.06,
        });
      }
    });

    this.titlePortalGroup.visible = false;
    this.scene.add(this.titlePortalGroup);
  }

  setTitleMode(active: boolean): void {
    this.isTitleMode = active;
    this.titlePortalGroup.visible = active;
    if (active) {
      for (const visual of this.enemyVisuals.values()) {
        visual.group.visible = false;
      }
      this.aoePreviewGroup.visible = false;
      this.selfZoneGroup.visible = false;
    }
  }

  private hemiLight!: THREE.HemisphereLight;
  private backKeyLight!: THREE.DirectionalLight;
  private frontFillLight!: THREE.DirectionalLight;
  private currentTheme: DungeonTheme = 'standard';

  setDungeonTheme(theme: DungeonTheme): void {
    if (this.currentTheme === theme) return;
    this.currentTheme = theme;

    const palette: Record<
      DungeonTheme,
      { bg: number; fogDensity: number; sky: number; ground: number; back: number; front: number; torch: number }
    > = {
      standard: {
        bg: 0x0b0f1e,
        fogDensity: 0.048,
        sky: 0x6d8fd1,
        ground: 0x1c172b,
        back: 0x88aaff,
        front: 0xffd2a1,
        torch: 0xff9238,
      },
      elite: {
        bg: 0x1a0912,
        fogDensity: 0.052,
        sky: 0xd94670,
        ground: 0x260c18,
        back: 0xf43f5e,
        front: 0xfda4af,
        torch: 0xff4d4d,
      },
      forge: {
        bg: 0x1e0e08,
        fogDensity: 0.05,
        sky: 0xfb923c,
        ground: 0x2b1208,
        back: 0xf97316,
        front: 0xfde68a,
        torch: 0xff6b24,
      },
      boss_lich: {
        bg: 0x100820,
        fogDensity: 0.054,
        sky: 0xa855f7,
        ground: 0x140d2e,
        back: 0x38bdf8,
        front: 0xd8b4fe,
        torch: 0x8b5cf6,
      },
      boss_golem: {
        bg: 0x220a05,
        fogDensity: 0.054,
        sky: 0xf97316,
        ground: 0x300e06,
        back: 0xef4444,
        front: 0xfef08a,
        torch: 0xff4500,
      },
      boss_frost: {
        bg: 0x071526,
        fogDensity: 0.052,
        sky: 0x7dd3fc,
        ground: 0x0b2239,
        back: 0x38bdf8,
        front: 0xe0f2fe,
        torch: 0x38bdf8,
      },
      boss_demon_lord: {
        bg: 0x1a040c,
        fogDensity: 0.056,
        sky: 0xf43f5e,
        ground: 0x260611,
        back: 0xef4444,
        front: 0xfbbf24,
        torch: 0xe11d48,
      },
    };

    const p = palette[theme];
    (this.scene.background as THREE.Color).setHex(p.bg);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(p.bg);
      this.scene.fog.density = p.fogDensity;
    }
    this.hemiLight.color.setHex(p.sky);
    this.hemiLight.groundColor.setHex(p.ground);
    this.backKeyLight.color.setHex(p.back);
    this.frontFillLight.color.setHex(p.front);
    for (const t of this.torchLights) {
      t.light.color.setHex(p.torch);
    }
  }

  private buildLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0x6d8fd1, 0x1c172b, 1.35);
    this.scene.add(this.hemiLight);

    this.backKeyLight = new THREE.DirectionalLight(0x88aaff, 1.2);
    this.backKeyLight.position.set(0, 7, -14);
    this.scene.add(this.backKeyLight);

    this.frontFillLight = new THREE.DirectionalLight(0xffd2a1, 0.85);
    this.frontFillLight.position.set(1.5, 4, 2);
    this.scene.add(this.frontFillLight);

    this.scene.add(this.spellFlashLight);
  }

  private buildDungeonArchitecture(): void {
    const floorTex = createStoneFloorTexture();
    const floorNormalTex = createStoneFloorNormalTexture();
    const wallTex = createStoneWallTexture(4, 2);
    const wallNormalTex = createStoneWallNormalTexture(4, 2);
    const pillarTex = createStoneWallTexture(1, 3);
    const pillarNormalTex = createStoneWallNormalTexture(1, 3);
    const bannerTex = createBannerTexture();
    const bannerNormalTex = createBannerNormalTexture();
    const torchTex = createTorchFlameTexture();

    const floorGeo = new THREE.PlaneGeometry(14, 22);
    floorGeo.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(
      floorGeo,
      new THREE.MeshStandardMaterial({
        map: floorTex,
        normalMap: floorNormalTex,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughness: 0.86,
        metalness: 0.08,
      }),
    );
    floor.position.set(0, 0, -9);
    this.scene.add(floor);

    const meleeWorld = logicalToWorld({ x: 0, d: 0.14 }, this.projection.config);
    const meleeLine = new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 0.07),
      new THREE.MeshBasicMaterial({
        color: 0xe05d36,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      }),
    );
    meleeLine.rotation.x = -Math.PI / 2;
    meleeLine.position.set(0, 0.015, meleeWorld.worldZ);
    this.scene.add(meleeLine);

    const ceilGeo = new THREE.PlaneGeometry(14, 22);
    ceilGeo.rotateX(Math.PI / 2);
    const ceil = new THREE.Mesh(
      ceilGeo,
      new THREE.MeshStandardMaterial({ color: 0x101626, roughness: 0.95 }),
    );
    ceil.position.set(0, 6.2, -9);
    this.scene.add(ceil);

    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      normalMap: wallNormalTex,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.88,
      metalness: 0.06,
    });
    const wallGeo = new THREE.PlaneGeometry(22, 6.4);
    const leftWall = new THREE.Mesh(wallGeo, wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-6.4, 3.2, -9);
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(wallGeo, wallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(6.4, 3.2, -9);
    this.scene.add(rightWall);

    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 6.6), wallMat);
    backWall.position.set(0, 3.3, -16.8);
    this.scene.add(backWall);

    const archPortal = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.4),
      new THREE.MeshBasicMaterial({ color: 0x050710 }),
    );
    archPortal.position.set(0, 2.2, -16.72);
    this.scene.add(archPortal);

    const pillarMat = new THREE.MeshStandardMaterial({
      map: pillarTex,
      normalMap: pillarNormalTex,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.84,
      metalness: 0.08,
    });
    const archLintel = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.8, 0.9), pillarMat);
    archLintel.position.set(0, 4.5, -16.4);
    this.scene.add(archLintel);

    const pillarGeo = new THREE.BoxGeometry(1.15, 6.2, 1.15);
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      normalMap: bannerNormalTex,
      normalScale: new THREE.Vector2(0.75, 0.75),
      alphaTest: 0.5,
      roughness: 0.8,
      side: THREE.DoubleSide,
    });
    const bannerGeo = new THREE.PlaneGeometry(0.95, 2.0);
    const torchGeo = new THREE.PlaneGeometry(0.55, 0.82);
    const torchMat = new THREE.MeshBasicMaterial({
      map: torchTex,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });

    const pillarZPositions = [-4.2, -8.4, -12.6, -15.8];
    for (let i = 0; i < pillarZPositions.length; i++) {
      const z = pillarZPositions[i];
      for (const side of [-1, 1] as const) {
        const px = side * 5.25;
        const pillar = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.set(px, 3.1, z);
        this.scene.add(pillar);

        if (i < 3) {
          const banner = new THREE.Mesh(bannerGeo, bannerMat);
          banner.position.set(px - side * 0.62, 3.4, z + 0.12);
          banner.rotation.y = side * (Math.PI / 2);
          this.scene.add(banner);
        }

        const flame = new THREE.Mesh(torchGeo, torchMat);
        flame.position.set(px - side * 0.66, 2.35, z + 0.42);
        this.scene.add(flame);

        if (i < 3) {
          const baseIntensity = i === 0 ? 11 : i === 1 ? 13 : 9;
          const light = new THREE.PointLight(0xff8c32, baseIntensity, 14, 1.6);
          light.position.set(px - side * 0.85, 2.55, z + 0.45);
          this.scene.add(light);
          this.torchLights.push({
            light,
            flame,
            baseIntensity,
            phase: i * 1.9 + (side > 0 ? 0.7 : 0),
          });
        }
      }
    }
  }

  syncEnemies(
    enemies: readonly EnemyEntity[],
    selection: SelectionState,
    hoverEnemyId: number | null,
  ): void {
    const activeIds = new Set<number>();
    const isSingleTargetMode =
      selection.kind === 'selected' && selection.definition.targetType === 'single_enemy';

    for (const enemy of enemies) {
      activeIds.add(enemy.id);
      let visual = this.enemyVisuals.get(enemy.id);
      if (!visual || visual.archetype !== enemy.archetype) {
        if (visual) this.scene.remove(visual.group);
        visual = this.createEnemyVisual(enemy.id, enemy.archetype);
        this.enemyVisuals.set(enemy.id, visual);
        this.scene.add(visual.group);
      }

      visual.group.visible = enemy.alive;
      if (!enemy.alive) continue;

      const scaleMult = enemy.archetype === 'boss' ? 1.42 : 1.0;
      const world = logicalToWorld({ x: enemy.x, d: enemy.d }, this.projection.config);
      const bobSpeed = enemy.phase === 'approaching' ? 6.0 : 2.6;
      const bobAmp = enemy.beingPulled ? 0.1 : enemy.phase === 'approaching' ? 0.06 : 0.025;
      const bob = Math.abs(Math.sin(this.elapsedSec * bobSpeed + enemy.id * 1.3)) * bobAmp;

      visual.group.position.set(world.worldX, 0, world.worldZ);
      visual.spriteMesh.position.y =
        this.projection.config.enemyBaseHeightWorld * scaleMult * 0.5 + bob;

      if (enemy.phase === 'winding_up') {
        const ratio = Math.min(1, enemy.windupProgressTicks / Math.max(1, enemy.windupDurationTicks));
        const swell = 1 + ratio * 0.12;
        visual.spriteMesh.scale.set(swell, swell, 1);
      } else {
        visual.spriteMesh.scale.set(1, 1, 1);
      }

      visual.spriteMesh.lookAt(
        this.camera.position.x,
        visual.spriteMesh.position.y,
        this.camera.position.z,
      );

      if (enemy.hitFlashTicks > 0) {
        visual.spriteMat.emissive.setHex(0xffb347);
        visual.spriteMat.emissiveIntensity = 0.9;
        visual.spriteMat.color.setHex(0xffffff);
      } else if (enemy.slowRemainingTicks > 0) {
        visual.spriteMat.emissive.setHex(0x2b74d9);
        visual.spriteMat.emissiveIntensity = 0.45;
        visual.spriteMat.color.setHex(0xb8e4ff);
      } else if (enemy.phase === 'winding_up') {
        visual.spriteMat.emissive.setHex(enemy.archetype === 'skeleton' ? 0x7c1d24 : 0x1e3a8a);
        visual.spriteMat.emissiveIntensity = 0.3;
        visual.spriteMat.color.setHex(0xffffff);
      } else {
        visual.spriteMat.emissive.setHex(0x000000);
        visual.spriteMat.emissiveIntensity = 0;
        visual.spriteMat.color.setHex(0xffffff);
      }

      const isTargeted = isSingleTargetMode && hoverEnemyId === enemy.id;
      visual.haloMesh.visible = isSingleTargetMode;
      const haloMat = visual.haloMesh.material as THREE.MeshBasicMaterial;
      if (isTargeted) {
        haloMat.color.setHex(0xffd452);
        haloMat.opacity = 0.95;
        const pulse = 1.0 + Math.sin(this.elapsedSec * 10) * 0.07;
        visual.haloMesh.scale.set(pulse, pulse, 1);
      } else if (isSingleTargetMode) {
        haloMat.color.setHex(0xff8c42);
        haloMat.opacity = 0.42;
        visual.haloMesh.scale.set(0.92, 0.92, 1);
      }

      const hpRatio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
      visual.hpFillMesh.scale.x = Math.max(0.01, hpRatio);
      visual.hpFillMesh.position.x = -(1 - hpRatio) * (isBossArchetype(enemy.archetype) ? 0.68 : 0.42);

      if (visual.bossAuraMesh) {
        const phase2Active = enemy.bossPhase === 2;
        visual.bossAuraMesh.visible = phase2Active;
        if (phase2Active) {
          visual.bossAuraMesh.rotation.y = this.elapsedSec * 1.45;
          const auraPulse = 1.0 + Math.sin(this.elapsedSec * 5.2) * 0.09;
          visual.bossAuraMesh.scale.set(auraPulse, 1, auraPulse);
        }
      }

      const showTelegraph = enemy.phase === 'winding_up';
      visual.telegraphGroup.visible = showTelegraph;
      if (showTelegraph) {
        const progress = Math.max(
          0.02,
          Math.min(1, enemy.windupProgressTicks / Math.max(1, enemy.windupDurationTicks)),
        );
        visual.telegraphFillMesh.scale.x = progress;
        visual.telegraphFillMesh.position.x = -(1 - progress) * 0.42;
        const inParryWindow = progress >= 0.5;
        if (inParryWindow) {
          visual.telegraphFillMat.color.setHex(0xfde047);
        } else if (enemy.archetype === 'skeleton' || enemy.archetype === 'goblin' || enemy.archetype === 'shieldbearer') {
          visual.telegraphFillMat.color.setHex(0xf97316);
        } else {
          visual.telegraphFillMat.color.setHex(0x38bdf8);
        }
        const iconPulse = (inParryWindow ? 1.24 : 1.0) + Math.sin(this.elapsedSec * (inParryWindow ? 22 : 14)) * 0.14;
        visual.telegraphIconMesh.scale.set(iconPulse, iconPulse, 1);
      }
    }

    for (const [id, visual] of this.enemyVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(visual.group);
        this.enemyVisuals.delete(id);
      }
    }
  }

  syncFieldZones(zones: readonly FieldZone[]): void {
    const activeIds = new Set<number>();

    for (const z of zones) {
      activeIds.add(z.id);
      let entry = this.fieldZoneVisuals.get(z.id);
      if (!entry) {
        const geo = new THREE.PlaneGeometry(2, 2);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({
          map: this.getFieldZoneTexture(z.kind),
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        this.scene.add(mesh);
        entry = { mesh, mat, kind: z.kind };
        this.fieldZoneVisuals.set(z.id, entry);
      }

      if (entry.kind !== z.kind) {
        entry.kind = z.kind;
        entry.mat.map = this.getFieldZoneTexture(z.kind);
        entry.mat.needsUpdate = true;
      }

      const world = logicalToWorld({ x: z.x, d: z.d }, this.projection.config);
      const rWorld = logicalRadiusToWorldRadius(z.radius, this.projection.config);
      entry.mesh.position.set(world.worldX, 0.024, world.worldZ);
      entry.mesh.scale.set(rWorld, 1, rWorld);
      entry.mesh.rotation.y =
        z.kind === 'tornado'
          ? this.elapsedSec * 3.8
          : z.kind === 'fire'
            ? this.elapsedSec * 0.9
            : this.elapsedSec * 0.15;
    }

    for (const [id, entry] of this.fieldZoneVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        entry.mat.dispose();
        this.fieldZoneVisuals.delete(id);
      }
    }
  }

  syncEnemyProjectiles(projectiles: readonly EnemyProjectile[]): void {
    const activeIds = new Set<number>();

    for (const p of projectiles) {
      activeIds.add(p.id);
      let entry = this.enemyProjVisuals.get(p.id);
      if (!entry) {
        const mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), mat);
        this.scene.add(mesh);
        entry = { mesh, mat };
        this.enemyProjVisuals.set(p.id, entry);
      }

      const world = logicalToWorld({ x: p.x, d: p.d }, this.projection.config);
      entry.mesh.position.set(world.worldX, 1.15, world.worldZ);
      entry.mat.color.setHex(p.reflected ? 0xfde047 : 0x38bdf8);
      const pulse = 1 + Math.sin(this.elapsedSec * 18) * 0.15;
      entry.mesh.scale.set(pulse, pulse, pulse);
    }

    for (const [id, entry] of this.enemyProjVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        entry.mat.dispose();
        this.enemyProjVisuals.delete(id);
      }
    }
  }

  private getFieldZoneTexture(kind: FieldZone['kind']): THREE.CanvasTexture {
    if (kind === 'fire') return this.fireRuneTex;
    if (kind === 'tornado') return this.windRuneTex;
    if (kind === 'poison') return this.poisonRuneTex;
    return this.oilRuneTex;
  }

  private createEnemyVisual(id: number, archetype: EnemyArchetype): EnemyVisual {
    const group = new THREE.Group();
    const isBoss = isBossArchetype(archetype);
    const scaleMult =
      archetype === 'boss_demon_lord'
        ? 1.62
        : archetype === 'boss_golem'
          ? 1.5
          : archetype === 'boss_frost'
            ? 1.48
            : archetype === 'boss'
              ? 1.42
              : archetype === 'charger'
                ? 1.18
                : archetype === 'shieldbearer'
                  ? 1.14
                  : archetype === 'necromancer'
                    ? 1.04
                    : archetype === 'wraith'
                      ? 0.96
                      : archetype === 'bomber'
                        ? 0.92
                        : archetype === 'goblin'
                          ? 0.86
                          : 1.0;
    const w = this.projection.config.enemyBaseWidthWorld * scaleMult;
    const h = this.projection.config.enemyBaseHeightWorld * scaleMult;

    const texSet =
      archetype === 'boss_demon_lord'
        ? this.bossDemonLordTex
        : archetype === 'boss_frost'
          ? this.bossFrostTex
          : archetype === 'boss_golem'
            ? this.bossGolemTex
            : archetype === 'boss'
              ? this.bossTex
              : archetype === 'necromancer'
                ? this.necromancerTex
                : archetype === 'wraith'
                  ? this.wraithTex
                  : archetype === 'charger'
                    ? this.chargerTex
                    : archetype === 'priest'
                      ? this.priestTex
                      : archetype === 'mage'
                        ? this.mageTex
                        : archetype === 'shieldbearer'
                          ? this.shieldbearerTex
                          : archetype === 'bomber'
                            ? this.bomberTex
                            : archetype === 'goblin'
                              ? this.goblinTex
                              : this.skeletonTex;

    const spriteGeo = new THREE.PlaneGeometry(w, h);
    const spriteMesh = new THREE.Mesh(
      spriteGeo,
      new THREE.MeshStandardMaterial({
        map: texSet.map,
        normalMap: texSet.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        alphaTest: 0.5,
        roughness: 0.78,
        metalness: 0.06,
        side: THREE.DoubleSide,
      }),
    );
    spriteMesh.position.y = h * 0.5;

    // Self-luminous pixel accents (eyes, runes, staff crystals, magma cracks, fuses)
    // layered as a child so they follow lookAt/squash while keeping spriteMat hit-flash intact.
    const emissiveMesh = new THREE.Mesh(
      spriteGeo,
      new THREE.MeshBasicMaterial({
        map: texSet.emissiveMap,
        transparent: true,
        alphaTest: 0.25,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    emissiveMesh.position.z = 0.004;
    spriteMesh.add(emissiveMesh);

    group.add(spriteMesh);

    const shadowGeo = new THREE.CircleGeometry(w * 0.42, 16);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMesh = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({
        color: 0x05060c,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    shadowMesh.position.y = 0.012;
    group.add(shadowMesh);

    const haloMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.42 * scaleMult, 0.52 * scaleMult, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffd452,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    haloMesh.position.set(0, h * 0.72, -0.04);
    haloMesh.visible = false;
    group.add(haloMesh);

    const hpBarW = isBoss ? 1.42 : 0.88;
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(hpBarW, 0.11),
      new THREE.MeshBasicMaterial({ color: 0x11131d, depthWrite: false }),
    );
    hpBg.position.set(0, h + 0.18, 0.01);
    group.add(hpBg);

    const hpFillMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(hpBarW - 0.04, 0.065),
      new THREE.MeshBasicMaterial({
        color: archetype === 'boss_golem' ? 0xf97316 : isBoss ? 0xa855f7 : 0xd9383a,
        depthWrite: false,
      }),
    );
    hpFillMesh.position.set(0, h + 0.18, 0.02);
    group.add(hpFillMesh);

    const telegraphGroup = new THREE.Group();
    telegraphGroup.position.set(0, h + 0.35, 0.03);
    telegraphGroup.visible = false;

    telegraphGroup.add(
      new THREE.Mesh(
        new THREE.PlaneGeometry(0.88, 0.09),
        new THREE.MeshBasicMaterial({ color: 0x1f1116, depthWrite: false }),
      ),
    );

    const telegraphFillMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, depthWrite: false });
    const telegraphFillMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.055), telegraphFillMat);
    telegraphFillMesh.position.z = 0.01;
    telegraphGroup.add(telegraphFillMesh);

    const telegraphIconMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.38),
      new THREE.MeshBasicMaterial({
        map:
          archetype === 'skeleton' ||
          archetype === 'goblin' ||
          archetype === 'bomber' ||
          archetype === 'shieldbearer'
            ? this.meleeTelegraphTex
            : this.rangedTelegraphTex,
        alphaTest: 0.35,
        depthWrite: false,
      }),
    );
    telegraphIconMesh.position.set(0, 0.28, 0.02);
    telegraphGroup.add(telegraphIconMesh);

    group.add(telegraphGroup);

    let bossAuraMesh: THREE.Mesh | undefined;
    if (isBoss) {
      const auraGeo = new THREE.PlaneGeometry(3.2, 3.2);
      auraGeo.rotateX(-Math.PI / 2);
      const auraMat = new THREE.MeshBasicMaterial({
        map: this.fireRuneTex,
        color: archetype === 'boss_golem' ? 0xf97316 : 0xf43f5e,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
      bossAuraMesh = new THREE.Mesh(auraGeo, auraMat);
      bossAuraMesh.position.set(0, 0.028, 0);
      bossAuraMesh.visible = false;
      group.add(bossAuraMesh);
    }

    return {
      id,
      archetype,
      group,
      spriteMesh,
      spriteMat: spriteMesh.material as THREE.MeshStandardMaterial,
      emissiveMat: emissiveMesh.material as THREE.MeshBasicMaterial,
      haloMesh,
      bossAuraMesh,
      hpFillMesh,
      telegraphGroup,
      telegraphFillMesh,
      telegraphFillMat,
      telegraphIconMesh,
    };
  }

  private loadBossSpritePng(
    url: string,
    targetSet: SpriteTextureSet,
    archetype: EnemyArchetype,
  ): void {
    if (typeof Image === 'undefined' || typeof document === 'undefined') return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || 96;
      c.height = img.naturalHeight || 96;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);

      const map = new THREE.CanvasTexture(c);
      map.magFilter = THREE.NearestFilter;
      map.minFilter = THREE.NearestFilter;
      map.generateMipmaps = false;
      map.colorSpace = THREE.SRGBColorSpace;
      map.needsUpdate = true;

      const normalMap = createSpriteNormalFromAlbedo(map, 1.85);
      const emissiveMap = createEmissiveFromAlbedo(map);

      targetSet.map.dispose();
      targetSet.normalMap.dispose();
      targetSet.emissiveMap.dispose();
      targetSet.map = map;
      targetSet.normalMap = normalMap;
      targetSet.emissiveMap = emissiveMap;

      for (const vis of this.enemyVisuals.values()) {
        if (vis.archetype !== archetype) continue;
        vis.spriteMat.map = map;
        vis.spriteMat.normalMap = normalMap;
        vis.spriteMat.needsUpdate = true;
        vis.emissiveMat.map = emissiveMap;
        vis.emissiveMat.needsUpdate = true;
      }
    };
    img.src = url;
  }

  syncGroundPreview(
    selection: SelectionState,
    hoverLogical: LogicalPos | null,
    areaRadiusBonus = 0,
    fusionRadiusBonus = 0,
  ): void {
    const isGroundSkillshot =
      selection.kind === 'selected' &&
      (selection.definition.targetType === 'ground_area' ||
        selection.definition.targetType === 'enemy_or_ground');

    if (isGroundSkillshot && selection.definition.isLineSkillshot) {
      const targetPos: LogicalPos =
        selection.previewTarget?.kind === 'ground'
          ? { x: selection.previewTarget.x, d: selection.previewTarget.d }
          : hoverLogical ?? { x: 0, d: 0.55 };
      const nearW = logicalToWorld({ x: targetPos.x, d: 0.08 }, this.projection.config);
      const farW = logicalToWorld({ x: targetPos.x, d: 1.0 }, this.projection.config);
      const halfWidthW = Math.max(
        0.8,
        logicalRadiusToWorldRadius(
          Math.max(0.22, selection.definition.areaRadius + areaRadiusBonus * 0.5),
          this.projection.config,
        ),
      );
      const depthLen = Math.abs(nearW.worldZ - farW.worldZ);
      this.linePreviewGroup.position.set(nearW.worldX, 0.036, (nearW.worldZ + farW.worldZ) * 0.5);
      this.linePreviewGroup.scale.set(halfWidthW * 2, 1, depthLen);
      this.linePreviewGroup.visible = true;
      this.aoePreviewGroup.visible = false;
      this.selfZoneGroup.visible = false;
    } else if (isGroundSkillshot) {
      const targetPos: LogicalPos =
        selection.definition.id === 'apocalypse'
          ? { x: 0, d: 0.55 }
          : selection.previewTarget?.kind === 'ground'
            ? { x: selection.previewTarget.x, d: selection.previewTarget.d }
            : hoverLogical ?? { x: 0, d: 0.55 };

      const world = logicalToWorld(targetPos, this.projection.config);
      const extraFusion = selection.isFusion ? fusionRadiusBonus : 0;
      const rawRadius =
        selection.definition.id === 'apocalypse'
          ? 0.92
          : Math.max(0.16, selection.definition.areaRadius + areaRadiusBonus + extraFusion);
      const radiusWorld = logicalRadiusToWorldRadius(rawRadius, this.projection.config);

      this.aoePreviewMat.map =
        selection.definition.theme === 'legendary'
          ? this.legendaryRuneTex
          : selection.definition.theme === 'poison'
            ? this.poisonRuneTex
            : selection.definition.theme === 'wind'
              ? this.windRuneTex
              : selection.definition.theme === 'fire'
                ? this.fireRuneTex
                : selection.definition.theme === 'frost'
                  ? this.frostRuneTex
                  : this.oilRuneTex;
      this.aoePreviewMat.needsUpdate = true;
      this.aoePreviewGroup.position.set(world.worldX, 0.032, world.worldZ);
      this.aoePreviewMesh.scale.set(radiusWorld, 1, radiusWorld);
      this.aoePreviewGroup.visible = true;
      this.linePreviewGroup.visible = false;
      this.selfZoneGroup.visible = false;
    } else if (selection.kind === 'selected' && selection.definition.targetType === 'self') {
      this.aoePreviewGroup.visible = false;
      this.linePreviewGroup.visible = false;
      this.selfZoneGroup.visible = true;
      const hovered = isInSelfCastZone(hoverLogical);
      const pulse = 0.04 * Math.sin(this.elapsedSec * 7);
      this.selfZoneFillMat.color.setHex(hovered ? 0x67e8f9 : 0x38bdf8);
      this.selfZoneFillMat.opacity = hovered ? 0.38 + pulse : 0.16 + pulse * 0.5;
      this.selfZoneBorderMat.color.setHex(hovered ? 0xe0f2fe : 0x7dd3fc);
      this.selfZoneBorderMat.opacity = hovered ? 0.95 : 0.52;
    } else {
      this.aoePreviewGroup.visible = false;
      this.linePreviewGroup.visible = false;
      this.selfZoneGroup.visible = false;
    }
  }

  handleBattleEvent(evt: BattleEvent): void {
    if (evt.kind === 'cast_succeeded') {
      const themeColors = this.getThemePalette(evt.definition.theme, evt.definition.id === 'meteor');
      // Muzzle cast flash & sparks right at the player's staff origin
      this.spawnFlashLight(
        CAST_ORIGIN_WORLD.x,
        CAST_ORIGIN_WORLD.y + 0.2,
        CAST_ORIGIN_WORLD.z - 0.3,
        themeColors[0],
        7.5,
        0.24,
      );
      this.spawnSparkBurst(
        CAST_ORIGIN_WORLD.x,
        CAST_ORIGIN_WORLD.y,
        CAST_ORIGIN_WORLD.z - 0.25,
        themeColors,
        evt.isFusion ? 16 : 9,
        2.6,
        0.34,
        2.4,
      );

      if (evt.target.kind === 'self') {
        this.spawnSelfCastAura(themeColors);
      }

      if (evt.resolvedPos && evt.travelTicks > 0) {
        const world = logicalToWorld(evt.resolvedPos, this.projection.config);
        const isMeteor = evt.definition.id === 'meteor';
        const mat = new THREE.MeshBasicMaterial({ color: themeColors[0] });
        const radius = isMeteor ? 0.5 : evt.isFusion ? 0.32 : 0.19;
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 8), mat);
        const startPos = isMeteor
          ? new THREE.Vector3(world.worldX - 1.2, 6.4, world.worldZ - 0.6)
          : CAST_ORIGIN_WORLD.clone();
        mesh.position.copy(startPos);
        this.scene.add(mesh);
        this.activeProjectiles.push({
          mesh,
          mat,
          startPos,
          endPos: new THREE.Vector3(world.worldX, isMeteor ? 0.45 : 1.0, world.worldZ),
          elapsedSec: 0,
          durationSec: Math.max(0.08, evt.travelTicks / TICK_RATE),
        });
      }
    } else if (evt.kind === 'wraith_blinked') {
      const world = logicalToWorld(evt.pos, this.projection.config);
      this.spawnSparkBurst(world.worldX, 1.0, world.worldZ, [0x38bdf8, 0x818cf8, 0xe0f2fe], 12, 3.2, 0.38, 3.5);
      this.spawnShockwave(world.worldX, world.worldZ, 0x38bdf8, 1.4, 0.28);
    } else if (evt.kind === 'charger_dashed') {
      const world = logicalToWorld(evt.pos, this.projection.config);
      this.spawnShockwave(world.worldX, world.worldZ, 0xef4444, 2.2, 0.34);
      this.spawnSparkBurst(world.worldX, 0.85, world.worldZ, [0xef4444, 0xf97316, 0xfef08a], 14, 3.8, 0.4, 4.5);
      this.trauma = Math.min(1, this.trauma + 0.32);
    } else if (evt.kind === 'dot_tick') {
      const world = logicalToWorld(evt.pos, this.projection.config);
      const colors = evt.source === 'poison' ? [0x4ade80, 0x16a34a] : [0xc084fc, 0x9333ea];
      this.spawnSparkBurst(world.worldX, 1.0, world.worldZ, colors, 5, 1.6, 0.28, 2.2);
    } else if (evt.kind === 'effect_hit' && evt.pos) {
      if (evt.effectKind === 'crescendo_wave') {
        const laneX = evt.pos.x;
        const palette = [0x38bdf8, 0xfde047, 0x818cf8];
        for (const dStep of [0.22, 0.45, 0.68, 0.9]) {
          const w = logicalToWorld({ x: laneX, d: dStep }, this.projection.config);
          this.spawnBurst(w.worldX, 0.85, w.worldZ, this.windRuneTex, 2.4);
          this.spawnShockwave(w.worldX, w.worldZ, 0x38bdf8, 2.3, 0.42);
          this.spawnSparkBurst(w.worldX, 0.9, w.worldZ, palette, 10, 3.6, 0.45, 4.0);
        }
        const mid = logicalToWorld({ x: laneX, d: 0.52 }, this.projection.config);
        this.spawnFlashLight(mid.worldX, 1.8, mid.worldZ, 0x38bdf8, 12, 0.42);
        this.trauma = Math.min(1, this.trauma + 0.52);
        return;
      }

      if (evt.effectKind === 'apocalypse') {
        const palette = [0xfbbf24, 0xf43f5e, 0xfef08a];
        const pillars: Array<[number, number]> = [
          [-0.55, 0.42],
          [0.55, 0.42],
          [0, 0.58],
          [-0.4, 0.82],
          [0.4, 0.82],
        ];
        for (const [px, pd] of pillars) {
          const w = logicalToWorld({ x: px, d: pd }, this.projection.config);
          this.spawnBurst(w.worldX, 1.4, w.worldZ, this.legendaryRuneTex, 3.8);
          this.spawnShockwave(w.worldX, w.worldZ, 0xfbbf24, 3.4, 0.55);
          this.spawnSparkBurst(w.worldX, 1.1, w.worldZ, palette, 14, 5.2, 0.62, 6.2);
        }
        const center = logicalToWorld({ x: 0, d: 0.55 }, this.projection.config);
        this.spawnFlashLight(center.worldX, 3.2, center.worldZ, 0xfbbf24, 18, 0.55);
        this.trauma = Math.min(1, this.trauma + 0.85);
        return;
      }

      const world = logicalToWorld(evt.pos, this.projection.config);
      const isHeavy =
        evt.effectKind === 'meteor' ||
        evt.effectKind === 'inferno' ||
        evt.effectKind === 'blizzard' ||
        evt.effectKind === 'thunderstorm' ||
        evt.effectKind === 'earthshatter' ||
        evt.effectKind === 'plague_field' ||
        evt.effectKind === 'soul_drain';
      const tex =
        evt.effectKind === 'poison_cloud' || evt.effectKind === 'plague_field'
          ? this.poisonRuneTex
          : evt.effectKind === 'frost' ||
              evt.effectKind === 'blizzard' ||
              evt.effectKind === 'tornado' ||
              evt.effectKind === 'chain_lightning' ||
              evt.effectKind === 'thunderstorm'
            ? this.windRuneTex
            : evt.effectKind === 'oil' ||
                evt.effectKind === 'bash' ||
                evt.effectKind === 'earthshatter'
              ? this.oilRuneTex
              : this.fireRuneTex;
      const size =
        evt.effectKind === 'meteor'
          ? 4.4
          : isHeavy
            ? 3.7
            : evt.effectKind === 'fireball' || evt.effectKind === 'chain_lightning'
              ? 2.0
              : 1.5;
      const palette =
        evt.effectKind === 'chain_lightning' || evt.effectKind === 'thunderstorm'
          ? [0xfde047, 0x38bdf8, 0xc084fc]
          : evt.effectKind === 'poison_cloud' || evt.effectKind === 'plague_field'
            ? [0x4ade80, 0xa855f7, 0x16a34a]
            : evt.effectKind === 'curse_burn'
              ? [0xc084fc, 0x4ade80, 0x7e22ce]
              : evt.effectKind === 'bash' || evt.effectKind === 'earthshatter'
                ? [0xfbbf24, 0xe0f2fe, 0xd97706]
                : evt.effectKind === 'siphon' || evt.effectKind === 'soul_drain'
                  ? [0xf43f5e, 0x34d399, 0xfef08a]
                  : evt.effectKind === 'frost' || evt.effectKind === 'blizzard'
                    ? [0x38bdf8, 0xe0f2fe, 0x0284c7]
                    : evt.effectKind === 'tornado'
                      ? [0x2dd4bf, 0xccfbf1, 0x14b8a6]
                      : evt.effectKind === 'oil'
                        ? [0xd4a24c, 0xfde047, 0x78350f]
                        : evt.effectKind === 'meteor'
                          ? [0xff4500, 0xfef08a, 0xf97316]
                          : [0xff6b24, 0xfde047, 0xef4444];

      this.spawnBurst(world.worldX, 0.95, world.worldZ + 0.14, tex, size);
      this.spawnShockwave(world.worldX, world.worldZ, palette[0], isHeavy ? 3.8 : 1.9, isHeavy ? 0.48 : 0.34);
      this.spawnFlashLight(world.worldX, 1.35, world.worldZ + 0.4, palette[0], isHeavy ? 13 : 8.5, isHeavy ? 0.45 : 0.3);
      this.spawnSparkBurst(
        world.worldX,
        0.95,
        world.worldZ,
        palette,
        isHeavy ? 34 : 18,
        isHeavy ? 5.2 : 3.4,
        isHeavy ? 0.62 : 0.44,
        6.5,
      );
      if (isHeavy) {
        this.spawnFlamePillar(world.worldX, world.worldZ, palette[0], evt.effectKind === 'meteor' ? 1.35 : 0.95);
      }

      if (evt.enemyId !== null && evt.damage > 0) {
        this.enemyHitFlash.set(evt.enemyId, 0.14);
      } else if (evt.damage > 0 && evt.splashHits > 0) {
        for (const id of this.enemyVisuals.keys()) {
          this.enemyHitFlash.set(id, 0.12);
        }
      }
      if (isHeavy) {
        this.hitstopSec = Math.max(this.hitstopSec, 0.045);
      }
      this.trauma = Math.min(
        1.0,
        this.trauma +
          (evt.effectKind === 'meteor'
            ? 0.72
            : evt.effectKind === 'inferno'
              ? 0.55
              : evt.effectKind === 'fireball'
                ? 0.28
                : 0.16),
      );
    } else if (evt.kind === 'combo_triggered') {
      if (evt.pos) {
        const world = logicalToWorld(evt.pos, this.projection.config);
        this.spawnShockwave(world.worldX, world.worldZ, 0xfef08a, 3.4, 0.46);
        this.spawnSparkBurst(world.worldX, 1.0, world.worldZ, [0xfef08a, 0xff6b24, 0xffffff], 26, 4.6, 0.55, 5.5);
      }
      this.trauma = Math.min(1.0, this.trauma + 0.35);
      this.hitstopSec = Math.max(this.hitstopSec, 0.035);
    } else if (evt.kind === 'counter_parry') {
      const world = logicalToWorld(evt.pos, this.projection.config);
      this.spawnShockwave(world.worldX, world.worldZ, 0xfde047, 2.8, 0.4);
      this.spawnFlashLight(world.worldX, 1.3, world.worldZ + 0.3, 0xfde047, 11, 0.32);
      this.spawnSparkBurst(world.worldX, 1.1, world.worldZ, [0xfde047, 0x38bdf8, 0xffffff], 24, 4.4, 0.48, 5.0);
      this.enemyHitFlash.set(evt.enemyId, 0.16);
      this.trauma = Math.min(1.0, this.trauma + 0.36);
      this.hitstopSec = Math.max(this.hitstopSec, 0.045);
    } else if (evt.kind === 'projectile_reflected' && evt.pos) {
      const world = logicalToWorld(evt.pos, this.projection.config);
      this.spawnFlashLight(world.worldX, 1.2, world.worldZ, 0x38bdf8, 9.0, 0.28);
      this.spawnSparkBurst(world.worldX, 1.15, world.worldZ, [0x38bdf8, 0xfde047, 0xffffff], 18, 3.8, 0.4, 4.2);
      this.trauma = Math.min(1.0, this.trauma + 0.22);
    } else if (evt.kind === 'enemy_died') {
      const world = logicalToWorld(evt.pos, this.projection.config);
      this.spawnBurst(world.worldX, 1.05, world.worldZ, this.fireRuneTex, 2.0);
      this.spawnSparkBurst(world.worldX, 1.0, world.worldZ, [0xfca5a5, 0xfef08a, 0xf97316], 20, 3.8, 0.5, 6.0);
      this.trauma = Math.min(1.0, this.trauma + 0.32);
      this.hitstopSec = Math.max(this.hitstopSec, 0.03);
    } else if (evt.kind === 'bomber_exploded') {
      const world = logicalToWorld(evt.pos, this.projection.config);
      this.spawnBurst(world.worldX, 1.0, world.worldZ, this.fireRuneTex, 3.2);
      this.spawnShockwave(world.worldX, world.worldZ, 0xff5e2b, 3.6, 0.45);
      this.spawnFlashLight(world.worldX, 1.4, world.worldZ + 0.4, 0xf97316, 13, 0.42);
      this.spawnSparkBurst(
        world.worldX,
        1.05,
        world.worldZ,
        [0xff4500, 0xfef08a, 0xef4444],
        28,
        4.8,
        0.55,
        6.0,
      );
      this.trauma = Math.min(1.0, this.trauma + 0.5);
      this.hitstopSec = Math.max(this.hitstopSec, 0.04);
    } else if (evt.kind === 'enemy_healed') {
      const world = logicalToWorld(evt.pos, this.projection.config);
      this.spawnShockwave(world.worldX, world.worldZ, 0x34d399, 1.9, 0.36);
      this.spawnFlashLight(world.worldX, 1.3, world.worldZ + 0.3, 0x34d399, 7.5, 0.28);
      this.spawnSparkBurst(
        world.worldX,
        1.1,
        world.worldZ,
        [0x34d399, 0xa7f3d0, 0xfde047],
        14,
        2.6,
        0.44,
        2.2,
      );
    } else if (evt.kind === 'boss_phase_changed') {
      const world = logicalToWorld(evt.pos, this.projection.config);
      this.spawnShockwave(world.worldX, world.worldZ, 0xf43f5e, 4.2, 0.56);
      this.spawnFlashLight(world.worldX, 1.5, world.worldZ + 0.5, 0xf43f5e, 14, 0.52);
      this.spawnSparkBurst(
        world.worldX,
        1.25,
        world.worldZ,
        [0xf43f5e, 0xa855f7, 0xfde047],
        36,
        5.4,
        0.65,
        5.2,
      );
      this.trauma = Math.min(1.0, this.trauma + 0.65);
      this.hitstopSec = Math.max(this.hitstopSec, 0.05);
    } else if (evt.kind === 'enemy_struck_player') {
      this.trauma = Math.min(1.0, this.trauma + (evt.hpLost > 0 ? 0.58 : 0.32));
    }
  }

  private getThemePalette(
    theme:
      | 'fire'
      | 'frost'
      | 'oil'
      | 'wind'
      | 'shield'
      | 'heal'
      | 'arcane'
      | 'poison'
      | 'legendary',
    isMeteor: boolean,
  ): readonly number[] {
    if (isMeteor) return [0xff4500, 0xfef08a, 0xf97316];
    switch (theme) {
      case 'frost':
        return [0x38bdf8, 0xe0f2fe, 0x0284c7];
      case 'wind':
        return [0x2dd4bf, 0xccfbf1, 0x14b8a6];
      case 'oil':
        return [0xd4a24c, 0xfde047, 0x92400e];
      case 'shield':
        return [0x60a5fa, 0xe0f2fe, 0x2563eb];
      case 'heal':
        return [0x34d399, 0xfef08a, 0x10b981];
      case 'arcane':
        return [0xc084fc, 0xfef08a, 0x9333ea];
      case 'poison':
        return [0x4ade80, 0xa855f7, 0x16a34a];
      case 'legendary':
        return [0xfbbf24, 0xf43f5e, 0xfef08a];
      default:
        return [0xff6b24, 0xfde047, 0xef4444];
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    tex: THREE.CanvasTexture,
    size: number,
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.activeBursts.push({ mesh, mat, remainingSec: 0.36, totalSec: 0.36 });
  }

  private spawnSparkBurst(
    x: number,
    y: number,
    z: number,
    colors: readonly number[],
    count: number,
    speed: number,
    durationSec: number,
    gravity: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.set(x, y, z);
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.85);
      const vx = Math.cos(angle) * spd;
      const vy = 1.4 + Math.random() * speed * 0.85;
      const vz = Math.sin(angle) * spd * 0.7;
      const scale = 0.75 + Math.random() * 0.9;
      mesh.scale.set(scale, scale, 1);
      this.scene.add(mesh);
      this.activeParticles.push({
        mesh,
        mat,
        vx,
        vy,
        vz,
        gravity,
        remainingSec: durationSec * (0.7 + Math.random() * 0.45),
        totalSec: durationSec,
      });
    }
  }

  private spawnSelfCastAura(colors: readonly number[]): void {
    this.spawnFlashLight(0, 1.7, -1.6, colors[0], 9.0, 0.45);
    this.spawnShockwave(0, -2.0, colors[0], 2.8, 0.48);
    for (let i = 0; i < 22; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      const rx = (Math.random() - 0.5) * 3.4;
      const rz = -1.2 - Math.random() * 2.2;
      mesh.position.set(rx, 0.18 + Math.random() * 0.5, rz);
      const scale = 0.9 + Math.random() * 0.8;
      mesh.scale.set(scale, scale, 1);
      this.scene.add(mesh);
      this.activeParticles.push({
        mesh,
        mat,
        vx: (Math.random() - 0.5) * 0.6,
        vy: 2.2 + Math.random() * 1.9,
        vz: 0,
        gravity: -0.6,
        remainingSec: 0.55 + Math.random() * 0.25,
        totalSec: 0.75,
      });
    }
  }

  private spawnShockwave(
    x: number,
    z: number,
    color: number,
    maxScale: number,
    durationSec: number,
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.055, z);
    mesh.scale.set(0.35, 0.35, 1);
    this.scene.add(mesh);
    this.activeShockwaves.push({
      mesh,
      mat,
      maxScale,
      remainingSec: durationSec,
      totalSec: durationSec,
    });
  }

  private spawnFlamePillar(x: number, z: number, color: number, radius: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.55, radius, 5.2, 10, 1, true), mat);
    mesh.position.set(x, 2.6, z);
    this.scene.add(mesh);
    this.activeBursts.push({ mesh, mat, remainingSec: 0.42, totalSec: 0.42 });
  }

  private spawnFlashLight(
    x: number,
    y: number,
    z: number,
    color: number,
    intensity: number,
    durationSec: number,
  ): void {
    this.spellFlashLight.position.set(x, y, z);
    this.spellFlashLight.color.setHex(color);
    this.spellFlashLight.intensity = intensity;
    this.spellFlashBaseIntensity = intensity;
    this.spellFlashRemainingSec = durationSec;
    this.spellFlashTotalSec = Math.max(0.05, durationSec);
  }

  render(dt: number): void {
    // Update enemy hit white flash & squash recoil even during micro hit-stop
    for (const [id, remaining] of this.enemyHitFlash.entries()) {
      const visual = this.enemyVisuals.get(id);
      const next = remaining - dt;
      if (!visual || next <= 0) {
        if (visual) {
          visual.spriteMat.emissive.setHex(0x000000);
          visual.spriteMat.emissiveIntensity = 0;
          visual.spriteMesh.scale.set(1, 1, 1);
        }
        this.enemyHitFlash.delete(id);
      } else {
        this.enemyHitFlash.set(id, next);
        const t = next / 0.14;
        visual.spriteMat.emissive.setHex(0xffffff);
        visual.spriteMat.emissiveIntensity = 1.65 * t;
        visual.spriteMesh.scale.set(1 + 0.12 * t, 1 - 0.08 * t, 1);
      }
    }

    if (this.hitstopSec > 0) {
      this.hitstopSec = Math.max(0, this.hitstopSec - dt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.elapsedSec += dt;

    for (const torch of this.torchLights) {
      const flicker =
        Math.sin(this.elapsedSec * 9.5 + torch.phase) * 0.12 +
        Math.sin(this.elapsedSec * 17.3 + torch.phase * 1.7) * 0.07;
      torch.light.intensity = torch.baseIntensity * (1 + flicker);
      torch.flame.scale.set(1 + flicker * 0.4, 1 + flicker * 0.65, 1);
      torch.flame.lookAt(
        this.camera.position.x,
        torch.flame.position.y,
        this.camera.position.z,
      );
    }

    if (this.isTitleMode) {
      for (const b of this.titleBraziers) {
        const flicker =
          Math.sin(this.elapsedSec * 10.2 + b.phase) * 0.15 +
          Math.sin(this.elapsedSec * 19.7 + b.phase * 1.9) * 0.09;
        b.light.intensity = b.baseIntensity * (1 + flicker);
        b.flame.scale.set(1 + flicker * 0.35, 1 + flicker * 0.75, 1);
      }
      if (this.titleRuneLight) {
        const runePulse = Math.sin(this.elapsedSec * 2.4);
        this.titleRuneLight.intensity = 2.1 + runePulse * 0.65;
        if (this.titleArchMat) {
          this.titleArchMat.emissiveIntensity = 1.2 + runePulse * 0.35;
        }
      }
      for (const em of this.titleEmbers) {
        const cycle = (this.elapsedSec * em.speed + em.phase) % 1.0;
        em.mesh.position.set(
          em.baseX + Math.sin(this.elapsedSec * 3.8 + em.phase * 5) * em.drift,
          em.baseY + cycle * 2.15,
          em.baseZ,
        );
        const s = 1 - cycle * 0.7;
        em.mesh.scale.set(s, s, 1);
      }
    }

    if (this.aoePreviewGroup.visible) {
      this.aoePreviewMesh.rotation.y = this.elapsedSec * 0.65;
    }

    for (let i = this.activeProjectiles.length - 1; i >= 0; i--) {
      const p = this.activeProjectiles[i];
      p.elapsedSec += dt;
      const t = Math.min(1, p.elapsedSec / p.durationSec);
      p.mesh.position.lerpVectors(p.startPos, p.endPos, t);
      p.mesh.position.y += Math.sin(t * Math.PI) * 0.25;

      // Spawn glowing trail sparks behind flying spells
      if (this.activeParticles.length < 140) {
        const trailMat = new THREE.MeshBasicMaterial({
          color: p.mat.color.getHex(),
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const spark = new THREE.Mesh(this.sparkGeo, trailMat);
        spark.position.copy(p.mesh.position);
        spark.scale.set(0.95, 0.95, 1);
        this.scene.add(spark);
        this.activeParticles.push({
          mesh: spark,
          mat: trailMat,
          vx: (Math.random() - 0.5) * 1.1,
          vy: (Math.random() - 0.5) * 0.9 + 0.4,
          vz: (Math.random() - 0.5) * 0.8,
          gravity: 1.5,
          remainingSec: 0.22,
          totalSec: 0.22,
        });
      }

      if (t >= 1) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mat.dispose();
        this.activeProjectiles.splice(i, 1);
      }
    }

    for (let i = this.activeBursts.length - 1; i >= 0; i--) {
      const b = this.activeBursts[i];
      b.remainingSec -= dt;
      const progress = 1 - Math.max(0, b.remainingSec / b.totalSec);
      const scale = 0.65 + progress * 1.15;
      b.mesh.scale.set(scale, scale, 1);
      b.mat.opacity = Math.max(0, 1 - progress);
      if (b.remainingSec <= 0) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mat.dispose();
        this.activeBursts.splice(i, 1);
      }
    }

    for (let i = this.activeParticles.length - 1; i >= 0; i--) {
      const pt = this.activeParticles[i];
      pt.remainingSec -= dt;
      pt.vy -= pt.gravity * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      const lifeRatio = Math.max(0, pt.remainingSec / pt.totalSec);
      pt.mat.opacity = lifeRatio;
      pt.mesh.lookAt(this.camera.position);
      if (pt.remainingSec <= 0) {
        this.scene.remove(pt.mesh);
        pt.mat.dispose();
        this.activeParticles.splice(i, 1);
      }
    }

    for (let i = this.activeShockwaves.length - 1; i >= 0; i--) {
      const sw = this.activeShockwaves[i];
      sw.remainingSec -= dt;
      const progress = 1 - Math.max(0, sw.remainingSec / sw.totalSec);
      const s = 0.35 + progress * sw.maxScale;
      sw.mesh.scale.set(s, s, 1);
      sw.mat.opacity = Math.max(0, (1 - progress) * 0.92);
      if (sw.remainingSec <= 0) {
        this.scene.remove(sw.mesh);
        sw.mat.dispose();
        this.activeShockwaves.splice(i, 1);
      }
    }

    if (this.spellFlashRemainingSec > 0) {
      this.spellFlashRemainingSec = Math.max(0, this.spellFlashRemainingSec - dt);
      const lifeRatio = this.spellFlashRemainingSec / this.spellFlashTotalSec;
      this.spellFlashLight.intensity = this.spellFlashBaseIntensity * lifeRatio * lifeRatio;
    }

    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.9);
      const shake = this.trauma * this.trauma;
      this.shakeTime += dt * 34;
      this.camera.position.set(
        BASE_CAMERA_POS.x + Math.sin(this.shakeTime * 1.7) * 0.11 * shake,
        BASE_CAMERA_POS.y + Math.sin(this.shakeTime * 2.3) * 0.08 * shake,
        BASE_CAMERA_POS.z,
      );
      this.camera.lookAt(BASE_CAMERA_LOOK);
    } else {
      this.camera.position.copy(BASE_CAMERA_POS);
      this.camera.lookAt(BASE_CAMERA_LOOK);
    }

    this.renderer.render(this.scene, this.camera);
  }

  resize(): void {
    const cssWidth = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const cssHeight = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const aspect = cssWidth / cssHeight;

    const bufferHeight = PIXEL_BUFFER_HEIGHT;
    const bufferWidth = Math.max(480, Math.round(bufferHeight * aspect));

    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(bufferWidth, bufferHeight, false);
  }

  getBufferSize(): { width: number; height: number } {
    return {
      width: this.renderer.domElement.width,
      height: this.renderer.domElement.height,
    };
  }
}
