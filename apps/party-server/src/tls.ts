import { execFileSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';

/** What a local certificate must cover: the loopback names and every IPv4 address a device on the network may type. */
export function tlsNames(provider: typeof networkInterfaces = networkInterfaces): string[] {
  const addresses = Object.values(provider()).flatMap(entries => entries ?? []).filter(entry => entry.family === 'IPv4' && !entry.internal).map(entry => entry.address);
  return ['DNS:localhost', 'IP:127.0.0.1', ...[...new Set(addresses)].sort().map(address => `IP:${address}`)];
}
/**
 * Opt-in https for WebXR, which browsers expose only in a secure context. Makes one self-signed certificate with openssl and reuses
 * it until an address is missing or it is within a week of expiry. Put your own key.pem and cert.pem in the directory to use a trusted one.
 */
export function localCertificate(directory: string, names = tlsNames(), now = Date.now()): { key: string; cert: string; created: boolean } {
  const keyPath = resolve(directory, 'key.pem'), certPath = resolve(directory, 'cert.pem');
  const read = (created: boolean) => ({ key: readFileSync(keyPath, 'utf8'), cert: readFileSync(certPath, 'utf8'), created });
  if (existsSync(keyPath) && existsSync(certPath)) {
    try {
      const current = new X509Certificate(readFileSync(certPath)), covered = (current.subjectAltName ?? '').split(', ').map(name => name.replace('IP Address:', 'IP:'));
      if (Date.parse(current.validTo) - now > 7 * 86400000 && names.every(name => covered.includes(name))) return read(false);
    } catch { /* Unreadable certificate: replace it. */ }
  }
  mkdirSync(directory, { recursive: true });
  try { execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', keyPath, '-out', certPath, '-days', '365', '-subj', '/CN=PartyPlay local', '-addext', `subjectAltName=${names.join(',')}`], { stdio: 'ignore' }); }
  catch { throw new Error('HTTPS needs the openssl command to make a local certificate. Install openssl, or put key.pem and cert.pem in ' + directory + '.'); }
  return read(true);
}
