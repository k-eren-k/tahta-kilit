import { createDaemon } from './daemon.js';
import { createUiServer } from './ui-server.js';

const apiUrl = (process.env.API_URL || 'http://localhost:3000').replace(/\/+$/, '');
const dataDir = process.env.DATA_DIR || './data-board';
const port = Number(process.env.UI_PORT) || 8787;

const daemon = createDaemon({ apiUrl, dataDir });
const uiServer = createUiServer({ daemon });

uiServer.listen(port, '127.0.0.1', () => {
  daemon.start();
  console.log(`Tahta servisi başladı (arayüz http://127.0.0.1:${port}, API ${apiUrl})`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    daemon.stop();
    uiServer.close(() => process.exit(0));
  });
}
