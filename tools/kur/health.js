const DEFAULT_ATTEMPTS = 20;
const DEFAULT_DELAY_MS = 3000;

export function interpret(status, body) {
  if (status === 200 && body && body.storage === 'mongodb') return { ok: true, message: 'Sunucu çalışıyor (MongoDB bağlı).' };
  if (status === 200) return { ok: false, message: `Sunucu çalışıyor ama MongoDB'ye bağlı değil (${body && body.storage}).` };
  const detail = body && body.error && body.error.detail;
  if (detail) return { ok: false, message: `Sunucu açılamadı: ${detail}` };
  if (status === 401 || status === 403) return { ok: false, message: 'Vercel erişimi engelliyor: Vercel > projeniz > Settings > Deployment Protection bölümünden "Vercel Authentication"ı kapatın.' };
  return { ok: false, message: `Beklenmeyen yanıt (${status}).` };
}

export async function waitForHealth(url, { fetchImpl = fetch, attempts = DEFAULT_ATTEMPTS, delayMs = DEFAULT_DELAY_MS } = {}) {
  let last = { ok: false, message: 'Sunucuya ulaşılamadı.' };
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetchImpl(`${url}/v1/health`, { cache: 'no-store' });
      const body = await response.json().catch(() => null);
      last = interpret(response.status, body);
      if (last.ok) return last;
    } catch {
      last = { ok: false, message: 'Sunucuya ulaşılamadı.' };
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return last;
}
