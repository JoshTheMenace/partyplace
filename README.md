# Party Place

Discovery, My Library and shared-room play.

In **Discover**, add games to **My Library**. The games live in the separate [partyplay-games repository](https://github.com/JoshTheMenace/partyplay-games), pinned here as the `game-modules` submodule. See [repository setup](docs/REPOSITORIES.md) and [catalog curation](catalog/README.md).

## Run

On this Mac, double-click **PartyPlay** on the Desktop. It starts the server in the background and opens the dashboard at port 4361. Opening it again reuses the running server; closing the browser leaves games available to phones. A fresh start rebuilds the games in an isolated launcher directory and retains Blockwild autosaves in `output/world-saves`. Startup logs are in `~/Library/Logs/PartyPlay/launcher.log`; server logs are in `output/dashboard-launcher/server.log`.

To install the shortcut on another Mac after installing dependencies, run `node scripts/install-desktop-launcher.mjs`. It points at this checkout, so reinstall it if you move the repository. From a terminal, `node scripts/launch-dashboard.mjs` provides the same launch behavior.

Requires Node 22.13+ and npm:

```sh
git clone --recurse-submodules https://github.com/JoshTheMenace/partyplace.git
cd partyplace
npm ci
npm start
```

The launcher builds the browser app and one Node server, then prints local and LAN addresses. It does not open additional browser windows. The default port is 4317; choose an unused port with `PORT=4360 npm start`. The server binds to every interface by default. For a reverse proxy, set `HOST=127.0.0.1 PUBLIC_ORIGIN=https://your-party-host.example` so room links and QR codes point to the proxy. A loopback-only server without `PUBLIC_ORIGIN` does not advertise LAN phone links. For existing live sessions, use an isolated build instead of replacing their assets:

```sh
npm run build:isolated -- my-library-build
npm run serve:isolated -- my-library-build 4360
```

Open the printed address. Choose a game directly or host a room and invite phones with its QR code. A shared screen can be a laptop or TV. In **Discover**, use the filters to find games you can play solo, without a TV or with XR glasses.

## Local host download

`npm run package:local-host -- <run-name>` builds a Mac folder in `output/local-host/<run>/` with the games, catalog and Node runtime. Double-click **PartyPlay.app** for normal hosting. For glasses, double-click **Start PartyPlay XR.command** instead and leave that window open. The browser opens the TV view. Phones join over the same Wi-Fi and the lobby shows an HTTPS link for the glasses.

Both launchers use the same saves in `~/Library/Application Support/PartyPlay`. Finish your room before switching launchers. **Stop PartyPlay.command** ends either session. See the [local host guide](docs/LOCAL-HOST.md) for requirements and checks.

## Games

The [catalog](catalog/sources.json) lists 20 games. Each game’s page explains its controls and room size. To switch between games and keep the room together, the host can choose **Back to picker**. Players keep their seats and confirm when ready for the next game.

### Play with XR glasses

Choose **XR glasses** in Discover. Whoever joins as the glasses wears them for the whole game. Solo, the glasses are enough. In a group, everyone else joins by phone. The TV mirrors the game. To try it on one computer, choose **Open stand-in setup** in the TV lobby. Join in the new window, choose **Stand-in headset** and start the game on the TV. Keep both windows visible. The [XR guide](docs/party-platform/XR.md) has the setup steps, controls and hardware checklist.

| Game | In the glasses | On phones | Up to |
| --- | --- | --- | ---: |
| Thin Air | Draw with glowing ink | Turn the sketch and guess the word | 63 phones |
| Wall Gremlins | Escape the shifting house | Ambush the explorer from inside the walls | 63 phones |
| Something’s Off | Spot changes on the shelves | Secretly alter the exhibits | 63 phones |
| Bad Advice | Try the machines and call out a liar | Shout clues, bluff and vote | 63 phones |
| Teapot Tiptoe | Find the disguised mice | Hide for at least 45 seconds, then steal crumbs | 32 phones |
| Tiny Town Tantrum | Stop the cars | Dodge the giant and deliver batteries | 32 phones |
| Duck Duck Splat | Dodge flying food | Run the kitchen and throw together | 32 phones |

Phones need a network that can reach the laptop. Guest Wi-Fi isolation, VPNs and firewalls may block joining. Remote hosting is not provided. Saved seats support reconnect; a disconnected collection host has a two-minute grace period. Blockwild worlds autosave on the server every 30 seconds and before normal teardown. Latest and previous worlds can be resumed from the lobby after everyone taps Ready; host controls still download/import permanent copies. Files live in `output/world-saves`, or `PARTY_SAVE_ROOT` if set. Isolated QA builds use their own save directory unless explicitly overridden. Kitchen campaign stars are saved in the host browser.

## Structure

- `apps/party-client`: dashboard, catalog, shared room and round UI.
- `apps/party-server`: HTTP, optional HTTPS and the shared WebSocket room server.
- `packages/games/<id>`: game modules with manifests, rules, UI and tests.
- `packages/games/kart-party`: Kart Party simulation, courses, renderer and controls.
- `packages/party-*`: shared contracts, transport, UI, 3D and XR support.
- `public/games/kart-party`: existing Kart fonts/music; other game assets live in their own folders.

Installed room manifests determine player limits. Discovery metadata and search stay separate from the rules and private game content.

## Validate

```sh
npm run typecheck
npm run lint
npm run test:all
npm run build
```

Never run Prettier. `npm test` runs collection tests; `npm run test:kart` runs 350 retained Kart checks. Dashboard/filter and mounted-server tests live under `tests/`. Current dashboard integration and browser evidence: [dashboard QA](output/dashboard/QA.md). Current Blockwild Survival rework: [gameplay](packages/games/blockwild/SURVIVAL.md) and [QA](output/blockwild/SURVIVAL-QA.md). Earlier independent Blockwild/Kitchen release evaluation: [current status](output/production-review/STATUS.md) and [final QA](output/production-review/QA.md).

Use one browser QA owner at a time, prefer headless, and keep at most three visible QA windows across the batch. Preserve user sessions and close only owned resources. Physical phones, Wi-Fi load, TV viewing distance, accessibility certification and human group playtests remain distinct from desktop browser emulation.

Kart's existing music is included. Music for the other games remains reserved for the user. No deployment, staging, commits or pushes are implied by local builds.

Project architecture and contribution guidance: [agent handbook](docs/party-platform/AGENT-HANDBOOK.md), [UI contract](.agents/skills/party-platform-ui/SKILL.md), [3D readiness](docs/party-platform/3D-READINESS.md), [Kart Party](packages/games/kart-party/README.md).
