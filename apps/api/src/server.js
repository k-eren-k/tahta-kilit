import { createApp } from './app.js';
import { configFromEnv } from './config.js';

const port = Number(process.env.PORT) || 3000;
const config = configFromEnv();
let shuttingDown = false;

process.on('uncaughtException', (error) => {
  console.error('Beklenmeyen hata yakalandı, sunucu çalışmaya devam ediyor:', error);
});

process.on('unhandledRejection', (reason) => {
  console.error('İşlenmeyen söz reddi yakalandı, sunucu çalışmaya devam ediyor:', reason);
});

const app = await createApp(config);
app.server.keepAliveTimeout = 65_000;
app.server.headersTimeout = 66_000;

if (app.seed.generatedPassword) {
  console.log(`Yönetici kullanıcı adı: ${config.adminUser}`);
  console.log(`Geçici parola (ilk girişte değiştirilecek): ${app.seed.generatedPassword}`);
}

function listenNow() {
  if (shuttingDown || app.server.listening) return;
  try {
    app.server.listen(port, () => console.log(`TahtaKilit API http://localhost:${port} adresinde çalışıyor (${app.db.kind})`));
  } catch (error) {
    console.error('Dinleme hatası, yeniden denenecek:', error);
    setTimeout(listenNow, 2000);
  }
}

app.server.on('close', () => {
  if (!shuttingDown) setTimeout(listenNow, 1000);
});

setInterval(() => {
  if (shuttingDown) return;
  if (!app.server.listening) listenNow();
  app.db.schools.count({}).catch(() => null);
}, 30_000).unref();

setInterval(() => {
  if (shuttingDown || !app.server.listening) return;
  const address = app.server.address();
  const activePort = address && typeof address === 'object' ? address.port : port;
  fetch(`http://127.0.0.1:${activePort}/v1/health`).catch(() => null);
}, 240_000).unref();

listenNow();

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    shuttingDown = true;
    app.close().then(() => process.exit(0));
  });
}
