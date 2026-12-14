import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parseCatalog } from '../packages/party-catalog/src/index';
import { filterCatalog, gameCatalog } from '../apps/party-client/src/catalog';
import { games } from '../apps/party-server/src/registry';

const catalog = gameCatalog(games.map(game => game.manifest));
test('library exposes all twenty games and truthful solo, shared-screen and development filters', () => {
  assert.equal(catalog.length, 20);
  assert.deepEqual(filterCatalog(catalog, '', 'solo').map(g => g.id), ['kart-party','inkwave','phonedig','hotpot','starship-scramble','island-settlers','blockwild','kitchen-rush']);
  assert.deepEqual(filterCatalog(catalog, '', 'no-tv').map(g => g.id), ['kart-party','inkwave','phonedig','hotpot','starship-scramble','island-settlers','blockwild','kitchen-rush']);
  assert.deepEqual(filterCatalog(catalog, '', 'shared-screen').map(g => g.id), ['ichi','night-job','sky-clash','hijinks','trolley-court','wall-gremlins','teapot-tiptoe','duck-duck-splat','thin-air','tiny-town-tantrum','somethings-off','bad-advice']);
  assert.deepEqual(filterCatalog(catalog, '', 'in-progress').map(g => g.id), ['island-settlers','sky-clash']);
  assert.deepEqual(filterCatalog([{...catalog[0],status:'in-progress'}], '', 'in-progress').map(g=>g.id), ['kart-party']);
  assert.equal(filterCatalog(catalog, '', 'party').length, 14);
  assert.deepEqual(filterCatalog(catalog, '', 'co-op').map(g=>g.id).sort(), ['blockwild','kitchen-rush','night-job','phonedig','starship-scramble']);
});
test('search combines words with the selected filter and handles empty results', () => {
  assert.deepEqual(filterCatalog(catalog, '  COOKING teamwork ', 'co-op').map(g => g.id), ['kitchen-rush']);
  assert.deepEqual(filterCatalog(catalog, 'cooking', 'solo').map(g => g.id), ['kitchen-rush']);
  assert.equal(filterCatalog(catalog, '   ', 'all').length, 20);
  assert.deepEqual(filterCatalog(catalog, 'trivia drawing', 'party').map(g => g.id), ['hijinks']);
});
test('seed metadata describes existing saves without promising offline or licensed downloads', () => {
  assert(catalog.every(game => game.creator?.name && game.detail && game.capabilities?.includes('browser-play')));
  assert.deepEqual(catalog.filter(game => game.capabilities?.includes('server-autosave')).map(game => game.id), ['starship-scramble','blockwild']);
  assert.deepEqual(catalog.filter(game => game.capabilities?.includes('host-browser-progress')).map(game => game.id), ['kitchen-rush']);
  assert(catalog.every(game => !game.capabilities?.some(value => /offline|download|remix|lan-only/.test(value))));
});

test('Night Job discovery and room metadata agree on its roster, controls and development status', () => {
  const room = catalog.find(game => game.id === 'night-job')!;
  const discovery = parseCatalog(JSON.parse(readFileSync(new URL('../catalog/sources.json', import.meta.url), 'utf8'))).flatMap(source => source.games).find(game => game.id === room.id)!;
  for (const key of ['title', 'description', 'players', 'supportsSolo', 'requiresSharedDisplay', 'cooperative', 'controls', 'playTime', 'status', 'creator', 'detail', 'capabilities'] as const) assert.deepEqual(discovery[key], room[key], key);
  assert.deepEqual(room.players, { min: 1, max: 64 });
  assert.equal(room.status, 'ready');
  assert.equal(room.supportsSolo, false); assert.equal(room.requiresSharedDisplay, true);
  assert.deepEqual(room.controls, ['Touch', 'Phone controllers']);
  assert.deepEqual(room.capabilities, ['browser-play', 'shared-display', 'phone-controllers', 'touch']);
  assert.deepEqual(filterCatalog(catalog, 'heist 3d', 'co-op').map(game => game.id), ['night-job']);
});

test('all seven XR games agree on discovery, device requirements and room capacity', () => {
  const sources = parseCatalog(JSON.parse(readFileSync(new URL('../catalog/sources.json', import.meta.url), 'utf8'))).flatMap(source => source.games);
  const xr = filterCatalog(catalog, '', 'xr');
  assert.deepEqual(xr.map(g => g.id), ['wall-gremlins','teapot-tiptoe','duck-duck-splat','thin-air','tiny-town-tantrum','somethings-off','bad-advice']);
  assert.deepEqual(filterCatalog(sources, 'glasses', 'xr').map(g => g.id).sort(), xr.map(g => g.id).sort());
  assert.deepEqual(filterCatalog(xr, 'Grand Macaron', 'all').map(g => g.id), ['teapot-tiptoe']);
  assert.deepEqual(filterCatalog(xr, 'Moonwick', 'all').map(g => g.id), ['wall-gremlins']);
  for (const game of xr) {
    const listing = sources.find(x => x.id === game.id)!;
    for (const key of ['title','description','players','controls','capabilities','playTime','status','requiresSharedDisplay','searchTerms'] as const) {
      assert.deepEqual(listing[key], game[key], `${game.id} ${key}`);
    }
    assert.equal(game.status, 'ready');
    assert(game.requiresSharedDisplay && game.controls.includes('XR glasses'));
    assert.equal(game.players.max - 1, ['thin-air','wall-gremlins','somethings-off','bad-advice'].includes(game.id) ? 63 : 32);
  }
});
