/**
 * Thin Air on the real room server, over WebSockets. A phone joins and readies before anybody has the glasses, and the seat
 * that joins as the glasses still draws every word: of the evening, of the rematch and of the next round. On the way: the
 * lesson, cards, ink, guesses, a hat word, the laugh vote, a stuck drawing skipped, and a second TV that joins mid-turn.
 */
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
  /** Every private seat this socket was ever sent, and every wearer it was ever told of. */
  seats = new Set<unknown>(); wearers = new Set<unknown>();
  /** Snapshots arrive with the ink omitted unless it changed: restore them as a screen does. */
  constructor(public socket: WebSocket) {
    socket.on('message', data => { this.biggest = Math.max(this.biggest, data.toString().length); const packet = JSON.parse(data.toString());
      if (packet.type === 'game.snapshot') { const full = this.cache.decode(packet, manifest.snapshotCache); if (!full) return this.send('snapshot.sync', { roundId: packet.roundId }); packet.publicView = full.publicView; this.seats.add(packet.privateView?.seat); this.wearers.add((full.publicView as PublicView).wearer); }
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

test('Thin Air real room: a phone joins and readies first; the glasses seat draws every word of the evening, the rematch and the next round', async () => {
  let now = 1000;
  const server = createServer(), room = createRoomServer(server, games.filter(game => game.manifest.id === 'thin-air'), { now: () => now, tickMs: 5, startDelayMs: 0, prepareTimeoutMs: 20000, seed: () => 4242 });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address(); assert(address && typeof address !== 'string');
  const connect = async () => { const peer = new Peer(new WebSocket(`ws://127.0.0.1:${address.port}/ws`)); await new Promise<void>(resolve => peer.socket.once('open', resolve)); return peer; };
  try {
    const host = await connect(), settings = { seconds: 45, length: 'quick' }; host.send('room.create');
    const created = await host.take('room.welcome'), code = created.room.code;
    host.send('game.select', { gameId: 'thin-air', play: false, settings });
    let lobby = (await host.take('room.state', packet => packet.room.gameId === 'thin-air' && packet.room.phase === 'lobby')).room;
    const join = async (name: string) => { const peer = await connect(); peer.send('room.join', { code, name }); const welcome = await peer.take('room.welcome'); peer.token = welcome.token; peer.playerId = welcome.playerId; return peer; };
    const allReady = (packet: Packet) => packet.room.lobbyId === lobby.lobbyId && packet.room.players.length === 4 && packet.room.players.every((p: any) => p.ready);
    // The report: Mira joins on her phone and taps Ready before anybody has the glasses. So do two more phones. The room cannot start.
    const phones = [await join('Mira'), await join('Oskar'), await join('Lin')], [mira, oskar, lin] = phones;
    for (const phone of phones) phone.send('room.ready', { ready: true, lobbyId: lobby.lobbyId });
    await host.take('room.state', packet => packet.room.players.length === 3 && packet.room.players.every((p: any) => p.ready));
    host.send('round.start'); assert.match((await host.take('error')).reason, /No glasses yet/);
    // Then Noor joins as the glasses. Mira is still first in the room, and it makes no difference.
    const glasses = await join('Noor');
    glasses.send('lobby.choice', { lobbyId: lobby.lobbyId, payload: { xr: 'headset', standIn: true } }); glasses.send('room.ready', { ready: true, lobbyId: lobby.lobbyId });
    assert.deepEqual((await host.take('room.state', allReady)).room.players.map((p: any) => p.name), ['Mira', 'Oskar', 'Lin', 'Noor']);
    host.send('round.start');
    let roundId = (await host.take('round.prepare')).roundId as string; const everyone = [host, glasses, ...phones];
    for (const peer of everyone) peer.send('round.ready', { roundId });
    await host.take('game.snapshot', packet => packet.roundId === roundId);

    // The headset holds its pose (and pen) as input; every step is 100 ms of room time, or longer strides through a wait.
    let pen: Record<string, unknown> | null = null, worn = true;
    const step = async (predicate: (view: PublicView) => boolean = () => true, limit = 400, ms = 100) => {
      for (let i = 0; i < limit; i++) {
        glasses.send('input.state', { roundId, seq: ++glasses.input, payload: { pose: packPose({ ...restPose('standin'), worn }), tip: '', pen } });
        await delay(4); now += ms;
        const packet = await host.take('game.snapshot', p => p.roundId === roundId && p.serverTime === now);
        if (predicate(packet.publicView)) return packet.publicView as PublicView;
      }
      throw Error('The public view never matched.');
    };
    const latest = async <T,>(peer: Peer) => { const packet = await peer.take('game.snapshot', p => p.roundId === roundId && p.serverTime === now); return packet as { publicView: PublicView; privateView: T }; };
    let view = await step(v => v.phase === 'ready');
    const index = (peer: Peer) => view.roster.findIndex(seat => seat.id === peer.playerId);
    assert.equal(view.headsetId, glasses.playerId); assert.equal(view.wearer, glasses.playerId); assert.equal(view.turns, 3);
    assert.deepEqual(view.roster.map(seat => [seat.name, seat.bot]), [['Noor', false], ['Mira', false], ['Oskar', false], ['Lin', false]], 'the artist, then three guessers: no computer is needed');

    // A first-time wearer has the lesson, then sees three words and picks one. No phone can do any of it, and no other socket ever receives the words.
    assert.equal(view.lesson, true); const lesson = (await latest<HeadsetView>(glasses)).privateView; assert.equal(lesson.fresh, true); assert.equal(lesson.choices, null);
    for (const kind of ['taught', 'pick', 'skip']) assert.equal((await mira.act(roundId, { kind, turn: view.turn, index: 0 })).accepted, false, `a phone cannot ${kind}`);
    assert.equal((await glasses.act(roundId, { kind: 'taught', turn: view.turn })).accepted, true);
    await step(); const choices = (await latest<HeadsetView>(glasses)).privateView.choices!; assert.equal(choices.length, 3);
    const leaks = (word: string) => [host, ...phones].flatMap(peer => peer.packets).filter(packet => JSON.stringify(packet).toLowerCase().includes(word));
    assert.equal((await glasses.act(roundId, { kind: 'pick', turn: view.turn, index: 0 })).accepted, true);
    const word = choices[0].word; view = await step(v => v.phase === 'live');
    assert.equal((await latest<HeadsetView>(glasses)).privateView.word, word); assert.equal(view.word, undefined); assert.match(view.mask, /^[_ '-]+$/); assert.equal(view.mask.length, word.length);

    // A stroke streams as overlapping tails in held input; the TV sees it grow, then receives the closed stroke once.
    const points: P3[] = Array.from({ length: 90 }, (_, i) => [Math.sin(i / 6) * .2, 1.4 + Math.cos(i / 6) * .2, -.6]), all = packPoints(points);
    for (const sent of [20, 45, 70]) { pen = { t: view.turn, k: 1, c: 2, ...tailOf(all.slice(0, sent * 6)), on: true }; view = await step(v => !!v.pen && v.pen.i + pointCount(v.pen.d) === sent); assert.equal(view.ink.length, 0); }
    pen = { t: view.turn, k: 1, c: 2, ...tailOf(all), on: false }; view = await step(v => v.ink.length === 1);
    assert.equal(view.pen, null); assert.equal(view.ink[0][0], '2'); assert(pointCount(view.ink[0].slice(1)) > 10 && pointCount(view.ink[0].slice(1)) <= 90);
    assert.equal((await latest<HeadsetView>(glasses)).privateView.closed, 1);
    // A malformed pen is refused without disturbing the drawing.
    glasses.send('input.state', { roundId, seq: ++glasses.input, payload: { pose: packPose(restPose()), tip: '', pen: { t: view.turn, k: 2, c: 9, i: 0, d: 'zz', on: true } } }); assert.match((await glasses.take('error')).reason, /Invalid pen/);

    // Guesses: wrong text is public, a correct guess is not, and only the headset seat ever held the word.
    assert.equal((await glasses.act(roundId, { kind: 'guess', turn: view.turn, text: word })).reason, 'The glasses draw. Phones guess.');
    assert.equal((await mira.act(roundId, { kind: 'guess', turn: view.turn, text: 'a sleepy walrus' })).accepted, true);
    view = await step(v => v.feed.length === 1); assert.deepEqual(view.feed.map(({ by, kind, text }) => [by, kind, text]), [[index(mira), 'wrong', 'a sleepy walrus']]);
    // A word for the hat goes in over the wire and comes back to its writer only; a rude one is turned away with a reason.
    assert.equal((await mira.act(roundId, { kind: 'hat', text: 'The Neighbour’s Cat' })).accepted, true); assert.equal((await mira.act(roundId, { kind: 'hat', text: [...'tihs yloh'].reverse().join('') })).reason, 'Keep it friendly: that one is not going in the hat.');
    view = await step(v => v.hat === 1); assert.deepEqual((await latest<PhoneView>(mira)).privateView.hat, ["the neighbour's cat"]); assert.deepEqual((await latest<PhoneView>(oskar)).privateView.hat, []);
    assert.deepEqual(leaks(word), [], 'no packet to the TV or a phone carried the word before anyone typed it');
    for (const { word: other } of choices) assert.deepEqual([host, oskar, lin].flatMap(peer => peer.packets).filter(packet => JSON.stringify(packet).toLowerCase().includes(other)), []);
    assert.equal((await oskar.act(roundId, { kind: 'guess', turn: view.turn, text: ` ${word.toUpperCase()}! ` })).accepted, true);
    view = await step(v => v.got.length === 1); assert.deepEqual(view.got, [index(oskar)]); assert.equal(view.feed.at(-1)!.text, undefined);
    const mine = (await latest<PhoneView>(oskar)).privateView; assert(mine.points! >= 400, String(mine.points)); assert.equal((await latest<PhoneView>(mira)).privateView.points, null);

    // A second TV opens mid-turn: its first snapshot carries the whole drawing and the roster.
    const late = await connect(); late.send('room.join', { code, role: 'display' }); await late.take('room.welcome');
    const first = (await late.take('game.snapshot', packet => packet.roundId === roundId)).publicView as PublicView;
    assert.deepEqual(first.ink, view.ink); assert.equal(first.roster.length, 4); assert.equal(first.word, undefined);
    // Between changes, a snapshot is small: the ink travels only when it changes.
    host.biggest = 0; await step(); await step(); assert(host.biggest < 1600, `${host.biggest} bytes without new ink`);

    // The glasses come off: the turn pauses and the clock holds. Back on: it resumes and runs out. Then the reveal.
    worn = false; pen = null; view = await step(v => v.phase === 'paused'); const held = view.remainingMs;
    view = await step(); view = await step(); assert.equal(view.remainingMs, held); assert.equal((await lin.act(roundId, { kind: 'skip', turn: view.turn })).accepted, false, 'a drawing under way is never a phone’s to end');
    worn = true; view = await step(v => v.phase === 'live'); view = await step(v => v.phase === 'recap', 200, 500);
    assert.equal(view.word, word); assert.equal(view.mask, word); assert.equal(index(glasses), 0);
    assert.equal(view.gains![index(oskar)], mine.points); assert(view.gains![0] > 0, 'the artist scores for the drawing'); const walrus = view.wrong!.find(item => item.text === 'a sleepy walrus')!; assert.deepEqual([walrus.by, walrus.laughs], [index(mira), 0]);
    // The laugh vote: the wrong guess the room liked best is the crowd favourite before the next drawing.
    assert.equal((await oskar.act(roundId, { kind: 'laugh', turn: view.turn, n: walrus.n })).accepted, true); assert.equal((await mira.act(roundId, { kind: 'laugh', turn: view.turn, n: walrus.n })).reason, 'You cannot vote for your own guess.');
    // The same artist again: a new turn id, an empty sky, and the old turn's actions are refused.
    view = await step(v => v.phase === 'handoff' || v.phase === 'ready', 100, 500); assert.equal(view.index, 1); assert.deepEqual(view.ink, []); assert.equal(view.wearer, glasses.playerId); assert.deepEqual(view.fave, { by: index(mira), text: 'a sleepy walrus' });
    assert.equal((await mira.act(roundId, { kind: 'guess', turn: view.turn - 1, text: 'late' })).reason, 'That turn is over.');

    /** The artist picks a card and these phones all get it. */
    const play = async (turn: number, card: number, right: Peer[]) => {
      view = await step(v => v.turn === turn && v.phase === 'ready', 100, 500); assert.equal(view.wearer, glasses.playerId); assert.equal(view.lesson, false, 'the lesson is given once');
      const answer = (await latest<HeadsetView>(glasses)).privateView.choices![card].word;
      assert.equal((await glasses.act(roundId, { kind: 'pick', turn, index: card })).accepted, true); view = await step(v => v.phase === 'live');
      for (const phone of right) assert.equal((await phone.act(roundId, { kind: 'guess', turn, text: answer })).accepted, true);
      view = await step(v => v.phase === 'recap'); return answer;
    };
    // Drawing 2 is Mira's word from the hat: she sits it out and scores with the artist. Drawing 3 is the last.
    assert.equal(await play(2, 3, [oskar, lin]), "the neighbour's cat"); assert.equal(view.author, index(mira)); assert(view.gains![0] > 0); assert.equal(view.gains![index(mira)], view.gains![0]);
    await play(3, 0, phones); view = await step(v => v.phase === 'finale', 100, 500);
    assert.equal(view.wearer, null); assert.equal(view.roster[0].id, glasses.playerId); assert(view.scores.every(score => score > 0), 'the artist is on the board with everyone else');

    // Play again from a phone: the same artist, a clean board, no second lesson.
    assert.equal((await lin.act(roundId, { kind: 'again', turn: view.turn })).accepted, true);
    view = await step(v => v.phase === 'ready'); assert.deepEqual([view.turn, view.index, view.wearer, view.lesson], [4, 0, glasses.playerId, false]); assert.deepEqual(view.scores, [0, 0, 0, 0]);
    // The glasses come off and stay off. For a minute nothing can be skipped; then a phone may skip that drawing, and what waits is the same artist's next one.
    worn = false; view = await step(v => v.phase === 'handoff'); assert.equal((await mira.act(roundId, { kind: 'skip', turn: 4 })).accepted, false);
    view = await step(v => v.nudge, 100, 1000); assert.equal((await glasses.act(roundId, { kind: 'skip', turn: 4 })).accepted, false);
    assert.equal((await mira.act(roundId, { kind: 'skip', turn: 4 })).accepted, true); view = await step(); assert.deepEqual([view.turn, view.index, view.phase, view.wearer], [5, 1, 'handoff', glasses.playerId]);
    // Back on a head: the offer is gone and the last two drawings are theirs. Then the results, with a row for the glasses player.
    worn = true; view = await step(v => v.phase === 'ready'); assert.equal(view.nudge, false); assert.equal((await oskar.act(roundId, { kind: 'skip', turn: 5 })).accepted, false);
    await play(5, 0, phones); await play(6, 0, phones); view = await step(v => v.phase === 'finale', 100, 500);
    for (let waited = 0; room.roomView().phase !== 'results'; waited += 500) { now += 500; await delay(6); assert(waited < 60000, 'the round should complete'); }
    const result = (await host.take('round.results', packet => packet.roundId === roundId)).outcome;
    assert.equal(result.complete, true); assert.deepEqual(result.rows.map((row: Packet) => row.playerId).sort(), [glasses, ...phones].map(peer => peer.playerId).sort());
    assert(result.rows.find((row: Packet) => row.playerId === glasses.playerId).score > 0);
    // The whole game, on every socket: the wearer was only ever the glasses seat (nobody, once it was over), and no phone was ever sent the wearer's view.
    assert.deepEqual([...host.wearers], [glasses.playerId, null]); for (const phone of phones) { assert.deepEqual([...phone.seats], ['phone']); assert.deepEqual([...phone.wearers], [glasses.playerId, null]); }
    assert.deepEqual([...glasses.seats], ['headset']);

    // Play again from the results goes back through the lobby. Mira readies first again; the glasses are still Noor's, and they are not taught twice.
    host.send('game.select', { gameId: 'thin-air', play: false, settings });
    const before = lobby.lobbyId; lobby = (await host.take('room.state', packet => packet.room.phase === 'lobby' && packet.room.lobbyId !== before)).room;
    for (const peer of [...phones, glasses]) peer.send('room.ready', { ready: true, lobbyId: lobby.lobbyId });
    await host.take('room.state', allReady); host.send('round.start');
    roundId = (await host.take('round.prepare')).roundId as string; for (const peer of [...everyone, late]) peer.send('round.ready', { roundId });
    view = await step(v => v.phase === 'ready'); assert.deepEqual([view.wearer, view.roster[0].id, view.lesson, view.turn], [glasses.playerId, glasses.playerId, false, 1]);
    assert.equal((await latest<PhoneView>(mira)).privateView.seat, 'phone'); assert.equal((await latest<HeadsetView>(glasses)).privateView.choices!.length, 3);
    assert(Math.max(...everyone.map(peer => peer.biggest), late.biggest) < MAX_MESSAGE_BYTES);
  } finally { await room.close(); await new Promise<void>(resolve => server.close(() => resolve())); }
});
