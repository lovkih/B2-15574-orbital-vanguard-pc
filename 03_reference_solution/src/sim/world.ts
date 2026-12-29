import {
  ARENA_SPEC,
  COMBO_SPEC,
  DEFAULT_SEED,
  ENEMY_ARCHETYPES,
  FIXED_DT,
  PICKUP_SPEC,
  PLAYER_SPEC,
  SPAWN_SPEC,
  WAVES,
  WEAPONS,
  type EnemyType,
  type WeaponId
} from '../config/gameData';
import { Mulberry32 } from './rng';
import type {
  BeamEffect,
  BulletState,
  EnemyState,
  GamePhase,
  GameSnapshot,
  InputState,
  PendingSpawnState,
  PickupState,
  PlayerState,
  RendererStats,
  SimEvent
} from './types';

const RANGED_MAX_FIRE_DIST = 26.0;
const AIM_KEY_TURN_SPEED = 2.8; // rad/s for Q/E keyboard fine aim
const TELEGRAPH_LEAD_SEC = 0.28;
const MAX_SINGLE_HIT_KNOCKBACK = 1.65;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function pointToSegmentDistSq(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq <= 1e-8) {
    const ex = px - x1;
    const ez = pz - z1;
    return ex * ex + ez * ez;
  }
  const t = clamp(((px - x1) * dx + (pz - z1) * dz) / lenSq, 0, 1);
  const projX = x1 + t * dx;
  const projZ = z1 + t * dz;
  const ex = px - projX;
  const ez = pz - projZ;
  return ex * ex + ez * ez;
}

/**
 * Clips a ray starting inside the arena to the inner perimeter walls and maxDist,
 * so rail beams never extend outside the 44x32 deck or viewport walls.
 */
function clipRayToArena(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  maxDist: number
): { x: number; z: number; dist: number; hitWall: boolean } {
  const minX = -ARENA_SPEC.halfWidth + 0.15;
  const maxX = ARENA_SPEC.halfWidth - 0.15;
  const minZ = -ARENA_SPEC.halfHeight + 0.15;
  const maxZ = ARENA_SPEC.halfHeight - 0.15;

  let tWall = Infinity;
  if (dx > 1e-6) tWall = Math.min(tWall, (maxX - ox) / dx);
  else if (dx < -1e-6) tWall = Math.min(tWall, (minX - ox) / dx);
  if (dz > 1e-6) tWall = Math.min(tWall, (maxZ - oz) / dz);
  else if (dz < -1e-6) tWall = Math.min(tWall, (minZ - oz) / dz);

  const clampedWall = Math.max(0, tWall);
  const hitWall = clampedWall < maxDist;
  const dist = Math.min(maxDist, clampedWall);
  return {
    x: ox + dx * dist,
    z: oz + dz * dist,
    dist,
    hitWall
  };
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

export class GameWorld {
  public phase: GamePhase = 'title';
  public tick = 0;
  public elapsedSec = 0;
  public wave = 1;
  public waveElapsedSec = 0;
  public waveLabel = WAVES[0].label;
  public waveBannerTimer = 0;
  public waveTransitionTimer = 0;

  public score = 0;
  public kills = 0;
  public combo = 0;
  public maxCombo = 0;
  public comboTimer = 0;

  public player: PlayerState;
  public enemies: EnemyState[] = [];
  public pendingSpawns: PendingSpawnState[] = [];
  public bullets: BulletState[] = [];
  public beams: BeamEffect[] = [];
  public pickups: PickupState[] = [];
  public events: SimEvent[] = [];

  private rng: Mulberry32;
  private seed: number;
  private nextEntityId = 1;

  constructor(seed = DEFAULT_SEED) {
    this.seed = seed;
    this.rng = new Mulberry32(seed);
    this.player = this.createInitialPlayer();
  }

  private createInitialPlayer(): PlayerState {
    return {
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      radius: PLAYER_SPEC.radius,
      hp: PLAYER_SPEC.maxHp,
      maxHp: PLAYER_SPEC.maxHp,
      aimAngle: -Math.PI / 2,
      weaponId: 'pulse',
      fireCooldown: 0,
      dashActiveTimer: 0,
      dashCooldown: 0,
      dashDirX: 0,
      dashDirZ: -1,
      contactInvulnTimer: 0,
      hitFlashTimer: 0,
      invulnerable: false
    };
  }

  public startNewRun(seed = this.seed): void {
    this.seed = seed;
    this.rng = new Mulberry32(seed);
    this.nextEntityId = 1;
    this.phase = 'playing';
    this.tick = 0;
    this.elapsedSec = 0;
    this.wave = 1;
    this.waveElapsedSec = 0;
    this.waveLabel = WAVES[0].label;
    this.waveBannerTimer = 2.0;
    this.waveTransitionTimer = 0;
    this.score = 0;
    this.kills = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.player = this.createInitialPlayer();
    this.enemies = [];
    this.pendingSpawns = [];
    this.bullets = [];
    this.beams = [];
    this.pickups = [];
    this.events = [];
    this.spawnWave(1);
  }

  public setPaused(paused: boolean): void {
    if (paused && this.phase === 'playing') {
      this.phase = 'paused';
    } else if (!paused && this.phase === 'paused') {
      this.phase = 'playing';
    }
  }

  public togglePause(): void {
    if (this.phase === 'playing') this.phase = 'paused';
    else if (this.phase === 'paused') this.phase = 'playing';
  }

  public setWeapon(weaponId: WeaponId): void {
    if (WEAPONS[weaponId]) {
      this.player.weaponId = weaponId;
    }
  }

  public getComboMultiplier(): number {
    if (this.combo <= 1) return 1.0;
    return Math.min(COMBO_SPEC.maxMultiplier, 1.0 + (this.combo - 1) * COMBO_SPEC.step);
  }

  public spawnEnemy(type: EnemyType, x: number, z: number): EnemyState {
    const spec = ENEMY_ARCHETYPES[type];
    const enemy: EnemyState = {
      id: this.nextEntityId++,
      type,
      x,
      z,
      vx: 0,
      vz: 0,
      radius: spec.radius,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      shield: spec.maxShield,
      maxShield: spec.maxShield,
      fireCooldown: spec.fireCooldownSec > 0 ? spec.fireCooldownSec * (0.55 + 0.45 * this.rng.next()) : 0,
      telegraphTimer: 0,
      hitFlashTimer: 0,
      facingAngle: Math.atan2(this.player.z - z, this.player.x - x),
      strafeSign: this.rng.next() < 0.5 ? -1 : 1
    };
    this.resolveArenaAndPillars(enemy);
    this.enemies.push(enemy);
    return enemy;
  }

  private spawnWave(waveNumber: number): void {
    const spec = WAVES[waveNumber - 1];
    if (!spec) return;
    this.wave = spec.wave;
    this.waveElapsedSec = 0;
    this.waveLabel = spec.label;
    this.waveBannerTimer = 2.2;
    this.pendingSpawns = [];
    for (const s of spec.spawns) {
      if (s.delaySec <= 0) {
        this.spawnEnemy(s.type, s.x, s.z);
      } else {
        this.pendingSpawns.push({
          id: this.nextEntityId++,
          type: s.type,
          x: s.x,
          z: s.z,
          triggerAtWaveSec: s.delaySec,
          telegraphStarted: false,
          telegraphRemaining: SPAWN_SPEC.telegraphSec
        });
      }
    }
    this.events.push({ type: 'wave_start', x: this.player.x, z: this.player.z, amount: waveNumber });
  }

  private updatePendingSpawns(dt: number): void {
    if (this.pendingSpawns.length === 0) return;

    this.waveElapsedSec += dt;

    // If arena is momentarily cleared before next reinforcement batch, gently accelerate
    // only down to 1.6s ahead so combat keeps flowing without rushing the whole wave
    if (this.enemies.length === 0) {
      let minTrigger = Infinity;
      for (const ps of this.pendingSpawns) {
        if (!ps.telegraphStarted && ps.triggerAtWaveSec < minTrigger) {
          minTrigger = ps.triggerAtWaveSec;
        }
      }
      if (Number.isFinite(minTrigger) && minTrigger - this.waveElapsedSec > 3.2) {
        const shift = minTrigger - this.waveElapsedSec - 3.2;
        for (const ps of this.pendingSpawns) {
          if (!ps.telegraphStarted) ps.triggerAtWaveSec -= shift;
        }
      }
    }

    const stillPending: PendingSpawnState[] = [];
    for (const ps of this.pendingSpawns) {
      if (!ps.telegraphStarted && this.waveElapsedSec >= ps.triggerAtWaveSec) {
        ps.telegraphStarted = true;
        ps.telegraphRemaining = SPAWN_SPEC.telegraphSec;
        this.events.push({
          type: 'spawn_telegraph',
          x: ps.x,
          z: ps.z,
          enemyType: ps.type,
          color: ENEMY_ARCHETYPES[ps.type].color
        });
      }
      if (ps.telegraphStarted) {
        ps.telegraphRemaining -= dt;
        if (ps.telegraphRemaining <= 0) {
          this.spawnEnemy(ps.type, ps.x, ps.z);
          continue;
        }
      }
      stillPending.push(ps);
    }
    this.pendingSpawns = stillPending;
  }

  public step(input: InputState, dt = FIXED_DT): SimEvent[] {
    this.events = [];
    if (this.phase !== 'playing') {
      return this.events;
    }

    this.tick += 1;
    this.elapsedSec += dt;

    if (this.waveBannerTimer > 0) this.waveBannerTimer = Math.max(0, this.waveBannerTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.combo = 0;
    }

    if (input.weaponSwitch) {
      this.setWeapon(input.weaponSwitch);
    }

    this.updatePendingSpawns(dt);
    this.updatePlayer(input, dt);
    this.updateEnemies(dt);
    this.updateBullets(dt);
    this.updateBeams(dt);
    this.updatePickups(dt);
    this.updateWaveProgression(dt);

    return this.events;
  }

  private hasLineOfSight(x1: number, z1: number, x2: number, z2: number, margin = 0.12): boolean {
    for (const pillar of ARENA_SPEC.pillars) {
      const r = pillar.radius + margin;
      if (pointToSegmentDistSq(pillar.x, pillar.z, x1, z1, x2, z2) < r * r) {
        return false;
      }
    }
    return true;
  }

  private updatePlayer(input: InputState, dt: number): void {
    const p = this.player;
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.contactInvulnTimer = Math.max(0, p.contactInvulnTimer - dt);
    p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);

    let ix = input.moveX;
    let iz = input.moveZ;
    const mag = Math.hypot(ix, iz);
    if (mag > 1e-6) {
      ix /= mag;
      iz /= mag;
    } else {
      ix = 0;
      iz = 0;
    }

    const aimDelta = input.aimDelta ?? 0;
    if (input.aimWorldX !== null && input.aimWorldZ !== null) {
      const dx = input.aimWorldX - p.x;
      const dz = input.aimWorldZ - p.z;
      if (dx * dx + dz * dz > 1e-6) {
        p.aimAngle = Math.atan2(dz, dx);
      }
    } else if (Math.abs(aimDelta) > 1e-6) {
      p.aimAngle += aimDelta * AIM_KEY_TURN_SPEED * dt;
      while (p.aimAngle > Math.PI) p.aimAngle -= Math.PI * 2;
      while (p.aimAngle < -Math.PI) p.aimAngle += Math.PI * 2;
    } else {
      const nearest = this.findNearestEnemy(p.x, p.z);
      if (nearest) {
        p.aimAngle = Math.atan2(nearest.z - p.z, nearest.x - p.x);
      } else if (mag > 1e-6) {
        p.aimAngle = Math.atan2(iz, ix);
      }
    }

    if (input.dashPressed && p.dashCooldown <= 0 && p.dashActiveTimer <= 0) {
      p.dashActiveTimer = PLAYER_SPEC.dashDuration;
      p.dashCooldown = PLAYER_SPEC.dashCooldown;
      if (mag > 1e-6) {
        p.dashDirX = ix;
        p.dashDirZ = iz;
      } else {
        p.dashDirX = Math.cos(p.aimAngle);
        p.dashDirZ = Math.sin(p.aimAngle);
      }
      this.events.push({ type: 'dash', x: p.x, z: p.z, color: '#38bdf8' });
    }

    if (p.dashActiveTimer > 0) {
      p.dashActiveTimer = Math.max(0, p.dashActiveTimer - dt);
      p.vx = p.dashDirX * PLAYER_SPEC.dashSpeed;
      p.vz = p.dashDirZ * PLAYER_SPEC.dashSpeed;
    } else {
      p.vx = ix * PLAYER_SPEC.speed;
      p.vz = iz * PLAYER_SPEC.speed;
    }

    p.invulnerable = p.dashActiveTimer > 0;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    this.resolveArenaAndPillars(p);

    if (input.firing && p.fireCooldown <= 0) {
      this.firePlayerWeapon();
    }
  }

  private firePlayerWeapon(): void {
    const p = this.player;
    const spec = WEAPONS[p.weaponId];
    p.fireCooldown = spec.cooldownSec;

    const dirX = Math.cos(p.aimAngle);
    const dirZ = Math.sin(p.aimAngle);
    const visualMuzzleDist = p.radius + 0.45;
    const muzzleClip = clipRayToArena(p.x, p.z, dirX, dirZ, visualMuzzleDist);
    const visualStartX = muzzleClip.x;
    const visualStartZ = muzzleClip.z;

    if (spec.piercing) {
      // Clip rail beam strictly to arena perimeter wall & max range so it never protrudes outside the arena
      const clipped = clipRayToArena(p.x, p.z, dirX, dirZ, visualMuzzleDist + spec.range);
      this.beams.push({
        id: this.nextEntityId++,
        x1: visualStartX,
        z1: visualStartZ,
        x2: clipped.x,
        z2: clipped.z,
        ttl: 0.38,
        maxTtl: 0.38,
        color: spec.color
      });
      this.events.push({ type: 'shot', x: visualStartX, z: visualStartZ, weaponId: spec.id, color: spec.color });
      if (clipped.hitWall) {
        this.events.push({ type: 'hit', x: clipped.x, z: clipped.z, color: spec.color });
      }

      const hitEnemies: EnemyState[] = [];
      for (const enemy of this.enemies) {
        const hitRadius = enemy.radius + spec.projectileRadius;
        const dSq = pointToSegmentDistSq(enemy.x, enemy.z, p.x, p.z, clipped.x, clipped.z);
        if (dSq <= hitRadius * hitRadius) {
          hitEnemies.push(enemy);
        }
      }
      for (const enemy of hitEnemies) {
        this.damageEnemy(
          enemy,
          spec.damage,
          spec.shieldBonusDamage,
          dirX * spec.knockback,
          dirZ * spec.knockback,
          spec.color
        );
      }
      return;
    }

    const spawnDist = p.radius * 0.65;
    const totalSpreadRad = (spec.spreadDeg * Math.PI) / 180;
    for (let i = 0; i < spec.pellets; i++) {
      let angleOffset = 0;
      if (spec.pellets === 1) {
        angleOffset = (this.rng.next() - 0.5) * totalSpreadRad;
      } else {
        const frac = i / (spec.pellets - 1) - 0.5;
        angleOffset = frac * totalSpreadRad;
      }
      const angle = p.aimAngle + angleOffset;
      const bx = p.x + Math.cos(angle) * spawnDist;
      const bz = p.z + Math.sin(angle) * spawnDist;
      const bvx = Math.cos(angle) * spec.projectileSpeed;
      const bvz = Math.sin(angle) * spec.projectileSpeed;

      let consumed = false;
      for (const pillar of ARENA_SPEC.pillars) {
        const r = pillar.radius + spec.projectileRadius;
        if (pointToSegmentDistSq(pillar.x, pillar.z, p.x, p.z, bx, bz) <= r * r) {
          this.events.push({ type: 'hit', x: bx, z: bz, color: '#38bdf8' });
          consumed = true;
          break;
        }
      }
      if (!consumed) {
        for (const e of this.enemies) {
          const r = e.radius + spec.projectileRadius;
          if (pointToSegmentDistSq(e.x, e.z, p.x, p.z, bx, bz) <= r * r) {
            this.damageEnemy(
              e,
              spec.damage,
              0,
              Math.cos(angle) * spec.knockback,
              Math.sin(angle) * spec.knockback,
              spec.color
            );
            consumed = true;
            break;
          }
        }
      }
      if (consumed) continue;

      this.bullets.push({
        id: this.nextEntityId++,
        owner: 'player',
        weaponId: spec.id,
        x: bx,
        z: bz,
        vx: bvx,
        vz: bvz,
        radius: spec.projectileRadius,
        damage: spec.damage,
        knockback: spec.knockback,
        remainingRange: spec.range,
        color: spec.color
      });
    }
    this.events.push({ type: 'shot', x: visualStartX, z: visualStartZ, weaponId: spec.id, color: spec.color });
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    for (const e of this.enemies) {
      const spec = ENEMY_ARCHETYPES[e.type];
      e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      e.fireCooldown = Math.max(0, e.fireCooldown - dt);

      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const dist = Math.hypot(dx, dz) || 1e-6;
      const dirX = dx / dist;
      const dirZ = dz / dist;
      e.facingAngle = Math.atan2(dz, dx);

      let moveX = 0;
      let moveZ = 0;

      if (e.type === 'chaser') {
        moveX = dirX;
        moveZ = dirZ;
      } else if (e.type === 'turret') {
        if (dist > spec.preferredRange + 1.5) {
          moveX = dirX;
          moveZ = dirZ;
        } else if (dist < spec.preferredRange - 1.5) {
          moveX = -dirX;
          moveZ = -dirZ;
        } else {
          moveX = -dirZ * e.strafeSign * 0.75;
          moveZ = dirX * e.strafeSign * 0.75;
        }
      } else {
        if (dist > spec.preferredRange) {
          moveX = dirX * 0.85 - dirZ * e.strafeSign * 0.35;
          moveZ = dirZ * 0.85 + dirX * e.strafeSign * 0.35;
        } else {
          moveX = -dirZ * e.strafeSign * 0.65;
          moveZ = dirX * e.strafeSign * 0.65;
        }
      }

      for (const pillar of ARENA_SPEC.pillars) {
        const pdx = e.x - pillar.x;
        const pdz = e.z - pillar.z;
        const pDist = Math.hypot(pdx, pdz) || 1e-6;
        const avoidRange = pillar.radius + e.radius + 1.8;
        if (pDist < avoidRange) {
          const push = (avoidRange - pDist) / avoidRange;
          const rnx = pdx / pDist;
          const rnz = pdz / pDist;
          const tnx = -rnz * e.strafeSign;
          const tnz = rnx * e.strafeSign;
          moveX += (rnx * 1.4 + tnx * 1.35) * push;
          moveZ += (rnz * 1.4 + tnz * 1.35) * push;
        }
      }

      const mLen = Math.hypot(moveX, moveZ);
      if (mLen > 1e-6) {
        e.vx = (moveX / mLen) * spec.speed;
        e.vz = (moveZ / mLen) * spec.speed;
      } else {
        e.vx = 0;
        e.vz = 0;
      }

      e.x += e.vx * dt;
      e.z += e.vz * dt;
      this.resolveArenaAndPillars(e);

      const canFireRanged =
        spec.projectileCount > 0 && dist <= RANGED_MAX_FIRE_DIST && this.hasLineOfSight(e.x, e.z, p.x, p.z);

      if (canFireRanged && e.fireCooldown <= TELEGRAPH_LEAD_SEC && e.fireCooldown > 0) {
        e.telegraphTimer = Math.max(e.telegraphTimer, e.fireCooldown);
      } else {
        e.telegraphTimer = Math.max(0, e.telegraphTimer - dt);
      }

      if (canFireRanged && e.fireCooldown <= 0) {
        e.fireCooldown = spec.fireCooldownSec;
        e.telegraphTimer = 0;
        const spreadRad = (spec.spreadDeg * Math.PI) / 180;
        for (let i = 0; i < spec.projectileCount; i++) {
          const frac = spec.projectileCount === 1 ? 0 : i / (spec.projectileCount - 1) - 0.5;
          const angle = e.facingAngle + frac * spreadRad;
          this.bullets.push({
            id: this.nextEntityId++,
            owner: 'enemy',
            x: e.x + Math.cos(angle) * (e.radius + 0.35),
            z: e.z + Math.sin(angle) * (e.radius + 0.35),
            vx: Math.cos(angle) * spec.projectileSpeed,
            vz: Math.sin(angle) * spec.projectileSpeed,
            radius: 0.3,
            damage: spec.projectileDamage,
            knockback: 0,
            remainingRange: 34.0,
            color: spec.color
          });
        }
        this.events.push({ type: 'enemy_shot', x: e.x, z: e.z, enemyType: e.type, color: spec.color });
      }

      const cdx = e.x - p.x;
      const cdz = e.z - p.z;
      const cDist = Math.hypot(cdx, cdz);
      const minContactDist = p.radius + e.radius;
      if (cDist < minContactDist) {
        this.damagePlayer(spec.contactDamage, true);
        if (!p.invulnerable) {
          const nx = cDist > 1e-6 ? cdx / cDist : 1;
          const nz = cDist > 1e-6 ? cdz / cDist : 0;
          e.x = p.x + nx * minContactDist;
          e.z = p.z + nz * minContactDist;
          this.resolveArenaAndPillars(e);
        }
      }
    }

    for (let i = 0; i < this.enemies.length; i++) {
      for (let j = i + 1; j < this.enemies.length; j++) {
        const a = this.enemies[i];
        const b = this.enemies[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz) || 1e-6;
        const minDist = a.radius + b.radius;
        if (dist < minDist) {
          const overlap = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;
          this.resolveArenaAndPillars(a);
          this.resolveArenaAndPillars(b);
        }
      }
    }
  }

  private updateBullets(dt: number): void {
    const alive: BulletState[] = [];
    const p = this.player;

    for (const b of this.bullets) {
      const prevX = b.x;
      const prevZ = b.z;
      const stepX = b.vx * dt;
      const stepZ = b.vz * dt;
      b.x += stepX;
      b.z += stepZ;
      b.remainingRange -= Math.hypot(stepX, stepZ);

      if (
        b.remainingRange <= 0 ||
        Math.abs(b.x) > ARENA_SPEC.halfWidth - 0.1 ||
        Math.abs(b.z) > ARENA_SPEC.halfHeight - 0.1
      ) {
        continue;
      }

      let blockedByPillar = false;
      for (const pillar of ARENA_SPEC.pillars) {
        const r = pillar.radius + b.radius;
        if (pointToSegmentDistSq(pillar.x, pillar.z, prevX, prevZ, b.x, b.z) < r * r) {
          blockedByPillar = true;
          this.events.push({ type: 'hit', x: b.x, z: b.z, color: '#38bdf8' });
          break;
        }
      }
      if (blockedByPillar) continue;

      if (b.owner === 'player') {
        let hit = false;
        for (const e of this.enemies) {
          const r = e.radius + b.radius;
          if (pointToSegmentDistSq(e.x, e.z, prevX, prevZ, b.x, b.z) < r * r) {
            const speed = Math.hypot(b.vx, b.vz) || 1;
            this.damageEnemy(e, b.damage, 0, (b.vx / speed) * b.knockback, (b.vz / speed) * b.knockback, b.color);
            hit = true;
            break;
          }
        }
        if (!hit) alive.push(b);
      } else {
        const r = p.radius + b.radius;
        if (pointToSegmentDistSq(p.x, p.z, prevX, prevZ, b.x, b.z) < r * r) {
          this.damagePlayer(b.damage, false);
          continue;
        }
        alive.push(b);
      }
    }

    this.bullets = alive;
  }

  private updateBeams(dt: number): void {
    for (const beam of this.beams) {
      beam.ttl -= dt;
    }
    this.beams = this.beams.filter((b) => b.ttl > 0);
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    const remaining: PickupState[] = [];
    for (const item of this.pickups) {
      item.ttl -= dt;
      if (item.ttl <= 0) continue;
      const d = Math.hypot(p.x - item.x, p.z - item.z);
      if (d <= p.radius + PICKUP_SPEC.radius && p.hp < p.maxHp) {
        const healed = Math.min(p.maxHp - p.hp, item.heal);
        p.hp = Math.min(p.maxHp, p.hp + item.heal);
        this.events.push({ type: 'pickup', x: item.x, z: item.z, amount: healed, color: '#22c55e' });
        continue;
      }
      remaining.push(item);
    }
    this.pickups = remaining;
  }

  private updateWaveProgression(dt: number): void {
    if (this.enemies.length > 0 || this.pendingSpawns.length > 0) return;

    if (this.wave >= WAVES.length) {
      this.phase = 'victory';
      this.events.push({ type: 'victory', x: this.player.x, z: this.player.z, amount: this.score });
      return;
    }

    if (this.waveTransitionTimer <= 0) {
      this.waveTransitionTimer = SPAWN_SPEC.waveTransitionSec;
      this.waveLabel = `第 ${this.wave} 波肃清 · 下一波即将来袭`;
      this.waveBannerTimer = SPAWN_SPEC.waveTransitionSec;
      this.events.push({ type: 'wave_clear', x: this.player.x, z: this.player.z, amount: this.wave });
    } else {
      this.waveTransitionTimer -= dt;
      if (this.waveTransitionTimer <= 0) {
        this.waveTransitionTimer = 0;
        this.spawnWave(this.wave + 1);
      }
    }
  }

  private damageEnemy(
    enemy: EnemyState,
    baseDamage: number,
    shieldBonus: number,
    kbX: number,
    kbZ: number,
    color: string
  ): void {
    if (enemy.hp <= 0) return;
    enemy.hitFlashTimer = 0.12;

    let remainingDamage = baseDamage;
    if (enemy.shield > 0) {
      const shieldDamage = remainingDamage + shieldBonus;
      if (enemy.shield >= shieldDamage) {
        enemy.shield -= shieldDamage;
        remainingDamage = 0;
      } else {
        const ratio = (shieldDamage - enemy.shield) / shieldDamage;
        enemy.shield = 0;
        remainingDamage = Math.ceil(baseDamage * ratio);
      }
    }
    enemy.hp = Math.max(0, enemy.hp - remainingDamage);

    const kbLen = Math.hypot(kbX, kbZ);
    if (kbLen > MAX_SINGLE_HIT_KNOCKBACK) {
      const scale = MAX_SINGLE_HIT_KNOCKBACK / kbLen;
      enemy.x += kbX * scale;
      enemy.z += kbZ * scale;
    } else {
      enemy.x += kbX;
      enemy.z += kbZ;
    }
    this.resolveArenaAndPillars(enemy);

    this.events.push({ type: 'hit', x: enemy.x, z: enemy.z, color });

    if (enemy.hp <= 0) {
      const spec = ENEMY_ARCHETYPES[enemy.type];
      this.kills += 1;
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.comboTimer = COMBO_SPEC.windowSec;
      const gained = Math.round(spec.score * this.getComboMultiplier());
      this.score += gained;

      this.events.push({
        type: 'kill',
        x: enemy.x,
        z: enemy.z,
        enemyType: enemy.type,
        color: spec.color,
        amount: gained
      });

      if (this.rng.next() < spec.dropChance) {
        this.pickups.push({
          id: this.nextEntityId++,
          x: enemy.x,
          z: enemy.z,
          heal: PICKUP_SPEC.healAmount,
          ttl: PICKUP_SPEC.ttlSec
        });
      }

      this.enemies = this.enemies.filter((item) => item.id !== enemy.id);
    }
  }

  public damagePlayer(damage: number, isContact: boolean): boolean {
    const p = this.player;
    if (this.phase !== 'playing') return false;
    if (p.invulnerable) return false;
    if (isContact && p.contactInvulnTimer > 0) return false;

    if (isContact) {
      p.contactInvulnTimer = PLAYER_SPEC.contactDamageCooldown;
    }
    p.hp = Math.max(0, p.hp - damage);
    p.hitFlashTimer = 0.22;
    this.events.push({ type: 'player_hit', x: p.x, z: p.z, amount: damage, color: '#ef4444' });

    if (p.hp <= 0) {
      this.phase = 'gameover';
      this.events.push({ type: 'gameover', x: p.x, z: p.z, amount: this.score });
    }
    return true;
  }

  private resolveArenaAndPillars(body: { x: number; z: number; radius: number }): void {
    const maxX = ARENA_SPEC.halfWidth - body.radius;
    const maxZ = ARENA_SPEC.halfHeight - body.radius;
    body.x = clamp(body.x, -maxX, maxX);
    body.z = clamp(body.z, -maxZ, maxZ);

    for (const pillar of ARENA_SPEC.pillars) {
      const dx = body.x - pillar.x;
      const dz = body.z - pillar.z;
      const dist = Math.hypot(dx, dz);
      const minDist = pillar.radius + body.radius;
      if (dist < minDist) {
        const nx = dist > 1e-6 ? dx / dist : 1;
        const nz = dist > 1e-6 ? dz / dist : 0;
        body.x = pillar.x + nx * minDist;
        body.z = pillar.z + nz * minDist;
      }
    }

    body.x = clamp(body.x, -maxX, maxX);
    body.z = clamp(body.z, -maxZ, maxZ);
  }

  private findNearestEnemy(x: number, z: number): EnemyState | null {
    let best: EnemyState | null = null;
    let bestDistSq = Infinity;
    for (const e of this.enemies) {
      const dSq = (e.x - x) * (e.x - x) + (e.z - z) * (e.z - z);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = e;
      }
    }
    return best;
  }

  public getSnapshot(rendererInfo?: RendererStats): GameSnapshot {
    const p = this.player;
    let playerCount = 0;
    let enemyCount = 0;
    const enemyBullets: GameSnapshot['enemyBullets'] = [];
    for (const b of this.bullets) {
      if (b.owner === 'player') {
        playerCount++;
      } else {
        enemyCount++;
        enemyBullets.push({
          x: Number(b.x.toFixed(2)),
          z: Number(b.z.toFixed(2)),
          vx: Number(b.vx.toFixed(2)),
          vz: Number(b.vz.toFixed(2))
        });
      }
    }

    const spawnTelegraphs = this.pendingSpawns
      .filter((ps) => ps.telegraphStarted)
      .map((ps) => ({
        id: ps.id,
        type: ps.type,
        x: Number(ps.x.toFixed(2)),
        z: Number(ps.z.toFixed(2)),
        remainingSec: Number(Math.max(0, ps.telegraphRemaining).toFixed(2))
      }));

    return {
      phase: this.phase,
      tick: this.tick,
      elapsedSec: Number(this.elapsedSec.toFixed(2)),
      wave: this.wave,
      maxWaves: WAVES.length,
      waveLabel: this.waveLabel,
      waveBannerTimer: Number(this.waveBannerTimer.toFixed(2)),
      waveRemaining: this.enemies.length + this.pendingSpawns.length,
      pendingSpawns: this.pendingSpawns.length,
      score: this.score,
      kills: this.kills,
      combo: this.combo,
      comboMultiplier: this.getComboMultiplier(),
      comboTimer: Number(this.comboTimer.toFixed(2)),
      maxCombo: this.maxCombo,
      player: {
        x: Number(p.x.toFixed(2)),
        z: Number(p.z.toFixed(2)),
        hp: p.hp,
        maxHp: p.maxHp,
        aimAngle: Number(p.aimAngle.toFixed(3)),
        weaponId: p.weaponId,
        dashCooldown: Number(p.dashCooldown.toFixed(2)),
        dashActive: p.dashActiveTimer > 0,
        invulnerable: p.invulnerable
      },
      enemies: this.enemies.map((e) => ({
        id: e.id,
        type: e.type,
        x: Number(e.x.toFixed(2)),
        z: Number(e.z.toFixed(2)),
        hp: e.hp,
        maxHp: e.maxHp,
        shield: e.shield,
        maxShield: e.maxShield
      })),
      spawnTelegraphs,
      pickups: this.pickups.map((item) => ({
        id: item.id,
        x: Number(item.x.toFixed(2)),
        z: Number(item.z.toFixed(2)),
        heal: item.heal
      })),
      bullets: { playerCount, enemyCount, beamCount: this.beams.length },
      enemyBullets,
      renderer: rendererInfo ? { ...rendererInfo } : undefined
    };
  }
}
