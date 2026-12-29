import { describe, expect, it } from 'vitest';
import weaponsWavesSpec from '../../../../02_starter_and_assets/weapons_waves.json';
import {
  ARENA_SPEC,
  COMBO_SPEC,
  ENEMY_ARCHETYPES,
  FIXED_DT,
  PICKUP_SPEC,
  PLAYER_SPEC,
  SPAWN_SPEC,
  WAVES,
  WEAPONS
} from '../../config/gameData';
import type { InputState } from '../types';
import { deepFreeze, GameWorld } from '../world';

function idleInput(overrides: Partial<InputState> = {}): InputState {
  return {
    moveX: 0,
    moveZ: 0,
    firing: false,
    dashPressed: false,
    weaponSwitch: null,
    aimWorldX: null,
    aimWorldZ: null,
    aimDelta: 0,
    ...overrides
  };
}

function clearAllEnemies(w: GameWorld): void {
  w.enemies = [];
  w.pendingSpawns = [];
}

describe('Orbital Vanguard deterministic simulation (GameWorld)', () => {
  it('1. starts in title phase and transitions cleanly to playing Wave 1 (3 active + 2 staggered = 5 total)', () => {
    const w = new GameWorld(12345);
    expect(w.phase).toBe('title');
    w.startNewRun();
    expect(w.phase).toBe('playing');
    expect(w.wave).toBe(1);
    expect(w.enemies.length).toBe(3);
    expect(w.pendingSpawns.length).toBe(2);
    expect(w.enemies.length + w.pendingSpawns.length).toBe(WAVES[0].spawns.length);
    expect(w.player.hp).toBe(PLAYER_SPEC.maxHp);
    expect(w.score).toBe(0);
  });

  it('2. clamps player movement strictly inside arena walls', () => {
    const w = new GameWorld(100);
    w.startNewRun();
    clearAllEnemies(w);
    w.spawnEnemy('turret', -15, -10);
    for (let i = 0; i < 600; i++) {
      w.step(idleInput({ moveX: 1, moveZ: 1 }));
    }
    expect(w.player.x).toBeLessThanOrEqual(ARENA_SPEC.halfWidth - PLAYER_SPEC.radius + 1e-6);
    expect(w.player.z).toBeLessThanOrEqual(ARENA_SPEC.halfHeight - PLAYER_SPEC.radius + 1e-6);
  });

  it('3. prevents player from clipping inside any of the 4 tactical pillars (exact r=1.25)', () => {
    const w = new GameWorld(101);
    w.startNewRun();
    clearAllEnemies(w);
    w.spawnEnemy('turret', 15, 10);
    const nw = ARENA_SPEC.pillars[0];
    w.player.x = nw.x;
    w.player.z = nw.z;
    w.step(idleInput());
    const dist = Math.hypot(w.player.x - nw.x, w.player.z - nw.z);
    expect(dist).toBeGreaterThanOrEqual(nw.radius + PLAYER_SPEC.radius - 1e-5);
  });

  it('4. normalizes diagonal WASD movement speed so diagonals are not faster', () => {
    const wA = new GameWorld(102);
    wA.startNewRun();
    clearAllEnemies(wA);
    wA.spawnEnemy('turret', -15, -10);
    wA.step(idleInput({ moveX: 1, moveZ: 0 }));
    const distStraight = Math.hypot(wA.player.x, wA.player.z);

    const wB = new GameWorld(102);
    wB.startNewRun();
    clearAllEnemies(wB);
    wB.spawnEnemy('turret', -15, -10);
    wB.step(idleInput({ moveX: 1, moveZ: 1 }));
    const distDiag = Math.hypot(wB.player.x, wB.player.z);

    expect(Math.abs(distStraight - distDiag)).toBeLessThan(1e-4);
  });

  it('5. switches cleanly among all 3 weapons (pulse / scatter / rail)', () => {
    const w = new GameWorld(103);
    w.startNewRun();
    expect(w.player.weaponId).toBe('pulse');
    w.step(idleInput({ weaponSwitch: 'scatter' }));
    expect(w.player.weaponId).toBe('scatter');
    w.step(idleInput({ weaponSwitch: 'rail' }));
    expect(w.player.weaponId).toBe('rail');
    w.step(idleInput({ weaponSwitch: 'pulse' }));
    expect(w.player.weaponId).toBe('pulse');
  });

  it('6. pulse rifle fires 1 fast projectile and respects fire cooldown', () => {
    const w = new GameWorld(104);
    w.startNewRun();
    clearAllEnemies(w);
    w.spawnEnemy('turret', -15, -10);
    w.step(idleInput({ firing: true, aimWorldX: 10, aimWorldZ: 0 }));
    expect(w.bullets.length).toBe(1);
    w.step(idleInput({ firing: true, aimWorldX: 10, aimWorldZ: 0 }));
    expect(w.bullets.length).toBe(1);
  });

  it('7. scatter cannon fires 5 spread pellets and knocks back enemies on hit', () => {
    const w = new GameWorld(105);
    w.startNewRun();
    clearAllEnemies(w);
    const target = w.spawnEnemy('chaser', 3.5, 0);
    const initialX = target.x;
    w.step(idleInput({ weaponSwitch: 'scatter', firing: true, aimWorldX: 10, aimWorldZ: 0 }));
    expect(w.bullets.length).toBe(5);
    for (let i = 0; i < 12; i++) w.step(idleInput());
    expect(target.hp).toBeLessThan(ENEMY_ARCHETYPES.chaser.maxHp);
    expect(target.x).toBeGreaterThan(initialX);
  });

  it('8. rail beam pierces multiple lined-up enemies in a single shot', () => {
    const w = new GameWorld(106);
    w.startNewRun();
    clearAllEnemies(w);
    const e1 = w.spawnEnemy('turret', 6, 0);
    const e2 = w.spawnEnemy('turret', 12, 0);
    w.step(idleInput({ weaponSwitch: 'rail', firing: true, aimWorldX: 20, aimWorldZ: 0 }));
    expect(w.beams.length).toBe(1);
    expect(e1.hp).toBe(ENEMY_ARCHETYPES.turret.maxHp - WEAPONS.rail.damage);
    expect(e2.hp).toBe(ENEMY_ARCHETYPES.turret.maxHp - WEAPONS.rail.damage);
  });

  it('9. rail beam deals +22 bonus shield damage against shield_elite and overflows accurately', () => {
    const w = new GameWorld(107);
    w.startNewRun();
    clearAllEnemies(w);
    const elite = w.spawnEnemy('shield_elite', 8, 0);
    expect(elite.shield).toBe(105);
    w.step(idleInput({ weaponSwitch: 'rail', firing: true, aimWorldX: 20, aimWorldZ: 0 }));
    // 52 base + 22 shield bonus = 74 shield damage -> 31 shield remaining, HP untouched
    expect(elite.shield).toBe(31);
    expect(elite.hp).toBe(160);

    for (let i = 0; i < 55; i++) w.step(idleInput());
    w.step(idleInput({ firing: true, aimWorldX: elite.x, aimWorldZ: elite.z }));
    expect(elite.shield).toBe(0);
    expect(elite.hp).toBeLessThan(160);
  });

  it('10. projectiles are blocked by tactical pillars', () => {
    const w = new GameWorld(108);
    w.startNewRun();
    clearAllEnemies(w);
    const nw = ARENA_SPEC.pillars[0];
    w.player.x = nw.x - 4;
    w.player.z = nw.z;
    const behind = w.spawnEnemy('turret', nw.x + 4, nw.z);
    w.step(idleInput({ firing: true, aimWorldX: behind.x, aimWorldZ: behind.z }));
    for (let i = 0; i < 30; i++) w.step(idleInput());
    expect(behind.hp).toBe(ENEMY_ARCHETYPES.turret.maxHp);
  });

  it('11. dash grants speed boost, sets 1.8s cooldown from activation, and provides full i-frames', () => {
    const w = new GameWorld(109);
    w.startNewRun();
    clearAllEnemies(w);
    w.spawnEnemy('turret', -15, -10);
    w.step(idleInput({ moveX: 1, dashPressed: true }));
    expect(w.player.invulnerable).toBe(true);
    expect(w.player.dashCooldown).toBeCloseTo(PLAYER_SPEC.dashCooldown, 2);
    const damaged = w.damagePlayer(25, false);
    expect(damaged).toBe(false);
    expect(w.player.hp).toBe(100);
  });

  it('12. dash invulnerability expires after 0.22s while remaining cooldown continues (~1.58s)', () => {
    const w = new GameWorld(110);
    w.startNewRun();
    clearAllEnemies(w);
    w.spawnEnemy('turret', -15, -10);
    w.step(idleInput({ moveX: 1, dashPressed: true }));
    for (let i = 0; i < 14; i++) w.step(idleInput());
    expect(w.player.invulnerable).toBe(false);
    expect(w.player.dashCooldown).toBeGreaterThan(1.4);
    expect(w.player.dashCooldown).toBeLessThan(1.65);
    const damaged = w.damagePlayer(15, false);
    expect(damaged).toBe(true);
    expect(w.player.hp).toBe(85);
  });

  it('13. turret and shield_elite fire enemy projectiles toward player when LOS is clear', () => {
    const w = new GameWorld(111);
    w.startNewRun();
    clearAllEnemies(w);
    w.spawnEnemy('turret', 12, 0);
    w.spawnEnemy('shield_elite', -12, 0);
    for (let i = 0; i < 180; i++) w.step(idleInput());
    const enemyBullets = w.bullets.filter((b) => b.owner === 'enemy');
    expect(enemyBullets.length).toBeGreaterThan(0);
  });

  it('14. shield_elite guarantees health pickup drop on death and heals up to maxHp cap', () => {
    const w = new GameWorld(112);
    w.startNewRun();
    clearAllEnemies(w);
    w.player.hp = 60;
    const elite = w.spawnEnemy('shield_elite', 3, 0);
    elite.shield = 0;
    elite.hp = 40;
    w.spawnEnemy('turret', -15, -10);
    w.step(idleInput({ weaponSwitch: 'rail', firing: true, aimWorldX: 10, aimWorldZ: 0 }));
    expect(w.pickups.length).toBe(1);
    for (let i = 0; i < 60; i++) {
      w.step(idleInput({ moveX: 1 }));
    }
    expect(w.pickups.length).toBe(0);
    expect(w.player.hp).toBe(85);
  });

  it('15. combo multiplier scales kill score and resets after combo window timeout', () => {
    const w = new GameWorld(113);
    w.startNewRun();
    clearAllEnemies(w);
    const e1 = w.spawnEnemy('chaser', 5, 0);
    const e2 = w.spawnEnemy('chaser', 8, 0);
    w.spawnEnemy('turret', -15, -10);
    e1.hp = 20;
    e2.hp = 20;
    w.step(idleInput({ weaponSwitch: 'rail', firing: true, aimWorldX: 20, aimWorldZ: 0 }));
    expect(w.kills).toBe(2);
    expect(w.combo).toBe(2);
    expect(w.score).toBe(225);
    for (let i = 0; i < 290; i++) w.step(idleInput());
    expect(w.combo).toBe(0);
  });

  it('16. fair kiting bot clears all 3 waves (22 enemies) to victory without any HP manipulation', () => {
    const w = new GameWorld(202604);
    w.startNewRun(202604);
    let ticks = 0;
    let pickupsCollected = 0;
    while (w.phase === 'playing' && ticks < 12000) {
      let mx = 0;
      let mz = 0;
      const p = w.player;
      let danger = false;

      for (const b of w.bullets) {
        if (b.owner !== 'enemy') continue;
        const rx = p.x - b.x;
        const rz = p.z - b.z;
        const d = Math.hypot(rx, rz);
        if (d < 5.6 && d > 1e-4) {
          const bSpeed = Math.hypot(b.vx, b.vz) || 1;
          const bdx = b.vx / bSpeed;
          const bdz = b.vz / bSpeed;
          if (rx * bdx + rz * bdz > -0.5) {
            const side = bdx * rz - bdz * rx >= 0 ? 1 : -1;
            const weight = (5.6 - d) * 1.45;
            mx += (-bdz * side * 0.8 + (rx / d) * 0.45) * weight;
            mz += (bdx * side * 0.8 + (rz / d) * 0.45) * weight;
            if (d < 2.2) danger = true;
          }
        }
      }

      if (p.hp <= 75 && w.pickups.length > 0 && !danger) {
        let bestPick = w.pickups[0];
        let bestD = Infinity;
        for (const item of w.pickups) {
          const d = Math.hypot(item.x - p.x, item.z - p.z);
          if (d < bestD) {
            bestD = d;
            bestPick = item;
          }
        }
        mx += (bestPick.x - p.x) * 0.85;
        mz += (bestPick.z - p.z) * 0.85;
      } else if (w.enemies.length > 0) {
        let near = w.enemies[0];
        let nd = Infinity;
        for (const e of w.enemies) {
          const d = Math.hypot(e.x - p.x, e.z - p.z);
          if (d < nd) {
            nd = d;
            near = e;
          }
        }
        const dx = p.x - near.x;
        const dz = p.z - near.z;
        const orbitDir = ticks % 420 < 210 ? 1 : -1;
        mx += (nd < 9.2 ? dx : -dz * orbitDir) * 0.48 - p.x * 0.1;
        mz += (nd < 9.2 ? dz : dx * orbitDir) * 0.48 - p.z * 0.1;
        if (nd < 2.7) danger = true;
      } else {
        mx -= p.x * 0.25;
        mz -= p.z * 0.25;
      }

      const nearestDist = w.enemies.reduce(
        (best, e) => Math.min(best, Math.hypot(e.x - p.x, e.z - p.z)),
        Infinity
      );
      const weaponSwitch = w.enemies.some((e) => e.shield > 0)
        ? 'rail'
        : nearestDist < 5.2
          ? 'scatter'
          : 'pulse';
      const evs = w.step(
        idleInput({
          moveX: mx,
          moveZ: mz,
          firing: w.enemies.length > 0,
          dashPressed: danger && p.dashCooldown <= 0,
          weaponSwitch
        }),
        FIXED_DT
      );
      for (const ev of evs) {
        if (ev.type === 'pickup') pickupsCollected += 1;
      }
      ticks++;
    }
    expect(w.phase).toBe('victory');
    expect(w.wave).toBe(3);
    expect(w.kills).toBe(5 + 7 + 10);
    expect(w.score).toBeGreaterThan(2500);
    expect(pickupsCollected).toBeGreaterThanOrEqual(1);
    expect(w.elapsedSec).toBeGreaterThanOrEqual(42);
  });

  it('17. HP dropping to 0 enters gameover phase and freezes simulation', () => {
    const w = new GameWorld(114);
    w.startNewRun();
    w.damagePlayer(100, false);
    expect(w.phase).toBe('gameover');
    const tickAtDeath = w.tick;
    w.step(idleInput({ moveX: 1, firing: true }));
    expect(w.tick).toBe(tickAtDeath);
  });

  it('18. restart via startNewRun resets score, kills, HP, wave, active & pending spawns cleanly', () => {
    const w = new GameWorld(115);
    w.startNewRun();
    w.score = 1234;
    w.kills = 7;
    w.damagePlayer(100, false);
    expect(w.phase).toBe('gameover');

    w.startNewRun();
    expect(w.phase).toBe('playing');
    expect(w.score).toBe(0);
    expect(w.kills).toBe(0);
    expect(w.wave).toBe(1);
    expect(w.player.hp).toBe(100);
    expect(w.enemies.length).toBe(3);
    expect(w.pendingSpawns.length).toBe(2);
  });

  it('19. identical seed and input sequence produces bit-for-bit identical snapshots', () => {
    const runSim = () => {
      const w = new GameWorld(99999);
      w.startNewRun();
      for (let i = 0; i < 300; i++) {
        w.step(
          idleInput({
            moveX: i % 60 < 30 ? 1 : -1,
            moveZ: i % 90 < 45 ? -1 : 1,
            firing: true,
            dashPressed: i === 40 || i === 180,
            weaponSwitch: i === 100 ? 'scatter' : i === 200 ? 'rail' : null
          })
        );
      }
      return w.getSnapshot();
    };
    expect(runSim()).toEqual(runSim());
  });

  it('20. deep-frozen snapshot matches window.__GAME_STATE__ contract with immutable nested objects', () => {
    const w = new GameWorld(116);
    w.startNewRun();
    const snap = deepFreeze(
      w.getSnapshot({
        engine: 'playcanvas',
        canvasWidth: 1280,
        canvasHeight: 720,
        entityCount: 40,
        peakEntityCount: 48,
        dpr: 1,
        preserveDrawingBuffer: false,
        avgFps: 60,
        minFps: 55,
        p95FrameMs: 17.2,
        sampleFrames: 60
      })
    );
    expect(snap.phase).toBe('playing');
    expect(snap.maxWaves).toBe(3);
    expect(snap.waveRemaining).toBe(5);
    expect(snap.pendingSpawns).toBe(2);
    expect(snap.player.weaponId).toBe('pulse');
    expect(snap.renderer?.engine).toBe('playcanvas');
    expect(Object.isFrozen(snap)).toBe(true);
    expect(Object.isFrozen(snap.player)).toBe(true);
    expect(Object.isFrozen(snap.enemies)).toBe(true);
    expect(Object.isFrozen(snap.enemies[0])).toBe(true);
    expect(Object.isFrozen(snap.bullets)).toBe(true);
    expect(Object.isFrozen(snap.enemyBullets)).toBe(true);
  });

  it('21. point-blank shots always hit hugging enemies and non-dash contact separates bodies', () => {
    const wPulse = new GameWorld(121);
    wPulse.startNewRun();
    clearAllEnemies(wPulse);
    const ePulse = wPulse.spawnEnemy('chaser', 0.8, 0);
    wPulse.step(idleInput({ weaponSwitch: 'pulse', firing: true, aimWorldX: 5, aimWorldZ: 0 }));
    expect(ePulse.hp).toBeLessThan(ENEMY_ARCHETYPES.chaser.maxHp);
    const sepDist = Math.hypot(ePulse.x - wPulse.player.x, ePulse.z - wPulse.player.z);
    expect(sepDist).toBeGreaterThanOrEqual(wPulse.player.radius + ePulse.radius - 1e-4);

    const wRail = new GameWorld(122);
    wRail.startNewRun();
    clearAllEnemies(wRail);
    const eRail = wRail.spawnEnemy('chaser', 0.25, 0);
    eRail.hp = 45;
    wRail.step(idleInput({ weaponSwitch: 'rail', firing: true, aimWorldX: 5, aimWorldZ: 0 }));
    expect(eRail.hp).toBe(0);
  });

  it('22. chaser routes around pillar tangentially without stalling when colinear across cover', () => {
    const w = new GameWorld(123);
    w.startNewRun();
    clearAllEnemies(w);
    const nw = ARENA_SPEC.pillars[0];
    w.player.x = nw.x - 4;
    w.player.z = nw.z;
    const chaser = w.spawnEnemy('chaser', nw.x + 4, nw.z);
    const startDist = Math.hypot(chaser.x - w.player.x, chaser.z - w.player.z);
    for (let i = 0; i < 120; i++) {
      w.step(idleInput());
    }
    const endDist = Math.hypot(chaser.x - w.player.x, chaser.z - w.player.z);
    expect(endDist).toBeLessThan(startDist - 2.0);
  });

  it('23. ranged turret does not fire blindly through a blocking tactical pillar', () => {
    const w = new GameWorld(124);
    w.startNewRun();
    clearAllEnemies(w);
    const nw = ARENA_SPEC.pillars[0];
    w.player.x = nw.x - 4.5;
    w.player.z = nw.z;
    const turret = w.spawnEnemy('turret', nw.x + 4.5, nw.z);
    turret.fireCooldown = 0;
    w.step(idleInput());
    const enemyBullets = w.bullets.filter((b) => b.owner === 'enemy');
    expect(enemyBullets.length).toBe(0);
  });

  it('24. health pickup is preserved when player is already at full HP and consumed once damaged', () => {
    const w = new GameWorld(125);
    w.startNewRun();
    clearAllEnemies(w);
    w.spawnEnemy('turret', -15, -10);
    w.pickups.push({ id: 999, x: 0.4, z: 0, heal: PICKUP_SPEC.healAmount, ttl: PICKUP_SPEC.ttlSec });
    w.step(idleInput());
    expect(w.pickups.length).toBe(1);
    expect(w.player.hp).toBe(100);

    w.damagePlayer(30, false);
    w.step(idleInput());
    expect(w.pickups.length).toBe(0);
    expect(w.player.hp).toBe(95);
  });

  it('25. Q/E aimDelta rotates aimAngle and pause/resume freezes and resumes ticks cleanly', () => {
    const w = new GameWorld(126);
    w.startNewRun();
    clearAllEnemies(w);
    w.spawnEnemy('turret', -15, -10);
    const angle0 = w.player.aimAngle;
    for (let i = 0; i < 15; i++) {
      w.step(idleInput({ aimDelta: 1 }));
    }
    expect(w.player.aimAngle).not.toBeCloseTo(angle0, 3);

    w.togglePause();
    expect(w.phase).toBe('paused');
    const pausedTick = w.tick;
    w.step(idleInput({ moveX: 1, firing: true }));
    expect(w.tick).toBe(pausedTick);

    w.togglePause();
    expect(w.phase).toBe('playing');
    w.step(idleInput());
    expect(w.tick).toBe(pausedTick + 1);
  });

  it('26. gameData.ts stays 100% synchronized with 02_starter_and_assets/weapons_waves.json', () => {
    const spec = weaponsWavesSpec;
    expect(ARENA_SPEC).toEqual(spec.arena);
    expect(PLAYER_SPEC).toEqual(spec.player);
    expect(COMBO_SPEC).toEqual(spec.combo);
    expect(PICKUP_SPEC).toEqual(spec.pickup);
    expect(SPAWN_SPEC).toEqual(spec.spawn);

    for (const w of spec.weapons) {
      expect(WEAPONS[w.id as keyof typeof WEAPONS]).toEqual(w);
    }
    for (const [key, enemySpec] of Object.entries(spec.enemies)) {
      const codeSpec = ENEMY_ARCHETYPES[key as keyof typeof ENEMY_ARCHETYPES];
      expect({ ...codeSpec, type: undefined }).toEqual({ ...(enemySpec as Record<string, unknown>), type: undefined });
    }
    expect(WAVES).toEqual(spec.waves);
  });

  it('27. rail beam endpoint is strictly clipped to arena walls and never protrudes outside 44x32', () => {
    const w = new GameWorld(127);
    w.startNewRun();
    clearAllEnemies(w);
    w.spawnEnemy('turret', -15, -10);
    w.player.x = 18;
    w.player.z = 0;
    w.step(idleInput({ weaponSwitch: 'rail', firing: true, aimWorldX: 40, aimWorldZ: 0 }));
    expect(w.beams.length).toBe(1);
    const beam = w.beams[0];
    expect(Math.abs(beam.x2)).toBeLessThanOrEqual(ARENA_SPEC.halfWidth);
    expect(Math.abs(beam.z2)).toBeLessThanOrEqual(ARENA_SPEC.halfHeight);
  });

  it('28. staggered reinforcements emit spawn_telegraph before spawning and block early wave completion', () => {
    const w = new GameWorld(128);
    w.startNewRun();
    expect(w.wave).toBe(1);
    // Clear initial 3 enemies immediately while 2 reinforcements are still pending
    w.enemies = [];
    let sawTelegraph = false;
    for (let i = 0; i < 300; i++) {
      const evs = w.step(idleInput());
      if (evs.some((e) => e.type === 'spawn_telegraph')) sawTelegraph = true;
      if (w.enemies.length > 0) break;
    }
    expect(sawTelegraph).toBe(true);
    expect(w.wave).toBe(1);
    expect(w.enemies.length).toBe(2);
    expect(w.pendingSpawns.length).toBe(0);
  });
});
