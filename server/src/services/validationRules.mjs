import { FIOSDK } from '@fioprotocol/fiosdk';

import { isValidTimeZone } from '../utils/time-zone.mjs';

const validationSdk = new FIOSDK();

export default {
  token() {
    return function(value) {
      if (value === undefined || value === null || value === '') return;
      if (value.indexOf('Bearer ') !== 0) return 'NOT_VALID_TOKEN';

      const jwtToken = value.replace('Bearer ', '').trim();
      if (!jwtToken) return 'NOT_VALID_TOKEN';
    };
  },
  fio_public_key() {
    return function(value) {
      if (value === undefined || value === null || value === '') return;
      if (!validationSdk.validateFioPublicKey(value)) return 'NOT_VALID_FIO_PUBLIC_KEY';
    };
  },
  // Drops an unknown time zone instead of failing, so it never blocks a sign in
  time_zone() {
    return function(value, params, outputArr) {
      if (value === undefined || value === null || value === '') return;
      if (!isValidTimeZone(value)) outputArr.push(undefined);
    };
  },
  edge_wallet_id() {
    return function(value) {
      if (value === undefined || value === null || value === '') return;

      try {
        const decoded = Buffer.from(value, 'base64');
        // HMAC-SHA256 produces 32 bytes (256 bits)
        if (decoded.length !== 32) {
          return 'NOT_VALID_EDGE_WALLET_ID';
        }
      } catch (error) {
        return 'NOT_VALID_EDGE_WALLET_ID';
      }
    };
  },
};
