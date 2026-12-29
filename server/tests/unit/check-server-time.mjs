/* global suite, test, before, after */

import http from 'http';

import './helpers/env.mjs';

import { assert } from 'chai';

import '../../src/db.mjs';
import { FioApiUrl } from '../../src/models/FioApiUrl.mjs';
import CheckServerTime from '../../src/services/fio/CheckServerTime.mjs';

let server;
let requests;
let baseUrl;

const run = async fioApiUrls => {
  requests = [];
  const { data } = await new CheckServerTime({ context: {} }).run({ fioApiUrls });
  return data;
};

suite('Check server time');

before(async () => {
  server = http.createServer((req, res) => {
    requests.push(req.url);
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ head_block_time: new Date().toISOString().slice(0, -1) }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  FioApiUrl.findAll = async ({ where: { url } }) =>
    [`${baseUrl}/v1/`].filter(knownUrl => url.includes(knownUrl)).map(url => ({ url }));
});

after(() => server.close());

test('a known API node is checked', async () => {
  assert.deepEqual(await run([`${baseUrl}/v1/`]), [`${baseUrl}/v1/`]);
  assert.deepEqual(await run(`${baseUrl}/v1/`), [`${baseUrl}/v1/`]);
  assert.deepEqual(requests, ['/v1/chain/get_info']);
});

test('an unknown URL is not requested', async () => {
  assert.deepEqual(await run([`${baseUrl}/internal?`, `${baseUrl}/v1`]), []);
  assert.deepEqual(requests, []);
});

test('unknown URLs do not affect the known ones', async () => {
  assert.deepEqual(await run([`${baseUrl}/internal?`, `${baseUrl}/v1/`]), [
    `${baseUrl}/v1/`,
  ]);
  assert.deepEqual(requests, ['/v1/chain/get_info']);
});
