import fs from 'fs';

// Fills the environment with dummy values, so services can be imported without a real config.
// Import it before any server module.
const variables = fs
  .readFileSync('.env.example', 'utf8')
  .split('\n')
  .map(line => line.match(/^([A-Z_0-9]+)=/))
  .filter(Boolean)
  .map(([, name]) => name);

for (const name of variables) process.env[name] = '1';

process.env.BASE_URL = 'https://dashboard.test/';
process.env.FIO_BLOCKS_TX_URL = 'https://blocks.test/transaction/';
process.env.JWT_SECRET = 'unit-test-secret';
process.env.STRIPE_API_VERSION = '';
process.env.MAILER_TRANSPORT = 'SMTP';
process.env.MAILER_SMTP_ADDRESS = '127.0.0.1';
process.env.SQL_HOST = '127.0.0.1';
