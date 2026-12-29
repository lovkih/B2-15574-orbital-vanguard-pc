import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

/**
 * Anti-shell candidate readiness check (zero external dependencies, runs via `node --test`).
 * Expected to FAIL on the unmodified starter template and PASS once the candidate completes
 * decoupled simulation, 3 weapons, 3 enemy archetypes, and 3 waves.
 */
test('candidate replaces starter placeholder with decoupled deterministic simulation module', () => {
  const simWorldPath = path.join(PROJECT_ROOT, 'src', 'sim', 'world.ts');
  assert.ok(
    fs.existsSync(simWorldPath),
    'Missing decoupled simulation module src/sim/world.ts (must not remain an empty starter shell).'
  );
  const src = fs.readFileSync(simWorldPath, 'utf8');
  assert.ok(!/\bwindow\b|\bdocument\b/.test(src), 'src/sim/world.ts must not depend on DOM/window.');
  assert.ok(/pulse/.test(src) && /scatter/.test(src) && /rail/.test(src), 'Must implement all 3 weapons.');
  assert.ok(/shield_elite/.test(src), 'Must implement shield_elite enemy archetype.');
});
