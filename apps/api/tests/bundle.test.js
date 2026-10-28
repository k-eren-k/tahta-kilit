import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { temporaryDirectory } from './helpers.js';

const API_ROOT = join(import.meta.dirname, '..');

describe('Vercel paketi', () => {
  it('kaynakla aynı: api/index.js güncel', () => {
    const output = join(temporaryDirectory(), 'index.js');
    execFileSync('node', [join(API_ROOT, 'src/scripts/bundle.js'), output], { cwd: API_ROOT, stdio: 'ignore' });
    const fresh = readFileSync(output);
    const committed = readFileSync(join(API_ROOT, 'api/index.js'));
    assert.ok(fresh.equals(committed), 'api/index.js eski; "npm run bundle -w @tahta/api" çalıştırın');
  });
});
