# XR glasses in PartyPlay

One headset, one TV and a phone for each player. The TV can be a laptop. It draws the action from the headset’s poses, with a second view in some games. The headset sends no camera feed. Secret cards, phone votes and hiding places stay on the screens that need them.

## Choose a game

In **Discover**, select **XR glasses**, open a game, choose **Add to library**, then **Play on this screen**. Open **Settings → Game rules** in the lobby to choose a shorter match or change the rules. You can try any of these games with just the display and a headset or stand-in.

| Game | First turn in the glasses | What to do on a phone | Phone seats |
| --- | --- | --- | ---: |
| [Thin Air](../../packages/games/thin-air/README.md) | Draw a secret word in glowing 3D ink. | Turn the sketch, guess the word, then replay or save the drawing. | 63 |
| [Wall Gremlins](../../packages/games/wall-gremlins/README.md) | Find three cogs and escape a moving house. | Scurry between vents, jam the house and guide your pack. | 63 |
| [Something’s Off](../../packages/games/somethings-off/README.md) | Study the shelves and catch the changes after lights out. | Secretly change an exhibit, set a decoy and predict the result. | 63 |
| [Bad Advice](../../packages/games/bad-advice/README.md) | Listen to the shouted clues, operate each machine and accuse a liar. | Give advice in character, plant a flag and predict the accusation. | 63 |
| [Teapot Tiptoe](../../packages/games/teapot-tiptoe/README.md) | Pop dust bunnies during the hide. Hunt the mice once the sheet lifts. | Scurry through the house, disguise, steal crumbs and haunt props. | 32 |
| [Tiny Town Tantrum](../../packages/games/tiny-town-tantrum/README.md) | Stop the cars with a pat, swat or grab. | Drive, shield and deliver batteries to the plaza. | 32 |
| [Duck Duck Splat](../../packages/games/duck-duck-splat/README.md) | Duck, swat and wipe away flying food. | Take turns at the counter, supply the chefs and try Splat Cam. | 32 |

The headset is a player’s seat. Whoever joins as the glasses wears them for the whole game and is scored with everyone else; no game asks a phone player to take them. To swap, finish the game and let the next person join as the glasses. A room with 63 phones and one headset uses all 64 seats. The TV is a display. The smaller games keep one house, street grid or serving counter playable for everyone.

**For a first round** try Thin Air with one artist and two guessers. If your group likes to hide, try Teapot Tiptoe. The mice always have at least 45 seconds. Follow the dots to two purple pads and try a disguise to earn five seconds of quiet running. The TV stays under the dust sheet for the entire hide.

## Play without glasses

Start the usual local server, or use an isolated build on an unused port. The isolated commands keep other builds intact. Use a fresh build name for each build.

```sh
npm run build:isolated -- xr-night
npm run serve:isolated -- xr-night 4410
```

1. On the TV, open `http://localhost:4410` and choose a game. Keep that window visible as the host.
2. Choose **Open stand-in setup** on the TV. In the new window, select **Join the room** and then **Stand-in headset (no XR)**. If a tab opens, drag it into its own window. Keep both windows visible while the game loads and aim in the stand-in window. For a group, keep private clues off the TV by joining with the room code on a separate device, expand **This device is the glasses** and choose **Stand-in headset (no XR)**.
3. Whoever joins as the glasses is the player who wears them, for the whole game. Decide who that is before you start. Solo, you can skip the phones. In a group, everyone else joins on a phone. Scan the room QR code or choose **Join with a code**, then select **I’m on a phone · Ready**. When the glasses and players are ready, choose **Start game** on the TV.
4. In the stand-in, move the mouse to point, click to pinch, hold to drag, and right-drag or use the arrow keys to look. WASD moves the head. R and F raise and lower it. On a touchscreen use one finger to point and pinch, two to look. Open **Stand-in headset** on this screen for game controls.

If a page reloads, rejoin from the same browser profile. Check the room code and tap **Ready** again if prompted. **Back to picker** keeps the room together between games. One device can claim the headset at a time. To switch devices, unready that device and choose **Use as a phone instead**. The host can remove a disconnected seat.

## Play with glasses

Run the TV and glasses on the same local network. The headset browser needs WebXR, a trusted secure connection and permission to enter the requested session. Start the server with its HTTPS listener, for example on the isolated build above after stopping its previous serving process.

```sh
npm run serve:isolated -- xr-night 4410 --https
```

1. Host the game on the TV over HTTP. The lobby shows the room code and the HTTPS address for glasses. Phones can use the normal join link.
2. In the browser on the glasses, open the HTTPS address for this computer. The local certificate may need to be trusted on that device. See the options below.
3. Join the room with a device name and choose **These are the glasses**. On a phone-shaped screen expand **This device is the glasses** to find **XR glasses**.
4. Choose **Start game** on the TV. Put the glasses on and choose **Enter AR** or **Enter VR** on their page. Follow the permission prompt. After a denial the page shows a reason and offers the button again.
5. Follow the placement or warm-up prompts for that game. The same player wears the glasses until the results. To change wearer, finish the game and have the next person take the glasses seat. A hidden or interrupted session releases its input. Live play pauses after the game’s grace period. Return to the session, or enter again if it ended.

**Teapot Tiptoe placement** starts when you look down at a clear spot. Hold your gaze there for three seconds or pinch once to set down the house. You can move and resize it before the hunt. If tracking drops, the mice and the game clock wait together. Look down to place the house again when you return.

**On a slower device**, open **Settings** in the lobby and turn on **Use lighter 3D graphics** before starting. This only changes that screen. You can leave the TV on its normal setting while a phone or the glasses render fewer pixels. Changes during play take effect when the next game loads.

### Mac local host

In a packaged folder, double-click **Start PartyPlay XR.command** before you open a room. Keep its window open.
A standard hosting session stays open if you try to switch during play. After the group finishes, stop hosting and open
the XR launcher. It uses the same saves and the same stop command. The first launch needs OpenSSL or an existing
certificate in `~/Library/Application Support/PartyPlay/tls/`. The usual app launcher still works for stand-in play.

### The https option

| You type | What it does |
| --- | --- |
| `npm start -- --https` | http on `PORT` (4317), https on `PORT + 1` |
| `npm run serve:isolated -- <run> <port> --https` | the same for an isolated QA build |
| `PARTY_HTTPS=1` | the environment form of the flag |
| `PARTY_HTTPS_PORT=4443` | a different https port |
| `PARTY_TLS_DIR=/path` | where `key.pem` and `cert.pem` live (default `output/tls`, which git ignores) |

The certificate is made once with `openssl` for `localhost`, `127.0.0.1` and this computer's network addresses, and reused until one of them changes or it is a week from expiring. To avoid the browser warning altogether, put a certificate your devices already trust in that directory under the same two file names. Only the XR launcher or an explicit HTTPS option starts the second listener.

## Integration notes

- Set `xrHeadset: true` in the manifest and include the headset seat in `players.max`. Use the shared seat parser and start validator. The room reserves the last place for the headset even if the phones ready first.
- The [shared XR package](../../packages/party-xr/README.md) owns the lobby, immersive session, stage, tracked input, mirror, turn handoff and recording tools. `GameClientModule.sceneSeat` selects which screens mount 3D. A phone may have its own scene or use ordinary DOM and canvas controls.
- A whole evening runs inside one platform round so passing the glasses keeps the same session. Entering the platform results unmounts the game scene. For replay, ready the seats again.
- The room sends held pose input while a session is active, even if the browser hides the 2D document. The test clock is opt-in. The normal server uses real time.
- XR Lab is registered only in a QA build. Keep normal builds free of development fixtures.

## Repeat the checks

```sh
node --import tsx --test packages/party-xr/tests/*.test.ts tests/xr-platform.test.ts tests/xr-room.test.ts
export PLAYWRIGHT_CORE=~/.local/opt/pw/node_modules
node packages/party-xr/tools/emulated-xr.mjs --port 4410 --https-port 4411 --game thin-air --out output/xr-night/emulated
node --import tsx packages/games/wall-gremlins/tools/qa-room.mjs --build xr-night --mode room --port 4413 --out output/xr-night/gremlins
```

The emulator check needs the HTTPS server above. The game check starts its own server on a separate port with a stepped clock. See each game’s guide for its full-room, replay and recording commands. Use isolated rooms and leave other sessions running.

## Still to check on hardware

Measure stereo frame rate, battery and thermal behavior, pinch stability, hand occlusion, reach, floor placement, text clarity on see-through optics, sound and comfort. Check that the actual browser grants the requested features and resumes after the glasses come off. Exercise supported Android phone sizes with two thumbs and rotation. An emulated session or a software-rendered browser cannot establish those results.
