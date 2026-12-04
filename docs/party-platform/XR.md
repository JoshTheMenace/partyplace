# XR glasses in PartyPlay

Added 2026-12. A new kind of game for the collection: one person wears XR glasses, everyone else plays on a phone, and the TV mirrors what the wearer sees. This page is the walkthrough for trying one and the map of what was added to the platform. Building one is covered by [the party-xr README](../../packages/party-xr/README.md).

The first prototype is **Wall Gremlins** (`packages/games/wall-gremlins`): the wearer explores a crooked old house in VR, hunting three cogs to open its Great Door, while the room plays gremlins in its walls: setting traps and jump scares and moving the house about from phones.

## What you need to know first

- **The glasses run the same web page as a phone.** Chrome on Android XR supports WebXR, so there is no app to install. The glasses join the room with the room code, like any device.
- **WebXR only works on https** (or on `localhost`). The party server speaks plain http by default, so it has an opt-in https listener next to it. Phones and the TV can stay on http; it is the same room.
- **The TV receives no video.** The glasses send where the wearer's head and hands are, about 40 times a second, and the TV draws the same scene from that. It runs about a fifth of a second behind.
- **Nothing here has been on real glasses yet.** Everything was built and checked with a stand-in headset (an ordinary browser window playing the wearer's seat) and an emulated XR device. The last section lists what that leaves unproven.

## Try it with no glasses (five minutes, one computer)

```sh
npm start
```

1. Open `http://localhost:4317`. Under **Discover**, open **Wall Gremlins** (marked In progress), **Add to library**, **Play on this screen**. This window is the TV.
2. Open a second browser window at the address under the QR code (or `http://localhost:4317/?join=CODE`). Type a name such as `Glasses`, **Join the room**, then **This device is the glasses → Stand-in headset (no XR)**.
3. Back on the TV: **Start game**.
4. In the stand-in window: move the mouse to aim, click to pinch. Right-drag or the arrow keys look around. The window is labelled **Stand-in headset · preview**.

With nobody on a phone, two computer gremlins play against you. To play the gremlin yourself, join from a phone (scan the code) and tap **I'm on a phone · Ready** before starting.

## Try it with the glasses

On the computer that hosts the party (it and the glasses must be on the same Wi-Fi):

```sh
npm start -- --https
```

It prints, for example:

```
Open the shared display: http://localhost:4317
Phone join address: http://192.168.0.24:4317
XR glasses (WebXR needs https): https://192.168.0.24:4318
The certificate is self-signed and new: accept the browser's warning once on each device that uses https.
```

1. **TV:** `http://localhost:4317` → Wall Gremlins → Play on this screen. The lobby shows the https address for the glasses and the room code.
2. **Phones:** scan the code as usual and tap **I'm on a phone · Ready**.
3. **Glasses:** in Chrome on the glasses, open the https address (`https://192.168.0.24:4318` above).
   - Chrome shows **"Your connection is not private"**, because the certificate is one this computer made for itself. Choose **Advanced → Proceed**. You do this once per device.
   - PartyPlay opens. Choose **Join with a code**, enter the room code and a name (`Glasses`).
   - The lobby offers **These are the glasses**. Pinch it. (If it offers only the phone button, open **This device is the glasses**.)
4. **TV:** **Start game**.
5. **Glasses:** the page now shows a large **Enter VR** button. Put the glasses on properly and pinch it. The first time, Chrome asks permission to use virtual reality (an AR game also asks for the camera). Allow it.
6. You are in the maze. A card says whose turn it is; pinch to start. To leave, use the system's exit gesture or take the glasses off: the game pauses, and the page shows **Enter VR** again.

If something refuses to start, the page on the glasses says why in a sentence (not https, permission blocked, no XR in this browser).

### The https option

| You type | What it does |
| --- | --- |
| `npm start -- --https` | http on `PORT` (4317), https on `PORT + 1` |
| `npm run serve:isolated -- <run> <port> --https` | the same for an isolated QA build |
| `PARTY_HTTPS=1` | the environment form of the flag |
| `PARTY_HTTPS_PORT=4443` | a different https port |
| `PARTY_TLS_DIR=/path` | where `key.pem` and `cert.pem` live (default `output/tls`, which git ignores) |

The certificate is made once with `openssl` for `localhost`, `127.0.0.1` and this computer's network addresses, and reused until one of them changes or it is a week from expiring. To avoid the browser warning altogether, put a certificate your devices already trust in that directory under the same two file names. Without the flag nothing changes: no second listener, no certificate. The packaged local host (`local-host.ts`) does not have the option yet.

## What was added to the platform

| Addition | Where | Why |
| --- | --- | --- |
| `party-xr` | `packages/party-xr` (in the games repository) | Everything XR games share: entering a session, one input abstraction, the stand-in headset, in-world UI, the pose codec, the TV mirror, seats, turns, the flinch meter, sound, tools |
| Per-seat scenes | `GameClientModule.sceneSeat`, `usesScene`, `round-runtime.tsx` | Only the TV and the headset seat mount a 3D scene; phones keep an ordinary 2D controller |
| Held input during a session | `PartySession.immersive`, the `party-immersive` event in `main.tsx`, `mountThreeScene` | A headset's 2D page may report hidden while the session runs; its pose must keep flowing and its scene keep drawing |
| https listener | `apps/party-server/src/tls.ts`, `app.ts`, `main.ts`, `serve-isolated.mjs`, `start-party.mjs`, `secureUrls` in `/api/addresses` | WebXR needs a secure page |
| A test clock for the whole app | `PartyAppOptions.now` | The demo recorder steps time |
| XR Lab | `packages/games/xr-lab`, registered only in QA builds | The smallest AR game on the foundation, for checks and as an example |

None of this changes an existing game: `sceneSeat` and `immersive` do nothing unless a game uses them, and https is off by default.

**A whole evening is one platform round.** The shell unmounts a game's scene at results, which ends an XR session, so the wearer would have to re-enter after every turn. XR games therefore run their turns, recaps and final standings as phases of their own state (as Hijinks runs a night of minigames in one round), and offer their own **Play again** that starts a new evening in the same round. I weighed a platform change that would keep a session alive across rounds and decided against it: it needs a renderer that outlives the round runtime, which is a much larger change than these prototypes justify. After the platform's results screen, **Play again** starts a new round and the wearer pinches **Enter VR** once more.

## Checks you can run

```sh
node --import tsx --test packages/party-xr/tests/*.test.ts tests/xr-platform.test.ts tests/xr-room.test.ts
```

In a browser (see the party-xr README for the flags that make software rendering usable). The first runs against an isolated build you are serving; the second starts the `wall-gremlins` isolated build itself, so build it first and do not serve it at the same time:

```sh
PLAYWRIGHT_CORE=~/.local/opt/pw/node_modules node packages/party-xr/tools/emulated-xr.mjs --port 4410 --https-port 4411 --game wall-gremlins
PLAYWRIGHT_CORE=~/.local/opt/pw/node_modules node --import tsx packages/games/wall-gremlins/tools/qa-flow.mjs --phones 2 --port 4413
```

The first gives the headset page an emulated XR device and walks the real WebXR path: session start, stereo frames, head pose, hand pinch, glasses off and on, leaving and re-entering. The second plays a whole evening through the real pages with a stand-in headset, on a stepped clock; the game's README lists its other runs (alone, gentle rules, eight phones, phone layouts).

## What only real glasses can tell us

- **Whether the session starts.** The emulator implements the WebXR API; Chrome on Android XR may differ in permission prompts, required gestures or the features it grants.
- **Frame rate in stereo.** The scenes are built to a strict budget (about thirty draw calls, no shadows, unlit materials), but no frame has been timed on a headset. Software rendering here says nothing about it.
- **The pinch.** `select` from a hand pinch, the hand's pointing ray and the fingertip joints are standard WebXR, and the emulator confirms the code reads them. How steady the ray is, and whether the targets are large enough, needs a hand.
- **Comfort and scale.** Blink-hopping, the size of the corridors, the distance and size of the in-world text.
- **See-through blending.** On additive optics black is invisible. The UI kit switches to bright outlines there, untested.
- **The 2D page during a session.** If Chrome reports the page hidden, held input still flows by design; whether timers and the socket keep their pace is unknown.
- **Sound in the glasses**, and whether audio starts without another tap after entering.
- **The certificate warning** on the glasses' browser, and whether it remembers the exception.
