import { manifest as inkwaveManifest } from '../../../packages/games/inkwave/src/manifest';
import { rules as inkwaveRules } from '../../../packages/games/inkwave/src/server';
import { manifest as ichiManifest } from '../../../packages/games/ichi/src/manifest';
import { rules as ichiRules } from '../../../packages/games/ichi/src/server';
import { manifest as nightJobManifest } from '../../../packages/games/night-job/src/manifest';
import { rules as nightJobRules } from '../../../packages/games/night-job/src/server';
import { manifest as phonedigManifest } from '../../../packages/games/phonedig/src/manifest';
import { rules as phonedigRules } from '../../../packages/games/phonedig/src/server';
import { manifest as hotpotManifest } from '../../../packages/games/hotpot/src/manifest';
import { rules as hotpotRules } from '../../../packages/games/hotpot/src/server';
import { manifest as starshipManifest } from '../../../packages/games/starship-scramble/src/manifest';
import { rules as starshipRules } from '../../../packages/games/starship-scramble/src/server';
import { manifest as kartManifest } from '../../../packages/games/kart-party/src/manifest';
import { rules as kartRules } from '../../../packages/games/kart-party/src/server';
import { manifest as blockwildManifest } from '../../../packages/games/blockwild/src/manifest';
import { rules as blockwildRules } from '../../../packages/games/blockwild/src/server';
import { manifest as kitchenManifest } from '../../../packages/games/kitchen-rush/src/manifest';
import { rules as kitchenRules } from '../../../packages/games/kitchen-rush/src/server';
import { manifest as hijinksManifest } from '../../../packages/games/hijinks/src/manifest';
import { rules as hijinksRules } from '../../../packages/games/hijinks/src/server';
import { manifest as trolleyManifest } from '../../../packages/games/trolley-court/src/manifest';
import { rules as trolleyRules } from '../../../packages/games/trolley-court/src/server';
import { manifest as teapotManifest } from '../../../packages/games/teapot-tiptoe/src/manifest';
import { rules as teapotRules } from '../../../packages/games/teapot-tiptoe/src/server';
import { manifest as splatManifest } from '../../../packages/games/duck-duck-splat/src/manifest';
import { rules as splatRules } from '../../../packages/games/duck-duck-splat/src/server';
import { manifest as thinAirManifest } from '../../../packages/games/thin-air/src/manifest';
import { rules as thinAirRules } from '../../../packages/games/thin-air/src/server';
import { manifest as tantrumManifest } from '../../../packages/games/tiny-town-tantrum/src/manifest';
import { rules as tantrumRules } from '../../../packages/games/tiny-town-tantrum/src/server';
import { manifest as somethingsOffManifest } from '../../../packages/games/somethings-off/src/manifest';
import { rules as somethingsOffRules } from '../../../packages/games/somethings-off/src/server';
import { manifest as badAdviceManifest } from '../../../packages/games/bad-advice/src/manifest';
import { rules as badAdviceRules } from '../../../packages/games/bad-advice/src/server';
import { manifest as gremlinsManifest } from '../../../packages/games/wall-gremlins/src/manifest';
import { rules as gremlinsRules } from '../../../packages/games/wall-gremlins/src/server';
import type { RegisteredGame } from './room-server';
import { manifest as settlersManifest } from '../../../packages/games/island-settlers/src/manifest';
import { rules as settlersRules } from '../../../packages/games/island-settlers/src/server';
import { manifest as skyManifest } from '../../../packages/games/sky-clash/src/manifest';
import { rules as skyRules } from '../../../packages/games/sky-clash/src/server';
export const games: RegisteredGame[] = [
  { manifest: inkwaveManifest, rules: inkwaveRules },
  { manifest: ichiManifest, rules: ichiRules, actionLimits: { perPlayer: 512, maxBytes: 1024, history: 'window' } },
  { manifest: nightJobManifest, rules: nightJobRules },
  { manifest: phonedigManifest, rules: phonedigRules, actionLimits: { perPlayer: 256, maxBytes: 1024, history: 'window' } },
  { manifest: hotpotManifest, rules: hotpotRules, actionLimits: { perPlayer: 256, maxBytes: 1024, history: 'window' } },
  { manifest: starshipManifest, rules: starshipRules, actionLimits: { perPlayer: 256, maxBytes: 1024, history: 'window' } },
  { manifest: settlersManifest, rules: settlersRules, actionLimits: { perPlayer: 4096, maxBytes: 1024 } },
  { manifest: skyManifest, rules: skyRules },
  { manifest: kartManifest, rules: kartRules },
  { manifest: blockwildManifest, rules: blockwildRules }, { manifest: kitchenManifest, rules: kitchenRules },
  { manifest: hijinksManifest, rules: hijinksRules, actionLimits: { perPlayer: 256, maxBytes: 32768, history: 'window' } },
  { manifest: trolleyManifest, rules: trolleyRules, actionLimits: { perPlayer: 1024, maxBytes: 1024, history: 'window' } },
  { manifest: gremlinsManifest, rules: gremlinsRules, actionLimits: { perPlayer: 256, maxBytes: 256, history: 'window' } },
  { manifest: teapotManifest, rules: teapotRules, actionLimits: { perPlayer: 256, maxBytes: 256, history: 'window' } },
  { manifest: splatManifest, rules: splatRules, actionLimits: { perPlayer: 256, maxBytes: 1024, history: 'window' } },
  { manifest: thinAirManifest, rules: thinAirRules, actionLimits: { perPlayer: 256, maxBytes: 512, history: 'window' } },
  { manifest: tantrumManifest, rules: tantrumRules, actionLimits: { perPlayer: 256, maxBytes: 256, history: 'window' } },
  { manifest: somethingsOffManifest, rules: somethingsOffRules, actionLimits: { perPlayer: 256, maxBytes: 256, history: 'window' } },
  { manifest: badAdviceManifest, rules: badAdviceRules, actionLimits: { perPlayer: 256, maxBytes: 256, history: 'window' } },
];
/** Installed games by id with their manifest roster, for catalog validation. Read after the QA fixture below registers. */
export const rosters = () => new Map(games.map(game => [game.manifest.id, game.manifest.players]));

if (process.env.PARTY_QA === '1') { const [{ manifest }, { rules }] = await Promise.all([import('../../../packages/games/scene-lab/src/manifest'), import('../../../packages/games/scene-lab/src/server')]); games.push({ manifest, rules }, await import('./crowd-lab')); }
if (process.env.PARTY_QA === '1') { const [{ manifest }, { rules }] = await Promise.all([import('../../../packages/games/xr-lab/src/manifest'), import('../../../packages/games/xr-lab/src/server')]); games.push({ manifest, rules }); }
