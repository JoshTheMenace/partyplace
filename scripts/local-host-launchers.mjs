import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Keep the launch and stop scripts usable with the bundled runtime and an empty working directory. */
export function writeLaunchers(folder) {
  const write = (file, body) => writeFileSync(resolve(folder, file), `#!/bin/sh
HERE="$(CDPATH= cd -P "$(dirname "$0")" && pwd)" || exit 1
export PARTY_DATA_DIR="\${PARTY_DATA_DIR:-$HOME/Library/Application Support/PartyPlay}"
${body}
`, { mode: 0o755 });
  write('PartyPlay.app/Contents/MacOS/PartyPlay', `mkdir -p "$PARTY_DATA_DIR/logs" || { /usr/bin/osascript -e 'display alert "PartyPlay could not start" message "The PartyPlay data folder could not be created in Application Support." as critical'; exit 1; }
exec "$HERE/../Resources/node" "$HERE/../Resources/app/local-host.mjs" >> "$PARTY_DATA_DIR/logs/local-host.log" 2>&1`);
  write('Start PartyPlay XR.command', `export PARTY_HTTPS=1
echo "Leave this window open during your XR game."
"$HERE/PartyPlay.app/Contents/MacOS/PartyPlay" || {
  /usr/bin/tail -n 1 "$PARTY_DATA_DIR/logs/local-host.log"
  exit 1
}`);
  write('Stop PartyPlay.command', 'exec "$HERE/PartyPlay.app/Contents/Resources/node" "$HERE/PartyPlay.app/Contents/Resources/app/local-host.mjs" --stop');
}
