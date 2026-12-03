const test = require('node:test');
const assert = require('node:assert/strict');
const { createApiServer } = require('../src/http');
const { createFixtureDatabase, loadRoutes } = require('./helpers/api-fixture.cjs');

async function fixture(t, prefix = '') {
  const database = createFixtureDatabase();
  const server = createApiServer(loadRoutes(database, prefix));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function request(url, body, options = {}) {
    const response = await fetch(base + url, { ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}), ...options });
    const data = await response.json();
    return { status: response.status, data };
  }
  return { database, base, request };
}

for (const prefix of ['', 'fablabs-api/']) {
  test('native HTTP preserves the full API lifecycle: ' + (prefix || 'root'), async t => {
    const { request, database } = await fixture(t, prefix);
    assert.equal((await request('/')).status, 200);
    assert.equal((await request('/parceiros', {})).status, 400);
    const partner = await request('/parceiros', { nome: 'Oficina parceira', contato: { email: 'parceiro@example.test' } });
    assert.equal(partner.status, 201);
    assert.equal((await request('/parceiros/' + partner.data._id)).data.nome, 'Oficina parceira');
    const fablab = await request('/fablabs', { nome: 'Laboratório', parceiroId: partner.data._id });
    assert.equal(fablab.status, 201);
    assert.equal((await request('/fablabs?parceiroId=' + partner.data._id)).data.length, 1);
    const user = await request('/usuarios', { nome: 'Operador', email: 'operador@example.test', papel: 'operador', fablabId: fablab.data._id });
    assert.equal(user.status, 201);
    assert.equal((await request('/usuarios', { nome: 'Duplicado', email: 'OPERADOR@example.test' })).status, 409);
    const printer = await request('/impressoras', { nome: 'Impressora 01', fablabId: fablab.data._id, modelo: 'Ender 3', material: 'PLA' });
    assert.equal(printer.status, 201);
    assert.equal((await request('/impressoras', { nome: 'impressora 01', parceiroId: partner.data._id })).status, 409);
    assert.equal((await request('/impressoras?parceiroId=' + partner.data._id)).data.length, 1);
    const payload = { usuarioId: user.data._id, arquivoModelo: 'modelo.gcode', duracaoEstimadaMin: 1 };
    const jobs = await Promise.all([request('/impressoras/' + printer.data._id + '/imprimir', payload), request('/impressoras/' + printer.data._id + '/imprimir', payload)]);
    assert.deepEqual(jobs.map(job => job.status).sort(), [201, 409]);
    assert.equal(database.collection('printJobs').records.length, 1);
    assert.equal((await request('/usuarios/' + user.data._id + '/jobs')).data[0].status, 'imprimindo');
    assert.equal((await request('/impressoras?status=ocupada')).data.length, 1);
    assert.equal((await request('/impressoras/' + printer.data._id + '/finalizar', {})).status, 200);
    assert.equal((await request('/usuarios/' + user.data._id + '/jobs')).data[0].status, 'concluido');
    assert.equal((await request('/impressoras?status=livre')).data.length, 1);
  });
}

test('native HTTP validates bodies, IDs, query parameters and preflight without crashing', async t => {
  const { request, base } = await fixture(t);
  assert.equal((await request('/parceiros/invalid')).status, 400);
  assert.equal((await request('/impressoras?parceiroId=invalid')).status, 400);
  assert.equal((await request('/parceiros/000000000000000000000000')).status, 404);
  assert.equal((await request('/missing')).status, 404);
  for (const [body, type, expected] of [['{', 'application/json', 400], ['null', 'application/json', 400], ['[]', 'application/json', 400], ['{}', 'text/plain', 415], ['x'.repeat(102401), 'application/json', 413]]) {
    const response = await fetch(base + '/parceiros', { method: 'POST', headers: { 'Content-Type': type }, body });
    assert.equal(response.status, expected); await response.text();
  }
  const preflight = await fetch(base + '/impressoras', { method: 'OPTIONS', headers: { Origin: 'http://127.0.0.1:5500', 'Access-Control-Request-Headers': 'content-type' } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), '*');
  assert.equal(preflight.headers.get('access-control-allow-headers'), 'content-type');
  const head = await fetch(base + '/', { method: 'HEAD' });
  assert.equal(head.status, 200); assert.equal(await head.text(), '');
  assert.equal((await request('/')).status, 200);
});
