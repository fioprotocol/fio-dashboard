/* global suite, test */

import './helpers/env.mjs';

import { assert } from 'chai';

import '../../src/db.mjs';
import GenerateOrderPdf from '../../src/services/orders/GenerateOrderPdf.mjs';

const TAG = `<iframe src="https://example.com/"></iframe><script>1</script>`;
const ESCAPED_TAG =
  '&lt;iframe src=&quot;https://example.com/&quot;&gt;&lt;/iframe&gt;&lt;script&gt;1&lt;/script&gt;';

suite('Order PDF');

test('order values are rendered as text', () => {
  const html = new GenerateOrderPdf({ context: {} }).generateOrderHtmlContent({
    number: TAG,
    createdAt: new Date().toISOString(),
    payment: {
      paidWith: TAG,
      regTotalCost: { usdcTotalPrice: TAG, fioTotalPrice: TAG },
    },
    regItems: [
      {
        action: TAG,
        address: TAG,
        domain: TAG,
        priceString: TAG,
        transaction_ids: [TAG],
      },
    ],
  });

  assert.notMatch(html, /<(iframe|script)/);
  // number x2, paid with, total cost x2, type, name x2, debit, transaction id x2
  assert.equal(html.split(ESCAPED_TAG).length - 1, 11);
});
