#!/usr/bin/env node
/**
 * Orbital Vanguard — Reproducible 20-Seed Fair-Input Balance & Strategy Benchmark
 * Usage:
 *   node 04_verification/balance_sim.mjs [--report 04_verification/balance_report.json]
 *
 * Strictly zero cheating: bots only send legal InputState (WASD, fire, dash, weaponSwitch)
 * and never mutate player HP, enemy HP, waves, or RNG.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const REF_DIR = path.join(REPO_ROOT, '03_reference_solution');

const SEEDS = [
  202601, 202602, 202603, 202604, 202605,
  202606, 202607, 202608, 202609, 202610,
  202611, 202612, 202613, 202614, 202615,
  202616, 202617, 202618, 202619, 202620
];

function parseArgs(argv) {
  let report = path.join(__dirname, 'balance_report.json');
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--report' && argv[i + 1]) report = argv[++i];
  }
  return { report: path.resolve(report) };
}

function loadSimModule() {
  const require = createRequire(import.meta.url);
  const esbuildPath = path.join(REF_DIR, 'node_modules', 'esbuild');
  const esbuild = require(esbuildPath);
  const entry = path.join(REF_DIR, 'src', 'sim', 'world.ts');
  const out = esbuild.buildSync({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node'
  });
  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', out.outputFiles[0].text);
  fn(mod.exports, require, mod);
  return mod.exports;
}

function median(nums) {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function round1(n) {
  return Number(n.toFixed(1));
}

function runStrategy(GameWorld, seed, strategyName) {
  const w = new GameWorld(seed);
  w.startNewRun(seed);
  const FIXED_DT = 1 / 60;
  const MAX_TICKS = 60 * 140; // 140s safety cap
  let ticks = 0;
  let pickupsCollected = 0;
  let dashesUsed = 0;
  const weaponSwitches = new Set(['pulse']);

  while (w.phase === 'playing' && ticks < MAX_TICKS) {
    const p = w.player;
    let mx = 0;
    let mz = 0;
    let dashPressed = false;
    let weaponSwitch = null;

    if (strategyName === 'skilled_kiter') {
      let danger = false;
      // Dodge incoming enemy bullets using predictive perpendicular/away vector
      for (const b of w.bullets) {
        if (b.owner !== 'enemy') continue;
        const rx = p.x - b.x;
        const rz = p.z - b.z;
        const d = Math.hypot(rx, rz);
        if (d < 5.6 && d > 1e-4) {
          const bSpeed = Math.hypot(b.vx, b.vz) || 1;
          const bdx = b.vx / bSpeed;
          const bdz = b.vz / bSpeed;
          const approach = rx * bdx + rz * bdz;
          if (approach > -0.5) {
            // Lateral dodge perpendicular to bullet velocity + slight retreat
            const cross = bdx * rz - bdz * rx;
            const side = cross >= 0 ? 1 : -1;
            const px = -bdz * side;
            const pz = bdx * side;
            const weight = (5.6 - d) * 1.45;
            mx += (px * 0.8 + (rx / d) * 0.45) * weight;
            mz += (pz * 0.8 + (rz / d) * 0.45) * weight;
            if (d < 2.2) danger = true;
          }
        }
      }

      // Grab health pickup if hurt and safe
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
        // Drift gently near center while awaiting reinforcement telegraph
        mx -= p.x * 0.25;
        mz -= p.z * 0.25;
      }

      const nearestDist = w.enemies.reduce(
        (best, e) => Math.min(best, Math.hypot(e.x - p.x, e.z - p.z)),
        Infinity
      );
      const hasShielded = w.enemies.some((e) => e.shield > 0);
      const targetWeapon = hasShielded ? 'rail' : nearestDist < 5.2 ? 'scatter' : 'pulse';
      if (p.weaponId !== targetWeapon) {
        weaponSwitch = targetWeapon;
        weaponSwitches.add(targetWeapon);
      }
      dashPressed = danger && p.dashCooldown <= 0;
    } else if (strategyName === 'stand_still_pulse') {
      // Stationary player firing pulse rifle only, never dodging or dashing
      mx = 0;
      mz = 0;
    } else if (strategyName === 'circle_pulse_only') {
      // Blind circular strafe with pulse rifle only, no bullet dodging, no weapon switching, no dash
      const theta = ticks * 0.03;
      mx = Math.cos(theta);
      mz = Math.sin(theta);
    } else if (strategyName === 'scatter_only_no_dash') {
      // Uses only scatter cannon without dash or bullet dodge
      if (p.weaponId !== 'scatter') weaponSwitch = 'scatter';
      if (w.enemies.length > 0) {
        const near = w.enemies[0];
        mx = near.x - p.x;
        mz = near.z - p.z;
      }
    }

    const evs = w.step(
      {
        moveX: mx,
        moveZ: mz,
        firing: w.enemies.length > 0,
        dashPressed,
        weaponSwitch,
        aimWorldX: null,
        aimWorldZ: null,
        aimDelta: 0
      },
      FIXED_DT
    );
    for (const ev of evs) {
      if (ev.type === 'pickup') pickupsCollected++;
      if (ev.type === 'dash') dashesUsed++;
    }
    ticks++;
  }

  return {
    seed,
    phase: w.phase,
    wave: w.wave,
    deathWave: w.phase === 'gameover' ? w.wave : null,
    kills: w.kills,
    score: w.score,
    remainingHp: w.player.hp,
    pickupsCollected,
    dashesUsed,
    weaponsUsed: [...weaponSwitches],
    durationSec: round1(ticks * FIXED_DT)
  };
}

function summarize(runs) {
  const wins = runs.filter((r) => r.phase === 'victory');
  const losses = runs.filter((r) => r.phase !== 'victory');
  const durations = runs.map((r) => r.durationSec);
  const winDurations = wins.map((r) => r.durationSec);
  const winHps = wins.map((r) => r.remainingHp);
  const deathWaves = {};
  for (const l of losses) {
    const k = `wave_${l.wave}`;
    deathWaves[k] = (deathWaves[k] || 0) + 1;
  }
  return {
    totalRuns: runs.length,
    wins: wins.length,
    losses: losses.length,
    winRatePct: round1((wins.length / runs.length) * 100),
    avgDurationSec: round1(durations.reduce((a, b) => a + b, 0) / durations.length),
    medianDurationSec: round1(median(durations)),
    minDurationSec: Math.min(...durations),
    maxDurationSec: Math.max(...durations),
    winAvgDurationSec: winDurations.length
      ? round1(winDurations.reduce((a, b) => a + b, 0) / winDurations.length)
      : 0,
    winMedianDurationSec: winDurations.length ? round1(median(winDurations)) : 0,
    winHpDistribution: winHps.length
      ? {
          min: Math.min(...winHps),
          median: round1(median(winHps)),
          avg: round1(winHps.reduce((a, b) => a + b, 0) / winHps.length),
          max: Math.max(...winHps)
        }
      : { min: 0, median: 0, avg: 0, max: 0 },
    avgScore: Math.round(runs.reduce((a, r) => a + r.score, 0) / runs.length),
    lossDeathWaves: deathWaves
  };
}

function main() {
  const { report: reportPath } = parseArgs(process.argv);
  const { GameWorld } = loadSimModule();

  const skilledRuns = SEEDS.map((s) => runStrategy(GameWorld, s, 'skilled_kiter'));
  const skilledSummary = summarize(skilledRuns);

  const weakStrategies = {};
  for (const strat of ['stand_still_pulse', 'circle_pulse_only', 'scatter_only_no_dash']) {
    const runs = SEEDS.map((s) => runStrategy(GameWorld, s, strat));
    weakStrategies[strat] = {
      summary: summarize(runs),
      runs
    };
  }

  const targetChecks = {
    seedsAtLeast20: SEEDS.length >= 20,
    skilledWinRateIn70to90: skilledSummary.winRatePct >= 70 && skilledSummary.winRatePct <= 90,
    skilledDurationIn45to70:
      skilledSummary.winAvgDurationSec >= 45 &&
      skilledSummary.winAvgDurationSec <= 70 &&
      skilledSummary.winMedianDurationSec >= 45 &&
      skilledSummary.winMedianDurationSec <= 70,
    noWave1InstantDeaths: (skilledSummary.lossDeathWaves.wave_1 || 0) === 0,
    weakStrategiesClearlyWeaker:
      weakStrategies.stand_still_pulse.summary.winRatePct <= 25 &&
      weakStrategies.circle_pulse_only.summary.winRatePct <= 40 &&
      weakStrategies.scatter_only_no_dash.summary.winRatePct <= 40
  };

  const ok = Object.values(targetChecks).every(Boolean);
  const payload = {
    ok,
    timestamp: new Date().toISOString(),
    node: process.version,
    seeds: SEEDS,
    targetChecks,
    skilledStrategy: {
      name: 'skilled_kiter',
      description: 'Legal input only: predictive bullet dodge + kiting + pickup seek + weapon switching + reactive dash',
      summary: skilledSummary,
      runs: skilledRuns
    },
    weakStrategyBaselines: {
      stand_still_pulse: weakStrategies.stand_still_pulse.summary,
      circle_pulse_only: weakStrategies.circle_pulse_only.summary,
      scatter_only_no_dash: weakStrategies.scatter_only_no_dash.summary
    }
  };

  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');

  console.log('BALANCE_TARGET_CHECKS:', JSON.stringify(targetChecks));
  console.log('SKILLED_SUMMARY:', JSON.stringify(skilledSummary));
  console.log('WEAK_BASELINES:', JSON.stringify(payload.weakStrategyBaselines));
  if (!ok) {
    process.exitCode = 1;
  }
}

main();
