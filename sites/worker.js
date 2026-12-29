export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    const acceptsHtml = (request.headers.get('accept') || '').includes('text/html');
    if (response.status === 404 && request.method === 'GET' && acceptsHtml) {
      const url = new URL(request.url);
      url.pathname = '/index.html';
      return env.ASSETS.fetch(new Request(url.toString(), { method: 'GET', headers: request.headers }));
    }
    return response;
  },
};
