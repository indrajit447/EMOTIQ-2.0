export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const target = new URL(url.pathname + url.search, env.API_ORIGIN);
      return fetch(new Request(target, request));
    }
    if (url.pathname === '/admin') {
      return Response.redirect(`${url.origin}/admin/${url.search}`, 308);
    }
    if (
      url.pathname.startsWith('/admin/') &&
      !/\/[^/]+\.[a-z0-9]+$/i.test(url.pathname)
    ) {
      return env.ASSETS.fetch(new Request(new URL('/admin/', url.origin), request));
    }
    return env.ASSETS.fetch(request);
  },
};
