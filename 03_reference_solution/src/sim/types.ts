import type { EnemyType, WeaponId } from '../config/gameData';

export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export interface InputState {
  moveX: number; // -1..1
  moveZ: number; // -1..1
  firing: boolean;
  dashPressed: boolean;
  weaponSwitch: WeaponId | null;
  aimWorldX: number | null;
  aimWorldZ: number | null;
  aimDelta?: number; // -1 (Q CCW) | 0 | 1 (E CW)
}

export interface PlayerState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  hp: number;
  maxHp: number;
  aimAngle: number;
  weaponId: WeaponId;
  fireCooldown: number;
  dashActiveTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirZ: number;
  contactInvulnTimer: number;
  hitFlashTimer: number;
  invulnerable: boolean;
}

export interface EnemyState {
  id: number;
  type: EnemyType;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  fireCooldown: number;
  telegraphTimer: number;
  hitFlashTimer: number;
  facingAngle: number;
  strafeSign: number;
}

export interface PendingSpawnState {
  id: number;
  type: EnemyType;
  x: number;
  z: number;
  triggerAtWaveSec: number;
  telegraphStarted: boolean;
  telegraphRemaining: number;
}

export interface BulletState {
  id: number;
  owner: 'player' | 'enemy';
  weaponId?: WeaponId;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  knockback: number;
  remainingRange: number;
  color: string;
}

export interface BeamEffect {
  id: number;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  ttl: number;
  maxTtl: number;
  color: string;
}

export interface PickupState {
  id: number;
  x: number;
  z: number;
  heal: number;
  ttl: number;
}

export interface SimEvent {
  type:
    | 'shot'
    | 'enemy_shot'
    | 'hit'
    | 'kill'
    | 'dash'
    | 'pickup'
    | 'player_hit'
    | 'spawn_telegraph'
    | 'wave_clear'
    | 'wave_start'
    | 'victory'
    | 'gameover';
  x: number;
  z: number;
  weaponId?: WeaponId;
  enemyType?: EnemyType;
  color?: string;
  amount?: number;
}

export interface RendererStats {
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
}

export interface GameSnapshot {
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
  renderer?: RendererStats;
}
