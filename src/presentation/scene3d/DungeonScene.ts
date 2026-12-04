import * as THREE from 'three';
import type { CastVisualEvent, DemoEnemy } from '../../application/SelectionController.ts';
import type { SelectionState } from '../../domain/selection/SelectionStateMachine.ts';
import {
  logicalRadiusToWorldRadius,
  logicalToWorld,
  type LogicalPos,
} from '../../domain/spatial/BattleProjectionMath.ts';
import { BattleProjection } from './BattleProjection.ts';
import {
  createBannerTexture,
  createRuneCircleTexture,
  createSkeletonSpriteTexture,
  createStoneFloorTexture,
  createStoneWallTexture,
  createTorchFlameTexture,
} from './PixelTextures.ts';

interface EnemyVisual {
  readonly id: number;
  readonly group: THREE.Group;
  readonly spriteMesh: THREE.Mesh;
  readonly spriteMat: THREE.MeshStandardMaterial;
  readonly haloMesh: THREE.Mesh;
  readonly hpFillMesh: THREE.Mesh;
  readonly shadowMesh: THREE.Mesh;
}

interface ActiveFloorZone {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  remainingSec: number;
  readonly totalSec: number;
  readonly spinSpeed: number;
}

interface ActiveBurst {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  remainingSec: number;
  readonly totalSec: number;
}

const BASE_CAMERA_POS = new THREE.Vector3(0, 2.35, 1.3);
const BASE_CAMERA_LOOK = new THREE.Vector3(0, 0.25, -8.5);
const PIXEL_BUFFER_HEIGHT = 360;

export class DungeonScene {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly projection: BattleProjection;

  private readonly canvas: HTMLCanvasElement;
  private readonly enemyVisuals = new Map<number, EnemyVisual>();
  private readonly torchLights: Array<{
    light: THREE.PointLight;
    flame: THREE.Mesh;
    baseIntensity: number;
    phase: number;
  }> = [];

  private readonly aoePreviewGroup: THREE.Group;
  private readonly aoePreviewMesh: THREE.Mesh;
  private readonly aoePreviewMat: THREE.MeshBasicMaterial;
  private readonly oilRuneTex: THREE.CanvasTexture;
  private readonly windRuneTex: THREE.CanvasTexture;
  private readonly fireRuneTex: THREE.CanvasTexture;

  private readonly activeZones: ActiveFloorZone[] = [];
  private readonly activeBursts: ActiveBurst[] = [];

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

    this.oilRuneTex = createRuneCircleTexture('#ffb347');
    this.windRuneTex = createRuneCircleTexture('#5eead4');
    this.fireRuneTex = createRuneCircleTexture('#ff5e2b');

    this.buildLighting();
    this.buildDungeonArchitecture();

    // 3D Floor AoE preview indicator (exact logical R -> world radius match)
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
    this.aoePreviewGroup.position.y = 0.03;
    this.aoePreviewGroup.visible = false;
    this.scene.add(this.aoePreviewGroup);

    this.resize();
  }

  private buildLighting(): void {
    // Cool gothic ambient fill so shadowed stone reads as deep blue-slate (like concept-07)
    const hemi = new THREE.HemisphereLight(0x6d8fd1, 0x1c172b, 1.35);
    this.scene.add(hemi);

    // Subtle cool moon/arch backlight from deep corridor
    const backKey = new THREE.DirectionalLight(0x88aaff, 1.2);
    backKey.position.set(0, 7, -14);
    this.scene.add(backKey);

    // Warm player-side soft fill so near skeletons remain crisp
    const frontFill = new THREE.DirectionalLight(0xffd2a1, 0.85);
    frontFill.position.set(1.5, 4, 2);
    this.scene.add(frontFill);
  }

  private buildDungeonArchitecture(): void {
    const floorTex = createStoneFloorTexture();
    const wallTex = createStoneWallTexture(4, 2);
    const pillarTex = createStoneWallTexture(1, 3);
    const bannerTex = createBannerTexture();
    const torchTex = createTorchFlameTexture();

    // Stone floor plane
    const floorGeo = new THREE.PlaneGeometry(14, 22);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.88,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, 0, -9);
    this.scene.add(floor);

    // Subtle lane depth lines (melee line at d=0 & spawn arch line at d=1)
    const meleeZ = -this.projection.config.nearZ;
    const meleeLineMat = new THREE.MeshBasicMaterial({
      color: 0xd97745,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const meleeLine = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 0.08), meleeLineMat);
    meleeLine.rotation.x = -Math.PI / 2;
    meleeLine.position.set(0, 0.015, meleeZ);
    this.scene.add(meleeLine);

    // Ceiling
    const ceilGeo = new THREE.PlaneGeometry(14, 22);
    ceilGeo.rotateX(Math.PI / 2);
    const ceilMat = new THREE.MeshStandardMaterial({
      color: 0x101626,
      roughness: 0.95,
    });
    const ceil = new THREE.Mesh(ceilGeo, ceilMat);
    ceil.position.set(0, 6.2, -9);
    this.scene.add(ceil);

    // Left & Right stone walls
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.9,
      metalness: 0.05,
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

    // Far dungeon back wall + grand dark archway
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 6.6), wallMat);
    backWall.position.set(0, 3.3, -16.8);
    this.scene.add(backWall);

    const archMat = new THREE.MeshBasicMaterial({ color: 0x050710 });
    const archPortal = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), archMat);
    archPortal.position.set(0, 2.2, -16.72);
    this.scene.add(archPortal);

    // Stone arch frame lintel
    const pillarMat = new THREE.MeshStandardMaterial({
      map: pillarTex,
      roughness: 0.85,
      metalness: 0.08,
    });
    const archLintel = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.8, 0.9), pillarMat);
    archLintel.position.set(0, 4.5, -16.4);
    this.scene.add(archLintel);

    // Stone pillars, crimson banners, and flickering torches along both sides
    const pillarGeo = new THREE.BoxGeometry(1.15, 6.2, 1.15);
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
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

        // Crimson banner on inner face of mid/front pillars
        if (i < 3) {
          const banner = new THREE.Mesh(bannerGeo, bannerMat);
          banner.position.set(px - side * 0.62, 3.4, z + 0.12);
          banner.rotation.y = side * (Math.PI / 2);
          this.scene.add(banner);
        }

        // Flickering torch sconce + warm orange PointLight on front & mid pillars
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
    enemies: readonly DemoEnemy[],
    selection: SelectionState,
    hoverEnemyId: number | null,
  ): void {
    const skeletonTex = this.getOrCreateSkeletonTexture();
    const isSingleTargetMode =
      selection.kind === 'selected' && selection.definition.targetType === 'single_enemy';

    for (const enemy of enemies) {
      let visual = this.enemyVisuals.get(enemy.id);
      if (!visual) {
        visual = this.createEnemyVisual(enemy.id, skeletonTex);
        this.enemyVisuals.set(enemy.id, visual);
        this.scene.add(visual.group);
      }

      visual.group.visible = enemy.alive;
      if (!enemy.alive) continue;

      const world = logicalToWorld({ x: enemy.x, d: enemy.d }, this.projection.config);
      const bob = Math.abs(Math.sin(this.elapsedSec * 5.2 + enemy.id * 1.3)) * 0.06;
      visual.group.position.set(world.worldX, 0, world.worldZ);
      visual.spriteMesh.position.y = this.projection.config.enemyBaseHeightWorld * 0.5 + bob;

      // Keep billboard facing camera horizontally
      visual.spriteMesh.lookAt(
        this.camera.position.x,
        visual.spriteMesh.position.y,
        this.camera.position.z,
      );

      // Visual state tinting: hit flash > slow tint > normal
      if (enemy.hitFlashSec > 0) {
        visual.spriteMat.emissive.setHex(0xffaa44);
        visual.spriteMat.emissiveIntensity = 0.85;
        visual.spriteMat.color.setHex(0xffffff);
      } else if (enemy.slowSec > 0) {
        visual.spriteMat.emissive.setHex(0x2a66cc);
        visual.spriteMat.emissiveIntensity = 0.35;
        visual.spriteMat.color.setHex(0xa8dcff);
      } else {
        visual.spriteMat.emissive.setHex(0x000000);
        visual.spriteMat.emissiveIntensity = 0;
        visual.spriteMat.color.setHex(0xffffff);
      }

      // Highlight halo only when targeting single_enemy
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

      // Update mini HP bar
      const hpRatio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
      visual.hpFillMesh.scale.x = Math.max(0.01, hpRatio);
      visual.hpFillMesh.position.x = -(1 - hpRatio) * 0.42;
    }
  }

  private cachedSkeletonTex: THREE.CanvasTexture | null = null;
  private getOrCreateSkeletonTexture(): THREE.CanvasTexture {
    if (!this.cachedSkeletonTex) {
      this.cachedSkeletonTex = createSkeletonSpriteTexture();
    }
    return this.cachedSkeletonTex;
  }

  private createEnemyVisual(id: number, skeletonTex: THREE.CanvasTexture): EnemyVisual {
    const group = new THREE.Group();
    const w = this.projection.config.enemyBaseWidthWorld;
    const h = this.projection.config.enemyBaseHeightWorld;

    const spriteGeo = new THREE.PlaneGeometry(w, h);
    const spriteMat = new THREE.MeshStandardMaterial({
      map: skeletonTex,
      alphaTest: 0.5,
      roughness: 0.78,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
    spriteMesh.position.y = h * 0.5;
    group.add(spriteMesh);

    // Contact shadow disc on floor
    const shadowGeo = new THREE.CircleGeometry(w * 0.42, 16);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x05060c,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.position.y = 0.012;
    group.add(shadowMesh);

    // Target halo reticle (golden ring behind/around upper torso, inspired by concept-07)
    const haloGeo = new THREE.RingGeometry(0.42, 0.52, 24);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffd452,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.set(0, h * 0.72, -0.04);
    haloMesh.visible = false;
    group.add(haloMesh);

    // Compact overhead HP bar
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.88, 0.1),
      new THREE.MeshBasicMaterial({ color: 0x11131d, depthWrite: false }),
    );
    hpBg.position.set(0, h + 0.18, 0.01);
    group.add(hpBg);

    const hpFillMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xd9383a, depthWrite: false }),
    );
    hpFillMesh.position.set(0, h + 0.18, 0.02);
    group.add(hpFillMesh);

    return {
      id,
      group,
      spriteMesh,
      spriteMat,
      haloMesh,
      hpFillMesh,
      shadowMesh,
    };
  }

  syncGroundPreview(selection: SelectionState, hoverLogical: LogicalPos | null): void {
    if (
      selection.kind === 'selected' &&
      selection.definition.targetType === 'ground_area'
    ) {
      // Show preview at hovered ground point, or default to center-mid battlefield so
      // mobile users immediately see the 3D floor circle upon selecting a ground card.
      const targetPos: LogicalPos =
        selection.previewTarget?.kind === 'ground'
          ? { x: selection.previewTarget.x, d: selection.previewTarget.d }
          : hoverLogical ?? { x: 0, d: 0.45 };

      const world = logicalToWorld(targetPos, this.projection.config);
      const radiusWorld = logicalRadiusToWorldRadius(
        selection.definition.areaRadius,
        this.projection.config,
      );

      this.aoePreviewMat.map =
        selection.definition.theme === 'wind' ? this.windRuneTex : this.oilRuneTex;
      this.aoePreviewMat.needsUpdate = true;

      this.aoePreviewGroup.position.set(world.worldX, 0.03, world.worldZ);
      this.aoePreviewMesh.scale.set(radiusWorld, 1, radiusWorld);
      this.aoePreviewGroup.visible = true;
    } else {
      this.aoePreviewGroup.visible = false;
    }
  }

  triggerCastFeedback(event: CastVisualEvent): void {
    const { definition, resolvedLogicalPos } = event;

    // Trauma-based micro camera shake (visual only)
    this.trauma = Math.min(1.0, this.trauma + (definition.targetType === 'self' ? 0.18 : 0.34));

    if (event.command.target.kind === 'ground' && resolvedLogicalPos) {
      const world = logicalToWorld(resolvedLogicalPos, this.projection.config);
      const radiusWorld = logicalRadiusToWorldRadius(
        definition.areaRadius,
        this.projection.config,
      );
      const geo = new THREE.PlaneGeometry(2, 2);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        map: definition.theme === 'wind' ? this.windRuneTex : this.oilRuneTex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(world.worldX, 0.025, world.worldZ);
      mesh.scale.set(radiusWorld, 1, radiusWorld);
      this.scene.add(mesh);
      this.activeZones.push({
        mesh,
        mat,
        remainingSec: 3.5,
        totalSec: 3.5,
        spinSpeed: definition.theme === 'wind' ? 3.2 : 0.25,
      });
    } else if (event.command.target.kind === 'enemy' && resolvedLogicalPos) {
      const world = logicalToWorld(resolvedLogicalPos, this.projection.config);
      const geo = new THREE.PlaneGeometry(1.4, 1.4);
      const mat = new THREE.MeshBasicMaterial({
        map: definition.theme === 'frost' ? this.windRuneTex : this.fireRuneTex,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(world.worldX, 1.0, world.worldZ + 0.12);
      this.scene.add(mesh);
      this.activeBursts.push({
        mesh,
        mat,
        remainingSec: 0.38,
        totalSec: 0.38,
      });
    }
  }

  render(dt: number): void {
    this.elapsedSec += dt;

    // Flicker wall torches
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

    // Rotate 3D ground preview ring gently
    if (this.aoePreviewGroup.visible) {
      this.aoePreviewMesh.rotation.y = this.elapsedSec * 0.65;
    }

    // Update persistent floor zones
    for (let i = this.activeZones.length - 1; i >= 0; i--) {
      const z = this.activeZones[i];
      z.remainingSec -= dt;
      z.mesh.rotation.y += z.spinSpeed * dt;
      z.mat.opacity = Math.max(0, (z.remainingSec / z.totalSec) * 0.85);
      if (z.remainingSec <= 0) {
        this.scene.remove(z.mesh);
        z.mesh.geometry.dispose();
        z.mat.dispose();
        this.activeZones.splice(i, 1);
      }
    }

    // Update impact bursts
    for (let i = this.activeBursts.length - 1; i >= 0; i--) {
      const b = this.activeBursts[i];
      b.remainingSec -= dt;
      const progress = 1 - Math.max(0, b.remainingSec / b.totalSec);
      const scale = 0.6 + progress * 1.1;
      b.mesh.scale.set(scale, scale, 1);
      b.mat.opacity = Math.max(0, 1 - progress);
      if (b.remainingSec <= 0) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mat.dispose();
        this.activeBursts.splice(i, 1);
      }
    }

    // Trauma-based micro camera shake (visual only, snaps cleanly back to rest)
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.8);
      const shake = this.trauma * this.trauma;
      this.shakeTime += dt * 32;
      this.camera.position.set(
        BASE_CAMERA_POS.x + Math.sin(this.shakeTime * 1.7) * 0.08 * shake,
        BASE_CAMERA_POS.y + Math.sin(this.shakeTime * 2.3) * 0.06 * shake,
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

    // 360p pixel buffer (e.g. ~779x360 on iPhone landscape 844x390, 640x360 on 16:9)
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
