/* global suite, test, before */

import './helpers/env.mjs';

import { assert } from 'chai';

import '../../src/db.mjs';
import AddItem from '../../src/services/cart/AddItem.mjs';
import { CART_ITEM_TYPE } from '../../src/config/constants.js';
import { FioApiUrl } from '../../src/models/FioApiUrl.mjs';
import {
  cartItemsToOrderItems,
  handleFreeItems,
  isCartItemNameValid,
} from '../../src/utils/cart.mjs';

const {
  ADDRESS,
  ADDRESS_WITH_CUSTOM_DOMAIN,
  ADD_BUNDLES,
  DOMAIN,
  DOMAIN_RENEWAL,
} = CART_ITEM_TYPE;

const PARTNER = 'partner';
const partnerItem = address => ({
  id: `${address}@${PARTNER}`,
  address,
  domain: PARTNER,
  type: ADDRESS,
});

const freeFlags = params =>
  handleFreeItems({
    domainsList: [],
    freeDomainToOwner: { [PARTNER]: { actor: 'actor' } },
    userHasFreeAddress: [],
    ...params,
  }).map(({ isFree }) => !!isFree);

suite('Cart items');

before(() => {
  FioApiUrl.getApiUrls = async () => ['https://node.test/v1/'];
});

test('valid FIO names are accepted', async () => {
  for (const item of [
    { address: 'alice', domain: 'fiotestnet', type: ADDRESS },
    { address: 'a-1', domain: 'my-domain', type: ADDRESS_WITH_CUSTOM_DOMAIN },
    { address: 'alice', domain: 'fiotestnet', type: ADD_BUNDLES },
    { address: null, domain: 'my-domain', type: DOMAIN },
    { domain: 'a'.repeat(62), type: DOMAIN_RENEWAL },
  ]) {
    assert.isTrue(await isCartItemNameValid(item), JSON.stringify(item));
  }
});

test('invalid FIO names are rejected', async () => {
  for (const item of [
    { address: '<b>', domain: 'dom', type: ADDRESS },
    { address: 'alice', domain: 'dom\n<b>', type: ADDRESS },
    { address: 'alice\nbob', domain: 'dom', type: ADDRESS },
    { address: 'alice', domain: '<b>', type: ADD_BUNDLES },
    { address: null, domain: '<b>', type: DOMAIN },
    { address: '<b>', domain: 'dom', type: DOMAIN },
    { address: null, domain: 'dom\n<b>', type: DOMAIN_RENEWAL },
    { address: null, domain: 'a'.repeat(63), type: DOMAIN },
    { address: null, domain: 'dom', type: ADDRESS },
    { address: null, domain: 'dom', type: ADD_BUNDLES },
  ]) {
    assert.isFalse(await isCartItemNameValid(item), JSON.stringify(item));
  }
});

test('AddItem rejects an invalid name and an id of another name', async () => {
  const run = item =>
    new AddItem({ context: { id: 'user-id' } }).run({ item }).then(
      () => null,
      error => error.fields,
    );

  for (const item of [
    { id: '<b>', domain: '<b>', type: DOMAIN },
    { id: '<b>', domain: 'dom', type: DOMAIN },
    { id: 'dom-<b>', domain: 'dom', type: DOMAIN_RENEWAL },
  ]) {
    assert.deepEqual(await run(item), { address: 'INVALID_FIO_HANDLE' });
  }
});

test('AddItem accepts the ids that the client sends', () => {
  const service = new AddItem({ context: {} });

  for (const item of [
    { id: 'dom', domain: 'dom' },
    { id: 'alice@dom', address: 'alice', domain: 'dom' },
    { id: 'Dom-renewFioDomain-1700000000000', domain: 'Dom' },
    {
      id: 'alice@dom-addBundledTransactions-1700000000000',
      address: 'alice',
      domain: 'dom',
    },
  ]) {
    assert.isTrue(service.isItemIdValid(service.setNewItemProps(item)), item.id);
  }
});

test('an order is not created from a cart with an invalid name', async () => {
  let error;

  try {
    await cartItemsToOrderItems({
      cartItems: [{ id: '<b>', domain: '<b>', type: DOMAIN, period: 1 }],
      prices: {},
      domainsList: [],
      freeDomainToOwner: {},
    });
  } catch (e) {
    error = e;
  }

  assert.match(error.message, /invalid FIO name/);
});

test('the first FIO Handle on a partner domain is free', () => {
  assert.deepEqual(freeFlags({ cartItems: [partnerItem('alice')] }), [true]);
});

test('only one FIO Handle on a partner domain is free in the cart', () => {
  assert.deepEqual(freeFlags({ cartItems: [partnerItem('alice'), partnerItem('bob')] }), [
    true,
    false,
  ]);
});

test('a FIO Handle on a partner domain is not free when the user has one', () => {
  assert.deepEqual(
    freeFlags({
      cartItems: [partnerItem('bob')],
      userHasFreeAddress: [{ name: `alice@${PARTNER}` }],
    }),
    [false],
  );
});

test('a free FIO Handle on another domain does not use up the partner one', () => {
  assert.deepEqual(
    freeFlags({
      cartItems: [partnerItem('bob')],
      userHasFreeAddress: [{ name: 'alice@other' }],
    }),
    [true],
  );
});
