const TIMEOUT_MS = 30_000;
let counter = 0;
const waiting = new Map();

window.__tahtaUsb = (id, body) => {
  const resolve = waiting.get(id);
  if (!resolve) return;
  waiting.delete(id);
  resolve(body);
};

export function flashSupported() {
  return typeof window.TahtaUsb === 'object' && window.TahtaUsb !== null;
}

function call(start) {
  counter += 1;
  const id = `u${counter}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      resolve({ error: 'timeout' });
    }, TIMEOUT_MS);
    waiting.set(id, (body) => {
      clearTimeout(timer);
      resolve(body);
    });
    try { start(id); } catch (error) {
      clearTimeout(timer);
      waiting.delete(id);
      reject(error);
    }
  });
}

export async function listDrives() {
  const body = await call((id) => window.TahtaUsb.list(id));
  if (body.error) throw Object.assign(new Error(body.error), { code: body.error });
  return Array.isArray(body.drives) ? body.drives : [];
}

export function writeKey(driveId, token) {
  return call((id) => window.TahtaUsb.write(id, driveId, token));
}
