export function createRouter() {
  const routes = [];

  function add(method, path, handler, options = {}) {
    const names = [];
    const pattern = path.replace(/:([a-zA-Z]+)/g, (_, name) => {
      names.push(name);
      return '([^/]+)';
    });
    routes.push({ method, path, matcher: new RegExp(`^${pattern}$`), names, handler, options });
  }

  function match(method, pathname) {
    for (const route of routes) {
      if (route.method !== method) continue;
      const found = route.matcher.exec(pathname);
      if (!found) continue;
      const params = Object.fromEntries(route.names.map((name, index) => [name, decodeURIComponent(found[index + 1])]));
      return { route, params };
    }
    return null;
  }

  return { add, match };
}
