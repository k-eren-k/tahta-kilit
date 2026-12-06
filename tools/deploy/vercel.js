export function parseUsername(stdout) {
  const lines = String(stdout || '').split('\n').map((line) => line.trim()).filter(Boolean);
  const last = lines.at(-1) || '';
  return /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(last) ? last : '';
}

export function createVercel(run, directory, scope = '') {
  const scoped = scope ? ['--scope', scope] : [];
  const call = (args, options = {}) => run('npx', ['--yes', 'vercel@latest', ...args, ...scoped], { cwd: directory, ...options });
  return {
    loggedIn: () => call(['whoami']).ok,
    username: () => parseUsername(run('npx', ['--yes', 'vercel@latest', 'whoami'], { cwd: directory }).stdout),
    login: () => call(['login'], { inherit: true }),
    createProject: (name) => call(['project', 'add', name]),
    link: (name) => call(['link', '--yes', '--project', name], { inherit: true }),
    setEnv: (key, value) => call(['env', 'add', key, '--environment', 'production', '--force', '--yes'], { input: `${value}\n` }),
    deploy: () => call(['deploy', '--prod', '--yes']),
  };
}

export function productionEnv(state) {
  return {
    MONGODB_URI: state.mongoUri,
    MONGODB_DB: 'tahtakilit',
    ADMIN_USER: 'mudur',
    ADMIN_PASS: state.adminPass,
    SCHOOL_PRIVATE_KEY: state.schoolPrivateKey,
    ACCESS_TOKEN_SECRET: state.accessTokenSecret,
    NODE_ENV: 'production',
  };
}
