export type WeaponId = 'pulse' | 'scatter' | 'rail';
export type EnemyType = 'chaser' | 'turret' | 'shield_elite';

export interface PillarSpec {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface WeaponSpec {
  slot: 1 | 2 | 3;
  id: WeaponId;
  name: string;
  englishName: string;
  damage: number;
  cooldownSec: number;
  pellets: number;
  spreadDeg: number;
  projectileSpeed: number;
  projectileRadius: number;
  knockback: number;
  piercing: boolean;
  shieldBonusDamage: number;
  range: number;
  color: string;
}

export interface EnemyArchetype {
  type: EnemyType;
  name: string;
  maxHp: number;
  maxShield: number;
  speed: number;
  radius: number;
  contactDamage: number;
  preferredRange: number;
  fireCooldownSec: number;
  projectileDamage: number;
  projectileSpeed: number;
  projectileCount: number;
  spreadDeg: number;
  score: number;
  dropChance: number;
  color: string;
}

export interface WaveSpawn {
  type: EnemyType;
  x: number;
  z: number;
  delaySec: number;
}

export interface WaveSpec {
  wave: number;
  label: string;
  spawns: WaveSpawn[];
}

export const FIXED_DT = 1 / 60;
export const DEFAULT_SEED = 202615574;

export const ARENA_SPEC = {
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

export const PLAYER_SPEC = {
  maxHp: 100,
  speed: 9.2,
  radius: 0.85,
  dashSpeed: 24.0,
  dashDuration: 0.22,
  dashCooldown: 1.8,
  contactDamageCooldown: 0.6
};

export const COMBO_SPEC = {
  windowSec: 4.5,
  step: 0.25,
  maxMultiplier: 3.0
};

export const PICKUP_SPEC = {
  healAmount: 25,
  radius: 1.5,
  ttlSec: 18.0
};

export const SPAWN_SPEC = {
  telegraphSec: 1.0,
  waveTransitionSec: 2.0
};

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  pulse: {
    slot: 1,
    id: 'pulse',
    name: '脉冲步枪',
    englishName: 'Pulse Rifle',
    damage: 22,
    cooldownSec: 0.16,
    pellets: 1,
    spreadDeg: 2.0,
    projectileSpeed: 32.0,
    projectileRadius: 0.28,
    knockback: 0.35,
    piercing: false,
    shieldBonusDamage: 0,
    range: 34.0,
    color: '#38bdf8'
  },
  scatter: {
    slot: 2,
    id: 'scatter',
    name: '散弹冲击炮',
    englishName: 'Scatter Cannon',
    damage: 14,
    cooldownSec: 0.55,
    pellets: 5,
    spreadDeg: 28.0,
    projectileSpeed: 26.0,
    projectileRadius: 0.26,
    knockback: 1.6,
    piercing: false,
    shieldBonusDamage: 0,
    range: 19.0,
    color: '#f59e0b'
  },
  rail: {
    slot: 3,
    id: 'rail',
    name: '穿透激光炮',
    englishName: 'Rail Beam',
    damage: 52,
    cooldownSec: 0.85,
    pellets: 1,
    spreadDeg: 0.0,
    projectileSpeed: 0,
    projectileRadius: 0.45,
    knockback: 1.2,
    piercing: true,
    shieldBonusDamage: 22,
    range: 36.0,
    color: '#a855f7'
  }
};

export const WEAPON_LIST: WeaponSpec[] = [WEAPONS.pulse, WEAPONS.scatter, WEAPONS.rail];

export const ENEMY_ARCHETYPES: Record<EnemyType, EnemyArchetype> = {
  chaser: {
    type: 'chaser',
    name: '追击无人机',
    maxHp: 60,
    maxShield: 0,
    speed: 5.7,
    radius: 0.75,
    contactDamage: 16,
    preferredRange: 0,
    fireCooldownSec: 0,
    projectileDamage: 0,
    projectileSpeed: 0,
    projectileCount: 0,
    spreadDeg: 0,
    score: 100,
    dropChance: 0.2,
    color: '#f97316'
  },
  turret: {
    type: 'turret',
    name: '远程炮台机',
    maxHp: 105,
    maxShield: 0,
    speed: 2.6,
    radius: 0.95,
    contactDamage: 10,
    preferredRange: 11.5,
    fireCooldownSec: 1.45,
    projectileDamage: 14,
    projectileSpeed: 14.5,
    projectileCount: 3,
    spreadDeg: 24.0,
    score: 180,
    dropChance: 0.35,
    color: '#ec4899'
  },
  shield_elite: {
    type: 'shield_elite',
    name: '护盾精英',
    maxHp: 160,
    maxShield: 105,
    speed: 3.9,
    radius: 1.15,
    contactDamage: 18,
    preferredRange: 7.5,
    fireCooldownSec: 1.8,
    projectileDamage: 16,
    projectileSpeed: 13.0,
    projectileCount: 5,
    spreadDeg: 60.0,
    score: 320,
    dropChance: 1.0,
    color: '#eab308'
  }
};

export const WAVES: WaveSpec[] = [
  {
    wave: 1,
    label: '第 1 波：侦察先遣',
    spawns: [
      { type: 'chaser', x: -16, z: -10, delaySec: 0.0 },
      { type: 'chaser', x: 16, z: -10, delaySec: 0.0 },
      { type: 'turret', x: 0, z: -11.5, delaySec: 0.0 },
      { type: 'chaser', x: -16, z: 10, delaySec: 9.0 },
      { type: 'chaser', x: 16, z: 10, delaySec: 9.0 }
    ]
  },
  {
    wave: 2,
    label: '第 2 波：火力压制',
    spawns: [
      { type: 'chaser', x: -17, z: -9, delaySec: 0.0 },
      { type: 'chaser', x: 17, z: -9, delaySec: 0.0 },
      { type: 'turret', x: -13, z: -11, delaySec: 0.0 },
      { type: 'turret', x: 13, z: -11, delaySec: 8.5 },
      { type: 'shield_elite', x: 0, z: -8.0, delaySec: 8.5 },
      { type: 'chaser', x: -17, z: 9, delaySec: 17.5 },
      { type: 'chaser', x: 17, z: 9, delaySec: 17.5 }
    ]
  },
  {
    wave: 3,
    label: '第 3 波：轨道决战',
    spawns: [
      { type: 'chaser', x: -17, z: -11, delaySec: 0.0 },
      { type: 'chaser', x: 17, z: -11, delaySec: 0.0 },
      { type: 'turret', x: -15, z: 0, delaySec: 0.0 },
      { type: 'turret', x: 15, z: 0, delaySec: 0.0 },
      { type: 'chaser', x: -17, z: 11, delaySec: 9.0 },
      { type: 'chaser', x: 17, z: 11, delaySec: 9.0 },
      { type: 'shield_elite', x: -10, z: -8.5, delaySec: 9.0 },
      { type: 'chaser', x: 0, z: -12, delaySec: 18.5 },
      { type: 'turret', x: 0, z: 11.5, delaySec: 18.5 },
      { type: 'shield_elite', x: 10, z: 8.5, delaySec: 18.5 }
    ]
  }
];
