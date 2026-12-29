#!/usr/bin/env node
/**
 * Orbital Vanguard — Cross-Platform Automated Playwright SwiftShader Playtest Verifier
 * Usage:
 *   node 04_verification/e2e_playtest.mjs --serve --runs 2 --report 04_verification/e2e_report.json
 *   node 04_verification/e2e_playtest.mjs --url http://localhost:4173 --runs 2 --report 04_verification/e2e_report.json
 *
 * Strictly zero cheating: plays exclusively via real keyboard/mouse events and read-only
 * window.__GAME_STATE__ inspection. Verifies BOTH genuine victory (Wave 3, 22 kills) AND
 * genuine gameover (HP 0), plus clean restart after each.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const LOOPBACK_HOST = '127.0.0.1';

function buildLocalUrl(port, capture = false) {
  return `http://${LOOPBACK_HOST}:${port}/${capture ? '?capture=1' : ''}`;
}

function parseArgs(argv) {
  const args = {
    url: '',
    serve: false,
    port: 4173,
    runs: 1,
    executable: process.env.PLAYWRIGHT_EXECUTABLE_PATH || '',
    report: path.join(__dirname, 'e2e_report.json'),
    screenshotsDir: path.join(__dirname, 'screenshots')
  };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--url' && argv[i + 1]) args.url = argv[++i];
    else if (argv[i] === '--serve') args.serve = true;
    else if (argv[i] === '--port' && argv[i + 1]) args.port = Number(argv[++i]);
    else if (argv[i] === '--runs' && argv[i + 1]) args.runs = Math.max(1, Number(argv[++i]) || 1);
    else if (argv[i] === '--executable' && argv[i + 1]) args.executable = argv[++i];
    else if (argv[i] === '--report' && argv[i + 1]) args.report = argv[++i];
    else if (argv[i] === '--screenshots' && argv[i + 1]) args.screenshotsDir = argv[++i];
  }
  if (!args.url && !args.serve) {
    args.url = buildLocalUrl(args.port, true);
  }
  return args;
}

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    const localPkg = path.join(__dirname, 'node_modules', 'playwright', 'index.mjs');
    if (fs.existsSync(localPkg)) {
      return await import(pathToFileURL(localPkg).href);
    }
    throw new Error('Playwright not found. Run `cd 04_verification && npm ci` first.');
  }
}

function findAvailablePort(preferredPort) {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', () => {
      const fallback = net.createServer();
      fallback.unref();
      fallback.on('error', reject);
      fallback.listen(0, LOOPBACK_HOST, () => {
        const addr = fallback.address();
        const port = typeof addr === 'object' && addr ? addr.port : 4174;
        fallback.close(() => resolve(port));
      });
    });
    srv.listen(preferredPort, LOOPBACK_HOST, () => {
      srv.close(() => resolve(preferredPort));
    });
  });
}

async function waitForHttp(url, childProc, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (childProc && childProc.exitCode !== null) {
      throw new Error(`Preview server exited unexpectedly with code ${childProc.exitCode}`);
    }
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for preview server at ${url}`);
}

function startPreviewServer(port) {
  const refDir = path.join(REPO_ROOT, '03_reference_solution');
  const viteBin = path.join(refDir, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!fs.existsSync(viteBin)) {
    throw new Error('Missing Vite binary in 03_reference_solution/node_modules. Run `npm ci && npm run build` first.');
  }
  return spawn(
    process.execPath,
    [viteBin, 'preview', '--host', LOOPBACK_HOST, '--port', String(port), '--strictPort'],
    { cwd: refDir, stdio: ['ignore', 'pipe', 'pipe'] }
  );
}

function stopChildProcess(child) {
  if (!child) return;
  try {
    if (child.exitCode === null) {
      if (process.platform === 'win32' && child.pid) {
        spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        child.kill('SIGTERM');
      }
    }
  } catch {
    // ignore
  }
}

async function launchChromium(chromium, explicitExe) {
  const launchOpts = {
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--no-sandbox'
    ]
  };
  let browserSource = 'playwright_managed';
  if (explicitExe) {
    if (!fs.existsSync(explicitExe)) {
      throw new Error(`Explicit browser executable not found: ${explicitExe}`);
    }
    launchOpts.executablePath = explicitExe;
    browserSource = 'explicit_executable';
  } else {
    const managedPath = chromium.executablePath();
    if (!managedPath || !fs.existsSync(managedPath)) {
      throw new Error(
        `Playwright official managed Chromium not found (expected: ${managedPath}). Install it via: cd 04_verification && npx playwright install chromium`
      );
    }
  }
  const browser = await chromium.launch(launchOpts);
  return {
    browser,
    browserSource,
    browserVersion: browser.version()
  };
}

async function sampleCanvas(page) {
  return page.evaluate(() => {
    const c = document.getElementById('application-canvas') || document.querySelector('canvas');
    if (!c) return { ok: false, reason: 'no canvas', sample: [], uniqueQuantizedColors: 0, width: 0, height: 0 };
    const tmp = document.createElement('canvas');
    tmp.width = 160;
    tmp.height = 90;
    const ctx = tmp.getContext('2d');
    ctx.drawImage(c, 0, 0, 160, 90);
    const data = ctx.getImageData(0, 0, 160, 90).data;
    const colors = new Set();
    const sample = [];
    let sum = 0;
    for (let i = 0; i < data.length; i += 16) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      colors.add(`${r >> 4},${g >> 4},${b >> 4}`);
      sample.push((r >> 2) + ((g >> 2) << 6) + ((b >> 2) << 12));
      sum += r + g + b;
    }
    return {
      ok: colors.size >= 8 && sum > 0,
      uniqueQuantizedColors: colors.size,
      width: c.width,
      height: c.height,
      sample
    };
  });
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngRgba(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) {
    throw new Error(`Invalid PNG file: ${filePath}`);
  }
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  const idatChunks = [];
  let offset = 8;
  while (offset + 12 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType}`);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const out = Buffer.alloc(width * height * 4);
  const prevRow = Buffer.alloc(stride);
  const curRow = Buffer.alloc(stride);
  let pos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[pos++];
    for (let i = 0; i < stride; i++) {
      const x = raw[pos++];
      const a = i >= bpp ? curRow[i - bpp] : 0;
      const b = prevRow[i];
      const c = i >= bpp ? prevRow[i - bpp] : 0;
      let val = x;
      if (filter === 1) val = (x + a) & 0xff;
      else if (filter === 2) val = (x + b) & 0xff;
      else if (filter === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (x + paethPredictor(a, b, c)) & 0xff;
      curRow[i] = val;
    }
    for (let px = 0; px < width; px++) {
      const si = px * bpp;
      const di = (y * width + px) * 4;
      out[di] = curRow[si];
      out[di + 1] = curRow[si + 1];
      out[di + 2] = curRow[si + 2];
      out[di + 3] = bpp === 4 ? curRow[si + 3] : 255;
    }
    curRow.copy(prevRow);
  }
  return { width, height, data: out };
}

function inspectRailDashPng(filePath) {
  const { width, height, data } = decodePngRgba(filePath);
  let borderPurpleOverflow = 0;
  let beamPurplePixels = 0;
  let beamMinX = width;
  let beamMaxX = 0;
  let beamMinY = height;
  let beamMaxY = 0;
  let shieldBrightCyanPixels = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const isPurple = r > 140 && b > 185 && g < 165;
      const isBorder = x < 4 || x >= width - 4 || y < 4 || y >= height - 4;
      if (isBorder && isPurple) borderPurpleOverflow++;

      // Playfield interior excluding top HUD & bottom weapon dock
      if (y >= 95 && y <= height - 115 && x >= 80 && x <= width - 80) {
        // Bright purple/magenta rail beam glow + core
        if (r > 155 && b > 205 && g < 185) {
          beamPurplePixels++;
          if (x < beamMinX) beamMinX = x;
          if (x > beamMaxX) beamMaxX = x;
          if (y < beamMinY) beamMinY = y;
          if (y > beamMaxY) beamMaxY = y;
        }
        // Bright cyan/ice-white dash shield ring & dome
        if (g > 205 && b > 235 && r > 90 && r < 235) {
          shieldBrightCyanPixels++;
        }
      }
    }
  }

  const beamSpanPx =
    beamPurplePixels > 0 ? Math.round(Math.hypot(beamMaxX - beamMinX, beamMaxY - beamMinY)) : 0;

  return {
    beamPurplePixels,
    beamSpanPx,
    shieldBrightCyanPixels,
    borderPurpleOverflow,
    beamVisibleInShot: beamPurplePixels >= 650 && beamSpanPx >= 140,
    shieldVisibleInShot: shieldBrightCyanPixels >= 450,
    noBorderOverflow: borderPurpleOverflow === 0
  };
}

async function inspectEliteFraming(page) {
  return page.evaluate(() => {
    const bar = document.querySelector('.enemy-bar-wrap.elite');
    const dock = document.getElementById('weapon-dock');
    const topCenter = document.getElementById('hud-top-center');
    if (!bar || !dock) return { found: false };
    const br = bar.getBoundingClientRect();
    const dr = dock.getBoundingClientRect();
    const tr = topCenter ? topCenter.getBoundingClientRect() : { bottom: 95 };
    const clearanceAboveWeaponDockPx = Math.round(dr.top - (br.bottom + 115));
    const centeredSafe =
      br.width > 0 &&
      br.left >= 180 &&
      br.right <= window.innerWidth - 180 &&
      br.top >= tr.bottom + 8 &&
      br.bottom + 125 <= dr.top;
    return {
      found: true,
      centeredSafe,
      barRect: {
        left: Math.round(br.left),
        top: Math.round(br.top),
        right: Math.round(br.right),
        bottom: Math.round(br.bottom)
      },
      weaponDockTop: Math.round(dr.top),
      topHudBottom: Math.round(tr.bottom),
      clearanceAboveWeaponDockPx
    };
  });
}

function calcFrameDiffRatio(sampleA, sampleB) {
  if (!sampleA.length || sampleA.length !== sampleB.length) return 0;
  let diff = 0;
  for (let i = 0; i < sampleA.length; i++) {
    if (sampleA[i] !== sampleB[i]) diff++;
  }
  return diff / sampleA.length;
}

async function checkHudNonOverlap(page) {
  return page.evaluate(() => {
    const ids = ['hud-top-left', 'hud-top-center', 'hud-top-right', 'weapon-dock'];
    const rects = ids
      .map((id) => {
        const el = document.getElementById(id);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { id, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      })
      .filter(Boolean);
    const overlaps = [];
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        const hit = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        if (hit) overlaps.push(`${a.id}<->${b.id}`);
      }
    }
    const outOfBounds = rects
      .filter((r) => r.left < 0 || r.top < 0 || r.right > window.innerWidth + 1 || r.bottom > window.innerHeight + 1)
      .map((r) => r.id);
    return { ok: overlaps.length === 0 && outOfBounds.length === 0, overlaps, outOfBounds };
  });
}

async function setMovementKeys(page, currentHeld, desired) {
  for (const key of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) {
    const want = desired.has(key);
    const has = currentHeld.has(key);
    if (want && !has) {
      await page.keyboard.down(key);
      currentHeld.add(key);
    } else if (!want && has) {
      await page.keyboard.up(key);
      currentHeld.delete(key);
    }
  }
}

async function releaseAllKeys(page, currentHeld) {
  for (const key of [...currentHeld]) {
    await page.keyboard.up(key);
    currentHeld.delete(key);
  }
}

function computeFairSteering(s, stepIdx) {
  const p = s.player;
  let tx = 0;
  let tz = 0;
  let danger = false;

  // 1. Predictive dodge against all nearby incoming enemy bullets
  for (const b of s.enemyBullets || []) {
    const rx = p.x - b.x;
    const rz = p.z - b.z;
    const d = Math.hypot(rx, rz);
    if (d < 8.2 && d > 1e-4) {
      const bs = Math.hypot(b.vx, b.vz) || 1;
      const bdx = b.vx / bs;
      const bdz = b.vz / bs;
      const along = rx * bdx + rz * bdz;
      const perp = Math.abs(bdx * rz - bdz * rx);
      if (along > -0.8 && perp < 3.6) {
        const side = bdx * rz - bdz * rx >= 0 ? 1 : -1;
        const w = (8.2 - d) * 2.4;
        tx += (-bdz * side * 0.95 + (rx / d) * 0.45) * w;
        tz += (bdx * side * 0.95 + (rz / d) * 0.45) * w;
        if (d < 3.8 && perp < 1.9) danger = true;
      }
    }
  }

  // 2. Repel from all nearby enemies (prevents getting pinched by multiple chasers/elites in Wave 3)
  let nearestDist = Infinity;
  let near = null;
  for (const e of s.enemies) {
    const rx = p.x - e.x;
    const rz = p.z - e.z;
    const d = Math.hypot(rx, rz);
    if (d < nearestDist) {
      nearestDist = d;
      near = e;
    }
    const safeR = e.type === 'chaser' ? 8.5 : 7.0;
    if (d < safeR && d > 1e-4) {
      const w = (safeR - d) * (e.type === 'chaser' ? 1.35 : 0.9);
      tx += (rx / d) * w;
      tz += (rz / d) * w;
    }
  }
  if (nearestDist < 3.8) danger = true;

  // 3. Smooth pillar avoidance (radial + slight tangent so bot never gets stuck behind pillars)
  const pillars = [
    { x: -9, z: -6 },
    { x: 9, z: -6 },
    { x: -9, z: 6 },
    { x: 9, z: 6 }
  ];
  for (const pil of pillars) {
    const pdx = p.x - pil.x;
    const pdz = p.z - pil.z;
    const pd = Math.hypot(pdx, pdz);
    if (pd < 3.6 && pd > 1e-4) {
      const push = (3.6 - pd) * 2.0;
      tx += (pdx / pd) * push;
      tz += (pdz / pd) * push;
    }
  }

  // 4. Seek health pickup aggressively when injured and not in immediate collision danger
  if (p.hp <= 82 && s.pickups.length > 0 && !danger && nearestDist > 3.8) {
    let best = s.pickups[0];
    let bestD = Infinity;
    for (const item of s.pickups) {
      const d = Math.hypot(item.x - p.x, item.z - p.z);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
    const px = best.x - p.x;
    const pz = best.z - p.z;
    const pd = Math.hypot(px, pz) || 1;
    tx += (px / pd) * 6.5;
    tz += (pz / pd) * 6.5;
  } else if (near) {
    // Wide perimeter kiting orbit around arena center to outrun waves cleanly
    const orbitDir = stepIdx % 160 < 80 ? 1 : -1;
    const dx = p.x - near.x;
    const dz = p.z - near.z;
    const nd = Math.hypot(dx, dz) || 1;
    tx += (-dz / nd) * orbitDir * 2.6 - p.x * 0.16;
    tz += (dx / nd) * orbitDir * 2.6 - p.z * 0.16;
  } else {
    // Recenter smoothly while awaiting next reinforcement batch
    tx -= p.x * 0.45;
    tz -= p.z * 0.45;
  }

  // 5. Soft arena wall repulsion to keep dodge room open
  if (p.x > 14.5) tx -= (p.x - 14.5) * 1.8;
  if (p.x < -14.5) tx += (-14.5 - p.x) * 1.8;
  if (p.z > 9.5) tz -= (p.z - 9.5) * 1.8;
  if (p.z < -9.5) tz += (-9.5 - p.z) * 1.8;

  const desired = new Set();
  if (tx > 0.28) desired.add('KeyD');
  else if (tx < -0.28) desired.add('KeyA');
  if (tz > 0.28) desired.add('KeyS');
  else if (tz < -0.28) desired.add('KeyW');

  const hasShield = s.enemies.some((e) => e.shield > 0);
  const desiredWeapon = nearestDist < 4.2 ? 'scatter' : hasShield ? 'rail' : 'pulse';

  return { desired, desiredWeapon, danger, nearestDist };
}

async function executeSingleRun(browser, targetUrl, shotsAbs, reportDir, runIndex, saveScreenshots) {
  const startedAt = Date.now();
  const checks = [];
  const trajectory = [];
  const screenshots = [];
  const consoleErrors = [];
  const pageErrors = [];
  let fatalError = null;
  let finalSnapshot = null;
  let perfSnapshot = null;
  let victorySummary = null;
  let gameoverSummary = null;

  const record = (id, passed, detail) => {
    checks.push({ id, passed: Boolean(passed), detail });
  };
  const recordTraj = (step, s) => {
    if (!s) return;
    trajectory.push({
      step,
      tick: s.tick,
      elapsedSec: s.elapsedSec,
      phase: s.phase,
      wave: s.wave,
      waveRemaining: s.waveRemaining,
      player: { x: s.player.x, z: s.player.z, hp: s.player.hp, weaponId: s.player.weaponId },
      score: s.score,
      kills: s.kills,
      combo: s.combo,
      activeEnemies: s.enemies.length,
      pendingSpawns: s.pendingSpawns,
      pickups: s.pickups.length
    });
  };
  const takeShot = async (page, filename) => {
    if (!saveScreenshots) return null;
    const outPath = path.join(shotsAbs, filename);
    await page.screenshot({ path: outPath });
    const rel = path.relative(reportDir, outPath).replace(/\\/g, '/');
    if (!screenshots.includes(rel)) screenshots.push(rel);
    return rel;
  };

  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });

  try {
    await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 25000 });
    await page.waitForFunction(() => Boolean(window.__GAME_STATE__), { timeout: 15000 });
    await page.waitForTimeout(350);

    // 1. Title screen, loading hidden, deep-freeze contract & 1280x720 zero overflow
    const titleInfo = await page.evaluate(() => {
      const s = window.__GAME_STATE__;
      const loadingHidden = document.getElementById('loading-overlay')?.classList.contains('hidden') ?? true;
      return {
        state: s,
        loadingHidden,
        deepFrozen: Boolean(
          s &&
            Object.isFrozen(s) &&
            Object.isFrozen(s.player) &&
            Object.isFrozen(s.enemies) &&
            Object.isFrozen(s.bullets) &&
            Object.isFrozen(s.enemyBullets)
        ),
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        scrollHeight: document.documentElement.scrollHeight,
        innerHeight: window.innerHeight
      };
    });
    recordTraj('title', titleInfo.state);
    record(
      'E2E-01_title_layout_and_freeze',
      titleInfo.state.phase === 'title' &&
        titleInfo.loadingHidden &&
        titleInfo.state.renderer?.engine === 'playcanvas' &&
        titleInfo.deepFrozen &&
        titleInfo.scrollWidth <= titleInfo.innerWidth &&
        titleInfo.scrollHeight <= titleInfo.innerHeight,
      {
        phase: titleInfo.state.phase,
        loadingHidden: titleInfo.loadingHidden,
        engine: titleInfo.state.renderer?.engine,
        deepFrozen: titleInfo.deepFrozen,
        viewport: `${titleInfo.innerWidth}x${titleInfo.innerHeight}`,
        scroll: `${titleInfo.scrollWidth}x${titleInfo.scrollHeight}`
      }
    );
    await takeShot(page, '01_title.png');

    // Start Mission -> Wave 1 (5 waveRemaining = 3 active + 2 staggered)
    const startBtn = (await page.$('#start-btn')) ? '#start-btn' : 'button:has-text("START")';
    await page.click(startBtn);
    await page.waitForFunction(() => window.__GAME_STATE__?.phase === 'playing', { timeout: 10000 });
    await page.waitForTimeout(180);
    const startState = await page.evaluate(() => window.__GAME_STATE__);
    recordTraj('wave1_start', startState);

    // 2. Responsive viewports & HUD non-overlap check while HUD is visible
    const responsiveResults = [];
    for (const vp of [
      { width: 1280, height: 720 },
      { width: 1024, height: 768 },
      { width: 800, height: 600 }
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(140);
      const dims = await page.evaluate(() => ({
        iw: window.innerWidth,
        ih: window.innerHeight,
        sw: document.documentElement.scrollWidth,
        sh: document.documentElement.scrollHeight
      }));
      const hudCheck = await checkHudNonOverlap(page);
      responsiveResults.push({
        viewport: `${dims.iw}x${dims.ih}`,
        scroll: `${dims.sw}x${dims.sh}`,
        noOverflow: dims.sw <= dims.iw && dims.sh <= dims.ih,
        hudNoOverlap: hudCheck.ok,
        overlaps: hudCheck.overlaps
      });
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(160);
    record(
      'E2E-02_responsive_and_hud_no_overlap',
      responsiveResults.every((r) => r.noOverflow && r.hudNoOverlap),
      { tested: responsiveResults }
    );

    // 3. Wave 1 initial state + Pause (KeyP) / Resume (Escape) tick freeze
    await page.keyboard.press('KeyP');
    await page.waitForFunction(() => window.__GAME_STATE__?.phase === 'paused', { timeout: 5000 });
    const pausedTick = await page.evaluate(() => window.__GAME_STATE__.tick);
    await page.waitForTimeout(180);
    const pausedTickLater = await page.evaluate(() => window.__GAME_STATE__.tick);
    await takeShot(page, '07_pause_overlay.png');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__GAME_STATE__?.phase === 'playing', { timeout: 5000 });

    record(
      'E2E-03_start_wave1_and_pause',
      startState.phase === 'playing' &&
        startState.wave === 1 &&
        startState.waveRemaining === 5 &&
        startState.enemies.length === 3 &&
        startState.pendingSpawns === 2 &&
        startState.player.hp === 100 &&
        pausedTick === pausedTickLater,
      {
        wave: startState.wave,
        activeEnemies: startState.enemies.length,
        pendingSpawns: startState.pendingSpawns,
        waveRemaining: startState.waveRemaining,
        hp: startState.player.hp,
        pausedFrozen: pausedTick === pausedTickLater
      }
    );

    // 4 & 5. WebGL non-solid + frame-diff + mouse projection + stationary-mouse-during-move + Q/E + mouse relock
    const frameA = await sampleCanvas(page);
    const posBefore = await page.evaluate(() => ({
      x: window.__GAME_STATE__.player.x,
      z: window.__GAME_STATE__.player.z
    }));

    await page.mouse.move(960, 240);
    await page.waitForTimeout(100);
    const aimRightUp = await page.evaluate(() => window.__GAME_STATE__.player.aimAngle);

    await page.mouse.move(320, 480);
    await page.waitForTimeout(100);
    const aimLeftDown = await page.evaluate(() => window.__GAME_STATE__.player.aimAngle);

    // Hold mouse at right side while strafing right — angle must stay pointing toward cursor (+X half-plane), never flip 180 deg!
    await page.mouse.move(1020, 360);
    await page.mouse.down({ button: 'left' });
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(650);
    const frameB = await sampleCanvas(page);
    await takeShot(page, '02_combat_pulse.png');
    const aimDuringMove = await page.evaluate(() => window.__GAME_STATE__.player.aimAngle);
    await page.keyboard.up('KeyD');
    await page.mouse.up({ button: 'left' });

    // Q/E manual rotation and subsequent mouse movement recovery
    await page.keyboard.down('KeyE');
    await page.waitForTimeout(220);
    await page.keyboard.up('KeyE');
    const aimAfterQE = await page.evaluate(() => window.__GAME_STATE__.player.aimAngle);
    await page.mouse.move(300, 200);
    await page.waitForTimeout(100);
    const aimAfterMouseRelock = await page.evaluate(() => window.__GAME_STATE__.player.aimAngle);

    const afterMove = await page.evaluate(() => window.__GAME_STATE__);
    recordTraj('after_mouse_qe_move', afterMove);
    const movedDist = Math.hypot(afterMove.player.x - posBefore.x, afterMove.player.z - posBefore.z);
    const frameDiffPct = Number((calcFrameDiffRatio(frameA.sample, frameB.sample) * 100).toFixed(2));
    const mouseDeltaRad = Math.abs(aimLeftDown - aimRightUp);
    const noFlipWhileMovingRight = Math.cos(aimDuringMove) > 0.2;
    const mouseRelocked = Math.abs(aimAfterMouseRelock - aimAfterQE) > 0.2;

    record(
      'E2E-04_webgl_non_solid_and_frame_diff',
      frameB.ok && frameDiffPct > 1.0,
      {
        uniqueQuantizedColors: frameB.uniqueQuantizedColors,
        frameDiffPct,
        width: frameB.width,
        height: frameB.height
      }
    );
    record(
      'E2E-05_movement_mouse_and_qe_aim',
      movedDist > 2.0 && mouseDeltaRad > 0.4 && noFlipWhileMovingRight && mouseRelocked,
      {
        movedDist: Number(movedDist.toFixed(2)),
        mouseDeltaRad: Number(mouseDeltaRad.toFixed(3)),
        aimDuringMove,
        noFlipWhileMovingRight,
        aimAfterQE,
        aimAfterMouseRelock,
        mouseRelocked
      }
    );

    // 6. Weapon switching (2 -> scatter, 3 -> rail), HUD click focus guard, and same-frame Rail + Dash capture
    await page.click('#mute-btn');
    const muteAfterClick = await page.textContent('#mute-btn');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(60);
    const muteAfterEnter = await page.textContent('#mute-btn');
    await page.click('#mute-btn'); // unmute back

    await page.keyboard.press('Digit2');
    await page.waitForFunction(() => window.__GAME_STATE__?.player.weaponId === 'scatter', { timeout: 5000 });
    const w2 = await page.evaluate(() => window.__GAME_STATE__.player.weaponId);

    // Capture 03_rail_dash.png with BOTH rail beam AND dash shield visually verified in the saved PNG
    await page.keyboard.press('Digit3');
    await page.waitForFunction(() => window.__GAME_STATE__?.player.weaponId === 'rail', { timeout: 5000 });
    let railDashState = null;
    let railShotCheck = {
      beamPurplePixels: 0,
      beamSpanPx: 0,
      shieldBrightCyanPixels: 0,
      borderPurpleOverflow: 0,
      beamVisibleInShot: false,
      shieldVisibleInShot: false,
      noBorderOverflow: true
    };
    const shot03Path = path.join(shotsAbs, '03_rail_dash.png');

    for (let attempt = 1; attempt <= 3; attempt++) {
      // Wait for rail cooldown & dash cooldown to be completely ready
      await page.waitForFunction(
        () => window.__GAME_STATE__?.player.dashCooldown <= 0.01 && !window.__GAME_STATE__?.player.dashActive,
        { timeout: 4500 }
      );
      await page.waitForTimeout(attempt === 1 ? 320 : 120);
      // Aim across open upper-right arena deck so rail beam spans clearly inside walls
      await page.mouse.move(1020, 210);
      await page.waitForTimeout(45);
      await page.keyboard.down('KeyA');
      await Promise.all([page.keyboard.down('KeyJ'), page.keyboard.press('Space')]);
      await page.waitForFunction(
        () => Boolean(window.__GAME_STATE__?.player.dashActive && window.__GAME_STATE__?.bullets?.beamCount > 0),
        { timeout: 3000 }
      );
      // Record state & capture immediately while both dash shield (220ms) & rail beam (380ms) are active
      railDashState = await page.evaluate(() => window.__GAME_STATE__);
      await page.screenshot({ path: shot03Path });
      await page.keyboard.up('KeyJ');
      await page.keyboard.up('KeyA');
      if (saveScreenshots) {
        const rel = path.relative(reportDir, shot03Path).replace(/\\/g, '/');
        if (!screenshots.includes(rel)) screenshots.push(rel);
      }
      railShotCheck = inspectRailDashPng(shot03Path);
      if (railShotCheck.beamVisibleInShot && railShotCheck.shieldVisibleInShot && railShotCheck.noBorderOverflow) {
        break;
      }
    }
    // Release mouse aim lock so subsequent keyboard auto-aim combat works cleanly
    await page.keyboard.press('KeyQ');
    recordTraj('rail_and_dash', railDashState);

    record(
      'E2E-06_weapons_dash_and_focus_guard',
      w2 === 'scatter' &&
        railDashState.player.weaponId === 'rail' &&
        (railDashState.player.invulnerable || railDashState.player.dashCooldown > 0) &&
        muteAfterClick === muteAfterEnter &&
        railShotCheck.beamVisibleInShot &&
        railShotCheck.shieldVisibleInShot &&
        railShotCheck.noBorderOverflow,
      {
        weapon2Seen: w2,
        weapon3Seen: railDashState.player.weaponId,
        dashActive: railDashState.player.dashActive,
        invulnerable: railDashState.player.invulnerable,
        dashCooldown: railDashState.player.dashCooldown,
        muteFocusGuardPassed: muteAfterClick === muteAfterEnter,
        railShotVisual: railShotCheck
      }
    );

    // 7 & 8. Fair scripted kiting to clear all 3 waves (22 kills) -> genuine VICTORY + restart verification
    const heldKeys = new Set();
    await page.keyboard.down('KeyJ');
    let sawWave2Elite = false;
    let sawPickup = false;
    let capturedEliteShot = false;
    let eliteShotHasPickup = false;
    let eliteShotMeta = null;
    let wave2Logged = false;
    let wave3Logged = false;
    let stepIdx = 0;

    const victoryDeadline = Date.now() + 115000;
    while (Date.now() < victoryDeadline) {
      const s = await page.evaluate(() => window.__GAME_STATE__);
      if (s.phase !== 'playing') break;

      if (s.wave === 2 && !wave2Logged) {
        wave2Logged = true;
        recordTraj('wave2_start', s);
      }
      if (s.wave === 3 && !wave3Logged) {
        wave3Logged = true;
        recordTraj('wave3_start', s);
      }
      if (s.pickups.length > 0) sawPickup = true;

      const steer = computeFairSteering(s, stepIdx);
      const elite = s.enemies.find((e) => e.type === 'shield_elite');
      if (s.wave >= 2 && elite) {
        sawWave2Elite = true;
        // Prefer Wave 2 capture so 04_wave2_elite.png shows WAVE 2 / 3 with elite cleanly framed above weapon dock
        const needInitial = !capturedEliteShot && s.waveBannerTimer <= 0.6;
        const visiblePickup = s.pickups.find((pk) => Math.abs(pk.x) <= 15 && pk.z >= -10 && pk.z <= 5.5);
        const needPickupUpgrade =
          s.wave === 2 && !eliteShotHasPickup && !steer.danger && Boolean(visiblePickup) && s.waveBannerTimer <= 0.6;
        if ((needInitial && !steer.danger) || needPickupUpgrade) {
          const framing = await inspectEliteFraming(page);
          const playerCentered = Math.abs(s.player.x) <= 14 && s.player.z >= -10 && s.player.z <= 5.5;
          const eliteSafeInFrame = framing.found && framing.centeredSafe;
          if (playerCentered && eliteSafeInFrame) {
            await takeShot(page, '04_wave2_elite.png');
            capturedEliteShot = true;
            if (visiblePickup) eliteShotHasPickup = true;
            eliteShotMeta = {
              wave: s.wave,
              playerPos: { x: s.player.x, z: s.player.z },
              elitePos: { x: elite.x, z: elite.z, hp: elite.hp, shield: elite.shield },
              eliteFraming: framing,
              pickupsVisible: s.pickups.length,
              hasPickupInShot: Boolean(visiblePickup)
            };
            recordTraj(visiblePickup ? 'wave2_elite_pickup_shot' : 'wave2_elite_shot', s);
          }
        }
      }

      await setMovementKeys(page, heldKeys, steer.desired);

      if (s.player.weaponId !== steer.desiredWeapon) {
        const keyMap = { pulse: 'Digit1', scatter: 'Digit2', rail: 'Digit3' };
        await page.keyboard.press(keyMap[steer.desiredWeapon]);
      }
      if (steer.danger && s.player.dashCooldown <= 0) {
        await page.keyboard.press('Space');
      }

      if (stepIdx % 25 === 0) {
        recordTraj(`combat_step_${stepIdx}`, s);
      }

      await page.waitForTimeout(38);
      stepIdx++;
    }

    await page.keyboard.up('KeyJ');
    await releaseAllKeys(page, heldKeys);

    const afterVictoryRun = await page.evaluate(() => window.__GAME_STATE__);
    perfSnapshot = afterVictoryRun.renderer || null;
    recordTraj(`victory_run_end_${afterVictoryRun.phase}`, afterVictoryRun);

    if (!capturedEliteShot) {
      await takeShot(page, '04_wave2_elite.png');
    }

    record(
      'E2E-07_wave2_elite_and_pickup_visual',
      sawWave2Elite && capturedEliteShot && sawPickup && Boolean(eliteShotMeta?.eliteFraming?.centeredSafe),
      {
        sawWave2Elite,
        capturedEliteShot,
        sawPickup,
        eliteShotMeta
      }
    );

    const reachedVictory =
      afterVictoryRun.phase === 'victory' &&
      afterVictoryRun.wave === 3 &&
      afterVictoryRun.kills === 22;

    if (reachedVictory) {
      await page.waitForTimeout(180);
      await takeShot(page, '05_victory_result.png');
    }

    let victoryRestartClean = false;
    if (afterVictoryRun.phase === 'victory' || afterVictoryRun.phase === 'gameover') {
      await page.click('#restart-btn');
      await page.waitForFunction(
        () =>
          window.__GAME_STATE__?.phase === 'playing' &&
          window.__GAME_STATE__?.wave === 1 &&
          window.__GAME_STATE__?.score === 0 &&
          window.__GAME_STATE__?.kills === 0 &&
          window.__GAME_STATE__?.player.hp === 100,
        { timeout: 8000 }
      );
      await page.waitForTimeout(160);
      const afterRestart = await page.evaluate(() => window.__GAME_STATE__);
      recordTraj('after_victory_restart', afterRestart);
      victoryRestartClean =
        afterRestart.phase === 'playing' &&
        afterRestart.wave === 1 &&
        afterRestart.waveRemaining === 5 &&
        afterRestart.score === 0 &&
        afterRestart.kills === 0 &&
        afterRestart.player.hp === 100;
    }

    victorySummary = {
      phase: afterVictoryRun.phase,
      wave: afterVictoryRun.wave,
      kills: afterVictoryRun.kills,
      score: afterVictoryRun.score,
      remainingHp: afterVictoryRun.player.hp,
      elapsedSec: afterVictoryRun.elapsedSec,
      restartClean: victoryRestartClean
    };

    record(
      'E2E-08_real_victory_and_restart',
      reachedVictory && victoryRestartClean,
      victorySummary
    );

    // 9. Separate genuine GAMEOVER verification (fight first for real kills/score, then fall in combat) + KeyR restart
    let reachedGameover = false;
    let gameoverRestartClean = false;
    const goDeadline = Date.now() + 45000;
    let goStep = 0;
    let firingActive = true;
    await page.keyboard.down('KeyJ');
    while (Date.now() < goDeadline) {
      const s = await page.evaluate(() => window.__GAME_STATE__);
      if (s.phase === 'gameover') break;

      // Fight legitimately until at least 3 kills (>=300 score) are earned so gameover reflects a real match,
      // then stop firing/dashing and take fatal enemy fire & contact damage naturally.
      const earnedCombatStats = s.kills >= 3 && s.score >= 300;
      if (earnedCombatStats && firingActive) {
        firingActive = false;
        await page.keyboard.up('KeyJ');
      }

      if (!earnedCombatStats) {
        const steer = computeFairSteering(s, goStep);
        await setMovementKeys(page, heldKeys, steer.desired);
        if (s.player.weaponId !== steer.desiredWeapon) {
          const keyMap = { pulse: 'Digit1', scatter: 'Digit2', rail: 'Digit3' };
          await page.keyboard.press(keyMap[steer.desiredWeapon]);
        }
        if (steer.danger && s.player.dashCooldown <= 0) {
          await page.keyboard.press('Space');
        }
        await page.waitForTimeout(45);
      } else {
        const desired = new Set();
        if (s.enemies.length > 0) {
          const target = s.enemies.find((e) => e.type === 'chaser') || s.enemies[0];
          if (target.x - s.player.x > 0.25) desired.add('KeyD');
          else if (target.x - s.player.x < -0.25) desired.add('KeyA');
          if (target.z - s.player.z > 0.25) desired.add('KeyS');
          else if (target.z - s.player.z < -0.25) desired.add('KeyW');
        }
        await setMovementKeys(page, heldKeys, desired);
        await page.waitForTimeout(110);
      }
      goStep++;
    }
    if (firingActive) await page.keyboard.up('KeyJ');
    await releaseAllKeys(page, heldKeys);

    const goState = await page.evaluate(() => window.__GAME_STATE__);
    reachedGameover =
      goState.phase === 'gameover' &&
      goState.player.hp === 0 &&
      goState.kills >= 2 &&
      goState.score >= 200 &&
      goState.elapsedSec >= 6.0;
    if (goState.phase === 'gameover') {
      await page.waitForTimeout(180);
      await takeShot(page, '06_gameover_result.png');
      recordTraj('real_gameover', goState);
      await page.keyboard.press('KeyR');
      await page.waitForFunction(
        () =>
          window.__GAME_STATE__?.phase === 'playing' &&
          window.__GAME_STATE__?.wave === 1 &&
          window.__GAME_STATE__?.player.hp === 100 &&
          window.__GAME_STATE__?.score === 0,
        { timeout: 8000 }
      );
      await page.waitForTimeout(140);
      const afterGoRestart = await page.evaluate(() => window.__GAME_STATE__);
      recordTraj('after_gameover_restart', afterGoRestart);
      gameoverRestartClean =
        afterGoRestart.phase === 'playing' &&
        afterGoRestart.wave === 1 &&
        afterGoRestart.waveRemaining === 5 &&
        afterGoRestart.player.hp === 100 &&
        afterGoRestart.score === 0;
    }

    gameoverSummary = {
      phase: goState.phase,
      hp: goState.player.hp,
      kills: goState.kills,
      score: goState.score,
      maxCombo: goState.maxCombo,
      elapsedSec: goState.elapsedSec,
      restartClean: gameoverRestartClean
    };

    record(
      'E2E-09_real_gameover_and_restart',
      reachedGameover && gameoverRestartClean,
      gameoverSummary
    );

    finalSnapshot = await page.evaluate(() => window.__GAME_STATE__);
    const perf = perfSnapshot || finalSnapshot.renderer;

    record(
      'E2E-10_perf_metrics_recorded',
      Boolean(perf && perf.sampleFrames >= 30 && perf.avgFps > 0 && perf.peakEntityCount > 0),
      {
        note: 'SwiftShader CPU software rendering (not native GPU)',
        avgFps: perf?.avgFps ?? 0,
        minFps: perf?.minFps ?? 0,
        p95FrameMs: perf?.p95FrameMs ?? 0,
        sampleFrames: perf?.sampleFrames ?? 0,
        peakEntityCount: perf?.peakEntityCount ?? 0,
        dpr: perf?.dpr ?? 1,
        preserveDrawingBuffer: perf?.preserveDrawingBuffer ?? false
      }
    );

    record('E2E-11_trajectory_recorded', trajectory.length >= 10, { sampleCount: trajectory.length });

    record(
      'E2E-12_zero_runtime_errors',
      consoleErrors.length === 0 && pageErrors.length === 0,
      { consoleErrors, pageErrors }
    );
  } catch (err) {
    fatalError = err instanceof Error ? err.message : String(err);
    record('E2E-FATAL', false, { error: fatalError });
  } finally {
    await context.close().catch(() => undefined);
  }

  const passedCount = checks.filter((c) => c.passed).length;
  return {
    runIndex,
    ok: !fatalError && checks.length === 12 && passedCount === checks.length,
    durationSec: Number(((Date.now() - startedAt) / 1000).toFixed(2)),
    summary: { passed: passedCount, total: checks.length },
    victorySummary,
    gameoverSummary,
    perf: perfSnapshot,
    fatalError,
    checks,
    trajectory,
    finalSnapshot,
    screenshots
  };
}

async function run() {
  const args = parseArgs(process.argv);
  const reportAbs = path.resolve(args.report);
  const shotsAbs = path.resolve(args.screenshotsDir);
  const reportDir = path.dirname(reportAbs);
  fs.mkdirSync(shotsAbs, { recursive: true });
  fs.mkdirSync(reportDir, { recursive: true });

  // Always purge old PNGs before starting so stale screenshots can never impersonate current-run evidence
  for (const f of fs.readdirSync(shotsAbs)) {
    if (f.endsWith('.png')) fs.unlinkSync(path.join(shotsAbs, f));
  }

  let browser = null;
  let previewProc = null;
  let browserSource = 'unknown';
  let browserVersion = 'unknown';
  let fatalError = null;
  const runs = [];
  const startedAt = Date.now();

  try {
    let targetUrl = args.url;
    if (args.serve) {
      const port = await findAvailablePort(args.port);
      targetUrl = buildLocalUrl(port, true);
      args.url = targetUrl;
      previewProc = startPreviewServer(port);
      await waitForHttp(targetUrl, previewProc, 15000);
    } else {
      if (!targetUrl.includes('capture=')) {
        targetUrl += (targetUrl.includes('?') ? '&' : '?') + 'capture=1';
      }
      await waitForHttp(targetUrl, null, 15000);
    }

    const { chromium } = await loadPlaywright();
    const launched = await launchChromium(chromium, args.executable);
    browser = launched.browser;
    browserSource = launched.browserSource;
    browserVersion = launched.browserVersion;

    for (let i = 1; i <= args.runs; i++) {
      // Save screenshots on the final run (clean directory right before final run)
      const saveShots = i === args.runs;
      const runResult = await executeSingleRun(browser, targetUrl, shotsAbs, reportDir, i, saveShots);
      runs.push(runResult);
      console.log(`=== E2E Run ${i}/${args.runs}: ${runResult.ok ? 'PASS' : 'FAIL'} (${runResult.summary.passed}/${runResult.summary.total}, ${runResult.durationSec}s) ===`);
      for (const c of runResult.checks) {
        console.log(`  ${c.passed ? 'PASS' : 'FAIL'} ${c.id}:`, JSON.stringify(c.detail));
      }
    }
  } catch (err) {
    fatalError = err instanceof Error ? err.message : String(err);
    console.error('E2E_FATAL:', fatalError);
  } finally {
    if (browser) {
      await browser.close().catch(() => undefined);
    }
    stopChildProcess(previewProc);

    const lastRun = runs[runs.length - 1] || null;
    const allPassed = !fatalError && runs.length === args.runs && runs.every((r) => r.ok);
    const actualShots = fs
      .readdirSync(shotsAbs)
      .filter((f) => f.endsWith('.png'))
      .sort()
      .map((f) => path.relative(reportDir, path.join(shotsAbs, f)).replace(/\\/g, '/'));

    const report = {
      ok: allPassed,
      url: args.url,
      timestamp: new Date().toISOString(),
      totalDurationSec: Number(((Date.now() - startedAt) / 1000).toFixed(2)),
      consecutiveRunsRequested: args.runs,
      consecutiveRunsPassed: runs.filter((r) => r.ok).length,
      environment: {
        node: process.version,
        platform: process.platform,
        viewport: '1280x720',
        webglBackend: 'swiftshader (CPU software rendering — not native GPU)',
        browserSource,
        browserVersion
      },
      summary: lastRun ? lastRun.summary : { passed: 0, total: 12 },
      fatalError,
      runs: runs.map((r) => ({
        runIndex: r.runIndex,
        ok: r.ok,
        durationSec: r.durationSec,
        summary: r.summary,
        victorySummary: r.victorySummary,
        gameoverSummary: r.gameoverSummary,
        perf: r.perf,
        fatalError: r.fatalError,
        checks: r.checks
      })),
      checks: lastRun ? lastRun.checks : [],
      trajectory: lastRun ? lastRun.trajectory : [],
      finalSnapshot: lastRun ? lastRun.finalSnapshot : null,
      screenshots: actualShots
    };

    fs.writeFileSync(reportAbs, JSON.stringify(report, null, 2) + '\n', 'utf-8');
    if (!allPassed) {
      process.exitCode = 1;
    }
  }
}

run();
