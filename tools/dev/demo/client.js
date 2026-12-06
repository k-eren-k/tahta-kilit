export function createClient(baseUrl) {
  let token = null;

  async function call(method, path, body) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`${method} ${path} → ${response.status} ${JSON.stringify(json)}`);
    return json;
  }

  return {
    call,
    post: (path, body = {}) => call('POST', path, body),
    get: (path) => call('GET', path),
    async login(role, username, password) {
      const result = await call('POST', '/v1/auth/login', { role, username, password });
      token = result.accessToken;
      return result;
    },
  };
}
