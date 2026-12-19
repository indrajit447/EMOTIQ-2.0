export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      const target = new URL(url.pathname + url.search, env.API_ORIGIN);
      return fetch(new Request(target, request));
    }

    if (
      (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) &&
      !/\.[a-z0-9]+$/i.test(url.pathname)
    ) {
      let res = await env.ASSETS.fetch(new Request(new URL('/admin/index.html', url.origin)));
      if (res.status >= 300 && res.status < 400 && res.headers.get('Location')) {
        const next = new URL(res.headers.get('Location'), url.origin);
        res = await env.ASSETS.fetch(new Request(next));
      }
      return res;
    }

    return env.ASSETS.fetch(request);
  },
};
