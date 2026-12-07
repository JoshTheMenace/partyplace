/** Thin Air on the real room server: a headset seat and three phones play a turn over WebSockets (lesson, cards, ink, guesses, a hat word, the laugh vote), and a second TV joins mid-turn. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { WebSocket } from 'ws';
import { MAX_MESSAGE_BYTES } from '../packages/party-contract/src/index';
import { SnapshotDecoder } from '../packages/party-contract/src/snapshot-cache';
import { packPose, restPose } from '../packages/party-xr/src/index';
import { games } from '../apps/party-server/src/registry';
import { createRoomServer } from '../apps/party-server/src/room-server';
import { manifest } from '../packages/games/thin-air/src/manifest';
import { packPoints, pointCount, tailOf, type P3 } from '../packages/games/thin-air/src/ink';
import type { HeadsetView, PhoneView, PublicView } from '../packages/games/thin-air/src/types';

type Packet = Record<string, any>;
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
class Peer {
  packets: Packet[] = []; seq = 0; input = 0; biggest = 0; cache = new SnapshotDecoder(); token = ''; playerId: string | null = null;
  /** Snapshots arrive with the ink omitted unless it changed: restore them as a screen does. */
  constructor(public socket: WebSocket) {
    socket.on('message', data => { this.biggest = Math.max(this.biggest, data.toString().length); const packet = JSON.parse(data.toString());
      if (packet.type === 'game.snapshot') { const full = this.cache.decode(packet, manifest.snapshotCache); if (!full) return this.send('snapshot.sync', { roundId: packet.roundId }); packet.publicView = full.publicView; }
      this.packets.push(packet); });
    socket.on('error', () => {});
  }
  send(type: string, payload: Record<string, unknown> = {}) { this.socket.send(JSON.stringify({ v: '1.0', type, ...payload })); }
  async take(type: string, predicate: (packet: Packet) => boolean = () => true): Promise<Packet> {
    for (let attempt = 0; attempt < 800; attempt++) {
      const index = this.packets.findIndex(packet => packet.type === type && predicate(packet));
      if (index >= 0) return this.packets.splice(index, 1)[0];
      await delay(5);
    }
    throw Error(`Timed out waiting for ${type}: ${JSON.stringify(this.packets.filter(packet => packet.type === 'error'))}`);
  }
  async act(roundId: string, payload: Record<string, unknown>) {
    const actionId = String(++this.seq);
    this.send('game.action', { roundId, actionId, retireThrough: this.seq - 1, payload });
    return this.take('action.ack', packet => packet.actionId === actionId);
  }
}

test('Thin Air real room: glasses and three phones play a turn; the word stays in the headset seat; a second TV joins mid-turn', async () => {
  let now = 1000;
  const server = createServer(), room = createRoomServer(server, games.filter(game => game.manifest.id === 'thin-air'), { now: () => now, tickMs: 5, startDelayMs: 0, prepareTimeoutMs: 20000, seed: () => 4242 });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address(); assert(address && typeof address !== 'string');
  const connect = async () => { const peer = new Peer(new WebSocket(`ws://127.0.0.1:${address.port}/ws`)); await new Promise<void>(resolve => peer.socket.once('open', resolve)); return peer; };
  try {
    const host = await connect(); host.send('room.create');
    const created = await host.take('room.welcome'), code = created.room.code;
    host.send('game.select', { gameId: 'thin-air', play: false, settings: { seconds: 45 } });
    const lobby = (await host.take('room.state', packet => packet.room.gameId === 'thin-air' && packet.room.phase === 'lobby')).room;
    const join = async (name: string) => { const peer = await connect(); peer.send('room.join', { code, name }); const welcome = await peer.take('room.welcome'); peer.token = welcome.token; peer.playerId = welcome.playerId; return peer; };
    // Nobody is the glasses yet: the room cannot start.
    const phones = [await join('Mira'), await join('Oskar'), await join('Lin')];
    for (const phone of phones) phone.send('room.ready', { ready: true, lobbyId: lobby.lobbyId });
    await host.take('room.state', packet => packet.room.players.length === 3 && packet.room.players.every((p: any) => p.ready));
    host.send('round.start'); assert.match((await host.take('error')).reason, /No glasses yet/);
    const glasses = await join('Glasses');
    glasses.send('lobby.choice', { lobbyId: lobby.lobbyId, payload: { xr: 'headset', standIn: true } }); glasses.send('room.ready', { ready: true, lobbyId: lobby.lobbyId });
    await host.take('room.state', packet => packet.room.players.length === 4 && packet.room.players.every((p: any) => p.ready));
    host.send('round.start');
    const preparing = await host.take('round.prepare'), roundId = preparing.roundId as string, everyone = [host, glasses, ...phones];
    for (const peer of everyone) peer.send('round.ready', { roundId });
    await host.take('game.snapshot', packet => packet.roundId === roundId);

    // The headset holds its pose (and pen) as input; every step is 100 ms of room time.
    let pen: Record<string, unknown> | null = null, worn = true;
    const step = async (predicate: (view: PublicView) => boolean = () => true, limit = 400) => {
      for (let i = 0; i < limit; i++) {
        glasses.send('input.state', { roundId, seq: ++glasses.input, payload: { pose: packPose({ ...restPose('standin'), worn }), tip: '', pen } });
        await delay(4); now += 100;
        const packet = await host.take('game.snapshot', p => p.roundId === roundId && p.serverTime === now);
        if (predicate(packet.publicView)) return packet.publicView as PublicView;
      }
      throw Error('The public view never matched.');
    };
    const latest = async <T,>(peer: Peer) => { const packet = await peer.take('game.snapshot', p => p.roundId === roundId && p.serverTime === now); return packet as { publicView: PublicView; privateView: T }; };
    let view = await step(v => v.phase === 'ready');
    const wearer = phones.find(phone => phone.playerId === view.wearer)!, guessers = phones.filter(phone => phone !== wearer);
    assert.equal(view.headsetId, glasses.playerId); assert.deepEqual(view.roster.map(seat => seat.bot), [false, false, false, true], 'three people and one computer guesser');

    // The wearer confirms the glasses are on, takes the first-time lesson, sees three words and picks one. No other socket ever receives them.
    assert.equal((await latest<HeadsetView>(glasses)).privateView.choices, null);
    assert.equal((await phones[0].act(roundId, { kind: 'here', turn: view.turn })).reason, 'Only the glasses can say they are on.');
    assert.equal((await glasses.act(roundId, { kind: 'here', turn: view.turn })).accepted, true);
    view = await step(v => v.lesson); const lesson = (await latest<HeadsetView>(glasses)).privateView; assert.equal(lesson.fresh, true); assert.equal(lesson.choices, null);
    assert.equal((await glasses.act(roundId, { kind: 'taught', turn: view.turn })).accepted, true);
    await step(); const choices = (await latest<HeadsetView>(glasses)).privateView.choices!; assert.equal(choices.length, 3);
    const leaks = (word: string) => [host, ...phones].flatMap(peer => peer.packets).filter(packet => JSON.stringify(packet).toLowerCase().includes(word));
    assert.equal((await glasses.act(roundId, { kind: 'pick', turn: view.turn, index: 0 })).accepted, true);
    const word = choices[0].word; view = await step(v => v.phase === 'live');
    assert.equal((await latest<HeadsetView>(glasses)).privateView.word, word); assert.equal(view.word, undefined); assert.match(view.mask, /^[_ '-]+$/); assert.equal(view.mask.length, word.length);
    assert.equal((await latest<PhoneView>(wearer)).privateView.seat, 'phone');

    // A stroke streams as overlapping tails in held input; the TV sees it grow, then receives the closed stroke once.
    const points: P3[] = Array.from({ length: 90 }, (_, i) => [Math.sin(i / 6) * .2, 1.4 + Math.cos(i / 6) * .2, -.6]), all = packPoints(points);
    for (const sent of [20, 45, 70]) { pen = { t: view.turn, k: 1, c: 2, ...tailOf(all.slice(0, sent * 6)), on: true }; view = await step(v => !!v.pen && v.pen.i + pointCount(v.pen.d) === sent); assert.equal(view.ink.length, 0); }
    pen = { t: view.turn, k: 1, c: 2, ...tailOf(all), on: false }; view = await step(v => v.ink.length === 1);
    assert.equal(view.pen, null); assert.equal(view.ink[0][0], '2'); assert(pointCount(view.ink[0].slice(1)) > 10 && pointCount(view.ink[0].slice(1)) <= 90);
    assert.equal((await latest<HeadsetView>(glasses)).privateView.closed, 1);
    // A malformed pen is refused without disturbing the drawing.
    glasses.send('input.state', { roundId, seq: ++glasses.input, payload: { pose: packPose(restPose()), tip: '', pen: { t: view.turn, k: 2, c: 9, i: 0, d: 'zz', on: true } } }); assert.match((await glasses.take('error')).reason, /Invalid pen/);

    // Guesses: wrong text is public, a correct guess is not, and only the headset seat ever held the word.
    assert.equal((await wearer.act(roundId, { kind: 'guess', turn: view.turn, text: word })).reason, 'You are drawing this one.');
    assert.equal((await guessers[0].act(roundId, { kind: 'guess', turn: view.turn, text: 'a sleepy walrus' })).accepted, true);
    const index = (peer: Peer) => view.roster.findIndex(seat => seat.id === peer.playerId);
    view = await step(v => v.feed.length === 1); assert.deepEqual(view.feed.map(({ by, kind, text }) => [by, kind, text]), [[index(guessers[0]), 'wrong', 'a sleepy walrus']]);
    // A word for the hat goes in over the wire and comes back to its writer only; a rude one is turned away with a reason.
    assert.equal((await guessers[0].act(roundId, { kind: 'hat', text: 'The Neighbour’s Cat' })).accepted, true); assert.equal((await guessers[0].act(roundId, { kind: 'hat', text: [...'tihs yloh'].reverse().join('') })).reason, 'Keep it friendly: that one is not going in the hat.');
    view = await step(v => v.hat === 1); assert.deepEqual((await latest<PhoneView>(guessers[0])).privateView.hat, ["the neighbour's cat"]); assert.deepEqual((await latest<PhoneView>(guessers[1])).privateView.hat, []);
    assert.deepEqual(leaks(word), [], 'no packet to the TV or a phone carried the word before anyone typed it');
    for (const { word: other } of choices) assert.deepEqual([host, wearer, guessers[1]].flatMap(peer => peer.packets).filter(packet => JSON.stringify(packet).toLowerCase().includes(other)), []);
    assert.equal((await guessers[1].act(roundId, { kind: 'guess', turn: view.turn, text: ` ${word.toUpperCase()}! ` })).accepted, true);
    view = await step(v => v.got.length === 1); assert.deepEqual(view.got, [index(guessers[1])]); assert.equal(view.feed.at(-1)!.text, undefined);
    const mine = (await latest<PhoneView>(guessers[1])).privateView; assert(mine.points! >= 400, String(mine.points)); assert.equal((await latest<PhoneView>(guessers[0])).privateView.points, null);

    // A second TV opens mid-turn: its first snapshot carries the whole drawing and the roster.
    const late = await connect(); late.send('room.join', { code, role: 'display' }); await late.take('room.welcome');
    const first = (await late.take('game.snapshot', packet => packet.roundId === roundId)).publicView as PublicView;
    assert.deepEqual(first.ink, view.ink); assert.equal(first.roster.length, 4); assert.equal(first.word, undefined);
    // Between changes, a snapshot is small: the ink travels only when it changes.
    host.biggest = 0; await step(); await step(); assert(host.biggest < 1600, `${host.biggest} bytes without new ink`);

    // The glasses come off: the turn pauses and the clock holds. Back on: it resumes and runs out. Then the reveal.
    worn = false; pen = null; view = await step(v => v.phase === 'paused'); const held = view.remainingMs;
    view = await step(); view = await step(); assert.equal(view.remainingMs, held);
    worn = true; view = await step(v => v.phase === 'live'); view = await step(v => v.phase === 'recap', 900);
    assert.equal(view.word, word); assert.equal(view.mask, word);
    assert.equal(view.gains![index(guessers[1])], mine.points); assert(view.gains![index(wearer)] > 0); const walrus = view.wrong!.find(item => item.text === 'a sleepy walrus')!; assert.deepEqual([walrus.by, walrus.laughs], [index(guessers[0]), 0]);
    // The laugh vote: the wrong guess the room liked best is the crowd favourite when the glasses move on.
    assert.equal((await guessers[1].act(roundId, { kind: 'laugh', turn: view.turn, n: walrus.n })).accepted, true); assert.equal((await guessers[0].act(roundId, { kind: 'laugh', turn: view.turn, n: walrus.n })).reason, 'You cannot vote for your own guess.');
    // Next person: a new turn id, an empty sky, and the old turn's actions are refused.
    view = await step(v => v.phase === 'handoff' || v.phase === 'ready', 200); assert.equal(view.index, 1); assert.deepEqual(view.ink, []); assert.notEqual(view.wearer, wearer.playerId); assert.deepEqual(view.fave, { by: index(guessers[0]), text: 'a sleepy walrus' });
    assert.equal((await guessers[0].act(roundId, { kind: 'guess', turn: view.turn - 1, text: 'late' })).reason, 'That turn is over.');
    assert(Math.max(...everyone.map(peer => peer.biggest), late.biggest) < MAX_MESSAGE_BYTES);
  } finally { await room.close(); await new Promise<void>(resolve => server.close(() => resolve())); }
});
