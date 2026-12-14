import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { request } from 'node:https';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { createPartyApp } from '../apps/party-server/src/app';
import { freePort, startLocalHost } from '../apps/party-server/src/local-host';
import { localCertificate, tlsNames } from '../apps/party-server/src/tls';
import { PartySession } from '../packages/party-client/src/session';
import { usesScene } from '../packages/party-runtime/src/index';

// The platform changes that let an XR headset join a room: per-seat scenes, held input during an immersive session, https.

test('a module can decide per seat who mounts the scene: the display and one headset seat among 2D phones', () => {
  const module = { SceneView: () => null, sceneSeat: (seat: { viewRole: string; lobbyChoice?: unknown }) => seat.viewRole === 'display' || (seat.lobbyChoice as { xr?: string } | undefined)?.xr === 'headset' };
  assert.equal(usesScene(module, 'display', true, { playerId: null }), true);
  assert.equal(usesScene(module, 'controller', true, { playerId: 'glasses', lobbyChoice: { xr: 'headset' } }), true);
  assert.equal(usesScene(module, 'controller', true, { playerId: 'sam', lobbyChoice: { xr: 'phone' } }), false);
  assert.equal(usesScene(module, 'controller', true, { playerId: 'bo' }), false);
  assert.equal(usesScene(module, 'controller', false, { playerId: 'glasses', lobbyChoice: { xr: 'headset' } }), false, 'a late joiner still has no scene');
  // Without a seat (older callers) or without sceneSeat, the role policy is unchanged.
  assert.equal(usesScene(module, 'controller', true), false); assert.equal(usesScene({ SceneView: () => null, sceneRoles: ['display', 'controller'] as const }, 'controller', true, { playerId: 'sam' }), true);
  assert.equal(usesScene({ sceneSeat: () => true }, 'display', true, { playerId: null }), false, 'no SceneView, no scene');
});

test('held input stops on a hidden page, except while an immersive session presents', t => {
  const keys = ['WebSocket', 'location', 'sessionStorage', 'document'], originals = keys.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const), sent: any[] = [];
  class FakeSocket { static OPEN = 1; readyState = 0; onopen?: () => void; onmessage?: (event: { data: string }) => void; onclose?: (event: { code: number }) => void; send(text: string) { sent.push(JSON.parse(text)); } close() { this.readyState = 3; } }
  const sockets: FakeSocket[] = [], page = { hidden: false };
  Object.defineProperty(globalThis, 'WebSocket', { configurable: true, value: class extends FakeSocket { constructor() { super(); sockets.push(this); } } });
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { protocol: 'https:', host: 'localhost:4411' } });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: () => null, setItem() {}, removeItem() {} } });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: page });
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const session = new PartySession({ deferConnection: true });
  try {
    session.join('room.create', {}); const socket = sockets[0]; socket.readyState = 1; socket.onopen?.();
    const room = { id: 'r', code: 'ABCDEF', revision: 1, phase: 'playing', hostId: 'host', hostConnected: true, players: [{ id: 'glasses', name: 'Glasses', color: '#fff', connected: true, ready: true }], gameId: 'wall-gremlins', settings: {}, roundId: 'round', activePlayerIds: ['glasses'], startAt: null, preparationDeadline: null, notice: null };
    socket.onmessage?.({ data: JSON.stringify({ v: '1.0', type: 'room.welcome', clientId: 'glasses', playerId: 'glasses', token: 't', room, games: [] }) });
    const inputs = () => sent.filter(message => message.type === 'input.state').map(message => message.payload[0]);
    let now = 100;
    t.mock.method(performance, 'now', () => now);
    const settle = () => { now += 30; t.mock.timers.tick(16); };
    // (An accepted hold keeps resending its last value; what matters is which new values get through.)
    session.setInput([1]); settle(); assert(inputs().includes(1), 'a visible page sends');
    page.hidden = true; session.setInput([2]); settle(); assert(!inputs().includes(2), 'a hidden page does not');
    session.immersive = true; session.setInput([3]); settle(); assert(inputs().includes(3), 'a presenting headset does, even if its 2D page reports hidden');
    // The device can go to sleep 11 ms after a held pinch, before the next timer or animation frame.
    now += 30; session.setInput([5]); now += 11; session.setInput([0]); assert.equal(inputs().at(-1), 5);
    session.flushInput(); assert.equal(inputs().at(-1), 0);
    const count = inputs().length; session.flushInput(); assert.equal(inputs().length, count);
    session.immersive = false; session.setInput([4]); settle(); assert(!inputs().includes(4));
  } finally { session.dispose(); for (const [key, descriptor] of originals) if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); }
});

const openssl = (() => { try { execFileSync('openssl', ['version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
test('the local certificate covers this machine, is private, and is reused until a name is missing', { skip: !openssl && 'openssl is not installed' }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'party-tls-'));
  try {
    const names = tlsNames(() => ({ lo: [{ address: '127.0.0.1', family: 'IPv4', internal: true } as any], en0: [{ address: '192.168.7.20', family: 'IPv4', internal: false } as any, { address: 'fe80::1', family: 'IPv6', internal: false } as any] }));
    assert.deepEqual(names, ['DNS:localhost', 'IP:127.0.0.1', 'IP:192.168.7.20']);
    const first = localCertificate(directory, names); assert.equal(first.created, true);
    const parsed = new X509Certificate(first.cert); assert.match(parsed.subjectAltName ?? '', /DNS:localhost/); assert.match(parsed.subjectAltName ?? '', /IP Address:192\.168\.7\.20/); assert(Date.parse(parsed.validTo) - Date.now() > 300 * 86400000);
    assert.equal((await stat(join(directory, 'key.pem'))).mode & 0o077, 0, 'the private key is readable by its owner only');
    const again = localCertificate(directory, names); assert.equal(again.created, false); assert.equal(again.cert, first.cert);
    assert.equal(localCertificate(directory, [...names, 'IP:10.0.0.9']).created, true, 'a new address needs a new certificate');
    assert.equal(localCertificate(directory, names, Date.now() + 362 * 86400000).created, true, 'so does one about to expire');
    assert.deepEqual((await readdir(directory)).sort(), ['cert.pem', 'key.pem']);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
test('XR local host advertises both ports, rolls back a failed start and reuses the room', { skip: !openssl && 'openssl is not installed' }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'party-xr-host-'));
  let close: (() => Promise<void>) | undefined;
  t.after(async () => { await close?.(); await rm(directory, { recursive: true, force: true }); });
  const occupied = createServer();
  await new Promise<void>(done => occupied.listen(0, '0.0.0.0', done));
  t.after(() => { occupied.close(); });
  const busy = (occupied.address() as { port: number }).port, port = await freePort(4970);
  const env = { PARTY_DATA_DIR: directory, PARTY_NO_OPEN: '1', PORT: String(port), PARTY_HTTPS: '1' };
  await assert.rejects(startLocalHost({ ...env, PARTY_HTTPS_PORT: String(busy) }, directory), { code: 'EADDRINUSE' });
  const host = await startLocalHost(env, directory);
  close = host.close;
  assert.equal(host.port, port);
  const server = `http://127.0.0.1:${port}`;
  const addresses = await (await fetch(server + '/api/addresses')).json() as { securePort: number };
  assert(host.securePort && host.securePort !== port);
  assert.equal(addresses.securePort, host.securePort);
  const ca = await readFile(join(directory, 'tls/cert.pem'));
  const id = await new Promise<string>((done, fail) => {
    request({ host: '127.0.0.1', port: host.securePort, path: '/api/health', ca }, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => done(body));
    }).on('error', fail).end();
  });
  assert.equal(JSON.parse(id).instanceId, host.instanceId);
  const reused = await startLocalHost(env, directory);
  assert(reused.reused);
  assert.equal(reused.securePort, host.securePort);
});
test('the https listener serves the same app and the same rooms as http; http is unchanged without it', { skip: !openssl && 'openssl is not installed' }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'party-tls-')), tls = localCertificate(directory, ['DNS:localhost', 'IP:127.0.0.1']);
  const plain = createPartyApp({ port: 0, assetRoot: directory, saveRoot: join(directory, 'saves') }); assert.equal(plain.secureServer, null); await plain.close();
  const app = createPartyApp({ port: 0, assetRoot: directory, saveRoot: join(directory, 'saves'), tls });
  await Promise.all([app.server, app.secureServer!].map(server => new Promise<void>(done => server.listen(0, '127.0.0.1', done))));
  const port = (app.server.address() as { port: number }).port, securePort = (app.secureServer!.address() as { port: number }).port;
  const get = (path: string) => new Promise<{ status: number; body: any }>((resolve, reject) => { const call = request({ host: 'localhost', port: securePort, path, ca: tls.cert, servername: 'localhost' }, response => { let text = ''; response.on('data', chunk => { text += chunk; }); response.on('end', () => resolve({ status: response.statusCode!, body: JSON.parse(text) })); }); call.on('error', reject); call.end(); });
  // `servername` is a TLS option the ws typings do not list; ws passes it through to tls.connect.
  const peers: WebSocket[] = [], open = (url: string, options: object = {}) => new Promise<{ socket: WebSocket; take(type: string): Promise<any> }>((resolve, reject) => {
    const socket = new WebSocket(url, options), packets: any[] = []; peers.push(socket); socket.on('message', data => packets.push(JSON.parse(data.toString()))); socket.on('error', reject);
    socket.on('open', () => resolve({ socket, async take(type) { for (let i = 0; i < 400; i++) { const index = packets.findIndex(packet => packet.type === type); if (index >= 0) return packets.splice(index, 1)[0]; await new Promise(done => setTimeout(done, 5)); } throw new Error(`No ${type}: ${JSON.stringify(packets)}`); } }));
  });
  try {
    // The certificate verifies for localhost against itself: a real TLS handshake, not a bypass.
    const health = await get('/api/health'); assert.equal(health.status, 200); assert.equal(health.body.ok, true);
    assert.deepEqual((await (await fetch(`http://127.0.0.1:${port}/api/health`)).json()).games, health.body.games);
    const addresses = await (await fetch(`http://127.0.0.1:${port}/api/addresses`)).json(); assert(Array.isArray(addresses.secureUrls)); assert.equal(addresses.securePort, securePort); assert(addresses.secureUrls.every((url: string) => url.startsWith('https://') && url.endsWith(`:${securePort}`)));
    // A headset on wss and a phone on ws share one room.
    const tv = await open(`ws://127.0.0.1:${port}/ws`); tv.socket.send(JSON.stringify({ v: '1.0', type: 'room.create' })); const { room } = await tv.take('room.welcome');
    const glasses = await open(`wss://localhost:${securePort}/ws`, { ca: tls.cert, servername: 'localhost', origin: `https://localhost:${securePort}` }); glasses.socket.send(JSON.stringify({ v: '1.0', type: 'room.join', code: room.code, name: 'Glasses' }));
    const joined = await glasses.take('room.welcome'); assert.equal(joined.room.code, room.code); assert.deepEqual(joined.room.players.map((player: any) => player.name), ['Glasses']);
    const phone = await open(`ws://127.0.0.1:${port}/ws`); phone.socket.send(JSON.stringify({ v: '1.0', type: 'room.join', code: room.code, name: 'Sam' }));
    assert.deepEqual((await phone.take('room.welcome')).room.players.map((player: any) => player.name), ['Glasses', 'Sam']);
    // A browser on another origin is still refused on the secure listener.
    const foreign = new WebSocket(`wss://localhost:${securePort}/ws`, { ca: tls.cert, servername: 'localhost', origin: 'https://evil.example' } as object); peers.push(foreign);
    assert.equal(await new Promise(resolve => { foreign.on('unexpected-response', (_request, response) => resolve(response.statusCode)); foreign.on('open', () => resolve('open')); foreign.on('error', () => resolve('error')); }), 403);
  } finally { for (const socket of peers) socket.terminate(); await app.close(); await rm(directory, { recursive: true, force: true }); }
});
