import { evaluateToken } from '@tahta/protocol/token-rules.js';
import { lockNow, setNotice, unlockOpen } from './lock-actions.js';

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
  if (payload.typ === 'unlock') unlockOpen(rt);
  else if (payload.typ === 'lock') lockNow(rt);
}

function decide(rt, command) {
  const result = evaluateToken(command.token, buildContext(rt, [command.type]));
  const replayed = result.ok && rt.seenJtis.has(result.payload.jti);
  const accepted = result.ok && !replayed;
  if (accepted) {
    rt.seenJtis.add(result.payload.jti);
    apply(rt, result.payload);
  }
  return { accepted, reason: replayed ? 'replayed' : result.reason || '' };
}

export async function handleCommand(rt, command) {
  const { accepted, reason } = decide(rt, command);
  await rt.api.acknowledge(command.id, accepted, reason).catch(() => null);
}

export async function submitCode(rt, code) {
  if (!rt.identity || !rt.identity.boardId || rt.state === 'pairing' || rt.state === 'boot') return false;
  try {
    const removal = code.length === 8;
    const response = await (removal ? rt.api.submitRemoval(code) : rt.api.submitCode(code));
    if (response.command.type === (removal ? 'uninstall' : 'unlock') && decide(rt, response.command).accepted) {
      if (removal) await rt.api.acknowledge(response.command.id, true, '');
      if (removal && rt.onUninstall) rt.onUninstall();
      return true;
    }
    setNotice(rt, 'code_wrong');
  } catch (error) {
    setNotice(rt, error.code === 'code_blocked' ? 'code_blocked' : 'code_wrong');
  }
  return false;
}
