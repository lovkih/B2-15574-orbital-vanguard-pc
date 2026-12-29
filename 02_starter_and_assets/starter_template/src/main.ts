import * as pc from 'playcanvas';
import {
  ARENA_CONFIG,
  FIXED_DT,
  type GamePhase,
  type InputState,
  type StarterGameStateContract,
  type WeaponId
} from './config';

declare global {
  interface Window {
    __GAME_STATE__?: StarterGameStateContract;
  }
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

function makeMat(r: number, g: number, b: number, er = 0, eg = 0, eb = 0): pc.StandardMaterial {
  const mat = new pc.StandardMaterial();
  mat.diffuse.set(r, g, b);
  mat.emissive.set(er, eg, eb);
  mat.useMetalness = true;
  mat.metalness = 0.25;
  mat.gloss = 0.55;
  mat.update();
  return mat;
}

function buildArenaDeck(app: pc.Application): void {
  const floor = new pc.Entity('arena-floor');
  floor.addComponent('render', { type: 'box', material: makeMat(0.07, 0.11, 0.19) });
  floor.setLocalScale(ARENA_CONFIG.width, 0.4, ARENA_CONFIG.height);
  floor.setPosition(0, -0.2, 0);
  app.root.addChild(floor);

  // Glowing tactical floor grid
  const gridMat = makeMat(0.12, 0.23, 0.37, 0.06, 0.22, 0.45);
  for (let x = -ARENA_CONFIG.halfWidth + 4; x <= ARENA_CONFIG.halfWidth - 4; x += 4) {
    const strip = new pc.Entity(`grid-x-${x}`);
    strip.addComponent('render', { type: 'box', material: gridMat });
    strip.setLocalScale(0.07, 0.02, ARENA_CONFIG.height - 0.5);
    strip.setPosition(x, 0.02, 0);
    app.root.addChild(strip);
  }
  for (let z = -ARENA_CONFIG.halfHeight + 4; z <= ARENA_CONFIG.halfHeight - 4; z += 4) {
    const strip = new pc.Entity(`grid-z-${z}`);
    strip.addComponent('render', { type: 'box', material: gridMat });
    strip.setLocalScale(ARENA_CONFIG.width - 0.5, 0.02, 0.07);
    strip.setPosition(0, 0.02, z);
    app.root.addChild(strip);
  }

  // Perimeter energy walls
  const wallMat = makeMat(0.12, 0.16, 0.24, 0.1, 0.42, 0.68);
  const walls: Array<[string, number, number, number, number]> = [
    ['wall-n', 0, -ARENA_CONFIG.halfHeight - 0.3, ARENA_CONFIG.width + 1.2, 0.6],
    ['wall-s', 0, ARENA_CONFIG.halfHeight + 0.3, ARENA_CONFIG.width + 1.2, 0.6],
    ['wall-w', -ARENA_CONFIG.halfWidth - 0.3, 0, 0.6, ARENA_CONFIG.height + 1.2],
    ['wall-e', ARENA_CONFIG.halfWidth + 0.3, 0, 0.6, ARENA_CONFIG.height + 1.2]
  ];
  for (const [name, x, z, sx, sz] of walls) {
    const wall = new pc.Entity(name);
    wall.addComponent('render', { type: 'box', material: wallMat });
    wall.setLocalScale(sx, 0.95, sz);
    wall.setPosition(x, 0.48, z);
    app.root.addChild(wall);
  }

  // Four tactical energy pillars (1:1 visual/physical radius = 1.25, height = 2.6)
  const pillarMat = makeMat(0.14, 0.24, 0.38, 0.04, 0.18, 0.3);
  for (const p of ARENA_CONFIG.pillars) {
    const entity = new pc.Entity(`pillar-${p.id}`);
    entity.addComponent('render', { type: 'cylinder', material: pillarMat });
    entity.setLocalScale(p.radius * 2, p.height, p.radius * 2);
    entity.setPosition(p.x, p.height / 2, p.z);
    app.root.addChild(entity);
  }
}

function bootstrapStarter(): void {
  const canvas = document.getElementById('application-canvas') as HTMLCanvasElement | null;
  if (!canvas) throw new Error('Missing #application-canvas');

  const params = new URLSearchParams(window.location.search);
  const preserveDrawingBuffer = params.has('capture') || params.has('e2e');
  const cappedDpr = Math.min(window.devicePixelRatio || 1, 2);

  const app = new pc.Application(canvas, {
    graphicsDeviceOptions: {
      antialias: true,
      alpha: false,
      preserveDrawingBuffer
    }
  });
  app.graphicsDevice.maxPixelRatio = cappedDpr;
  app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
  app.setCanvasResolution(pc.RESOLUTION_AUTO);
  app.scene.ambientLight = new pc.Color(0.28, 0.34, 0.48);

  const camera = new pc.Entity('camera');
  camera.addComponent('camera', {
    clearColor: new pc.Color(0.03, 0.05, 0.09, 1),
    fov: 44,
    farClip: 180
  });
  camera.setPosition(0, 35.5, 15.5);
  camera.lookAt(0, 0, 0);
  app.root.addChild(camera);

  const light = new pc.Entity('key-light');
  light.addComponent('light', {
    type: 'directional',
    color: new pc.Color(0.95, 0.97, 1),
    intensity: 1.4
  });
  light.setEulerAngles(74, 24, 0);
  app.root.addChild(light);

  buildArenaDeck(app);

  // Starter player placeholder
  const player = new pc.Entity('player-placeholder');
  player.addComponent('render', { type: 'capsule', material: makeMat(0.2, 0.72, 0.96, 0.08, 0.32, 0.48) });
  player.setLocalScale(1.4, 1.8, 1.4);
  player.setPosition(0, 0.9, 0);
  app.root.addChild(player);

  // Minimal extensible runtime state scaffold (candidates replace with decoupled sim/world.ts)
  let phase: GamePhase = 'title';
  let tick = 0;
  let elapsedSec = 0;
  let weaponId: WeaponId = 'pulse';
  const activeKeys = new Set<string>();
  let queuedDash = false;

  const phaseEl = document.getElementById('starter-phase');
  const tickEl = document.getElementById('starter-tick');
  const startBtn = document.getElementById('start-btn');
  const pauseBtn = document.getElementById('pause-btn');
  const muteBtn = document.getElementById('mute-btn');
  let muted = false;

  startBtn?.addEventListener('click', () => {
    startBtn.blur();
    phase = 'playing';
    tick = 0;
    elapsedSec = 0;
  });
  pauseBtn?.addEventListener('click', () => {
    pauseBtn.blur();
    if (phase === 'playing') phase = 'paused';
    else if (phase === 'paused') phase = 'playing';
  });
  muteBtn?.addEventListener('click', () => {
    muteBtn.blur();
    muted = !muted;
    muteBtn.textContent = muted ? 'Audio: Off' : 'Audio: On';
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !e.repeat) queuedDash = true;
    if (e.code === 'Digit1') weaponId = 'pulse';
    if (e.code === 'Digit2') weaponId = 'scatter';
    if (e.code === 'Digit3') weaponId = 'rail';
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) {
      if (phase === 'playing') phase = 'paused';
      else if (phase === 'paused') phase = 'playing';
    }
    activeKeys.add(e.code);
  });
  window.addEventListener('keyup', (e) => activeKeys.delete(e.code));
  window.addEventListener('blur', () => {
    activeKeys.clear();
    if (phase === 'playing') phase = 'paused';
  });

  // TODO(1): Move simulation into decoupled fixed-timestep src/sim/world.ts with Mulberry32 RNG.
  // TODO(2): Implement 8-dir normalized movement, pillar/wall/enemy collision, mouse ground-plane aim & Q/E aim.
  // TODO(3): Implement 3 weapons (pulse/scatter/rail), dash i-frames, 3 enemy archetypes, staggered 3 waves & pickups.
  // TODO(4): Implement full HUD, enemy HP/shield bars, Web Audio synthesis, and victory/gameover/restart loop.

  const publishSnapshot = (): void => {
    const snap: StarterGameStateContract = {
      phase,
      tick,
      elapsedSec: Number(elapsedSec.toFixed(2)),
      wave: 1,
      maxWaves: 3,
      waveLabel: '第 1 波：侦察先遣',
      waveBannerTimer: 0,
      waveRemaining: 0,
      pendingSpawns: 0,
      score: 0,
      kills: 0,
      combo: 0,
      comboMultiplier: 1.0,
      comboTimer: 0,
      maxCombo: 0,
      player: {
        x: 0,
        z: 0,
        hp: 100,
        maxHp: 100,
        aimAngle: -Math.PI / 2,
        weaponId,
        dashCooldown: 0,
        dashActive: false,
        invulnerable: false
      },
      enemies: [],
      spawnTelegraphs: [],
      pickups: [],
      bullets: { playerCount: 0, enemyCount: 0, beamCount: 0 },
      enemyBullets: [],
      renderer: {
        engine: 'playcanvas',
        canvasWidth: canvas.width,
        canvasHeight: canvas.height,
        entityCount: app.root.children.length,
        peakEntityCount: app.root.children.length,
        dpr: cappedDpr,
        preserveDrawingBuffer,
        avgFps: 0,
        minFps: 0,
        p95FrameMs: 0,
        sampleFrames: 0
      }
    };
    window.__GAME_STATE__ = deepFreeze(snap);
    if (phaseEl) phaseEl.textContent = phase;
    if (tickEl) tickEl.textContent = String(tick);
  };

  let accumulator = 0;
  publishSnapshot();

  app.on('update', (dtRaw: number) => {
    const dt = Math.min(0.1, Math.max(0, dtRaw));
    if (phase === 'playing') {
      accumulator += dt;
      while (accumulator >= FIXED_DT) {
        const input: InputState = {
          moveX: (activeKeys.has('KeyD') ? 1 : 0) - (activeKeys.has('KeyA') ? 1 : 0),
          moveZ: (activeKeys.has('KeyS') ? 1 : 0) - (activeKeys.has('KeyW') ? 1 : 0),
          firing: activeKeys.has('KeyJ'),
          dashPressed: queuedDash,
          weaponSwitch: null,
          aimWorldX: null,
          aimWorldZ: null,
          aimDelta: (activeKeys.has('KeyE') ? 1 : 0) - (activeKeys.has('KeyQ') ? 1 : 0)
        };
        void input; // Candidates pass input into decoupled world.step(input, FIXED_DT)
        queuedDash = false;
        tick += 1;
        elapsedSec += FIXED_DT;
        accumulator -= FIXED_DT;
      }
    }
    publishSnapshot();
  });

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => app.resizeCanvas()).observe(canvas);
  }
  window.addEventListener('resize', () => app.resizeCanvas());
  app.start();
}

bootstrapStarter();
