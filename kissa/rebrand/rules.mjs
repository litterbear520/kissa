import { readFileSync } from 'node:fs'
import { IDENTITY, UPSTREAM } from '../identity.mjs'

const { owner, repo } = IDENTITY.releaseRepo
const RELEASE_REPO = `${owner}/${repo}`
const NOT_TESTS = ['!**/*.test.*', '!**/*fixture*', '!**/__fixtures__/**', '!**/testing/**']
const quote = (value) => `'${value}'`
const { mergePoint } = JSON.parse(readFileSync(new URL('../upstream.json', import.meta.url), 'utf8'))

export const RULES = [
  {
    id: 'app-id',
    why: 'macOS bundle ids, helper bundle ids, launchd labels, notification and TCC identity.',
    files: [
      'src/**/*.{ts,tsx,json}',
      'native/**/*.swift',
      'config/**/*.{cjs,mjs,ts,sh}',
      ...NOT_TESTS,
      '!config/electron-builder.config.cjs',
      '!src/main/uninstall/orca-install-identity.ts'
    ],
    find: /com\.stablyai\.orca/g,
    replace: IDENTITY.appId,
    expect: { min: 25 },
    onConflict:
      'Upstream renamed or removed its bundle id; find the new token and point this rule at it.'
  },
  {
    id: 'linux-command-token',
    why: 'Linux CLI and executable name orca-ide, used by the installer, AppImage, WSL, dpkg and orchestration.',
    files: [
      'src/**/*.{ts,tsx,json}',
      'native/**/*.rs',
      'resources/linux/**',
      'config/scripts/**/*.{cjs,mjs}',
      ...NOT_TESTS,
      '!src/main/uninstall/orca-install-identity.ts'
    ],
    // The lookbehind keeps the App Store link (apps.apple.com/app/orca-ide/...) pointing at Orca's mobile app.
    find: /(?<!app\/)\borca-ide\b/g,
    replace: IDENTITY.linuxExecutable,
    expect: { min: 80 },
    onConflict: 'Upstream renamed its Linux command; find the new name and point this rule at it.'
  },
  {
    id: 'home-dir-local-state',
    why: 'Credentials, bots, keybindings and orcad data move from ~/.orca to ~/.kissa; each app encrypts them with its own key.',
    files: [
      'src/main/lark/lark-credential-store.ts',
      'src/main/linear/accounts/linear-credential-paths.ts',
      'src/main/bitbucket/credential-store.ts',
      'src/main/orcad/host-runtime/orcad-app-paths.ts',
      'src/main/orcad/credentials/orcad-plaintext-credential-migration.ts',
      'src/main/zcode/zcode-plan-api-key-store.ts',
      'src/main/jira/site-credential-store.ts',
      'src/main/credentials/encrypted-api-key-file-store.ts',
      'src/main/bots/bot-tool-credentials.ts',
      'src/main/google/google-credential-store.ts',
      'src/main/claude/theme-sync/claude-code-theme-ownership.ts',
      'src/main/telegram/telegram-credential-store.ts',
      'src/main/telegram/telegram-state-store.ts',
      'src/main/keybindings/keybinding-file.ts',
      'src/main/bots/bot-home.ts',
      'src/main/speech/openai-api-key-store.ts',
      'src/main/runtime/terminal/launch/claude-agent-teams-shim-env.ts',
      'src/main/daemon/admission/host-terminal-policy.ts',
      'src/main/minimax/minimax-cookie-store.ts'
    ],
    find: /(join\((?:homedir\(\)|home|homePath|paths\.home), )'\.orca'/g,
    replace: (_match, head) => `${head}${quote(IDENTITY.homeDirName)}`,
    expect: { exact: 20 },
    onConflict:
      'A local state file moved; point the rule at its new path. Agent-hook paths stay on ~/.orca on purpose.'
  },
  {
    id: 'data-dir-name-copies',
    why: 'Code outside Electron (CLI, Codex hooks, serve, bots) rebuilds the data folder name, which follows package name kissa.',
    files: [
      'src/cli/runtime/profile/metadata.ts',
      'src/main/codex/configuration/homes/codex-home-paths.ts',
      'src/shared/remote-runtime/serve-supervisor/serve-bundle-coordination.ts',
      'src/main/bots/bot-home.ts'
    ],
    find: /((?:'Application Support'|appData|'Roaming'\)|'\.config'\)), )'orca'\)/g,
    replace: (_match, head) => `${head}${quote(IDENTITY.packageName)})`,
    expect: { exact: 8 },
    onConflict: 'A copy of the data folder name moved; every copy must equal IDENTITY.packageName.'
  },
  {
    id: 'product-name-folders',
    why: 'Folders named after the product: logs outside Electron, orcad XDG data, bots XDG data, Windows daemon host.',
    files: [
      'src/main/observability/logs-directory.ts',
      'src/main/orcad/host-runtime/orcad-app-paths.ts',
      'src/main/bots/bot-home.ts',
      'src/main/daemon/executable-host/windows/daemon-host-relocation.ts'
    ],
    find: /((?:'Application Support'|APPDATA \?\? home|'\.config'|xdg|paths\.xdgDataHome), )'Orca'\)|LOCAL_HOST_ROOT_NAME = 'Orca'/g,
    replace: (_match, head) => {
      if (!head) return `LOCAL_HOST_ROOT_NAME = ${quote(IDENTITY.productName)}`
      const name = /xdg/i.test(head) ? IDENTITY.orcadXdgDirName : IDENTITY.productName
      return `${head}${quote(name)})`
    },
    expect: { exact: 6 },
    onConflict: 'A product-named folder moved; keep logs, orcad and daemon-host out of Orca\'s folders.'
  },
  {
    id: 'app-name',
    why: 'app.setName at ready and the Windows AppUserModelId base name.',
    files: ['src/main/startup/profile-startup/dev-instance-identity.ts'],
    find: "const BASE_APP_NAME = 'Orca'",
    replace: `const BASE_APP_NAME = ${quote(IDENTITY.productName)}`,
    expect: { exact: 1 },
    onConflict: 'Upstream moved the packaged app name; set it to IDENTITY.productName wherever it went.'
  },
  {
    id: 'cli-command-paths',
    why: 'The global kissa command on macOS and Windows, its macOS fallback path and the bundled Windows launcher name.',
    files: [
      'src/main/cli/installation/cli-install-constants.ts',
      'src/main/cli/installation/cli-install-location.ts',
      'src/main/cli/packaged-assets/bundled-cli-launcher-path.ts',
      'src/shared/cli/orca-cli-command-name.ts'
    ],
    find: /'\/usr\/local\/bin\/orca'|'bin', 'orca'\)\n {4}this\.privilegedRunner|LINUX_CLI_COMMAND_NAME : 'orca'|'bin', 'orca\.exe'\)|return 'orca\.cmd'/g,
    replace: (match) => match.replace(/orca(?=['.])/, IDENTITY.cliCommand),
    expect: { exact: 5 },
    onConflict: 'A CLI install path moved; Kissa must never install or register the bare orca command.'
  },
  {
    id: 'linux-bare-dispatcher',
    why: 'Headless serve writes a bare-name dispatcher; Kissa writes ~/.local/bin/kissa so it never replaces Orca\'s.',
    files: ['src/main/cli/launchers/linux-bare-orca-dispatcher.ts'],
    find: "'.local', 'bin', 'orca')",
    replace: `'.local', 'bin', ${quote(IDENTITY.cliCommand)})`,
    expect: { exact: 2 },
    onConflict: 'The dispatcher path moved; it must not be ~/.local/bin/orca.'
  },
  {
    id: 'appimage-cache-dir',
    why: 'The shared AppImage launcher cache under ~/.cache.',
    files: ['src/main/cli/appimage/appimage-extracted-root.ts'],
    find: "CACHE_DIR_SEGMENTS = ['orca', 'appimage']",
    replace: `CACHE_DIR_SEGMENTS = [${quote(IDENTITY.packageName)}, 'appimage']`,
    expect: { exact: 1 },
    onConflict: 'The AppImage cache folder moved; it must not be ~/.cache/orca.'
  },
  {
    id: 'linux-install-dirs',
    why: 'deb/rpm scripts and the CLI inspector only touch /opt/Kissa, never Orca\'s install folders.',
    files: [
      'resources/linux/packaging/after-install.sh',
      'resources/linux/packaging/after-remove.sh',
      'src/main/cli/installation/cli-command-inspection.ts',
      'src/main/orcad/browser-providers/orcad-browser-provider.ts'
    ],
    find: /\/opt\/(?:Orca|orca-ide|orca)\b/g,
    replace: (match) =>
      match === '/opt/Orca' ? `/opt/${IDENTITY.productName}` : `/opt/${IDENTITY.packageName}`,
    expect: { exact: 9 },
    onConflict: 'An install folder list changed; Kissa\'s package scripts must not touch /opt/Orca or /opt/orca.'
  },
  {
    id: 'macos-cli-shim-app-binary',
    why: 'The bundled macOS CLI shim starts the app binary Contents/MacOS/Kissa.',
    files: ['resources/darwin/bin/orca'],
    find: 'ELECTRON="$CONTENTS/MacOS/Orca"',
    replace: `ELECTRON="$CONTENTS/MacOS/${IDENTITY.productName}"`,
    expect: { exact: 1 },
    onConflict: 'The shim changed how it finds the app binary; point it at MacOS/Kissa.'
  },
  {
    id: 'macos-desktop-app-path',
    why: 'orcad looks for the desktop app binary to drive a browser.',
    files: ['src/main/orcad/browser-providers/orcad-browser-provider.ts'],
    find: "'/Applications/Orca.app/Contents/MacOS/Orca'",
    replace: `'/Applications/${IDENTITY.productName}.app/Contents/MacOS/${IDENTITY.productName}'`,
    expect: { exact: 1 },
    onConflict: 'The desktop app path moved; point it at Kissa.app.'
  },
  {
    id: 'windows-cmd-shim',
    why: 'resources\\bin\\kissa.cmd forwards to kissa.exe.',
    files: ['resources/win32/bin/orca.cmd'],
    find: '%SCRIPT_DIR%orca.exe',
    replace: `%SCRIPT_DIR%${IDENTITY.cliCommand}.exe`,
    expect: { exact: 1 },
    onConflict: 'The cmd shim changed how it finds the launcher; point it at kissa.exe.'
  },
  {
    id: 'windows-cli-launcher-app-exe',
    why: 'The Rust CLI launcher finds the app as Kissa.exe next to resources.',
    files: ['native/windows-cli-launcher/src/main.rs'],
    find: 'Orca.exe',
    replace: `${IDENTITY.windowsExecutable}.exe`,
    expect: { exact: 4 },
    onConflict: 'The launcher changed how it finds the app exe; it must look for Kissa.exe.'
  },
  {
    id: 'windows-cli-launcher-version-info',
    why: 'Version resource of kissa.exe: product name, description and original file name.',
    files: ['native/windows-cli-launcher/build.rs'],
    find: /"Orca"|"Orca CLI Launcher"|"orca\.exe"/g,
    replace: (match) =>
      match === '"orca.exe"'
        ? `"${IDENTITY.cliCommand}.exe"`
        : match.replace('Orca', IDENTITY.productName),
    expect: { exact: 3 },
    onConflict: 'The launcher build script changed; keep the version resource naming Kissa.'
  },
  {
    id: 'protocol-registration',
    why: 'Windows registers kissa:// at launch and must never take orca:// from Orca.',
    files: ['src/main/startup/open-routing/orca-protocol-registration.ts'],
    find: "ProtocolClient('orca')",
    replace: `ProtocolClient(${quote(IDENTITY.protocol)})`,
    expect: { exact: 2 },
    onConflict: 'Protocol registration moved; it must register IDENTITY.protocol only.'
  },
  {
    id: 'deep-link-launch-argv',
    why: 'kissa:// links in launch arguments (Windows, Linux) are read as orca:// by every parser.',
    files: ['src/main/index.ts'],
    find: '  state.deepLinks.capture(process.argv)\n',
    replace: `  process.argv = process.argv.map((arg) => arg.replace(/^${IDENTITY.protocol}:/i, 'orca:'))\n  state.deepLinks.capture(process.argv)\n`,
    expect: { exact: 1 },
    onConflict: 'Launch argument capture moved; rewrite kissa: to orca: before any parser sees argv.'
  },
  {
    id: 'deep-link-second-instance',
    why: 'kissa:// links that reach a running app through second-instance are read as orca://.',
    files: ['src/main/startup/profile-startup/single-instance-lock.ts'],
    find: "app.on('second-instance', (_event, argv) => onSecondInstance(argv))",
    replace: `app.on('second-instance', (_event, argv) =>\n    onSecondInstance(argv.map((arg) => arg.replace(/^${IDENTITY.protocol}:/i, 'orca:')))\n  )`,
    expect: { exact: 1 },
    onConflict: 'The second-instance handler moved; rewrite kissa: to orca: before it routes argv.'
  },
  {
    id: 'deep-link-open-url',
    why: 'kissa:// links that macOS delivers through open-url are read as orca://.',
    files: ['src/main/index.ts'],
    find: "app.on('open-url', (event, url) => {\n",
    replace: `app.on('open-url', (event, rawUrl) => {\n    const url = rawUrl.replace(/^${IDENTITY.protocol}:/i, 'orca:')\n`,
    expect: { exact: 1 },
    onConflict: 'The open-url handler moved; rewrite kissa: to orca: before it routes the URL.'
  },
  {
    id: 'managed-policy-paths',
    why: 'Admin policy lives at /etc/kissa and HKLM\\SOFTWARE\\Policies\\litterbear520\\Kissa, apart from Orca\'s.',
    files: [
      'src/main/orca-profiles/managed-policy/managed-policy-paths.ts',
      'src/main/orca-profiles/managed-policy/managed-policy-reader.ts'
    ],
    find: /'\/etc\/orca\/managed-policy\.json'|StablyAI(?:\\\\Orca)?|'Orca', 'HKLM/g,
    replace: (match) => {
      const { linuxPath, windowsRegistryVendor: vendor, windowsRegistryProduct: product } =
        IDENTITY.managedPolicy
      if (match.startsWith("'/etc/")) return quote(linuxPath)
      if (match.startsWith("'Orca'")) return `${quote(product)}, 'HKLM`
      return match.endsWith('Orca') ? `${vendor}\\\\${product}` : vendor
    },
    expect: { exact: 9 },
    onConflict: 'Managed policy paths moved; every one must use IDENTITY.managedPolicy.'
  },
  {
    id: 'default-serve-port',
    why: 'Default runtime port, so Kissa and Orca can serve side by side.',
    files: ['src/main/runtime/rpc/server/runtime-rpc-pairing-types.ts'],
    find: `export const DEFAULT_WS_PORT = ${UPSTREAM.defaultServePort}`,
    replace: `export const DEFAULT_WS_PORT = ${IDENTITY.defaultServePort}`,
    expect: { exact: 1 },
    onConflict: 'The default port constant moved; set the new one to IDENTITY.defaultServePort.'
  },
  {
    id: 'serve-service-names',
    why: 'systemd unit kissa-serve.service and the launchd log folder; the launchd label follows app-id.',
    files: ['src/cli/runtime/serve/supervision/serve-service-unit.ts'],
    find: /orca-serve(?=[-.])|'Logs', 'Orca'/g,
    replace: (match) =>
      match === 'orca-serve' ? `${IDENTITY.packageName}-serve` : `'Logs', ${quote(IDENTITY.productName)}`,
    expect: { exact: 3 },
    onConflict: 'Serve service naming moved; Kissa\'s units must not reuse orca-serve names.'
  },
  {
    id: 'windows-install-dir-layout',
    why: 'Windows updates pin the install folder only when it holds the app exe and uninstaller, named Kissa.exe here.',
    files: ['src/main/updater/lifecycle/windows-update-install-directory.ts'],
    find: /'Uninstall Orca\.exe'|'orca\.exe',/g,
    replace: (match) =>
      match.startsWith("'Uninstall")
        ? `'Uninstall ${IDENTITY.productName}.exe'`
        : `'${IDENTITY.windowsExecutable.toLowerCase()}.exe',`,
    expect: { exact: 2 },
    onConflict: 'The install-folder layout check moved; it must name Kissa.exe and its uninstaller.'
  },
  {
    id: 'nsis-open-with-progids',
    why: 'Windows "Open with" registrations get Kissa ProgIDs.',
    files: ['config/nsis/orca-installer-hooks.nsh'],
    find: /"Orca\.(Markdown|Tabular)"/g,
    replace: (_match, kind) => `"${IDENTITY.productName}.${kind}"`,
    expect: { exact: 2 },
    onConflict: 'The ProgID defines moved; they must not be Orca.*.'
  },
  {
    id: 'nsis-no-kill-orca-daemon',
    why: 'Kissa\'s uninstaller must not taskkill orca-terminal-daemon.exe, a legacy name only Orca runs.',
    files: ['config/nsis/orca-installer-hooks.nsh'],
    find: '    nsExec::Exec \'taskkill /F /IM "orca-terminal-daemon.exe" $2\'\n    Pop $0\n',
    replace: '',
    expect: { exact: 1 },
    onConflict: 'Uninstall process cleanup changed; Kissa must only kill processes it owns.'
  },
  {
    id: 'nsis-daemon-host-dir',
    why: 'The uninstaller deletes Kissa\'s daemon-host mirrors, never %LOCALAPPDATA%\\Orca.',
    files: ['config/nsis/orca-installer-hooks.nsh'],
    find: '$LOCALAPPDATA\\Orca\\daemon-host',
    replace: `$LOCALAPPDATA\\${IDENTITY.productName}\\daemon-host`,
    expect: { exact: 2 },
    onConflict: 'Daemon-host cleanup moved; it must delete only the Kissa folder.'
  },
  {
    id: 'updater-release-repos',
    why: 'Stable, hourly and adhoc channels, and everything derived from them (orcad releases), read Kissa\'s repo.',
    files: ['src/shared/updater/release-channel.ts'],
    find: /'stablyai\/orca(?:-hourly|-adhoc)?'/g,
    replace: quote(RELEASE_REPO),
    expect: { exact: 3 },
    onConflict: 'Release repo constants moved; every channel must point at IDENTITY.releaseRepo.'
  },
  {
    id: 'updater-release-urls',
    why: 'Feed URL, releases.atom, latest-release redirect and readiness probes, plain and regex-escaped.',
    files: [
      'src/main/updater/lifecycle/updater-setup.ts',
      'src/main/updater/releases/updater-release-feed-fetch.ts',
      'src/main/updater/releases/updater-latest-stable-release.ts',
      'src/main/updater/releases/updater-release-readiness.ts'
    ],
    find: /stablyai(\\?\/)orca(?![\w-])/g,
    replace: (_match, separator) => `${owner}${separator}${repo}`,
    expect: { exact: 7 },
    onConflict: 'An updater URL moved; every one must point at IDENTITY.releaseRepo.'
  },
  {
    id: 'updater-kissa-suffix-is-stable',
    why: 'A -kissa.N version counts as a stable release, so an up-to-date client finds a ready stable release.',
    files: ['src/shared/app-lifecycle/identity/app-version.ts'],
    find: 'return parsed !== null && parsed.prerelease.length > 0\n',
    replace: `return parsed !== null && parsed.prerelease.length > 0 && parsed.prerelease[0] !== '${IDENTITY.versionSuffix}'\n`,
    expect: { exact: 1 },
    onConflict: 'Prerelease detection moved; a version whose first prerelease part is kissa must count as stable.'
  },
  {
    id: 'updater-kissa-suffix-channel',
    why: 'A -kissa.N version is on the stable channel, not rc.',
    files: ['src/shared/updater/release-channel.ts'],
    find: "return normalized.includes('-') ? 'rc' : 'stable'",
    replace: `return normalized.includes('-') && !normalized.includes('-${IDENTITY.versionSuffix}.') ? 'rc' : 'stable'`,
    expect: { exact: 1 },
    onConflict: 'Channel detection moved; a -kissa.N version must map to stable.'
  },
  {
    id: 'updater-no-orca-nudges',
    why: 'No orca.dev nudge or changelog fetches; rollout flags keep their built-in defaults.',
    files: [
      'src/main/updater/nudges/nudge-campaign.ts',
      'src/main/updater/releases/updater-changelog.ts'
    ],
    find: /export async function fetch(?:Nudge\(\)|Changelog\([^)]*\)): Promise<\w+ \| null> \{\n/g,
    replace: (match) => `${match}  return null\n`,
    expect: { exact: 2 },
    onConflict: 'The nudge or changelog fetch moved; it must return null before any request.'
  },
  {
    id: 'builder-chmod-kissa-launcher',
    why: 'afterPack makes the Linux launcher bin/kissa executable.',
    files: ['config/electron-builder.config.cjs'],
    find: "for (const launcherName of ['orca', 'orca-ide'])",
    replace: `for (const launcherName of ['orca', 'orca-ide', ${quote(IDENTITY.cliCommand)}])`,
    expect: { exact: 1 },
    onConflict: 'Launcher chmod moved; it must include bin/kissa.'
  },
  {
    id: 'mac-self-signed-no-team-id',
    why: 'A self-signed certificate has no Team ID, so the terminal-host check must not require one.',
    files: ['config/electron-builder.config.cjs'],
    find: 'expectedTeamId: isMacRelease ? ORCA_MAC_TEAM_ID : null',
    replace: 'expectedTeamId: null',
    expect: { exact: 1 },
    onConflict: 'The Team ID check moved; Kissa\'s self-signed mac build must skip it.'
  },
  {
    id: 'mac-self-signed-codesign-args',
    why: 'Helpers signed with the self-signed identity: no hardened runtime, no Apple timestamp.',
    files: [
      'config/electron-builder.config.cjs',
      'config/scripts/native-build/macos/build-computer-macos.mjs'
    ],
    find: /'--options',\s*'runtime',\s*'--timestamp'/g,
    replace: "'--timestamp=none'",
    expect: { exact: 3 },
    onConflict: 'Helper codesign arguments moved; Kissa signs with --timestamp=none and no runtime option.'
  },
  {
    id: 'static-appimage-name',
    why: 'The AppImage check after packaging accepts only the artifact names it knows; Kissa names its AppImage kissa-linux.',
    files: ['config/scripts/desktop-distribution/appimage/static-appimage-package-contract.cjs'],
    find: /'orca-linux((?:-arm64)?\.AppImage)'/g,
    replace: (_, rest) => `'${IDENTITY.packageName}-linux${rest}'`,
    expect: { exact: 2 },
    onConflict: 'Upstream changed how it checks the AppImage name; make it accept kissa-linux.AppImage.'
  },
  {
    id: 'nsis-keep-hooks-for-official-orca',
    why: 'Kissa and official Orca write identical entries for the shared ~/.orca/agent-hooks scripts, and the uninstaller only sees installs with Kissa\'s own app id. Uninstalling Kissa must keep the entries while official Orca is installed.',
    files: ['config/nsis/orca-installer-hooks.nsh'],
    find: `    \${if} $1 == "none"
      nsExec::Exec '"$INSTDIR\\\${APP_EXECUTABLE_FILENAME}" --orca-uninstall-remove-agent-hooks'`,
    replace: `    \${if} \${FileExists} "$PROFILE\\AppData\\Local\\Programs\\${UPSTREAM.productName}\\${UPSTREAM.productName}.exe"
    \${orIf} \${FileExists} "$PROGRAMFILES64\\${UPSTREAM.productName}\\${UPSTREAM.productName}.exe"
      DetailPrint "Official ${UPSTREAM.productName} is installed; keeping the shared agent hook entries."
    \${elseIf} $1 == "none"
      nsExec::Exec '"$INSTDIR\\\${APP_EXECUTABLE_FILENAME}" --orca-uninstall-remove-agent-hooks'`,
    expect: { exact: 1 },
    onConflict: 'Upstream moved the hook removal in its uninstaller; keep it from running while official Orca is installed.'
  },
  {
    id: 'skills-source-commit',
    why: 'Official skill installs fetch stablyai/orca at the build commit. Kissa\'s commits are not in that repository, so the build pins to the upstream merge point its bundled skills came from.',
    files: ['config/scripts/build-identity/build-source-commit.mjs'],
    find: "execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()",
    replace: quote(mergePoint),
    expect: { exact: 1 },
    onConflict: 'Upstream changed how it reads the build commit; make the new code return kissa/upstream.json mergePoint.'
  }
]

const SOURCE = ['src/**', 'native/**', 'config/**', 'resources/**', ...NOT_TESTS]
export const LEFTOVERS = [
  {
    id: 'app-id',
    files: [...SOURCE, '!config/reliability-gates.jsonc'],
    pattern: /com\.stablyai\.orca/,
    allow: [
      {
        file: 'src/main/uninstall/orca-install-identity.ts',
        reason: 'Kissa\'s uninstall must still see official Orca so it keeps the shared agent hooks.'
      },
      {
        file: 'config/electron-builder.config.cjs',
        reason: 'appId is overridden by kissa/electron-builder.kissa.config.cjs.'
      }
    ]
  },
  {
    id: 'updater-repo',
    files: ['src/main/updater/**', 'src/shared/updater/**', ...NOT_TESTS],
    pattern: /stablyai(?:\\?\/)orca/,
    allow: []
  },
  {
    id: 'home-dir-orca',
    files: ['src/**', ...NOT_TESTS],
    pattern: /\(\s*(?:homedir\(\)|os\.homedir\(\)|home|homePath|paths\.home)\s*,\s*'\.orca'/,
    allow: [
      'src/main/agent-hooks/installation/locking/managed-hook-install-lock.ts',
      'src/main/agent-hooks/installation/scripts/managed-hook-script-path.ts',
      'src/main/grok/grok-hook-owners.ts',
      'src/main/jcode/hook-settings.ts'
    ].map((file) => ({
      file,
      reason: '~/.orca/agent-hooks is shared with Orca so both apps write identical hook entries.'
    }))
  },
  {
    id: 'orca-protocol-registration',
    files: ['src/**', ...NOT_TESTS],
    pattern: /setAsDefaultProtocolClient\('orca'\)/,
    allow: []
  },
  {
    id: 'orca-default-port',
    files: ['src/main/**', ...NOT_TESTS],
    pattern: new RegExp(`DEFAULT_WS_PORT = ${UPSTREAM.defaultServePort}\\b`),
    allow: []
  },
  {
    id: 'bare-orca-cli-install',
    files: ['src/main/cli/**', ...NOT_TESTS],
    pattern: /'\/usr\/local\/bin\/orca'|'\.local', 'bin', 'orca'\)/,
    allow: []
  },
  {
    id: 'windows-uninstaller-name',
    files: ['src/**', ...NOT_TESTS],
    pattern: /Uninstall Orca\.exe/,
    allow: []
  },
  {
    id: 'apple-codesign-options',
    files: ['config/**/*.{cjs,mjs}', ...NOT_TESTS],
    pattern: /'--options',\s*'runtime'/,
    allow: []
  },
  {
    id: 'telemetry-write-key',
    files: ['kissa/**', '.github/workflows/kissa-*', '!kissa/rebrand/**'],
    pattern: /ORCA_POSTHOG_WRITE_KEY\s*[:=]/,
    allow: []
  }
]
