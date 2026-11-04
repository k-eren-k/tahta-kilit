import { evaluateToken } from '@tahta/protocol/token-rules.js';
import { lockNow, unlockFor, unlockIndefinitely } from './lock-actions.js';

function buildContext(rt, allowedTypes) {
  return {
    allowedTypes,
    publicKeys: rt.identity.config.signingKeys,
    nowSeconds: Math.floor(rt.clock.now() / 1000),
    boardId: rt.identity.boardId,
    revokedJtis: rt.revoked,
    clockTrusted: rt.clock.trusted(),
  };
}

function apply(rt, payload) {
  if (payload.typ === 'unlock' && payload.dur != null) unlockFor(rt, payload.dur);
  else if (payload.typ === 'unlock') unlockIndefinitely(rt);
  else lockNow(rt);
}

export async function handleCommand(rt, command) {
  const result = evaluateToken(command.token, buildContext(rt, [command.type]));
  const replayed = result.ok && rt.seenJtis.has(result.payload.jti);
  const accepted = result.ok && !replayed;
  if (accepted) {
    rt.seenJtis.add(result.payload.jti);
    apply(rt, result.payload);
  }
  const reason = replayed ? 'replayed' : result.reason || '';
  await rt.api.acknowledge(command.id, accepted, reason).catch(() => null);
}
