import { handleCommand } from './command-flow.js';

async function flushEvents(rt) {
  const pending = rt.events.all();
  if (pending.length === 0) return;
  await rt.api.sendEvents(pending);
  rt.events.clear();
}

function absorb(rt, response) {
  rt.clock.observeServerTime(response.serverTime);
  rt.identity = { ...rt.identity, config: response.config, className: response.config.className };
  rt.identityStore.save(rt.identity);
  rt.revoked = new Set(response.revokedJtis);
  rt.identityStore.saveRevoked(rt.revoked);
}

function forgetIdentity(rt) {
  rt.identityStore.clear();
  rt.identity = null;
  rt.pairing = null;
  rt.revoked = new Set();
  rt.unlockedAt = 0;
  rt.unlockedUntil = 0;
  rt.dispatch('identity_removed');
}

export async function pollStep(rt) {
  try {
    const response = await rt.api.poll(rt.state, rt.unlockedUntil, rt.waitMs);
    absorb(rt, response);
    rt.online = true;
    rt.failures = 0;
    await flushEvents(rt).catch(() => null);
    if (response.command) await handleCommand(rt, response.command);
  } catch (error) {
    if (error.status === 410) return forgetIdentity(rt);
    throw error;
  }
}
