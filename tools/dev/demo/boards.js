import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDaemon } from '../board-simulator/daemon.js';

export async function waitFor(check, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return true;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return false;
}

export function createUsbBench() {
  const bench = { drives: [], files: new Map() };
  bench.insert = (serial, mountpoint, token) => {
    bench.drives = [{ name: 'sdb', serial, mountpoints: [mountpoint] }];
    bench.files.set(mountpoint, token);
  };
  bench.eject = () => {
    bench.drives = [];
    bench.files.clear();
  };
  return bench;
}

export function startBoard({ apiUrl, index, bench }) {
  const daemon = createDaemon({
    apiUrl,
    dataDir: mkdtempSync(join(tmpdir(), `demo-board-${index}-`)),
    hostname: `tahta-${index + 1}`,
    usbProvider: bench ? () => bench.drives : () => [],
    readKeyFile: bench ? (mountpoint) => bench.files.get(mountpoint) ?? null : () => null,
    waitMs: 8000,
  });
  daemon.start();
  return daemon;
}

export async function pairBoard({ admin, daemon, className }) {
  await waitFor(() => daemon.view().code);
  const paired = await admin.post('/v1/admin/boards/pair', { code: daemon.view().code, className });
  await waitFor(() => daemon.view().screen === 'locked' && daemon.view().online, 20_000);
  return paired.board;
}
