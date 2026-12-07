export const STATES = { BOOT: 'boot', PAIRING: 'pairing', LOCKED: 'locked', UNLOCKED: 'unlocked' };

const TABLE = {
  boot: { identity_missing: 'pairing', identity_present: 'locked' },
  pairing: { paired: 'locked' },
  locked: { unlock: 'unlocked', identity_removed: 'pairing' },
  unlocked: { unlock: 'unlocked', lock: 'locked', expired: 'locked', identity_removed: 'pairing' },
};

export function transition(state, event) {
  return (TABLE[state] && TABLE[state][event]) || state;
}
