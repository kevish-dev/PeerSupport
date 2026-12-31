import { readFileSync } from 'node:fs';
import { parse } from 'dotenv';

// Run from the staged backend before replacing the live .env. Never load the
// server, the database, the scheduler or message templates in this process.
const candidate = parse(readFileSync('.env'));
const current = process.argv[2] ? parse(readFileSync(process.argv[2])) : null;
const keys = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS'];
if (candidate.SMTP_HOST?.toLowerCase() !== 'smtp.gmail.com' ||
    (current && keys.every(key => candidate[key] === current[key]))) {
  process.exit(0);
}

for (const key of keys) {
  if (candidate[key] === undefined) delete process.env[key];
  else process.env[key] = candidate[key];
}
const { transporter } = await import('../src/config/mailer.js');
if (!transporter) throw new Error('Incomplete Gmail settings');
try {
  await transporter.verify();
  console.log('Gmail accepted the staged login. No email was sent.');
} catch (error) {
  // Provider replies can include account information.
  console.error(error.code === 'EAUTH'
    ? 'Gmail rejected the staged login. Check the sender account and app password.'
    : 'Unable to verify the staged Gmail connection.');
  process.exitCode = 1;
} finally {
  transporter.close();
}
