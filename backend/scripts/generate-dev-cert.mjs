import { mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const certDirectory = path.resolve(process.cwd(), '.certs');
mkdirSync(certDirectory, { recursive: true });

const result = spawnSync('mkcert', [
  '-cert-file', path.join(certDirectory, 'localhost.pem'),
  '-key-file', path.join(certDirectory, 'localhost-key.pem'),
  'localhost',
  '127.0.0.1',
  '::1',
], { stdio: 'inherit' });

if (result.error) {
  console.error(`Could not run mkcert: ${result.error.message}. Install mkcert, then run "mkcert -install".`);
  process.exitCode = 1;
} else if (result.status !== 0) {
  process.exitCode = result.status ?? 1;
}
