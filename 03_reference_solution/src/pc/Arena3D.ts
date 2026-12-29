import * as pc from 'playcanvas';
import { ARENA_SPEC, ENEMY_ARCHETYPES, SPAWN_SPEC, WEAPONS, type EnemyType, type WeaponId } from '../config/gameData';
import type { GameWorld } from '../sim/world';
import type { RendererStats, SimEvent } from '../sim/types';

interface EnemyVisual {
  root: pc.Entity;
  body: pc.Entity;
  accent?: pc.Entity;
  shieldDome?: pc.Entity;
  shieldRingA?: pc.Entity;
  shieldRingB?: pc.Entity;
  baseMaterial: pc.StandardMaterial;
}

interface BeamVisual {
  root: pc.Entity;
  core: pc.Entity;
  glow: pc.Entity;
}

interface SparkParticle {
  entity: pc.Entity;
  vx: number;
  vy: number;
  vz: number;
  ttl: number;
  maxTtl: number;
}

export interface Arena3DOptions {
  preserveDrawingBuffer?: boolean;
  maxPixelRatio?: number;
}

function hexToColor(hex: string): pc.Color {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return new pc.Color(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function createMat(
  diffuseHex: string,
  emissiveHex = '#000000',
  emissiveIntensity = 1.0,
  opacity = 1.0
): pc.StandardMaterial {
  const mat = new pc.StandardMaterial();
  mat.diffuse.copy(hexToColor(diffuseHex));
  mat.emissive.copy(hexToColor(emissiveHex));
  mat.emissiveIntensity = emissiveIntensity;
  mat.useMetalness = true;
  mat.metalness = 0.32;
  mat.gloss = 0.65;
  if (opacity < 1.0) {
    mat.opacity = opacity;
    mat.blendType = pc.BLEND_NORMAL;
    mat.depthWrite = false;
  }
  mat.update();
  return mat;
}

export class Arena3D {
  public readonly app: pc.Application;
  public readonly cameraEntity: pc.Entity;
  public readonly preserveDrawingBuffer: boolean;
  public readonly cappedDpr: number;

  private readonly playerRoot: pc.Entity;
  private readonly playerHull: pc.Entity;
  private readonly playerBarrelL: pc.Entity;
  private readonly playerBarrelR: pc.Entity;
  private readonly playerCore: pc.Entity;
  private readonly playerThruster: pc.Entity;
  private readonly muzzleFlash: pc.Entity;
  private readonly playerShield: pc.Entity;
  private readonly playerShieldRingA: pc.Entity;
  private readonly playerShieldRingB: pc.Entity;
  private readonly reticle: pc.Entity;
  private readonly reticleParts: pc.Entity[] = [];

  private readonly enemyVisuals = new Map<number, EnemyVisual>();
  private readonly telegraphVisuals = new Map<number, pc.Entity>();
  private readonly bulletVisuals = new Map<number, pc.Entity>();
  private readonly beamVisuals = new Map<number, BeamVisual>();
  private readonly pickupVisuals = new Map<number, pc.Entity>();
  private readonly sparks: SparkParticle[] = [];

  private readonly matFlash = createMat('#ffffff', '#ffffff', 2.4);
  private readonly matTelegraph = createMat('#fef08a', '#facc15', 2.1);
  private readonly matPlayer = createMat('#0ea5e9', '#38bdf8', 0.48);
  private readonly matPlayerAccent = createMat('#e2e8f0', '#7dd3fc', 0.35);
  private readonly matDashShield = createMat('#38bdf8', '#7dd3fc', 2.1, 0.56);
  private readonly matDashShieldRing = createMat('#e0f2fe', '#38bdf8', 2.7);
  private readonly matThruster = createMat('#38bdf8', '#7dd3fc', 1.8);
  private readonly matChaser = createMat('#ea580c', '#f97316', 0.6);
  private readonly matChaserFin = createMat('#7c2d12', '#fb923c', 0.45);
  private readonly matTurret = createMat('#db2777', '#ec4899', 0.6);
  private readonly matTurretBase = createMat('#334155', '#64748b', 0.28);
  private readonly matElite = createMat('#ca8a04', '#facc15', 0.62);
  private readonly matEliteArmor = createMat('#78350f', '#eab308', 0.45);
  private readonly matEliteRing = createMat('#fde047', '#facc15', 1.85);
  private readonly matEliteShield = createMat('#facc15', '#fde047', 1.25, 0.32);
  private readonly matPickup = createMat('#16a34a', '#4ade80', 1.45);
  private readonly matPickupRing = createMat('#4ade80', '#22c55e', 1.35);
  private readonly matBeamCore = createMat('#ffffff', '#f5d0fe', 3.2);
  private readonly matBeamGlow = createMat('#c084fc', '#a855f7', 2.3, 0.72);
  private readonly matBulletCache = new Map<string, pc.StandardMaterial>();
  private readonly matWeaponAccent: Record<WeaponId, pc.StandardMaterial>;

  private shakeIntensity = 0;
  private muzzleFlashTimer = 0;
  private animTime = 0;
  private camFocusX = 0;
  private camFocusZ = 0;
  private lastWeaponVisual: WeaponId | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private readonly projVec = new pc.Vec3();

  // Lightweight runtime performance telemetry
  private readonly frameMsWindow: number[] = [];
  private readonly maxPerfSamples = 240;
  private peakEntityCount = 0;

  constructor(private readonly canvas: HTMLCanvasElement, options: Arena3DOptions = {}) {
    this.preserveDrawingBuffer = Boolean(options.preserveDrawingBuffer);
    const maxDpr = options.maxPixelRatio ?? 2;
    this.cappedDpr = Math.min(window.devicePixelRatio || 1, maxDpr);

    this.matWeaponAccent = {
      pulse: createMat('#38bdf8', '#38bdf8', 1.4),
      scatter: createMat('#f59e0b', '#fbbf24', 1.45),
      rail: createMat('#a855f7', '#c084fc', 1.65)
    };

    this.app = new pc.Application(canvas, {
      graphicsDeviceOptions: {
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: this.preserveDrawingBuffer
      }
    });
    this.app.graphicsDevice.maxPixelRatio = this.cappedDpr;
    this.app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
    this.app.setCanvasResolution(pc.RESOLUTION_AUTO);
    this.app.scene.ambientLight = new pc.Color(0.32, 0.4, 0.56);

    // High-clearance top-down camera framing entire 44x32 arena cleanly
    this.cameraEntity = new pc.Entity('main-camera');
    this.cameraEntity.addComponent('camera', {
      clearColor: new pc.Color(0.025, 0.045, 0.085, 1),
      fov: 44,
      nearClip: 0.5,
      farClip: 180
    });
    this.cameraEntity.setPosition(0, 35.5, 15.5);
    this.cameraEntity.lookAt(0, 0, 0);
    this.app.root.addChild(this.cameraEntity);

    // Steep directional key light: crisp compact grounding shadows without long diagonal streaks
    const dirLight = new pc.Entity('dir-light');
    dirLight.addComponent('light', {
      type: 'directional',
      color: new pc.Color(0.96, 0.98, 1.0),
      intensity: 1.45,
      castShadows: true,
      shadowIntensity: 0.52,
      shadowResolution: 2048,
      shadowDistance: 56,
      shadowBias: 0.14,
      normalOffsetBias: 0.04,
      shadowType: pc.SHADOW_PCF3
    });
    dirLight.setEulerAngles(74, 24, 0);
    this.app.root.addChild(dirLight);

    const rimLight = new pc.Entity('rim-light');
    rimLight.addComponent('light', {
      type: 'directional',
      color: new pc.Color(0.28, 0.58, 0.98),
      intensity: 0.65
    });
    rimLight.setEulerAngles(40, -145, 0);
    this.app.root.addChild(rimLight);

    this.buildArenaEnvironment();

    const playerBuilt = this.buildPlayerMech();
    this.playerRoot = playerBuilt.root;
    this.playerHull = playerBuilt.hull;
    this.playerBarrelL = playerBuilt.barrelL;
    this.playerBarrelR = playerBuilt.barrelR;
    this.playerCore = playerBuilt.core;
    this.playerThruster = playerBuilt.thruster;
    this.muzzleFlash = playerBuilt.muzzleFlash;
    this.playerShield = playerBuilt.shield;
    this.playerShieldRingA = playerBuilt.shieldRingA;
    this.playerShieldRingB = playerBuilt.shieldRingB;
    this.app.root.addChild(this.playerRoot);

    this.reticle = this.buildReticle();
    this.reticle.setPosition(0, 0.08, -4);
    this.app.root.addChild(this.reticle);

    this.peakEntityCount = this.app.root.children.length;

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.app.resizeCanvas());
      this.resizeObserver.observe(this.canvas);
    }
    window.addEventListener('resize', () => this.app.resizeCanvas());
    this.app.start();
  }

  public recordFrame(dtSec: number): void {
    if (!Number.isFinite(dtSec) || dtSec <= 0 || dtSec > 0.5) return;
    this.frameMsWindow.push(dtSec * 1000);
    if (this.frameMsWindow.length > this.maxPerfSamples) {
      this.frameMsWindow.shift();
    }
  }

  private getBulletMaterial(hex: string): pc.StandardMaterial {
    let mat = this.matBulletCache.get(hex);
    if (!mat) {
      mat = createMat(hex, hex, 1.9);
      this.matBulletCache.set(hex, mat);
    }
    return mat;
  }

  private buildReticle(): pc.Entity {
    const root = new pc.Entity('aim-reticle');
    const mat = this.matWeaponAccent.pulse;
    const offsets: Array<[number, number, number, number]> = [
      [0.52, 0, 0.36, 0.1],
      [-0.52, 0, 0.36, 0.1],
      [0, 0.52, 0.1, 0.36],
      [0, -0.52, 0.1, 0.36]
    ];
    for (let i = 0; i < offsets.length; i++) {
      const [ox, oz, sx, sz] = offsets[i];
      const seg = new pc.Entity(`reticle-seg-${i}`);
      seg.addComponent('render', { type: 'box', material: mat, castShadows: false, receiveShadows: false });
      seg.setLocalScale(sx, 0.06, sz);
      seg.setLocalPosition(ox, 0, oz);
      root.addChild(seg);
      this.reticleParts.push(seg);
    }
    const centerDot = new pc.Entity('reticle-dot');
    centerDot.addComponent('render', { type: 'cylinder', material: mat, castShadows: false, receiveShadows: false });
    centerDot.setLocalScale(0.2, 0.06, 0.2);
    root.addChild(centerDot);
    this.reticleParts.push(centerDot);
    return root;
  }

  private buildFlatRing(
    name: string,
    radius: number,
    segments: number,
    thickness: number,
    material: pc.StandardMaterial
  ): pc.Entity {
    const ring = new pc.Entity(name);
    const segLen = (2 * Math.PI * radius) / segments;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const seg = new pc.Entity(`${name}-seg-${i}`);
      seg.addComponent('render', { type: 'box', material, castShadows: false, receiveShadows: false });
      seg.setLocalScale(segLen * 0.86, 0.03, thickness);
      seg.setLocalPosition(Math.cos(a) * radius, 0, Math.sin(a) * radius);
      seg.setLocalEulerAngles(0, (-a * 180) / Math.PI + 90, 0);
      ring.addChild(seg);
    }
    return ring;
  }

  private buildArenaEnvironment(): void {
    const floorMat = createMat('#0c1526', '#08101e', 0.16);
    const floor = new pc.Entity('arena-floor');
    floor.addComponent('render', { type: 'box', material: floorMat, castShadows: false, receiveShadows: true });
    floor.setLocalScale(ARENA_SPEC.width, 0.4, ARENA_SPEC.height);
    floor.setPosition(0, -0.2, 0);
    this.app.root.addChild(floor);

    // Subtle hollow tactical center rings + cardinal ticks (never a heavy solid disc)
    const trimMat = createMat('#1e3a5f', '#38bdf8', 0.55);
    const outerRing = this.buildFlatRing('center-ring-outer', 3.8, 24, 0.09, trimMat);
    outerRing.setPosition(0, 0.025, 0);
    this.app.root.addChild(outerRing);

    const innerRing = this.buildFlatRing('center-ring-inner', 2.2, 16, 0.06, trimMat);
    innerRing.setPosition(0, 0.025, 0);
    this.app.root.addChild(innerRing);

    const ticks: Array<[number, number, number, number]> = [
      [3.0, 0, 1.4, 0.08],
      [-3.0, 0, 1.4, 0.08],
      [0, 3.0, 0.08, 1.4],
      [0, -3.0, 0.08, 1.4]
    ];
    for (let i = 0; i < ticks.length; i++) {
      const [tx, tz, sx, sz] = ticks[i];
      const tick = new pc.Entity(`center-tick-${i}`);
      tick.addComponent('render', { type: 'box', material: trimMat, castShadows: false, receiveShadows: false });
      tick.setLocalScale(sx, 0.03, sz);
      tick.setPosition(tx, 0.025, tz);
      this.app.root.addChild(tick);
    }

    // Glowing deck grid strips
    const gridMat = createMat('#1e3a5f', '#1d4ed8', 0.42);
    for (let x = -ARENA_SPEC.halfWidth + 4; x <= ARENA_SPEC.halfWidth - 4; x += 4) {
      const strip = new pc.Entity(`grid-x-${x}`);
      strip.addComponent('render', { type: 'box', material: gridMat, castShadows: false, receiveShadows: true });
      strip.setLocalScale(0.07, 0.02, ARENA_SPEC.height - 0.5);
      strip.setPosition(x, 0.02, 0);
      this.app.root.addChild(strip);
    }
    for (let z = -ARENA_SPEC.halfHeight + 4; z <= ARENA_SPEC.halfHeight - 4; z += 4) {
      const strip = new pc.Entity(`grid-z-${z}`);
      strip.addComponent('render', { type: 'box', material: gridMat, castShadows: false, receiveShadows: true });
      strip.setLocalScale(ARENA_SPEC.width - 0.5, 0.02, 0.07);
      strip.setPosition(0, 0.02, z);
      this.app.root.addChild(strip);
    }

    // Perimeter energy walls + corner beacons
    const wallMat = createMat('#1e293b', '#38bdf8', 0.72);
    const walls: Array<[string, number, number, number, number]> = [
      ['wall-n', 0, -ARENA_SPEC.halfHeight - 0.3, ARENA_SPEC.width + 1.2, 0.6],
      ['wall-s', 0, ARENA_SPEC.halfHeight + 0.3, ARENA_SPEC.width + 1.2, 0.6],
      ['wall-w', -ARENA_SPEC.halfWidth - 0.3, 0, 0.6, ARENA_SPEC.height + 1.2],
      ['wall-e', ARENA_SPEC.halfWidth + 0.3, 0, 0.6, ARENA_SPEC.height + 1.2]
    ];
    for (const [name, x, z, sx, sz] of walls) {
      const w = new pc.Entity(name);
      w.addComponent('render', { type: 'box', material: wallMat, castShadows: false, receiveShadows: true });
      w.setLocalScale(sx, 0.95, sz);
      w.setPosition(x, 0.48, z);
      this.app.root.addChild(w);
    }

    const beaconMat = createMat('#38bdf8', '#38bdf8', 1.35);
    for (const [cx, cz] of [
      [-ARENA_SPEC.halfWidth, -ARENA_SPEC.halfHeight],
      [ARENA_SPEC.halfWidth, -ARENA_SPEC.halfHeight],
      [-ARENA_SPEC.halfWidth, ARENA_SPEC.halfHeight],
      [ARENA_SPEC.halfWidth, ARENA_SPEC.halfHeight]
    ]) {
      const beacon = new pc.Entity(`beacon-${cx}-${cz}`);
      beacon.addComponent('render', { type: 'box', material: beaconMat, castShadows: true, receiveShadows: false });
      beacon.setLocalScale(0.95, 1.55, 0.95);
      beacon.setPosition(cx, 0.78, cz);
      this.app.root.addChild(beacon);
    }

    // 4 Tactical Pillars: 1:1 exact match between physical collision radius (1.25) and visual footprint
    const pillarBaseMat = createMat('#16243b', '#0c4a6e', 0.32);
    const pillarShaftMat = createMat('#1e3a5f', '#0ea5e9', 0.38);
    const ringMat = createMat('#38bdf8', '#38bdf8', 1.2);
    for (const p of ARENA_SPEC.pillars) {
      const base = new pc.Entity(`pillar-base-${p.id}`);
      base.addComponent('render', { type: 'cylinder', material: pillarBaseMat, castShadows: true, receiveShadows: true });
      base.setLocalScale(p.radius * 2.0, 0.38, p.radius * 2.0);
      base.setPosition(p.x, 0.19, p.z);
      this.app.root.addChild(base);

      const col = new pc.Entity(`pillar-${p.id}`);
      col.addComponent('render', { type: 'cylinder', material: pillarShaftMat, castShadows: true, receiveShadows: true });
      col.setLocalScale(p.radius * 1.88, p.height - 0.38, p.radius * 1.88);
      col.setPosition(p.x, 0.38 + (p.height - 0.38) / 2, p.z);
      this.app.root.addChild(col);

      const cap = new pc.Entity(`pillar-cap-${p.id}`);
      cap.addComponent('render', { type: 'cylinder', material: ringMat, castShadows: false, receiveShadows: false });
      cap.setLocalScale(p.radius * 1.96, 0.12, p.radius * 1.96);
      cap.setPosition(p.x, p.height + 0.05, p.z);
      this.app.root.addChild(cap);
    }
  }

  private buildPlayerMech(): {
    root: pc.Entity;
    hull: pc.Entity;
    barrelL: pc.Entity;
    barrelR: pc.Entity;
    core: pc.Entity;
    thruster: pc.Entity;
    muzzleFlash: pc.Entity;
    shield: pc.Entity;
    shieldRingA: pc.Entity;
    shieldRingB: pc.Entity;
  } {
    const root = new pc.Entity('player-mech');

    const hull = new pc.Entity('player-hull');
    hull.addComponent('render', { type: 'box', material: this.matPlayer, castShadows: true, receiveShadows: true });
    hull.setLocalScale(1.45, 1.05, 1.65);
    hull.setLocalPosition(0, 0.72, 0);
    root.addChild(hull);

    const shoulderL = new pc.Entity('shoulder-l');
    shoulderL.addComponent('render', { type: 'box', material: this.matPlayerAccent, castShadows: true, receiveShadows: false });
    shoulderL.setLocalScale(0.75, 0.6, 0.42);
    shoulderL.setLocalPosition(-0.15, 0.9, -0.95);
    root.addChild(shoulderL);

    const shoulderR = new pc.Entity('shoulder-r');
    shoulderR.addComponent('render', { type: 'box', material: this.matPlayerAccent, castShadows: true, receiveShadows: false });
    shoulderR.setLocalScale(0.75, 0.6, 0.42);
    shoulderR.setLocalPosition(-0.15, 0.9, 0.95);
    root.addChild(shoulderR);

    const barrelL = new pc.Entity('barrel-l');
    barrelL.addComponent('render', { type: 'box', material: this.matWeaponAccent.pulse, castShadows: true, receiveShadows: false });
    barrelL.setLocalScale(1.25, 0.28, 0.24);
    barrelL.setLocalPosition(0.85, 0.86, -0.46);
    root.addChild(barrelL);

    const barrelR = new pc.Entity('barrel-r');
    barrelR.addComponent('render', { type: 'box', material: this.matWeaponAccent.pulse, castShadows: true, receiveShadows: false });
    barrelR.setLocalScale(1.25, 0.28, 0.24);
    barrelR.setLocalPosition(0.85, 0.86, 0.46);
    root.addChild(barrelR);

    const core = new pc.Entity('visor-core');
    core.addComponent('render', { type: 'sphere', material: this.matWeaponAccent.pulse, castShadows: true, receiveShadows: false });
    core.setLocalScale(0.72, 0.58, 0.72);
    core.setLocalPosition(0.18, 1.38, 0);
    root.addChild(core);

    const thruster = new pc.Entity('thruster-jet');
    thruster.addComponent('render', { type: 'cone', material: this.matThruster, castShadows: false, receiveShadows: false });
    thruster.setLocalScale(0.55, 0.9, 0.55);
    thruster.setLocalPosition(-1.05, 0.75, 0);
    thruster.setLocalEulerAngles(0, 0, 90);
    root.addChild(thruster);

    const muzzleFlash = new pc.Entity('muzzle-flash');
    muzzleFlash.addComponent('render', { type: 'sphere', material: this.matFlash, castShadows: false, receiveShadows: false });
    muzzleFlash.setLocalScale(0.65, 0.65, 0.65);
    muzzleFlash.setLocalPosition(1.55, 0.86, 0);
    muzzleFlash.enabled = false;
    root.addChild(muzzleFlash);

    const shield = new pc.Entity('dash-shield-group');
    shield.setLocalPosition(0, 0.98, 0);

    const shieldDome = new pc.Entity('dash-shield-dome');
    shieldDome.addComponent('render', { type: 'sphere', material: this.matDashShield, castShadows: false, receiveShadows: false });
    shieldDome.setLocalScale(3.25, 3.25, 3.25);
    shield.addChild(shieldDome);

    const shieldRingA = this.buildEnergyRing('dash-shield-ring-a', 1.72, this.matDashShieldRing);
    shieldRingA.setLocalEulerAngles(22, 0, 0);
    shield.addChild(shieldRingA);

    const shieldRingB = this.buildEnergyRing('dash-shield-ring-b', 1.72, this.matDashShieldRing);
    shieldRingB.setLocalEulerAngles(-22, 90, 0);
    shield.addChild(shieldRingB);

    shield.enabled = false;
    root.addChild(shield);

    return { root, hull, barrelL, barrelR, core, thruster, muzzleFlash, shield, shieldRingA, shieldRingB };
  }

  private createEnemyVisual(type: EnemyType): EnemyVisual {
    const root = new pc.Entity(`enemy-${type}`);
    let body: pc.Entity;
    let accent: pc.Entity | undefined;
    let shieldDome: pc.Entity | undefined;
    let shieldRingA: pc.Entity | undefined;
    let shieldRingB: pc.Entity | undefined;
    let baseMaterial: pc.StandardMaterial;

    if (type === 'chaser') {
      baseMaterial = this.matChaser;
      body = new pc.Entity('chaser-body');
      body.addComponent('render', { type: 'cone', material: baseMaterial, castShadows: true, receiveShadows: false });
      body.setLocalScale(1.35, 1.95, 1.35);
      body.setLocalPosition(0.1, 0.92, 0);
      body.setLocalEulerAngles(0, 0, -90);
      root.addChild(body);

      const wing = new pc.Entity('chaser-wings');
      wing.addComponent('render', { type: 'box', material: this.matChaserFin, castShadows: true, receiveShadows: false });
      wing.setLocalScale(0.55, 0.16, 1.95);
      wing.setLocalPosition(-0.35, 0.9, 0);
      root.addChild(wing);

      accent = new pc.Entity('chaser-core');
      accent.addComponent('render', { type: 'sphere', material: this.matTelegraph, castShadows: false, receiveShadows: false });
      accent.setLocalScale(0.42, 0.42, 0.42);
      accent.setLocalPosition(-0.78, 0.92, 0);
      root.addChild(accent);
    } else if (type === 'turret') {
      baseMaterial = this.matTurret;
      const base = new pc.Entity('turret-base');
      base.addComponent('render', { type: 'cylinder', material: this.matTurretBase, castShadows: true, receiveShadows: true });
      base.setLocalScale(2.1, 0.4, 2.1);
      base.setLocalPosition(0, 0.2, 0);
      root.addChild(base);

      body = new pc.Entity('turret-body');
      body.addComponent('render', { type: 'cylinder', material: baseMaterial, castShadows: true, receiveShadows: false });
      body.setLocalScale(1.7, 1.12, 1.7);
      body.setLocalPosition(0, 0.9, 0);
      root.addChild(body);

      const gunL = new pc.Entity('turret-gun-l');
      gunL.addComponent('render', { type: 'box', material: this.matPlayerAccent, castShadows: true, receiveShadows: false });
      gunL.setLocalScale(1.35, 0.28, 0.24);
      gunL.setLocalPosition(0.92, 1.08, -0.34);
      root.addChild(gunL);

      const gunR = new pc.Entity('turret-gun-r');
      gunR.addComponent('render', { type: 'box', material: this.matPlayerAccent, castShadows: true, receiveShadows: false });
      gunR.setLocalScale(1.35, 0.28, 0.24);
      gunR.setLocalPosition(0.92, 1.08, 0.34);
      root.addChild(gunR);

      accent = new pc.Entity('turret-lens');
      accent.addComponent('render', { type: 'sphere', material: baseMaterial, castShadows: false, receiveShadows: false });
      accent.setLocalScale(0.58, 0.58, 0.58);
      accent.setLocalPosition(0.15, 1.54, 0);
      root.addChild(accent);
    } else {
      baseMaterial = this.matElite;
      body = new pc.Entity('elite-body');
      body.addComponent('render', { type: 'box', material: baseMaterial, castShadows: true, receiveShadows: true });
      body.setLocalScale(1.85, 1.75, 1.85);
      body.setLocalPosition(0, 0.95, 0);
      root.addChild(body);

      for (const side of [-1, 1]) {
        const pauldron = new pc.Entity(`elite-pauldron-${side}`);
        pauldron.addComponent('render', { type: 'box', material: this.matEliteArmor, castShadows: true, receiveShadows: false });
        pauldron.setLocalScale(1.15, 0.85, 0.55);
        pauldron.setLocalPosition(0, 1.25, side * 1.1);
        root.addChild(pauldron);
      }

      accent = new pc.Entity('elite-cannon');
      accent.addComponent('render', { type: 'box', material: this.matEliteRing, castShadows: true, receiveShadows: false });
      accent.setLocalScale(1.35, 0.44, 0.52);
      accent.setLocalPosition(1.1, 1.05, 0);
      root.addChild(accent);

      shieldRingA = this.buildEnergyRing('elite-ring-a', 1.62, this.matEliteRing);
      shieldRingA.setLocalPosition(0, 1.05, 0);
      shieldRingA.setLocalEulerAngles(28, 0, 0);
      root.addChild(shieldRingA);

      shieldRingB = this.buildEnergyRing('elite-ring-b', 1.62, this.matEliteRing);
      shieldRingB.setLocalPosition(0, 1.05, 0);
      shieldRingB.setLocalEulerAngles(-28, 90, 0);
      root.addChild(shieldRingB);

      shieldDome = new pc.Entity('elite-shield');
      shieldDome.addComponent('render', { type: 'sphere', material: this.matEliteShield, castShadows: false, receiveShadows: false });
      shieldDome.setLocalScale(3.35, 3.35, 3.35);
      shieldDome.setLocalPosition(0, 1.05, 0);
      root.addChild(shieldDome);
    }

    this.app.root.addChild(root);
    return { root, body, accent, shieldDome, shieldRingA, shieldRingB, baseMaterial };
  }

  private buildEnergyRing(name: string, radius: number, material: pc.StandardMaterial): pc.Entity {
    const ring = new pc.Entity(name);
    const segments = 12;
    const segLen = (2 * Math.PI * radius) / segments;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const seg = new pc.Entity(`${name}-seg-${i}`);
      seg.addComponent('render', { type: 'box', material, castShadows: false, receiveShadows: false });
      seg.setLocalScale(segLen * 0.92, 0.13, 0.13);
      seg.setLocalPosition(Math.cos(a) * radius, 0, Math.sin(a) * radius);
      seg.setLocalEulerAngles(0, (-a * 180) / Math.PI + 90, 0);
      ring.addChild(seg);
    }
    return ring;
  }

  public resetTransientVfx(): void {
    for (const [, vis] of this.enemyVisuals) vis.root.destroy();
    this.enemyVisuals.clear();
    for (const [, ent] of this.telegraphVisuals) ent.destroy();
    this.telegraphVisuals.clear();
    for (const [, ent] of this.bulletVisuals) ent.destroy();
    this.bulletVisuals.clear();
    for (const [, vis] of this.beamVisuals) vis.root.destroy();
    this.beamVisuals.clear();
    for (const [, ent] of this.pickupVisuals) ent.destroy();
    this.pickupVisuals.clear();
    for (const sp of this.sparks) sp.entity.destroy();
    this.sparks.length = 0;
    this.shakeIntensity = 0;
    this.muzzleFlashTimer = 0;
    this.muzzleFlash.enabled = false;
    this.camFocusX = 0;
    this.camFocusZ = 0;
  }

  public screenToWorldGround(clientX: number, clientY: number): { x: number; z: number } | null {
    const cam = this.cameraEntity.camera;
    if (!cam) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const near = cam.screenToWorld(sx, sy, cam.nearClip);
    const far = cam.screenToWorld(sx, sy, cam.farClip);
    const dirY = far.y - near.y;
    if (Math.abs(dirY) < 1e-5) return null;
    const t = -near.y / dirY;
    if (t < 0) return null;
    return {
      x: near.x + (far.x - near.x) * t,
      z: near.z + (far.z - near.z) * t
    };
  }

  public worldToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const cam = this.cameraEntity.camera;
    if (!cam) return { x: 0, y: 0, visible: false };
    cam.worldToScreen(new pc.Vec3(x, y, z), this.projVec);
    const rect = this.canvas.getBoundingClientRect();
    const visible =
      this.projVec.z > 0 &&
      this.projVec.x >= -20 &&
      this.projVec.x <= rect.width + 20 &&
      this.projVec.y >= -20 &&
      this.projVec.y <= rect.height + 20;
    return { x: this.projVec.x, y: this.projVec.y, visible };
  }

  public spawnSparks(x: number, z: number, colorHex: string, count: number): void {
    const mat = this.getBulletMaterial(colorHex);
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const speed = 4 + Math.random() * 7;
      const ent = new pc.Entity('spark');
      ent.addComponent('render', { type: 'box', material: mat, castShadows: false, receiveShadows: false });
      ent.setLocalScale(0.28, 0.28, 0.28);
      ent.setPosition(x, 0.85, z);
      this.app.root.addChild(ent);
      this.sparks.push({
        entity: ent,
        vx: Math.cos(angle) * speed,
        vy: 2.5 + Math.random() * 3.5,
        vz: Math.sin(angle) * speed,
        ttl: 0.28,
        maxTtl: 0.28
      });
    }
  }

  private applyWeaponAccent(weaponId: WeaponId): void {
    if (this.lastWeaponVisual === weaponId) return;
    this.lastWeaponVisual = weaponId;
    const mat = this.matWeaponAccent[weaponId];
    if (this.playerBarrelL.render) this.playerBarrelL.render.material = mat;
    if (this.playerBarrelR.render) this.playerBarrelR.render.material = mat;
    if (this.playerCore.render) this.playerCore.render.material = mat;
    for (const part of this.reticleParts) {
      if (part.render) part.render.material = mat;
    }
  }

  public sync(
    world: GameWorld,
    events: SimEvent[],
    dt: number,
    mouseAimWorld: { x: number; z: number } | null = null
  ): void {
    this.animTime += dt;

    for (const ev of events) {
      if (ev.type === 'shot') {
        this.muzzleFlashTimer = ev.weaponId === 'rail' ? 0.09 : 0.05;
        if (ev.weaponId === 'rail') {
          this.shakeIntensity = Math.min(1.0, this.shakeIntensity + 0.22);
        }
      } else if (ev.type === 'hit') {
        this.spawnSparks(ev.x, ev.z, ev.color ?? '#38bdf8', 4);
      } else if (ev.type === 'kill') {
        this.spawnSparks(ev.x, ev.z, ev.color ?? '#f97316', 10);
        this.shakeIntensity = Math.min(1.0, this.shakeIntensity + 0.35);
      } else if (ev.type === 'player_hit') {
        this.spawnSparks(ev.x, ev.z, '#ef4444', 8);
        this.shakeIntensity = Math.min(1.2, this.shakeIntensity + 0.7);
      } else if (ev.type === 'dash') {
        this.spawnSparks(ev.x, ev.z, '#38bdf8', 6);
      }
    }

    // Player sync
    const p = world.player;
    this.applyWeaponAccent(p.weaponId);
    this.playerRoot.setPosition(p.x, 0, p.z);
    this.playerRoot.setEulerAngles(0, (-p.aimAngle * 180) / Math.PI, 0);
    this.playerShield.enabled = p.invulnerable;
    if (p.invulnerable) {
      this.playerShieldRingA.rotateLocal(0, 260 * dt, 70 * dt);
      this.playerShieldRingB.rotateLocal(70 * dt, -240 * dt, 0);
    }
    if (this.playerHull.render) {
      this.playerHull.render.material = p.hitFlashTimer > 0 ? this.matFlash : this.matPlayer;
    }

    const thrustLen = p.invulnerable ? 1.8 : 0.72 + Math.sin(this.animTime * 28) * 0.14;
    this.playerThruster.setLocalScale(p.invulnerable ? 0.75 : 0.52, thrustLen, p.invulnerable ? 0.75 : 0.52);

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      this.muzzleFlash.enabled = true;
      if (this.muzzleFlash.render) {
        this.muzzleFlash.render.material = this.getBulletMaterial(WEAPONS[p.weaponId].color);
      }
    } else {
      this.muzzleFlash.enabled = false;
    }

    if (mouseAimWorld) {
      const rx = Math.max(-ARENA_SPEC.halfWidth, Math.min(ARENA_SPEC.halfWidth, mouseAimWorld.x));
      const rz = Math.max(-ARENA_SPEC.halfHeight, Math.min(ARENA_SPEC.halfHeight, mouseAimWorld.z));
      this.reticle.setPosition(rx, 0.08, rz);
    } else {
      const rx = p.x + Math.cos(p.aimAngle) * 4.5;
      const rz = p.z + Math.sin(p.aimAngle) * 4.5;
      this.reticle.setPosition(rx, 0.08, rz);
    }
    this.reticle.setEulerAngles(0, (this.animTime * 65) % 360, 0);

    // Spawn telegraph rings (pulsing ground warnings before reinforcements appear)
    const activeTeleIds = new Set<number>();
    for (const ps of world.pendingSpawns) {
      if (!ps.telegraphStarted) continue;
      activeTeleIds.add(ps.id);
      let ring = this.telegraphVisuals.get(ps.id);
      if (!ring) {
        const colorHex = ENEMY_ARCHETYPES[ps.type].color;
        ring = this.buildFlatRing(`telegraph-${ps.id}`, 1.25, 10, 0.14, this.getBulletMaterial(colorHex));
        this.app.root.addChild(ring);
        this.telegraphVisuals.set(ps.id, ring);
      }
      const frac = Math.max(0.25, ps.telegraphRemaining / SPAWN_SPEC.telegraphSec);
      const pulse = 0.75 + 0.55 * frac;
      ring.setPosition(ps.x, 0.07, ps.z);
      ring.setLocalScale(pulse, 1, pulse);
      ring.setEulerAngles(0, (this.animTime * 180) % 360, 0);
    }
    for (const [id, ent] of this.telegraphVisuals) {
      if (!activeTeleIds.has(id)) {
        ent.destroy();
        this.telegraphVisuals.delete(id);
      }
    }

    // Enemies sync
    const activeEnemyIds = new Set<number>();
    for (const e of world.enemies) {
      activeEnemyIds.add(e.id);
      let vis = this.enemyVisuals.get(e.id);
      if (!vis) {
        vis = this.createEnemyVisual(e.type);
        this.enemyVisuals.set(e.id, vis);
      }
      vis.root.setPosition(e.x, 0, e.z);
      vis.root.setEulerAngles(0, (-e.facingAngle * 180) / Math.PI, 0);
      if (vis.body.render) {
        vis.body.render.material =
          e.hitFlashTimer > 0 ? this.matFlash : e.telegraphTimer > 0 ? this.matTelegraph : vis.baseMaterial;
      }
      if (vis.accent?.render && (e.type === 'turret' || e.type === 'shield_elite')) {
        vis.accent.render.material =
          e.telegraphTimer > 0 ? this.matFlash : e.type === 'turret' ? vis.baseMaterial : this.matEliteRing;
      }
      const shieldUp = e.shield > 0;
      if (vis.shieldDome) {
        vis.shieldDome.enabled = shieldUp;
        vis.shieldDome.rotateLocal(0, 70 * dt, 0);
      }
      if (vis.shieldRingA) {
        vis.shieldRingA.enabled = shieldUp;
        vis.shieldRingA.rotateLocal(0, 120 * dt, 35 * dt);
      }
      if (vis.shieldRingB) {
        vis.shieldRingB.enabled = shieldUp;
        vis.shieldRingB.rotateLocal(35 * dt, -110 * dt, 0);
      }
    }
    for (const [id, vis] of this.enemyVisuals) {
      if (!activeEnemyIds.has(id)) {
        vis.root.destroy();
        this.enemyVisuals.delete(id);
      }
    }

    // Bullets sync
    const activeBulletIds = new Set<number>();
    for (const b of world.bullets) {
      activeBulletIds.add(b.id);
      let ent = this.bulletVisuals.get(b.id);
      const angle = Math.atan2(b.vz, b.vx);
      if (!ent) {
        ent = new pc.Entity(`bullet-${b.id}`);
        ent.addComponent('render', {
          type: b.owner === 'player' ? 'box' : 'sphere',
          material: this.getBulletMaterial(b.color),
          castShadows: false,
          receiveShadows: false
        });
        const s = b.radius * 2.0;
        if (b.owner === 'player') {
          ent.setLocalScale(s * 2.4, s * 0.72, s * 0.72);
        } else {
          ent.setLocalScale(s * 1.18, s * 1.18, s * 1.18);
        }
        this.app.root.addChild(ent);
        this.bulletVisuals.set(b.id, ent);
      }
      ent.setPosition(b.x, 0.85, b.z);
      if (b.owner === 'player') {
        ent.setEulerAngles(0, (-angle * 180) / Math.PI, 0);
      }
    }
    for (const [id, ent] of this.bulletVisuals) {
      if (!activeBulletIds.has(id)) {
        ent.destroy();
        this.bulletVisuals.delete(id);
      }
    }

    // Clipped rail beams sync
    const activeBeamIds = new Set<number>();
    for (const beam of world.beams) {
      activeBeamIds.add(beam.id);
      let vis = this.beamVisuals.get(beam.id);
      const dx = beam.x2 - beam.x1;
      const dz = beam.z2 - beam.z1;
      const len = Math.max(0.2, Math.hypot(dx, dz));
      const angle = Math.atan2(dz, dx);
      if (!vis) {
        const root = new pc.Entity(`beam-${beam.id}`);
        const core = new pc.Entity('beam-core');
        core.addComponent('render', { type: 'box', material: this.matBeamCore, castShadows: false, receiveShadows: false });
        root.addChild(core);
        const glow = new pc.Entity('beam-glow');
        glow.addComponent('render', { type: 'box', material: this.matBeamGlow, castShadows: false, receiveShadows: false });
        root.addChild(glow);
        this.app.root.addChild(root);
        vis = { root, core, glow };
        this.beamVisuals.set(beam.id, vis);
      }
      const lifeRatio = Math.max(0.32, beam.ttl / beam.maxTtl);
      vis.root.setPosition((beam.x1 + beam.x2) / 2, 0.95, (beam.z1 + beam.z2) / 2);
      vis.root.setEulerAngles(0, (-angle * 180) / Math.PI, 0);
      vis.core.setLocalScale(len, 0.34 * lifeRatio, 0.34 * lifeRatio);
      vis.glow.setLocalScale(len, 1.06 * lifeRatio, 1.06 * lifeRatio);
    }
    for (const [id, vis] of this.beamVisuals) {
      if (!activeBeamIds.has(id)) {
        vis.root.destroy();
        this.beamVisuals.delete(id);
      }
    }

    // Health pickups sync (bright green cross + ground halo ring)
    const activePickupIds = new Set<number>();
    for (const item of world.pickups) {
      activePickupIds.add(item.id);
      let ent = this.pickupVisuals.get(item.id);
      if (!ent) {
        ent = new pc.Entity(`pickup-${item.id}`);
        const barA = new pc.Entity('cross-a');
        barA.addComponent('render', { type: 'box', material: this.matPickup, castShadows: true, receiveShadows: false });
        barA.setLocalScale(1.3, 0.38, 0.38);
        ent.addChild(barA);
        const barB = new pc.Entity('cross-b');
        barB.addComponent('render', { type: 'box', material: this.matPickup, castShadows: true, receiveShadows: false });
        barB.setLocalScale(0.38, 0.38, 1.3);
        ent.addChild(barB);
        const halo = this.buildFlatRing(`pickup-halo-${item.id}`, 0.95, 10, 0.1, this.matPickupRing);
        halo.setLocalPosition(0, -0.58, 0);
        ent.addChild(halo);
        this.app.root.addChild(ent);
        this.pickupVisuals.set(item.id, ent);
      }
      ent.setPosition(item.x, 0.8 + Math.sin(this.animTime * 4 + item.id) * 0.18, item.z);
      ent.setEulerAngles(0, (this.animTime * 110) % 360, 0);
    }
    for (const [id, ent] of this.pickupVisuals) {
      if (!activePickupIds.has(id)) {
        ent.destroy();
        this.pickupVisuals.delete(id);
      }
    }

    // Sparks sync
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.ttl -= dt;
      if (sp.ttl <= 0) {
        sp.entity.destroy();
        this.sparks.splice(i, 1);
        continue;
      }
      const pos = sp.entity.getPosition();
      sp.vy -= 12 * dt;
      sp.entity.setPosition(pos.x + sp.vx * dt, Math.max(0.1, pos.y + sp.vy * dt), pos.z + sp.vz * dt);
      const scale = 0.28 * (sp.ttl / sp.maxTtl);
      sp.entity.setLocalScale(scale, scale, scale);
    }

    // Centered high-clearance camera with clamped focus so player & key enemies never clip screen edges
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.5);
    const sx = (Math.random() - 0.5) * this.shakeIntensity * 0.8;
    const sz = (Math.random() - 0.5) * this.shakeIntensity * 0.8;
    const lookAheadX = Math.cos(p.aimAngle) * 0.95;
    const lookAheadZ = Math.sin(p.aimAngle) * 0.95;
    const desiredX = Math.max(-5.5, Math.min(5.5, p.x * 0.32 + lookAheadX * 0.45));
    const desiredZ = Math.max(-4.0, Math.min(4.0, p.z * 0.32 + lookAheadZ * 0.45));
    const lerpAlpha = 1 - Math.exp(-8 * dt);
    this.camFocusX += (desiredX - this.camFocusX) * lerpAlpha;
    this.camFocusZ += (desiredZ - this.camFocusZ) * lerpAlpha;
    this.cameraEntity.setPosition(this.camFocusX + sx, 35.5, this.camFocusZ + 15.5 + sz);
    this.cameraEntity.lookAt(this.camFocusX, 0, this.camFocusZ);

    const curCount = this.app.root.children.length;
    if (curCount > this.peakEntityCount) this.peakEntityCount = curCount;
  }

  public getRendererStats(): RendererStats {
    const count = this.frameMsWindow.length;
    let avgFps = 0;
    let minFps = 0;
    let p95FrameMs = 0;
    if (count > 0) {
      const sumMs = this.frameMsWindow.reduce((a, b) => a + b, 0);
      const avgMs = sumMs / count;
      const sorted = [...this.frameMsWindow].sort((a, b) => a - b);
      const maxMs = sorted[sorted.length - 1];
      const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
      avgFps = Number((1000 / Math.max(1, avgMs)).toFixed(1));
      minFps = Number((1000 / Math.max(1, maxMs)).toFixed(1));
      p95FrameMs = Number(sorted[p95Idx].toFixed(2));
    }

    return {
      engine: 'playcanvas',
      canvasWidth: this.canvas.width,
      canvasHeight: this.canvas.height,
      entityCount: this.app.root.children.length,
      peakEntityCount: this.peakEntityCount,
      dpr: Number(this.cappedDpr.toFixed(2)),
      preserveDrawingBuffer: this.preserveDrawingBuffer,
      avgFps,
      minFps,
      p95FrameMs,
      sampleFrames: count
    };
  }
}
