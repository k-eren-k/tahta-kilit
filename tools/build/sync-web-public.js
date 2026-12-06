import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..', '..');
const PAIRS = [
  ['apps/teacher-panel/dist', 'apps/api/public/ogretmen'],
  ['apps/admin-panel/dist', 'apps/api/public/idare'],
];

for (const [src, dest] of PAIRS) {
  const target = resolve(ROOT, dest);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  cpSync(resolve(ROOT, src), target, { recursive: true });
}
