/* global suite, test */

import './helpers/env.mjs';

import { assert } from 'chai';
import { GenericAction } from '@fioprotocol/fiosdk';

import { filterOrderItemActions } from '../../src/utils/missed-txs.mjs';

const tx = (trx_id, data) => ({ trx_id, act: { data } });
const historyActions = [
  tx('1', { fio_address: 'Alice@fio' }),
  tx('2', { fio_address: 'bob@fio' }),
  tx('3', { fio_domain: 'Alice' }),
  tx('4', { amount: 1 }),
  tx('5'),
  tx('6', { fio_address: 'alice@fio' }),
];
const ids = params =>
  filterOrderItemActions({
    historyActions,
    fioName: 'alice@fio',
    domain: 'alice',
    ...params,
  }).map(({ trx_id }) => trx_id);

suite('Missed transactions');

test('keeps only transactions of the same handle', () => {
  [
    GenericAction.registerFioAddress,
    GenericAction.registerFioDomainAddress,
    GenericAction.addBundledTransactions,
  ].forEach(action => assert.deepEqual(ids({ action }), ['1', '6']));
});

test('keeps only transactions of the same domain', () => {
  [GenericAction.registerFioDomain, GenericAction.renewFioDomain].forEach(action =>
    assert.deepEqual(ids({ action }), ['3']),
  );
});

test('skips transactions that the order already claimed', () => {
  assert.deepEqual(
    ids({ action: GenericAction.registerFioAddress, excludeTxIds: ['1'] }),
    ['6'],
  );
});

test('keeps nothing for other actions', () => {
  assert.deepEqual(ids({ action: 'other' }), []);
});
