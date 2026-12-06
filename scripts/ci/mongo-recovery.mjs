import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createClock, startApp } from '../../apps/api/tests/helpers.js';

const container = process.env.TEST_MONGO_CONTAINER;
if (!container || !process.env.TEST_MONGODB_URI) throw new Error('Disposable MongoDB service required');
const service = await startApp(createClock());
const health = (path) => fetch(service.url + '/v1/health/' + path);
try {
  assert.equal((await health('ready')).status, 200);
  execFileSync('docker', ['pause', container]);
  try {
    const failed = await health('ready');
    assert.equal(failed.status, 503);
    assert.equal((await failed.json()).error.code, 'database_unavailable');
    assert.equal((await health('live')).status, 200);
  } finally {
    execFileSync('docker', ['unpause', container]);
  }
  let recovered = false;
  for (let attempt = 0; attempt < 8 && !recovered; attempt += 1) {
    recovered = (await health('ready')).ok;
    if (!recovered) await new Promise((resolve) => setTimeout(resolve, 300));
  }
  assert.ok(recovered, 'real MongoDB should become ready after an interruption');
  console.log('MongoDB pause, readiness failure, and recovery verified');
} finally {
  await service.close();
}
