import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const POLL_MS = 500;

export function defaultBrowserCommand(url) {
  const chromium = `chromium --kiosk --incognito --no-first-run --noerrdialogs --disable-infobars ${url}`;
  const firefox = `firefox --kiosk ${url}`;
  return `if command -v chromium >/dev/null 2>&1; then exec ${chromium}; else exec ${firefox}; fi`;
}

export function createKiosk({ stateUrl, command, fetchImpl = fetch, spawnImpl = spawn }) {
  let child = null;
  let timer = null;

  function launch() {
    child = spawnImpl('sh', ['-c', command], { stdio: 'ignore' });
    const mine = child;
    mine.on('exit', () => {
      if (child === mine) child = null;
    });
  }

  function dismiss() {
    if (!child) return;
    child.kill('SIGTERM');
    child = null;
  }

  async function currentScreen() {
    try {
      const response = await fetchImpl(stateUrl);
      return (await response.json()).screen;
    } catch {
      return 'unreachable';
    }
  }

  async function step() {
    const screen = await currentScreen();
    if (screen === 'unlocked') return dismiss();
    if (!child) launch();
  }

  return {
    step,
    isShowing: () => child !== null,
    start() {
      timer = setInterval(step, POLL_MS);
      return step();
    },
    stop() {
      clearInterval(timer);
      dismiss();
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = `http://127.0.0.1:${Number(process.env.UI_PORT) || 8787}`;
  const kiosk = createKiosk({ stateUrl: `${url}/state`, command: process.env.KIOSK_CMD || defaultBrowserCommand(url) });
  kiosk.start();
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      kiosk.stop();
      process.exit(0);
    });
  }
}
