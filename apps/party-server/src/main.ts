import { resolve } from 'node:path';
import { createPartyApp } from './app';
import { discoverPartyAddresses, parsePublicOrigin } from './network-address';
import { localCertificate } from './tls';
/** Hosted entry: identical environment contract to before; the application itself lives in app.ts. */
const port = Number(process.env.PORT ?? 4317);
const host = process.env.HOST?.trim() || '0.0.0.0';
const publicOrigin = parsePublicOrigin(process.env.PUBLIC_ORIGIN);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.');
// PARTY_HTTPS=1 adds an https listener (PARTY_HTTPS_PORT, default PORT + 1) with a local certificate from PARTY_TLS_DIR. WebXR headsets need it.
const securePort = Number(process.env.PARTY_HTTPS_PORT ?? port + 1), tls = process.env.PARTY_HTTPS === '1' ? localCertificate(resolve(process.env.PARTY_TLS_DIR ?? 'output/tls')) : undefined;
if (tls && (!Number.isInteger(securePort) || securePort < 1 || securePort > 65535 || securePort === port)) throw new Error('PARTY_HTTPS_PORT must be a free port between 1 and 65535, different from PORT.');
const app = createPartyApp({ port, assetRoot: resolve(process.env.PARTY_ASSET_ROOT ?? 'dist/client'), saveRoot: resolve(process.env.PARTY_SAVE_ROOT ?? 'output/world-saves'), publicOrigin, qa: process.env.PARTY_QA === '1', tls });
app.server.on('error', error => { console.error(`Party server could not start: ${error.message}. If the port is occupied, run PORT=4318 npm start.`); process.exitCode = 1; void app.party.close(); });
app.server.listen(port, host, () => {
  const address = (app.server.address() as { address: string }).address;
  const localHost = ['0.0.0.0', '::'].includes(address) ? 'localhost' : address.includes(':') ? `[${address}]` : address;
  console.log(`Open the shared display: ${publicOrigin ?? `http://${localHost}:${port}`}`);
  const { urls } = publicOrigin ? { urls: [publicOrigin] } : discoverPartyAddresses(port, undefined, undefined, undefined, address);
  for (const url of urls) console.log(`Phone join address: ${url}`);
  if (!urls.length) console.log('No phone-accessible address. Use PUBLIC_ORIGIN behind a reverse proxy, or bind to a LAN interface.');
  app.secureServer?.on('error', error => { console.error(`The https listener could not start: ${error.message}. Set PARTY_HTTPS_PORT to a free port.`); process.exitCode = 1; void app.close(); });
  app.secureServer?.listen(securePort, host, () => {
    for (const url of urls.length ? urls : [`http://${localHost}:${port}`]) console.log(`XR glasses (WebXR needs https): https://${new URL(url).hostname}:${securePort}`);
    console.log(`The certificate is self-signed${tls!.created ? ' and new' : ''}: accept the browser's warning once on each device that uses https.`);
  });
});
process.once('SIGINT', () => void app.close()); process.once('SIGTERM', () => void app.close());
