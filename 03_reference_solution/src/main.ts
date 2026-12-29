import './ui/styles.css';
import { FIXED_DT, type WeaponId } from './config/gameData';
import { AudioSynth } from './audio/AudioSynth';
import { Arena3D } from './pc/Arena3D';
import type { GameSnapshot, InputState } from './sim/types';
import { deepFreeze, GameWorld } from './sim/world';
import { Hud } from './ui/Hud';

declare global {
  interface Window {
    __GAME_STATE__?: GameSnapshot;
  }
}

function showFatalInitError(message: string): void {
  const statusEl = document.getElementById('loading-status');
  const overlay = document.getElementById('loading-overlay');
  if (overlay) overlay.classList.remove('hidden');
  if (statusEl) {
    statusEl.textContent = `WebGL 初始化失败：${message}。请确认浏览器已启用 WebGL 并刷新重试。`;
  }
}

function main(): void {
  const canvas = document.getElementById('application-canvas') as HTMLCanvasElement | null;
  if (!canvas) throw new Error('Missing #application-canvas');

  const params = new URLSearchParams(window.location.search);
  const captureMode = params.has('capture') || params.has('e2e');

  const world = new GameWorld();
  let arena: Arena3D;
  try {
    arena = new Arena3D(canvas, {
      preserveDrawingBuffer: captureMode,
      maxPixelRatio: 2
    });
  } catch (err) {
    showFatalInitError(err instanceof Error ? err.message : String(err));
    throw err;
  }

  const audio = new AudioSynth();

  const keys = new Set<string>();
  let mouseDown = false;
  let mouseClientPos: { x: number; y: number } | null = null;
  let lastMouseRaw: { x: number; y: number } | null = null;
  let queuedDash = false;
  let queuedWeapon: WeaponId | null = null;
  let blockEnterFireUntilKeyUp = false;

  const projectEnemy = (x: number, y: number, z: number) => arena.worldToScreen(x, y, z);

  const publishSnapshot = (): GameSnapshot => {
    const snap = deepFreeze(world.getSnapshot(arena.getRendererStats()));
    window.__GAME_STATE__ = snap;
    return snap;
  };

  const startGame = (): void => {
    audio.unlock();
    keys.clear();
    mouseDown = false;
    queuedDash = false;
    queuedWeapon = null;
    arena.resetTransientVfx();
    hud.reset();
    world.startNewRun();
    arena.sync(world, [], FIXED_DT, null);
    hud.update(publishSnapshot(), projectEnemy);
  };

  const togglePause = (): void => {
    if (world.phase === 'playing' || world.phase === 'paused') {
      keys.clear();
      mouseDown = false;
      world.togglePause();
      hud.update(publishSnapshot(), projectEnemy);
    }
  };

  const hud = new Hud({
    onStart: startGame,
    onRestart: startGame,
    onTogglePause: togglePause,
    onSelectWeapon: (id) => {
      audio.unlock();
      queuedWeapon = id;
    },
    onToggleMute: () => audio.toggleMute()
  });

  window.addEventListener('keydown', (e) => {
    const code = e.code;

    if (world.phase === 'title' && (code === 'Enter' || code === 'Space')) {
      e.preventDefault();
      if (!e.repeat) {
        if (code === 'Enter') blockEnterFireUntilKeyUp = true;
        startGame();
      }
      return;
    }

    if ((world.phase === 'victory' || world.phase === 'gameover') && (code === 'KeyR' || code === 'Enter')) {
      e.preventDefault();
      if (!e.repeat) {
        if (code === 'Enter') blockEnterFireUntilKeyUp = true;
        startGame();
      }
      return;
    }

    if (world.phase === 'paused') {
      if (code === 'KeyP' || code === 'Escape') {
        e.preventDefault();
        if (!e.repeat) togglePause();
      } else if (code === 'KeyR' && !e.repeat) {
        e.preventDefault();
        startGame();
      }
      return;
    }

    if (world.phase === 'playing') {
      if (code === 'KeyP' || code === 'Escape') {
        e.preventDefault();
        if (!e.repeat) togglePause();
        return;
      }

      if (code === 'Enter') {
        e.preventDefault();
      }

      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        e.preventDefault();
        if (!e.repeat) queuedDash = true;
      } else if (code === 'Digit1' && !e.repeat) {
        queuedWeapon = 'pulse';
      } else if (code === 'Digit2' && !e.repeat) {
        queuedWeapon = 'scatter';
      } else if (code === 'Digit3' && !e.repeat) {
        queuedWeapon = 'rail';
      } else if (code === 'KeyQ' || code === 'KeyE') {
        mouseClientPos = null;
      }
    }

    keys.add(code);
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Enter') {
      blockEnterFireUntilKeyUp = false;
    }
  });

  window.addEventListener('blur', () => {
    keys.clear();
    mouseDown = false;
    if (world.phase === 'playing') {
      world.setPaused(true);
      hud.update(publishSnapshot(), projectEnemy);
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (lastMouseRaw && Math.hypot(e.clientX - lastMouseRaw.x, e.clientY - lastMouseRaw.y) < 1.5) {
      return;
    }
    lastMouseRaw = { x: e.clientX, y: e.clientY };
    mouseClientPos = { x: e.clientX, y: e.clientY };
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 0) {
      audio.unlock();
      mouseDown = true;
      lastMouseRaw = { x: e.clientX, y: e.clientY };
      mouseClientPos = { x: e.clientX, y: e.clientY };
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (e.button === 0) mouseDown = false;
  });

  // Hide loading screen once PlayCanvas & HUD are ready
  arena.sync(world, [], FIXED_DT, null);
  hud.hideLoading();
  hud.update(publishSnapshot(), projectEnemy);

  let accumulator = 0;
  arena.app.on('update', (dtRaw: number) => {
    arena.recordFrame(dtRaw);
    const dt = Math.min(0.1, Math.max(0, dtRaw));
    if (world.phase !== 'playing') {
      accumulator = 0;
      const snap = publishSnapshot();
      hud.update(snap, projectEnemy);
      return;
    }

    accumulator += dt;
    const mouseAimWorld = mouseClientPos
      ? arena.screenToWorldGround(mouseClientPos.x, mouseClientPos.y)
      : null;

    let stepEvents: ReturnType<GameWorld['step']> = [];
    while (accumulator >= FIXED_DT) {
      const moveX =
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const moveZ =
        (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) -
        (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      const aimDelta = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);

      const enterFiring = keys.has('Enter') && !blockEnterFireUntilKeyUp;
      const input: InputState = {
        moveX,
        moveZ,
        firing: mouseDown || keys.has('KeyJ') || enterFiring,
        dashPressed: queuedDash,
        weaponSwitch: queuedWeapon,
        aimWorldX: mouseAimWorld ? mouseAimWorld.x : null,
        aimWorldZ: mouseAimWorld ? mouseAimWorld.z : null,
        aimDelta
      };
      queuedDash = false;
      queuedWeapon = null;

      const evs = world.step(input, FIXED_DT);
      if (evs.length > 0) stepEvents = stepEvents.concat(evs);
      accumulator -= FIXED_DT;
    }

    if (stepEvents.some((ev) => ev.type === 'player_hit')) {
      hud.triggerHitFlash();
    }
    audio.playEvents(stepEvents);
    arena.sync(world, stepEvents, dt, mouseAimWorld);

    const snap = publishSnapshot();
    hud.update(snap, projectEnemy);
  });
}

main();
