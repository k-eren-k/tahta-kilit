import { spawnSync } from 'node:child_process';

export function run(command, args, { cwd, input, env, inherit = false } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    input,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    shell: process.platform === 'win32',
    stdio: inherit ? 'inherit' : ['pipe', 'pipe', 'pipe'],
  });
  return { ok: result.status === 0, status: result.status, stdout: result.stdout || '', output: `${result.stdout || ''}${result.stderr || ''}` };
}
