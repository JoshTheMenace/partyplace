import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { WebSocket } from 'ws';
import { games } from '../apps/party-server/src/registry';
import { createRoomServer } from '../apps/party-server/src/room-server';
import { HOUSES } from '../packages/games/wall-gremlins/src/houses/index';
import type { View } from '../packages/games/wall-gremlins/src/model';
import { packPose, restPose, unpackPose } from '../packages/party-xr/src/index';

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
type Packet = Record<string, any>;
class Peer {
  packets: Packet[] = []; view: View | null = null; results: Packet | null = null;
  constructor(public socket: WebSocket) { socket.on('message', data => { const packet = JSON.parse(data.toString()); if (packet.type === 'game.snapshot') this.view = packet.publicView; else { if (packet.type === 'round.results') this.results = packet; this.packets.push(packet); } }); socket.on('error', () => {}); }
  send(type: string, payload: Record<string, unknown> = {}) { this.socket.send(JSON.stringify({ v: '1.0', type, ...payload })); }
  async take(type: string, predicate: (packet: Packet) => boolean = () => true): Promise<Packet> {
    for (let attempt = 0; attempt < 800; attempt++) { const index = this.packets.findIndex(packet => packet.type === type && predicate(packet)); if (index >= 0) return this.packets.splice(index, 1)[0]; await delay(5); }
    throw Error(`Timed out waiting for ${type}: ${JSON.stringify(this.packets.filter(packet => packet.type === 'error'))}`);
  }
  async until(label: string, predicate: (view: View) => boolean): Promise<View> { for (let attempt = 0; attempt < 800; attempt++) { if (this.view && predicate(this.view)) return this.view; await delay(5); } throw Error(`Timed out waiting for ${label}: ${JSON.stringify(this.view?.turn)} pose ${JSON.stringify(this.view?.pose)} errors ${JSON.stringify(this.packets.filter(packet => packet.type === 'error'))}`); }
}

// One evening of Wall Gremlins over real sockets: the TV, a headset seat and two phones, on a clock the test moves.
test('XR room: a headset seat and phones play turns through the real room server; results list people, not the device', async () => {
  let now = 1_000_000;
  const server = createServer(), room = createRoomServer(server, games.filter(game => game.manifest.id === 'wall-gremlins'), { now: () => now, tickMs: 5, startDelayMs: 0, seed: () => 20261201 });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address(); assert(address && typeof address !== 'string');
  const peers: Peer[] = [], connect = async () => { const peer = new Peer(new WebSocket(`ws://127.0.0.1:${address.port}/ws`)); peers.push(peer); await new Promise<void>(resolve => peer.socket.once('open', resolve)); return peer; };
  try {
    const tv = await connect(); tv.send('room.create'); const created = await tv.take('room.welcome');
    tv.send('game.select', { gameId: 'wall-gremlins', settings: { seconds: 120 } });
    const lobby = (await tv.take('room.state', packet => packet.room.phase === 'lobby')).room;
    const join = async (name: string) => { const peer = await connect(); peer.send('room.join', { code: created.room.code, name }); return { peer, id: (await peer.take('room.welcome')).playerId as string }; };
    const glasses = await join('Glasses'), sam = await join('Sam'), bo = await join('Bo'), names: Record<string, string> = { [sam.id]: 'Sam', [bo.id]: 'Bo' };
    // Everyone Ready but nobody is the glasses: the round is refused with a sentence the host can act on.
    for (const seat of [glasses, sam, bo]) seat.peer.send('room.ready', { ready: true, lobbyId: lobby.lobbyId });
    await tv.take('room.state', packet => packet.room.players.length === 3 && packet.room.players.every((player: any) => player.ready));
    tv.send('round.start'); assert.match((await tv.take('error')).reason, /No glasses yet/);
    // The device says what it is; the people stay phones.
    glasses.peer.send('room.ready', { ready: false, lobbyId: lobby.lobbyId }); await tv.take('room.state', packet => packet.room.players.some((player: any) => !player.ready));
    glasses.peer.send('lobby.choice', { lobbyId: lobby.lobbyId, payload: { xr: 'headset', standIn: true } }); glasses.peer.send('room.ready', { ready: true, lobbyId: lobby.lobbyId });
    const seated = (await tv.take('room.state', packet => packet.room.players.every((player: any) => player.ready) && packet.room.players.some((player: any) => player.lobbyChoice?.xr === 'headset'))).room;
    assert.deepEqual(seated.players.find((player: any) => player.id === glasses.id).lobbyChoice, { xr: 'headset', standIn: true });
    tv.send('round.start'); const preparing = await tv.take('round.prepare');
    for (const peer of [tv, glasses.peer, sam.peer, bo.peer]) peer.send('round.ready', { roundId: preparing.roundId });
    const first = await tv.until('first snapshot', view => view.turn.phase === 'handoff');
    assert.equal(first.headsetId, glasses.id); assert.equal(first.pose, null, 'no pose until the headset speaks'); assert.deepEqual(first.people.map(person => person.name).sort(), ['Bo', 'Sam']);
    assert.equal(first.gremlins.filter(gremlin => !gremlin.bot).length, 1); assert.equal(first.gremlins.filter(gremlin => gremlin.bot).length, 1, 'one person free to play gremlin: a computer one joins');
    let turn = first.turn.id, wearer = first.turn.wearer!, gremlin = wearer === sam.id ? bo : sam, wearing = wearer === sam.id ? sam : bo, seq = 0, selects = 0;
    assert.equal(first.turn.wearerName, names[wearer]);
    /** The headset's held input: its pose. `advance` moves the clock while the headset keeps reporting. */
    const pose = (worn = true) => glasses.peer.send('input.state', { roundId: preparing.roundId, seq: seq++, payload: packPose({ ...restPose('standin'), worn, selects, head: { p: [.1, 1.62, -.05], q: [0, 0, 0, 1] } }) });
    const advance = async (ms: number, worn = true) => { for (let passed = 0; passed < ms; passed += 250) { now += 250; if (worn) pose(); await delay(8); } };
    /** Move the clock, a quarter second at a time, until the TV's view says so. */
    const reach = async (label: string, predicate: (view: View) => boolean, maxMs: number, worn = true) => { for (let passed = 0; passed < maxMs; passed += 250) { if (tv.view && predicate(tv.view)) return tv.view; now += 250; if (worn) pose(); await delay(8); } return tv.until(label, predicate); };
    const act = async (seat: { peer: Peer }, payload: Record<string, unknown>) => { const actionId = String(nextAction.get(seat.peer) ?? 1); nextAction.set(seat.peer, Number(actionId) + 1); seat.peer.send('game.action', { roundId: preparing.roundId, actionId, payload, retireThrough: Number(actionId) - 1 }); return seat.peer.take('action.ack', packet => packet.actionId === actionId); };
    const nextAction = new Map<Peer, number>();

    // The turn waits for the glasses. A first-time wearer gets the lesson, and a pinch belongs to it: it is not the starting gun.
    assert.equal((await act(glasses, { k: 'hop', turn, node: 1 })).accepted, false);
    let view = await reach('ready', value => value.turn.phase === 'ready', 5000), house = HOUSES[view.turn.house];
    assert.deepEqual(unpackPose(view.pose!).head.p, [.1, 1.62, -.05], 'the TV receives the mirrored head pose in the public view'); assert.equal(unpackPose(view.pose!).worn, true);
    assert.equal(view.lesson!.step, 0); selects++; await advance(1500); assert.equal(tv.view!.turn.phase, 'ready');
    const home = house.nodes[house.start].room, inside = house.hops(view.wearer.node, view.machines).find(node => house.nodes[node].room === home && node !== view.lesson!.node)!;
    assert((await act(glasses, { k: 'hop', turn, node: inside })).accepted); view = await tv.until('the first step of the lesson', value => value.lesson?.step === 1);
    assert.equal((await act(glasses, { k: 'start', turn })).reason, 'Finish the lesson first, or skip it.'); assert((await act(glasses, { k: 'skip', turn })).accepted);
    assert((await act(glasses, { k: 'start', turn, charm: 'wick' })).accepted); view = await reach('live', value => value.turn.phase === 'live', 3000); assert.equal(view.turn.charm, 'wick'); assert.equal(view.lesson, null); await advance(500);
    // The wearer blinks to a wisp; a phone drops goo from its vent; the wearer's own phone may not.
    const hop = house.hops(view.wearer.node, view.machines)[0];
    assert((await act(glasses, { k: 'hop', turn, node: hop })).accepted); view = await tv.until('hopped', value => value.wearer.node === hop);
    assert.equal((await act(sam.id === gremlin.id ? bo : sam, { k: 'play', turn, kind: 'goo', node: 5 })).accepted, false, 'the wearer does not play gremlin');
    const lurking = view.gremlins.find(item => item.id === gremlin.id)!, spot = house.nodes.findIndex((node, index) => node.room === house.vents[lurking.vent].room && index !== view.wearer.node && index !== house.exit && !view.traps.some(trap => trap.node === index));
    const dropped = await act(gremlin, { k: 'play', turn, kind: 'goo', node: spot }); assert.equal(dropped.accepted, true, dropped.reason);
    view = await tv.until('goo in the house', value => value.traps.some(trap => trap.kind === 'goo' && trap.by === gremlin.id)); assert.equal(sam.peer.view!.traps.length, view.traps.length, 'phones see the same public view');
    assert.equal((await act(gremlin, { k: 'hop', turn, node: hop })).accepted, false, 'phones do not move the wearer');
    assert.equal((await act(glasses, { k: 'hop', turn: turn + 5, node: hop })).reason, 'That turn is over.');
    // The headset goes silent: the platform neutralises its held input and the turn pauses with the clock frozen.
    const before = view.turn.remainingMs; view = await reach('paused', value => value.turn.phase === 'paused', 9000, false); assert.equal(view.pose, null);
    const frozen = view.turn.remainingMs; assert(frozen <= before && frozen > before - 3000, `${before} → ${frozen}`); await advance(4000, false); assert.equal(tv.view!.turn.remainingMs, frozen);
    view = await reach('resumed', value => value.turn.phase === 'live', 5000);
    // Time runs out; the recap names the wearer; then the other person is up, in the next house of the tour.
    view = await reach('recap', value => value.turn.phase === 'recap', 160000); const firstHouse = view.turn.house; assert.equal(view.recap!.wearerName, names[wearer]); assert.equal(view.recap!.escaped, false);
    view = await reach('second turn', value => value.turn.id === turn + 1, 12000);
    assert.notEqual(view.turn.wearer, wearer); assert.equal(view.turn.id, turn + 1); assert.notEqual(view.turn.house, firstHouse); house = HOUSES[view.turn.house]; assert.equal(view.machines.length, house.machines.length);
    turn = view.turn.id; wearer = view.turn.wearer!; [wearing, gremlin] = [gremlin, wearing];
    // The second wearer's phone starts the turn, lesson or no lesson, and they collect the three cogs and leave by the Great Door.
    await reach('ready again', value => value.turn.phase === 'ready', 5000);
    assert.equal((await act(gremlin, { k: 'start', turn })).accepted, false); assert.equal((await act(wearing, { k: 'start', turn })).accepted, true); view = await reach('live again', value => value.turn.phase === 'live', 2000);
    for (;;) {
      view = tv.view!; if (view.turn.phase !== 'live' || view.openAt) break;
      const here = view.wearer.node, goal = view.cogs.length ? [...view.cogs].sort((a, b) => house.route(here, a, view.machines)!.length - house.route(here, b, view.machines)!.length)[0] : house.exit, path = house.route(here, goal, view.machines)!;
      const next = path[2] !== undefined && house.hops(here, view.machines).includes(path[2]) ? path[2] : path[1];
      await advance(500); const ack = await act(glasses, { k: 'hop', turn, node: next }); if (!ack.accepted) assert.match(ack.reason, /Still landing|cannot hop|laces|Great Door/);
      await advance(250);
    }
    view = await reach('escaped', value => value.turn.phase === 'recap', 6000); assert.equal(view.recap!.escaped, true, 'the second wearer got out'); assert.equal(view.recap!.wearerName, names[wearer]);
    // Finale, then the platform's results: two people, no device seat.
    view = await reach('finale', value => value.turn.phase === 'finale', 12000); assert.deepEqual(view.standings.map(row => row.name).sort(), ['Bo', 'Sam']); assert.equal(view.standings[0].id, wearer);
    await reach('results', () => !!tv.results, 65000); const results = await tv.take('round.results'); assert.equal(results.outcome.complete, true);
    assert.deepEqual(results.outcome.rows.map((row: any) => row.playerId).sort(), [sam.id, bo.id].sort()); assert(!results.outcome.rows.some((row: any) => row.playerId === glasses.id)); assert(results.outcome.winners.includes(wearer));
    assert.equal(room.roomView().phase, 'results');
    // Play again: the same seats, the same headset choice, a fresh lobby.
    tv.send('game.select', { gameId: 'wall-gremlins', settings: { seconds: 120 } }); const again = (await tv.take('room.state', packet => packet.room.phase === 'lobby' && packet.room.lobbyId !== lobby.lobbyId)).room;
    assert.deepEqual(again.players.find((player: any) => player.id === glasses.id).lobbyChoice, { xr: 'headset', standIn: true }); assert.equal(again.players.length, 3);
  } finally { for (const peer of peers) peer.socket.terminate(); await room.close(); await new Promise<void>(resolve => server.close(() => resolve())); }
});

test('XR lobby reserves one seat for the glasses and settles competing claims before the round', async () => {
  const game = games.find(item => item.manifest.id === 'wall-gremlins')!;
  const server = createServer(), room = createRoomServer(server, [{ ...game, manifest: { ...game.manifest, players: { min: 1, max: 3 } } }]);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address(); assert(address && typeof address !== 'string');
  const peers: Peer[] = [];
  const connect = async () => {
    const peer = new Peer(new WebSocket(`ws://127.0.0.1:${address.port}/ws`));
    peers.push(peer);
    await new Promise<void>(resolve => peer.socket.once('open', resolve));
    return peer;
  };
  try {
    const tv = await connect(); tv.send('room.create');
    const { code } = (await tv.take('room.welcome')).room;
    tv.send('game.select', { gameId: game.manifest.id, settings: {} });
    const { lobbyId } = (await tv.take('room.state', p => p.room.phase === 'lobby')).room;
    const join = async (name: string) => {
      const peer = await connect();
      peer.send('room.join', { name, code });
      await peer.take('room.welcome');
      return peer;
    };
    const a = await join('Ava'), b = await join('Bee'), spare = await join('Dee');
    for (const phone of [a, b]) phone.send('room.ready', { ready: true, lobbyId });
    await tv.take('room.state', p => p.room.players.filter((seat: any) => seat.ready).length === 2);
    spare.send('room.ready', { ready: true, lobbyId });
    assert.match((await spare.take('error')).reason, /last spot is for the glasses/);
    const glasses = await join('Glasses');
    const claim = { lobbyId, payload: { xr: 'headset', standIn: true } };
    glasses.send('lobby.choice', claim);
    await tv.take('room.state', p => p.room.players.some((seat: any) => seat.lobbyChoice?.xr === 'headset'));
    spare.send('lobby.choice', claim);
    assert.match((await spare.take('error')).reason, /Another device claimed/);
    glasses.send('room.ready', { ready: true, lobbyId });
    const lineup = (await tv.take('room.state', p => p.room.players.filter((seat: any) => seat.ready).length === 3)).room.players;
    assert.deepEqual(lineup.filter((seat: any) => seat.ready).map((seat: any) => seat.name).sort(), ['Ava', 'Bee', 'Glasses']);
    tv.send('round.start');
    await tv.take('round.prepare');
  } finally {
    for (const peer of peers) peer.socket.terminate();
    await room.close();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
