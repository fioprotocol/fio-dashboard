/* global suite, test */

import './helpers/env.mjs';

import { assert } from 'chai';

import '../../src/db.mjs';
import AuthCreate from '../../src/services/auth/Create.mjs';
import { isValidTimeZone } from '../../src/utils/time-zone.mjs';

suite('Time zone');

test('IANA time zones are valid', () => {
  for (const timeZone of [
    'Europe/Warsaw',
    'America/New_York',
    'America/Argentina/Buenos_Aires',
    'America/Port-au-Prince',
    'Etc/GMT+5',
    'UTC',
  ]) {
    assert.isTrue(isValidTimeZone(timeZone), timeZone);
  }
});

test('other values are not valid', () => {
  for (const timeZone of [
    '=1+1',
    '+02:00',
    '@SUM(A1)',
    'Europe/Warsaw,=1+1',
    'Europe/Warsaw\n=1+1',
    'Europe/Nowhere',
    '',
    null,
    undefined,
    {},
  ]) {
    assert.isFalse(isValidTimeZone(timeZone), String(timeZone));
  }
});

test('an unknown time zone is dropped and does not block a sign in', async () => {
  const validate = async timeZone =>
    (
      await new AuthCreate({ context: {} }).validate({
        email: 'alice@example.com',
        username: 'alice',
        timeZone,
      })
    ).timeZone;

  assert.equal(await validate('Europe/Warsaw'), 'Europe/Warsaw');
  assert.isUndefined(await validate('=1+1'));
});
