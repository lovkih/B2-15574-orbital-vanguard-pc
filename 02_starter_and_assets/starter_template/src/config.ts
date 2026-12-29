export type WeaponId = 'pulse' | 'scatter' | 'rail';
export type EnemyType = 'chaser' | 'turret' | 'shield_elite';
export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export const FIXED_DT = 1 / 60;

export interface PillarSpec {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface InputState {
  moveX: number;
  moveZ: number;
  firing: boolean;
  dashPressed: boolean;
  weaponSwitch: WeaponId | null;
  aimWorldX: number | null;
  aimWorldZ: number | null;
  aimDelta: number;
}

export interface WeaponSpec {
  slot: 1 | 2 | 3;
  id: WeaponId;
  name: string;
  damage: number;
  cooldownSec: number;
  pellets: number;
  spreadDeg: number;
  projectileSpeed: number;
  knockback: number;
  piercing: boolean;
  shieldBonusDamage: number;
  range: number;
  color: string;
}

export interface EnemyArchetype {
  type: EnemyType;
  maxHp: number;
  maxShield: number;
  speed: number;
  radius: number;
  contactDamage: number;
  preferredRange: number;
  fireCooldownSec: number;
  projectileCount: number;
  spreadDeg: number;
  score: number;
  dropChance: number;
  color: string;
}

/**
 * Core arena dimensions synchronized with ../weapons_waves.json.
 * Candidates should align all weapon, enemy, and staggered wave tables with weapons_waves.json.
 */
export const ARENA_CONFIG = {
  width: 44,
  height: 32,
  halfWidth: 22,
  halfHeight: 16,
  pillars: [
    { id: 'nw', x: -9, z: -6, radius: 1.25, height: 2.6 },
    { id: 'ne', x: 9, z: -6, radius: 1.25, height: 2.6 },
    { id: 'sw', x: -9, z: 6, radius: 1.25, height: 2.6 },
    { id: 'se', x: 9, z: 6, radius: 1.25, height: 2.6 }
  ] as PillarSpec[]
};

/**
 * Read-only deep-frozen observation contract expected on window.__GAME_STATE__
 * (see 01_prompt/game_design_spec.md section 3.3).
 */
export interface StarterGameStateContract {
  phase: GamePhase;
  tick: number;
  elapsedSec: number;
  wave: number;
  maxWaves: number;
  waveLabel: string;
  waveBannerTimer: number;
  waveRemaining: number;
  pendingSpawns: number;
  score: number;
  kills: number;
  combo: number;
  comboMultiplier: number;
  comboTimer: number;
  maxCombo: number;
  player: {
    x: number;
    z: number;
    hp: number;
    maxHp: number;
    aimAngle: number;
    weaponId: WeaponId;
    dashCooldown: number;
    dashActive: boolean;
    invulnerable: boolean;
  };
  enemies: Array<{
    id: number;
    type: EnemyType;
    x: number;
    z: number;
    hp: number;
    maxHp: number;
    shield: number;
    maxShield: number;
  }>;
  spawnTelegraphs: Array<{
    id: number;
    type: EnemyType;
    x: number;
    z: number;
    remainingSec: number;
  }>;
  pickups: Array<{
    id: number;
    x: number;
    z: number;
    heal: number;
  }>;
  bullets: {
    playerCount: number;
    enemyCount: number;
    beamCount: number;
  };
  enemyBullets: Array<{
    x: number;
    z: number;
    vx: number;
    vz: number;
  }>;
  renderer?: {
    engine: 'playcanvas';
    canvasWidth: number;
    canvasHeight: number;
    entityCount: number;
    peakEntityCount: number;
    dpr: number;
    preserveDrawingBuffer: boolean;
    avgFps: number;
    minFps: number;
    p95FrameMs: number;
    sampleFrames: number;
  };
}
