import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parse } from 'dotenv';

// The dedicated secret can rotate the Gmail password without rebuilding BACKEND_ENV.
export function prepareMailEnv(source, appPassword) {
  if (!appPassword) return source;
  const base = parse(source);
  if (base.SMTP_HOST?.toLowerCase() !== 'smtp.gmail.com' ||
      !/^[^\s@]+@[^\s@]+$/.test(base.SMTP_USER || '')) {
    throw new Error('A Gmail app password requires smtp.gmail.com and a sender account');
  }
  const password = appPassword.trim().replace(/[ \u00a0]/g, '');
  if (!/^[a-zA-Z0-9]{16}$/.test(password)) {
    throw new Error('Expected a 16-character Google app password');
  }

  // dotenv takes the last definition. Preserve multi-line values in the base secret.
  const result = source + '\nSMTP_PASS=' + password + '\n';
  const parsed = parse(result);
  if (Object.entries({ ...base, SMTP_PASS: password }).some(([key, value]) => parsed[key] !== value)) {
    throw new Error('Could not apply the Gmail password safely');
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source = readFileSync('.env', 'utf8');
  const next = prepareMailEnv(source, process.env.GMAIL_APP_PASSWORD);
  if (next !== source) writeFileSync('.env', next, { mode: 0o600 });
}
