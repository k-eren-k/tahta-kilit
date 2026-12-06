const DEFAULT_ORIGINS = ['http://tauri.localhost', 'https://tauri.localhost', 'tauri://localhost', 'capacitor://localhost', 'http://localhost', 'https://localhost'];

function list(value) {
  return String(value || '').split(',').map((entry) => entry.trim()).filter(Boolean);
}

export function configFromEnv(env = process.env) {
  return {
    mongoUri: env.MONGODB_URI || null,
    mongoDb: env.MONGODB_DB || 'tahtakilit',
    dataFile: env.DATA_FILE || null,
    adminUser: env.ADMIN_USER || 'mudur',
    adminPass: env.ADMIN_PASS || undefined,
    schoolPrivateKey: env.SCHOOL_PRIVATE_KEY || null,
    accessTokenSecret: env.ACCESS_TOKEN_SECRET || null,
    corsOrigins: [...DEFAULT_ORIGINS, ...list(env.CORS_ORIGINS)],
    production: env.NODE_ENV === 'production',
    requireMongo: env.TAHTA_REQUIRE_MONGODB === 'true' || (env.VERCEL === '1' && env.NODE_ENV === 'production'),
  };
}

export function originAllowed(origin, allowed) {
  if (allowed.includes('*') || allowed.includes(origin)) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}
