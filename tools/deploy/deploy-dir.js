import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PACKAGE = { name: 'tahta-kilit-api', private: true, type: 'module', engines: { node: '22.x' } };

export function prepareDeployDir(root) {
  const source = join(root, 'apps', 'api');
  const target = join(root, '.vercel-deploy');
  rmSync(target, { recursive: true, force: true });
  mkdirSync(join(target, 'api'), { recursive: true });
  cpSync(join(source, 'api', 'index.js'), join(target, 'api', 'index.js'));
  cpSync(join(source, 'public'), join(target, 'public'), { recursive: true });
  cpSync(join(source, 'vercel.json'), join(target, 'vercel.json'));
  writeFileSync(join(target, 'package.json'), `${JSON.stringify(PACKAGE, null, 2)}\n`);
  return target;
}
