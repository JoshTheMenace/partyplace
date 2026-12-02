import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { WebSocket } from 'ws';
import { games } from '../apps/party-server/src/registry';
import { createRoomServer } from '../apps/party-server/src/room-server';
import { route, type Cell } from '../packages/games/wall-gremlins/src/maze';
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
    tv.send('game.select', { gameId: 'wall-gremlins', settings: { seconds: 60 } });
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

    // The turn waits for the glasses, then for the wearer's pinch.
    assert.equal((await act(glasses, { k: 'hop', turn, cx: 0, cy: 0 })).accepted, false);
    let view = await reach('ready', value => value.turn.phase === 'ready', 5000);
    assert.deepEqual(unpackPose(view.pose!).head.p, [.1, 1.62, -.05], 'the TV receives the mirrored head pose in the public view'); assert.equal(unpackPose(view.pose!).worn, true);
    selects++; view = await reach('live', value => value.turn.phase === 'live', 3000);
    // The wearer hops along a legal route; a phone drops slime ahead; the wearer's own phone may not.
    const path = route(view.maze, [view.wearer.cx, view.wearer.cy], view.key as Cell)!, hop = path[1];
    assert((await act(glasses, { k: 'hop', turn, cx: hop[0], cy: hop[1] })).accepted); view = await tv.until('hopped', value => value.wearer.cx === hop[0] && value.wearer.cy === hop[1]);
    assert.equal((await act(sam.id === gremlin.id ? bo : sam, { k: 'play', turn, kind: 'slime', cx: 3, cy: 3 })).accepted, false, 'the wearer does not play gremlin');
    const far = Array.from({ length: 49 }, (_, i): Cell => [i % 7, Math.floor(i / 7)]).find(cell => Math.max(Math.abs(cell[0] - view.wearer.cx), Math.abs(cell[1] - view.wearer.cy)) >= 2 && !(cell[0] === view.exit[0] && cell[1] === view.exit[1]) && !(view.key && cell[0] === view.key[0] && cell[1] === view.key[1]) && !(cell[0] === view.start[0] && cell[1] === view.start[1]))!;
    const dropped = await act(gremlin, { k: 'play', turn, kind: 'slime', cx: far[0], cy: far[1] }); assert.equal(dropped.accepted, true, dropped.reason);
    view = await tv.until('slime on the map', value => value.traps.some(trap => trap.kind === 'slime' && trap.by === gremlin.id)); assert.equal(sam.peer.view!.traps.length, view.traps.length, 'phones see the same public view');
    assert.equal((await act(gremlin, { k: 'hop', turn, cx: hop[0], cy: hop[1] })).accepted, false, 'phones do not move the wearer');
    assert.equal((await act(glasses, { k: 'hop', turn: turn + 5, cx: path[0][0], cy: path[0][1] })).reason, 'That turn is over.');
    // The headset goes silent: the platform neutralises its held input and the turn pauses with the clock frozen.
    const before = view.turn.remainingMs; view = await reach('paused', value => value.turn.phase === 'paused', 9000, false); assert.equal(view.pose, null);
    const frozen = view.turn.remainingMs; assert(frozen <= before && frozen > before - 3000, `${before} → ${frozen}`); await advance(4000, false); assert.equal(tv.view!.turn.remainingMs, frozen);
    view = await reach('resumed', value => value.turn.phase === 'live', 5000);
    // Time runs out; the recap names the wearer; then the other person is up with a new maze.
    const firstMaze = JSON.stringify(view.maze); view = await reach('recap', value => value.turn.phase === 'recap', 70000); assert.equal(view.recap!.wearerName, names[wearer]); assert.equal(view.recap!.escaped, false);
    view = await reach('second turn', value => value.turn.id === turn + 1, 12000);
    assert.notEqual(view.turn.wearer, wearer); assert.equal(view.turn.id, turn + 1); assert.notEqual(JSON.stringify(view.maze), firstMaze);
    turn = view.turn.id; wearer = view.turn.wearer!; [wearing, gremlin] = [gremlin, wearing];
    // The second wearer's phone starts the turn instead of a pinch, and they walk to the key and out.
    await reach('ready again', value => value.turn.phase === 'ready', 5000);
    assert.equal((await act(gremlin, { k: 'start', turn })).accepted, false); assert.equal((await act(wearing, { k: 'start', turn })).accepted, true); view = await reach('live again', value => value.turn.phase === 'live', 2000);
    for (const goal of ['key', 'exit'] as const) for (;;) {
      view = tv.view!; if (view.turn.phase !== 'live') break; const at: Cell = [view.wearer.cx, view.wearer.cy], target = (goal === 'key' ? view.key : view.exit) as Cell | null; if (!target || at[0] === target[0] && at[1] === target[1]) break;
      const blocked = (cell: Cell) => view.traps.some(trap => trap.kind === 'wall' && trap.cx === cell[0] && trap.cy === cell[1]), next = route(view.maze, at, target)![1];
      await advance(1250); const ack = await act(glasses, { k: blocked(next) ? 'poke' : 'hop', turn, cx: next[0], cy: next[1] }); if (!ack.accepted) assert.match(ack.reason, /Still landing|cannot hop/);
      await advance(250);
    }
    view = await reach('escaped', value => value.turn.phase === 'recap', 1000); assert.equal(view.recap!.escaped, true, 'the second wearer got out'); assert.equal(view.recap!.wearerName, names[wearer]);
    // Finale, then the platform's results: two people, no device seat.
    view = await reach('finale', value => value.turn.phase === 'finale', 12000); assert.deepEqual(view.standings.map(row => row.name).sort(), ['Bo', 'Sam']); assert.equal(view.standings[0].id, wearer);
    await reach('results', () => !!tv.results, 65000); const results = await tv.take('round.results'); assert.equal(results.outcome.complete, true);
    assert.deepEqual(results.outcome.rows.map((row: any) => row.playerId).sort(), [sam.id, bo.id].sort()); assert(!results.outcome.rows.some((row: any) => row.playerId === glasses.id)); assert(results.outcome.winners.includes(wearer));
    assert.equal(room.roomView().phase, 'results');
    // Play again: the same seats, the same headset choice, a fresh lobby.
    tv.send('game.select', { gameId: 'wall-gremlins', settings: { seconds: 60 } }); const again = (await tv.take('room.state', packet => packet.room.phase === 'lobby' && packet.room.lobbyId !== lobby.lobbyId)).room;
    assert.deepEqual(again.players.find((player: any) => player.id === glasses.id).lobbyChoice, { xr: 'headset', standIn: true }); assert.equal(again.players.length, 3);
  } finally { for (const peer of peers) peer.socket.terminate(); await room.close(); await new Promise<void>(resolve => server.close(() => resolve())); }
});
