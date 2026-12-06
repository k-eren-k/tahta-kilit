const DEFAULT_ATTEMPTS = 20;
const DEFAULT_DELAY_MS = 3000;

export function interpret(status, body) {
  if (status === 200 && body?.ok === true && body.storage === 'mongodb' && typeof body.dbLatencyMs === 'number') {
    return { ok: true, message: 'Sunucu çalışıyor (MongoDB hazır).' };
  }
  if (status === 200) return { ok: false, message: 'MongoDB hazır olma yanıtı doğrulanamadı.' };
  const { code, requestId } = body?.error || {};
  if (code === 'database_unavailable' || code === 'startup_failed') {
    return { ok: false, message: `Sunucu hazır değil (${code}).${requestId ? ` İstek ${requestId}` : ''}` };
  }
  if (status === 401 || status === 403) return { ok: false, message: `Hazır olma isteği reddedildi (HTTP ${status}). Ağ ve dağıtım erişim kayıtlarını kontrol edin.` };
  return { ok: false, message: `Beklenmeyen yanıt (${status}).` };
}

export async function waitForHealth(url, { fetchImpl = fetch, attempts = DEFAULT_ATTEMPTS, delayMs = DEFAULT_DELAY_MS } = {}) {
  let last = { ok: false, message: 'Sunucuya ulaşılamadı.' };
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetchImpl(`${url}/v1/health/ready`, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
      const body = await response.json().catch(() => null);
      last = interpret(response.status, body);
      if (last.ok) return last;
    } catch {
      last = { ok: false, message: 'Sunucuya ulaşılamadı.' };
    }
    if (attempt + 1 < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return last;
}
