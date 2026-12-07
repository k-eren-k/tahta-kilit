import { hostname as systemHostname } from 'node:os';
import { listUsbDrives } from '@tahta/protocol/drives.js';
import { createRuntime } from './runtime.js';
import { lockNow, NEVER_MS } from './lock-actions.js';
import { submitCode } from './command-flow.js';
import { pairingStep } from './pairing-flow.js';
import { pollStep } from './poll-flow.js';
import { createUsbStep, defaultReadKeyFile } from './usb-flow.js';
import { shouldAutoLock } from './schedule.js';
import { nextDelayMs } from './pacing.js';

const LOCAL_TICK_MS = 1000;

function bootStep(rt) {
  rt.state = 'boot';
  rt.unlockedAt = 0;
  rt.unlockedUntil = 0;
  rt.identity = rt.identityStore.load();
  rt.dispatch(rt.identity && rt.identity.boardId ? 'identity_present' : 'identity_missing');
}

function expiryStep(rt) {
  rt.clock.touch();
  if (rt.notice && rt.clock.now() >= rt.notice.until) rt.notice = null;
  if (rt.state !== 'unlocked') return;
  const nowMs = rt.clock.now();
  const config = rt.identity && rt.identity.config;
  const expired = nowMs >= rt.unlockedUntil || !rt.clock.trusted() || shouldAutoLock(config, rt.unlockedAt, nowMs);
  if (expired) lockNow(rt);
}

function describe(rt) {
  const screen = rt.state === 'unlocked' ? 'unlocked' : rt.state === 'pairing' ? 'pairing' : 'locked';
  return {
    screen,
    code: rt.pairing ? rt.pairing.code : null,
    className: rt.identity && rt.identity.className ? rt.identity.className : '',
    online: rt.online,
    notice: rt.notice ? rt.notice.kind : null,
    unlockedUntil: rt.state === 'unlocked' && rt.unlockedUntil < NEVER_MS ? rt.unlockedUntil : null,
  };
}

export function createDaemon({
  apiUrl,
  dataDir,
  fetchImpl = fetch,
  systemNow = Date.now,
  hostname = systemHostname(),
  usbProvider = listUsbDrives,
  readKeyFile = defaultReadKeyFile,
  waitMs = 0,
}) {
  const rt = createRuntime({ apiUrl, dataDir, fetchImpl, systemNow, hostname, usbProvider, readKeyFile, waitMs });
  const usbStep = createUsbStep();
  let running = false;
  const timers = new Set();

  async function networkStep() {
    if (rt.state === 'boot') return bootStep(rt);
    if (rt.state === 'pairing') return pairingStep(rt);
    return pollStep(rt);
  }

  async function safeNetworkStep() {
    try {
      await networkStep();
    } catch {
      rt.online = false;
      rt.failures += 1;
    }
  }

  function localStep() {
    try {
      usbStep(rt);
      expiryStep(rt);
    } catch {
      lockNow(rt);
    }
  }

  async function networkLoop() {
    while (running) {
      const stateBefore = rt.state;
      await safeNetworkStep();
      const delay = rt.state === stateBefore ? nextDelayMs(rt) : 0;
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          timers.delete(timer);
          resolve();
        }, delay);
        timers.add(timer);
      });
    }
  }

  return {
    runtime: rt,
    view: () => describe(rt),
    networkStep: safeNetworkStep,
    submitCode: (code) => submitCode(rt, code),
    localStep,
    bootStep: () => bootStep(rt),
    lock: () => lockNow(rt),
    start() {
      running = true;
      bootStep(rt);
      timers.add(setInterval(localStep, LOCAL_TICK_MS));
      networkLoop();
    },
    stop() {
      running = false;
      timers.forEach((timer) => {
        clearTimeout(timer);
        clearInterval(timer);
      });
      timers.clear();
    },
  };
}
