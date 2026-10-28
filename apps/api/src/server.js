import { createApp } from './app.js';
import { configFromEnv } from './config.js';

const port = Number(process.env.PORT) || 3000;
const config = configFromEnv();
const app = await createApp(config);

if (app.seed.generatedPassword) {
  console.log(`Yönetici kullanıcı adı: ${config.adminUser}`);
  console.log(`Geçici parola (ilk girişte değiştirilecek): ${app.seed.generatedPassword}`);
}

app.server.listen(port, () => console.log(`TahtaKilit API http://localhost:${port} adresinde çalışıyor (${app.db.kind})`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => app.close().then(() => process.exit(0)));
}
