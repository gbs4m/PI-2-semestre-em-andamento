const http = require('node:http');

const MAX_BODY_BYTES = 100 * 1024;

function sendJson(response, status, value) {
  const body = Buffer.from(JSON.stringify(value));
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length });
  response.end(response.req.method === 'HEAD' ? undefined : body);
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  if (size > MAX_BODY_BYTES) throw Object.assign(new Error('Corpo da requisição excede 100 KB'), { status: 413 });
  if (!size) return {};
  if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] || '')) {
    throw Object.assign(new Error('Envie o corpo como application/json'), { status: 415 });
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Object.assign(new Error('JSON inválido'), { status: 400 }); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw Object.assign(new Error('O corpo deve ser um objeto JSON'), { status: 400 });
  }
  return value;
}

function createApiServer(groups) {
  const routes = groups.flatMap(([prefix, entries]) => entries.map(([method, path, handler]) => ({
    method, handler, segments: (prefix + (path === '/' ? '' : path)).split('/').filter(Boolean)
  })));

  return http.createServer(async (request, response) => {
    // Same cross-origin behavior as the previous API, implemented with HTTP headers.
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,PUT,PATCH,POST,DELETE');
    if (request.headers['access-control-request-headers']) response.setHeader('Access-Control-Allow-Headers', request.headers['access-control-request-headers']);
    if (request.method === 'OPTIONS') { response.writeHead(204, { 'Content-Length': 0 }); response.end(); return; }

    try {
      let url, segments;
      try {
        url = new URL(request.url, 'http://localhost');
        segments = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
      } catch { sendJson(response, 400, { erro: 'Endereço inválido' }); return; }
      const method = request.method === 'HEAD' ? 'GET' : request.method;
      if (method === 'GET' && !segments.length) {
        sendJson(response, 200, { status: 'API do sistema de fablabs no ar' }); return;
      }
      const route = routes.find(entry => entry.method === method && entry.segments.length === segments.length && entry.segments.every((part, index) => part.startsWith(':') || part === segments[index]));
      if (!route) { sendJson(response, 404, { erro: 'Rota não encontrada' }); return; }
      request.query = Object.fromEntries(url.searchParams);
      request.params = Object.fromEntries(route.segments.flatMap((part, index) => part.startsWith(':') ? [[part.slice(1), segments[index]]] : []));
      request.body = ['POST', 'PUT', 'PATCH'].includes(request.method) ? await readJson(request) : {};

      // These two response helpers preserve the existing handlers and database queries.
      response.status = status => { response.statusCode = status; return response; };
      response.json = value => { sendJson(response, response.statusCode, value); return response; };
      await route.handler(request, response, error => { throw error; });
    } catch (error) {
      if (!response.headersSent) sendJson(response, error.status || 500, { erro: error.status ? error.message : 'Erro interno do servidor' });
      else if (!response.writableEnded) response.end();
    }
  });
}

module.exports = { createApiServer };
