'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const queries = [];
const db = {
  async query(sql) { queries.push(sql); return [[]]; },
  async execute(sql) { queries.push(sql); return [[]]; },
};
const dbPath = require.resolve('../config/db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };
process.env.APP_SERVER_SECRET = 'test-gateway-key';
process.env.APP_PUBLIC_ORIGIN = 'http://localhost:5173';
const app = require('../server');
const { retiredRoutes } = require('../lib/retired-routes');
let server, origin;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { await new Promise(resolve => server.close(resolve)); });

test('retired whole-table routes never reach the database, including subpaths', async () => {
  const initial = queries.length;
  for (const route of retiredRoutes) {
    for (const [method, suffix] of [['GET', ''], ['POST', ''], ['GET', '/anything']]) {
      const response = await fetch(origin + route + suffix, { method });
      assert.equal(response.status, 410, `${method} ${route}${suffix}`);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.deepEqual(Object.keys(await response.json()), ['error']);
    }
  }
  assert.equal(queries.length, initial);
});

test('ingredient and step bulk endpoints are gone while bounded detail remains', async () => {
  for (const route of ['/api/recipe_ingredient', '/api/recipe_step']) {
    let count = queries.length;
    assert.equal((await fetch(origin + route)).status, 404);
    assert.equal(queries.length, count);
    assert.equal((await fetch(origin + route + '/1')).status, 200);
    assert.equal(queries.length, count + 1);
    count = queries.length;
    assert.equal((await fetch(origin + route + '/not-an-id')).status, 400);
    assert.equal(queries.length, count);
  }
});

test('public recipe catalog selects explicit display columns', async () => {
  const count = queries.length;
  const response = await fetch(origin + '/api/recipe');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), []);
  const sql = queries[count];
  assert.match(sql, /r\.recipe_id/);
  assert.match(sql, /r\.brief/);
  assert.doesNotMatch(sql, /SELECT\s+(?:r\.)?\*/i);
});

test('member, favorite and cooking records reject untrusted requests before querying', async () => {
  for (const route of ['/api/member', '/api/favorite', '/api/mealprep_batch', '/api/community']) {
    const count = queries.length;
    const response = await fetch(origin + route, { headers: { 'x-myprep-member-id': 'other-user' } });
    assert.equal(response.status, 401, route);
    assert.equal(queries.length, count);
  }
  const count = queries.length;
  const response = await fetch(origin + '/api/member', { headers: { 'x-myprep-server-key': process.env.APP_SERVER_SECRET } });
  assert.equal(response.status, 401, 'gateway key without a member session is not a member login');
  assert.equal(queries.length, count);
});

test('internal database errors do not appear in recipe responses', async () => {
  const original = db.query;
  db.query = async () => { throw Object.assign(new Error('safety_db.secret_table: password leaked'), { code: 'ER_FAKE' }); };
  try {
    const response = await fetch(origin + '/api/recipe');
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: '레시피를 불러오지 못했어요.' });
  } finally { db.query = original; }
});
