#!/usr/bin/env node
/**
 * Orbital Vanguard — Cross-Platform One-Click Verification Runner
 * Usage:
 *   node verify.mjs                    # full clean verification (npm ci + Playwright Chromium check/install + typecheck + 28 unit tests + builds + 20-seed balance + 2x E2E)
 *   node verify.mjs --skip-ci          # skip npm ci if dependencies are already installed
 *   node verify.mjs --runs 2           # number of consecutive E2E runs (default: 2)
 *   node verify.mjs --executable <path> # optional explicit Chromium path
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const skipCi = args.includes('--skip-ci');
const exeIdx = args.indexOf('--executable');
const explicitExe = exeIdx >= 0 && args[exeIdx + 1] ? args[exeIdx + 1] : '';
const runsIdx = args.indexOf('--runs');
const e2eRuns = runsIdx >= 0 && args[runsIdx + 1] ? Math.max(1, Number(args[runsIdx + 1]) || 2) : 2;

function runStep(label, cmd, cmdArgs, relCwd) {
  const cwd = path.join(__dirname, relCwd);
  console.log(`\n=== [${label}] (${relCwd || '.'}) ===`);
  let res;
  if (process.platform === 'win32' && (cmd === 'npm' || cmd === 'npx')) {
    res = spawnSync('cmd.exe', ['/d', '/s', '/c', cmd, ...cmdArgs], {
      cwd,
      stdio: 'inherit',
      env: { ...process.env, NO_COLOR: '1' }
    });
  } else {
    res = spawnSync(cmd, cmdArgs, {
      cwd,
      stdio: 'inherit',
      env: { ...process.env, NO_COLOR: '1' }
    });
  }
  if (res.error) {
    console.error(`ERROR [${label}]:`, res.error.message);
    process.exit(1);
  }
  if (res.status !== 0) {
    console.error(`FAILED [${label}] with exit code ${res.status ?? 1}`);
    process.exit(res.status ?? 1);
  }
}

async function ensureManagedChromium() {
  if (explicitExe) {
    console.log(`\n=== [Browser Check] Using explicit executable: ${explicitExe} ===`);
    return;
  }
  const pwIndex = path.join(__dirname, '04_verification', 'node_modules', 'playwright', 'index.mjs');
  if (!fs.existsSync(pwIndex)) {
    console.error('Missing Playwright in 04_verification/node_modules. Run without --skip-ci first.');
    process.exit(1);
  }
  const { chromium } = await import(pathToFileURL(pwIndex).href);
  const expectedPath = chromium.executablePath();
  if (expectedPath && fs.existsSync(expectedPath)) {
    console.log(`\n=== [Browser Check] Official Playwright managed Chromium ready: ${path.basename(path.dirname(path.dirname(expectedPath)))} ===`);
    return;
  }
  console.log(`\n=== [Browser Auto-Install] Official Playwright Chromium missing; installing matching revision ===`);
  const installArgs = ['playwright', 'install', 'chromium'];
  runStep('Playwright install chromium', 'npx', installArgs, '04_verification');
  if (!fs.existsSync(chromium.executablePath())) {
    console.error(
      'Playwright Chromium still missing after install. On minimal Linux containers run: cd 04_verification && npx playwright install --with-deps chromium'
    );
    process.exit(1);
  }
}

async function main() {
  const [majorStr, minorStr] = process.versions.node.split('.');
  const major = Number(majorStr);
  const minor = Number(minorStr);
  const validNode = (major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major >= 23;
  if (!validNode) {
    console.error(`Unsupported Node.js ${process.version}. Use Node ^20.19.0 or >=22.12.0 (avoid Node 21).`);
    process.exit(1);
  }
  console.log(`Node.js ${process.version} (${process.platform}) verified.`);

  if (!skipCi) {
    runStep('Reference npm ci', 'npm', ['ci'], '03_reference_solution');
  }
  runStep('Reference typecheck', 'npm', ['run', 'typecheck'], '03_reference_solution');
  runStep('Reference unit tests', 'npm', ['test'], '03_reference_solution');
  runStep('Reference build', 'npm', ['run', 'build'], '03_reference_solution');

  if (!skipCi) {
    runStep('Starter npm ci', 'npm', ['ci'], '02_starter_and_assets/starter_template');
  }
  runStep('Starter typecheck', 'npm', ['run', 'typecheck'], '02_starter_and_assets/starter_template');
  runStep('Starter build', 'npm', ['run', 'build'], '02_starter_and_assets/starter_template');

  if (!skipCi) {
    runStep('Verification npm ci', 'npm', ['ci'], '04_verification');
  }
  await ensureManagedChromium();

  runStep(
    '20-Seed Fair Balance Benchmark',
    process.execPath,
    ['04_verification/balance_sim.mjs', '--report', '04_verification/balance_report.json'],
    '.'
  );

  const e2eArgs = [
    '04_verification/e2e_playtest.mjs',
    '--serve',
    '--runs',
    String(e2eRuns),
    '--report',
    '04_verification/e2e_report.json'
  ];
  if (explicitExe) {
    e2eArgs.push('--executable', explicitExe);
  }
  runStep(`Playwright SwiftShader E2E (${e2eRuns} consecutive runs)`, process.execPath, e2eArgs, '.');

  console.log('\nALL VERIFICATION STEPS PASSED.');
}

main();
