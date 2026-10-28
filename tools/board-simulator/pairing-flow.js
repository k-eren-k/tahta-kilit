export async function pairingStep(rt) {
  if (!rt.identity) rt.identity = rt.identityStore.load() || rt.identityStore.createKeys();
  if (!rt.pairing) {
    const started = await rt.api.pairingStart(rt.identity.publicKey, rt.hostname);
    rt.clock.observeServerTime(started.serverTime);
    rt.pairing = { id: started.pairingId, code: started.code, expiresAt: started.expiresAt };
  }
  const status = await rt.api.pairingStatus(rt.pairing.id);
  rt.online = true;
  rt.failures = 0;
  if (status.status === 'expired') {
    rt.pairing = null;
    return;
  }
  if (status.status !== 'approved') return;
  rt.identity = {
    publicKey: rt.identity.publicKey,
    privateKey: rt.identity.privateKey,
    boardId: status.boardId,
    className: status.className,
    config: status.config,
  };
  rt.identityStore.save(rt.identity);
  rt.pairing = null;
  rt.dispatch('paired');
}
