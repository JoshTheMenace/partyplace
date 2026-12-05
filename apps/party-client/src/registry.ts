import type { GameClientModule } from '../../../packages/party-ui/src/index';
export type LoadedClient = GameClientModule<any, any, any, any, any>;
export const clients: Record<string, () => Promise<LoadedClient>> = {
  'inkwave': () => import('../../../packages/games/inkwave/src/client').then(module => module.client),
  'ichi': () => import('../../../packages/games/ichi/src/client').then(module => module.client),
  'night-job': () => import('../../../packages/games/night-job/src/client').then(module => module.client),
  'phonedig': () => import('../../../packages/games/phonedig/src/client').then(module => module.client),
  'hotpot': () => import('../../../packages/games/hotpot/src/client').then(module => module.client),
  'starship-scramble': () => import('../../../packages/games/starship-scramble/src/client').then(module => module.client),
  'island-settlers': () => import('../../../packages/games/island-settlers/src/client').then(module => module.client),
  'sky-clash': () => import('../../../packages/games/sky-clash/src/client').then(module => module.client),
  'kart-party': () => import('../../../packages/games/kart-party/src/client').then(module => module.client),
  'blockwild': () => import('../../../packages/games/blockwild/src/client').then(module => module.client),
  'kitchen-rush': () => import('../../../packages/games/kitchen-rush/src/client').then(module => module.client),
  'hijinks': () => import('../../../packages/games/hijinks/src/client').then(module => module.client),
  'trolley-court': () => import('../../../packages/games/trolley-court/src/client').then(module => module.client),
  'wall-gremlins': () => import('../../../packages/games/wall-gremlins/src/client').then(module => module.client),
  'teapot-tiptoe': () => import('../../../packages/games/teapot-tiptoe/src/client').then(module => module.client),
  'duck-duck-splat': () => import('../../../packages/games/duck-duck-splat/src/client').then(module => module.client),
  'thin-air': () => import('../../../packages/games/thin-air/src/client').then(module => module.client),
  'tiny-town-tantrum': () => import('../../../packages/games/tiny-town-tantrum/src/client').then(module => module.client),
  'somethings-off': () => import('../../../packages/games/somethings-off/src/client').then(module => module.client),
  'bad-advice': () => import('../../../packages/games/bad-advice/src/client').then(module => module.client),
};

if (import.meta.env.VITE_PARTY_QA === '1') { clients['scene-lab'] = () => import('../../../packages/games/scene-lab/src/client').then(module => module.client); clients['crowd-lab'] = () => import('./crowd-lab').then(module => module.client); }
if (import.meta.env.VITE_PARTY_QA === '1') clients['xr-lab'] = () => import('../../../packages/games/xr-lab/src/client').then(module => module.client);
