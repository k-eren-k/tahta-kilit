import { join } from 'node:path';
import { createBoardApi } from './api.js';
import { createClockGuard } from './clock-guard.js';
import { createEventQueue } from './events.js';
import { createIdentityStore } from './identity.js';
import { STATES, transition } from './machine.js';

export function createRuntime({ apiUrl, dataDir, fetchImpl, systemNow, hostname, usbProvider, readKeyFile, waitMs = 0 }) {
  const clock = createClockGuard({ file: join(dataDir, 'clock.json'), systemNow });
  const identityStore = createIdentityStore(dataDir);
  const rt = {
    state: STATES.BOOT,
    identity: null,
    pairing: null,
    unlockedAt: 0,
    unlockedUntil: 0,
    online: false,
    failures: 0,
    notice: null,
    hostname,
    waitMs,
    clock,
    identityStore,
    events: createEventQueue(dataDir),
    revoked: identityStore.loadRevoked(),
    seenJtis: new Set(),
    usbProvider,
    readKeyFile,
    api: null,
    dispatch(event) {
      rt.state = transition(rt.state, event);
    },
  };
  rt.api = createBoardApi({ baseUrl: apiUrl, fetchImpl, clock, getIdentity: () => rt.identity });
  return rt;
}
