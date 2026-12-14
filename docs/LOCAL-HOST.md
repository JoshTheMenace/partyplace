# PartyPlay Local Host

The downloaded folder runs the shared display, room server and [installed catalog](../catalog/sources.json) on a Mac. It includes the Node runtime. Phones join over the same Wi-Fi.

The first distribution was tested on Apple silicon in September 2026. Its Node.js 24 runtime required macOS 13.5 or later. The XR launcher still needs an end-to-end check on a Mac with physical glasses.

## What the user gets

`PartyPlay Local Host/`
- Double-click **PartyPlay.app** to open the dashboard at `http://localhost:4350` or the next free port. Opening it again reuses the running host.
- For glasses, double-click **Start PartyPlay XR.command** before opening a room. Keep its window open while you play.
- **Stop PartyPlay.command** ends either kind of session.
- **README.txt** has quick instructions.

Inside the app: `Contents/Resources/node` (Node.js runtime, thinned to this Mac's architecture), `Contents/Resources/app/` (`local-host.mjs`, `client/`, `catalog/sources.json`) and `Contents/Resources/LICENSES/` (Node.js license, bundled package licenses, notice for fonts and music).

User data never lives in the folder. Default location: `~/Library/Application Support/PartyPlay/` with `world-saves/` (per-room autosaves, same format as the hosted server), `logs/local-host.log`, `instance.json` (port, pid, a random instance id and a random stop token for the running host, mode 0600) and a transient `startup.lock`. Deleting or replacing the folder keeps saves. `PARTY_DATA_DIR` overrides the location.

## Using glasses

Choose **Discover → XR glasses** on the Mac. The XR launcher adds HTTPS for the glasses. It uses the next available port after HTTP unless you set `PARTY_HTTPS_PORT`. Both links lead to the same rooms. If the normal host is already running, finish your room and stop hosting before opening the XR launcher.

On first use the launcher needs the `openssl` command or an existing certificate and key. By default it keeps them in the data folder under `tls/`. Set `PARTY_TLS_DIR` to choose another folder. Check the [XR setup guide](party-platform/XR.md) for certificate trust and the stand-in option.

## Stopping

Any of:
1. Connection help in the browser on the hosting Mac shows "Running on this computer" with **Stop hosting on this computer**. Phones see "Hosted on a computer on this network" and no button.
2. `Stop PartyPlay.command` in the downloaded folder.
3. Terminal: `PartyPlay.app/Contents/Resources/node PartyPlay.app/Contents/Resources/app/local-host.mjs --stop`.

Every path uses the same verified handshake and none of them signals a process id. The stop request must arrive on a loopback socket with a loopback `Host`, and must either be a same-origin browser request whose `Origin` also names this machine, or carry the recorded stop token as a bearer header. Any other site name in `Host` or `Origin` (DNS rebinding) and any LAN address is refused with 403; a hosted server answers 404. The command line first confirms through `/api/health` that the answering host reports the instance id in `instance.json`; if it does not, the record is treated as stale and removed without touching whatever is on that port. Stopping ends the room for everyone connected.

Two launches racing on the same data directory are serialized by `startup.lock`. Dead owners and incomplete locks abandoned for over 30 seconds are reclaimed; a live starter keeps its lock, and another launch gives up after 15 seconds. A freshly created, incomplete lock is allowed time to record its owner. A second launch reuses the running host only when health returns the same instance id.

## Building the distribution

From a checkout with dependencies installed, on macOS:

```sh
npm run package:local-host -- <unique-run-name>
```

Output under `output/local-host/<run>/` (ignored by Git): `PartyPlay Local Host/` folder, `PartyPlay-Local-Host-macos-<arch>.zip`, `build/` (the client and bundles it was made from) and `manifest.json` with SHA-256 hashes. The script refuses an existing run name. It copies the Node runtime that ran it, so build on the kind of Mac you are shipping to. The Node.js license text is fetched once from the Node.js repository and cached under `output/local-host/`; set `PARTY_NODE_LICENSE` to a local copy to build offline.

The same `npm run build` used for the hosted server now also emits `local-host.mjs`, so hosted and local use one build of one application. `apps/party-server/src/app.ts` is the shared application; `main.ts` is the hosted entry; `local-host.ts` is the packaged entry.

## Verifying a package

```sh
PARTY_LOCAL_HOST_APP="$PWD/output/local-host/<run>/PartyPlay Local Host/PartyPlay.app" node --import tsx --test tests/local-host.test.ts
```

The packaged test launches the app with no Node on `PATH` and a temporary `PARTY_DATA_DIR`, waits for `/api/health` to report `host: "local"` with the installed game count and the recorded instance id, fetches the catalog, the page and a bundled Kart asset, launches again and confirms reuse, runs `Stop PartyPlay.command` against a record with a forged identity and confirms the host is untouched, then runs it against the real record and confirms the process exits and the record is removed. It also checks the stop token never appears in the log. Without the variable the test is skipped. Unit tests cover the authorization matrix (malformed Origin and Host, foreign Origin, rebinding Host, LAN sockets, wrong token, hosted 404) and four concurrent launches on one data directory.

## Limits of this slice

- macOS 13.5 or later, Apple silicon build, tested only on the Mac that produced it. Intel Macs would need a package built on an Intel Mac. No Windows or Linux artifact exists.
- Ad-hoc signed, not notarized. Gatekeeper may block a copy downloaded from the internet; how a given macOS version lets the user allow it has not been tested here.
- Not tested on a clean machine or with the internet disconnected. The design needs no internet, but that is an untested claim until Codex or the user runs it.
- Phone URLs are plain HTTP on the LAN, as with `npm start`. Guest networks with client isolation, VPNs and firewalls can block joining. macOS may show a firewall prompt for `node` on first launch.
- No update mechanism: replace the folder with a new package. Saves are unaffected.
- Games ship with the package. Replace the folder to install an updated catalog.
- Browser QA of the local host UI (Connection help wording on host and phone, stop button) is owned by Codex and recorded separately.
