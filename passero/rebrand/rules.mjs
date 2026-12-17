import { readFileSync } from 'node:fs'
import { IDENTITY, UPSTREAM } from '../identity.mjs'
import { encodeIcns, whiteMarkSvg } from './images.mjs'

const { owner, repo } = IDENTITY.releaseRepo
const RELEASE_REPO = `${owner}/${repo}`
const NOT_TESTS = ['!**/*.test.*', '!**/*fixture*', '!**/__fixtures__/**', '!**/testing/**']
const quote = (value) => `'${value}'`
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const swaps = (pairs) => {
  const to = new Map(pairs)
  return { find: new RegExp(pairs.map(([from]) => escapeRegExp(from)).join('|'), 'g'), replace: (match) => to.get(match) }
}
const { mergePoint } = JSON.parse(readFileSync(new URL('../upstream.json', import.meta.url), 'utf8'))

const SELF_NAME_HASHED_KEYS = {
  titlebarAppName: '5096cbbc86',
  shareCardTitle: '0eb31e79ee',
  onboardingHeader: 'a249f81538',
  onboardingWelcome: '1b5e182e9f',
  onboardingDialogName: '277ba45540',
  onboardingNotifyHint: 'ff92d15436',
  resourceGroupName: '288a4dd177',
  resourceGroupExpand: 'e419d27083',
  resourceGroupCollapse: '53dd5560ae',
  updateDownloading: '248ee5d8ef',
  updateReady: '9d13213a56',
  crashReportAppName: '835037edc9'
}
const HOOK_SOURCE = ['src/**/*.{ts,tsx}', ...NOT_TESTS, '!**/*test-harness*']
const { homeDirName: HOME_DIR, agentHookDirName: HOOK_DIR, agentHookEnvPrefix: HOOK_ENV } = IDENTITY
const HOOK_HOME = `${HOME_DIR}/${HOOK_DIR}`
const HOME_DIR_RE = escapeRegExp(HOME_DIR)
const ORCA_HOOK_COORDINATES = ['PORT', 'TOKEN', 'ENDPOINT'].map((name) => `'ORCA_AGENT_HOOK_${name}'`)
const OWN_FILE_NAMES = [
  'agent-status.json',
  'agent-status.ts',
  'opencode-status.js',
  'opencode-status',
  'opencode2-status.js',
  'opencode2-status',
  'titlebar-spinner.ts',
  'prefill.ts'
]

const SELF_NAME_KEYS = [
  'about',
  'hide',
  'quit',
  'openOrca',
  'activityWaiting',
  'preparingSummary',
  'privateBytes',
  'uiErrorTitle',
  'closedTitle',
  ...Object.values(SELF_NAME_HASHED_KEYS)
]

export const RULES = [
  {
    id: 'app-id',
    why: 'macOS bundle ids, helper bundle ids, launchd labels, notification and TCC identity.',
    files: [
      'src/**/*.{ts,tsx,json}',
      'native/**/*.swift',
      'config/**/*.{cjs,mjs,ts,sh}',
      ...NOT_TESTS,
      '!config/electron-builder.config.cjs'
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
      ...NOT_TESTS
    ],
    // The lookbehind keeps the App Store link (apps.apple.com/app/orca-ide/...) pointing at Orca's mobile app.
    find: /(?<!app\/)\borca-ide\b/g,
    replace: IDENTITY.linuxExecutable,
    expect: { min: 80 },
    onConflict: 'Upstream renamed its Linux command; find the new name and point this rule at it.'
  },
  {
    id: 'home-dir-local-state',
    why: 'Credentials, bots, keybindings, orcad data and the lock around agent settings edits move from ~/.orca to ~/.passero, so Passero never creates ~/.orca; each app encrypts its data with its own key.',
    files: [
      'src/main/linear/accounts/linear-credential-paths.ts',
      'src/main/connector-cloud/connector-linear-refresh.ts',
      'src/main/bitbucket/credential-store.ts',
      'src/main/orcad/host-runtime/orcad-app-paths.ts',
      'src/main/orcad/credentials/orcad-plaintext-credential-migration.ts',
      'src/main/zcode/zcode-plan-api-key-store.ts',
      'src/main/jira/site-credential-store.ts',
      'src/main/credentials/encrypted-api-key-file-store.ts',
      'src/main/bots/bot-tool-credentials.ts',
      'src/main/google/google-credential-store.ts',
      'src/main/claude/theme-sync/claude-code-theme-ownership.ts',
      'src/main/agent-hooks/installation/locking/managed-hook-install-lock.ts',
      'src/main/keybindings/keybinding-file.ts',
      'src/main/bots/profile-state-root.ts',
      'src/main/speech/openai-api-key-store.ts',
      'src/main/runtime/terminal/launch/claude-agent-teams-shim-env.ts',
      'src/main/daemon/admission/host-terminal-policy.ts',
      'src/main/minimax/minimax-cookie-store.ts'
    ],
    find: /(join\((?:homedir\(\)|home|homePath|paths\.home), )'\.orca'/g,
    replace: (_match, head) => `${head}${quote(IDENTITY.homeDirName)}`,
    expect: { exact: 21 },
    onConflict: 'A local state file moved; point the rule at its new path. Passero keeps no state in ~/.orca.'
  },
  {
    id: 'data-dir-name-copies',
    why: 'Code outside Electron (CLI, Codex hooks, serve, bots) rebuilds the data folder name, which follows package name passero.',
    files: [
      'src/cli/runtime/profile/metadata.ts',
      'src/main/codex/configuration/homes/codex-home-paths.ts',
      'src/shared/remote-runtime/serve-supervisor/serve-bundle-coordination.ts',
      'src/main/bots/profile-state-root.ts'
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
      'src/main/bots/profile-state-root.ts',
      'src/main/daemon/executable-host/windows/daemon-host-relocation.ts'
    ],
    find: /((?:'Application Support'|APPDATA\?\.trim\(\) \|\| home|'\.config'|xdg|paths\.xdgDataHome), )'Orca'\)|LOCAL_HOST_ROOT_NAME = 'Orca'/g,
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
    why: 'The global passero command on macOS and Windows, its macOS fallback path and the bundled Windows launcher name.',
    files: [
      'src/main/cli/installation/cli-install-constants.ts',
      'src/main/cli/installation/cli-install-location.ts',
      'src/main/cli/packaged-assets/bundled-cli-launcher-path.ts',
      'src/shared/cli/orca-cli-command-name.ts'
    ],
    find: /'\/usr\/local\/bin\/orca'|'bin', 'orca'\)\n {4}this\.privilegedRunner|LINUX_CLI_COMMAND_NAME : 'orca'|'bin', 'orca\.exe'\)|return 'orca\.cmd'/g,
    replace: (match) => match.replace(/orca(?=['.])/, IDENTITY.cliCommand),
    expect: { exact: 5 },
    onConflict: 'A CLI install path moved; Passero must never install or register the bare orca command.'
  },
  {
    id: 'linux-bare-dispatcher',
    why: 'Headless serve writes a bare-name dispatcher; Passero writes ~/.local/bin/passero so it never replaces Orca\'s.',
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
    why: 'deb/rpm scripts and the CLI inspector only touch /opt/Passero, never Orca\'s install folders.',
    files: [
      'resources/linux/packaging/after-install.sh',
      'resources/linux/packaging/after-remove.sh',
      'src/main/cli/installation/cli-command-inspection.ts',
      'src/main/orcad/browser-providers/orcad-browser-provider.ts',
      'src/main/uninstall/orca-install-identity.ts'
    ],
    find: /\/opt\/(?:Orca|orca-ide|orca)\b/g,
    replace: (match) =>
      match === '/opt/Orca' ? `/opt/${IDENTITY.productName}` : `/opt/${IDENTITY.packageName}`,
    expect: { exact: 10 },
    onConflict: 'An install folder list changed; Passero\'s package scripts must not touch /opt/Orca or /opt/orca.'
  },
  {
    id: 'macos-cli-shim-app-binary',
    why: 'The bundled macOS CLI shim starts the app binary Contents/MacOS/Passero.',
    files: ['resources/darwin/bin/orca'],
    find: 'ELECTRON="$CONTENTS/MacOS/Orca"',
    replace: `ELECTRON="$CONTENTS/MacOS/${IDENTITY.productName}"`,
    expect: { exact: 1 },
    onConflict: 'The shim changed how it finds the app binary; point it at MacOS/Passero.'
  },
  {
    id: 'desktop-app-binary-paths',
    why: 'orcad drives a browser with the installed desktop app; on macOS and Windows it must find Passero, not Orca.',
    files: ['src/main/orcad/browser-providers/orcad-browser-provider.ts'],
    find: /'\/Applications\/Orca\.app\/Contents\/MacOS\/Orca'|'Applications', 'Orca\.app', 'Contents', 'MacOS', 'Orca'|'Programs', 'Orca', 'Orca\.exe'|ProgramFiles, 'Orca', 'Orca\.exe'/g,
    replace: (match) =>
      match.replace('Orca.exe', `${IDENTITY.windowsExecutable}.exe`).replaceAll('Orca', IDENTITY.productName),
    expect: { exact: 4 },
    onConflict: 'The desktop app paths moved; every macOS and Windows candidate must point at Passero.'
  },
  {
    id: 'windows-cmd-shim',
    why: 'resources\\bin\\passero.cmd forwards to passero.exe.',
    files: ['resources/win32/bin/orca.cmd'],
    find: '%SCRIPT_DIR%orca.exe',
    replace: `%SCRIPT_DIR%${IDENTITY.cliCommand}.exe`,
    expect: { exact: 1 },
    onConflict: 'The cmd shim changed how it finds the launcher; point it at passero.exe.'
  },
  {
    id: 'windows-cli-launcher-app-exe',
    why: 'The Rust CLI launcher finds the app as Passero.exe next to resources.',
    files: ['native/windows-cli-launcher/src/main.rs'],
    find: 'Orca.exe',
    replace: `${IDENTITY.windowsExecutable}.exe`,
    expect: { exact: 4 },
    onConflict: 'The launcher changed how it finds the app exe; it must look for Passero.exe.'
  },
  {
    id: 'windows-cli-launcher-version-info',
    why: 'Version resource of passero.exe: product name, description and original file name.',
    files: ['native/windows-cli-launcher/build.rs'],
    find: /"Orca"|"Orca CLI Launcher"|"orca\.exe"/g,
    replace: (match) =>
      match === '"orca.exe"'
        ? `"${IDENTITY.cliCommand}.exe"`
        : match.replace('Orca', IDENTITY.productName),
    expect: { exact: 3 },
    onConflict: 'The launcher build script changed; keep the version resource naming Passero.'
  },
  {
    id: 'cli-launcher-user-data',
    why: "The CLI launchers start the desktop's Bun runtime from Passero's data folder, never from official Orca's.",
    files: ['native/windows-cli-launcher/src/main.rs', 'resources/darwin/bin/orca', 'resources/linux/bin/orca-ide'],
    find: /base\.join\("(?:Orca|orca)"\)|"\$HOME\/Library\/Application Support\/(?:Orca|orca)"|"\$\{XDG_CONFIG_HOME:-\$HOME\/\.config\}\/(?:Orca|orca)"/g,
    replace: (match) =>
      match.replace(/(?:Orca|orca)(?="\)?$)/, (name) => (name === 'Orca' ? IDENTITY.productName : IDENTITY.packageName)),
    expect: { exact: 6 },
    onConflict: "A launcher changed where it finds the desktop's data folder; every candidate must be Passero's."
  },
  {
    id: 'protocol-registration',
    why: 'Windows registers passero:// at launch and must never take orca:// from Orca.',
    files: ['src/main/startup/open-routing/orca-protocol-registration.ts'],
    find: "ProtocolClient('orca')",
    replace: `ProtocolClient(${quote(IDENTITY.protocol)})`,
    expect: { exact: 2 },
    onConflict: 'Protocol registration moved; it must register IDENTITY.protocol only.'
  },
  {
    id: 'deep-link-launch-argv',
    why: 'passero:// links in launch arguments (Windows, Linux) are read as orca:// by every parser.',
    files: ['src/main/index.ts'],
    find: '  state.deepLinks.capture(process.argv)\n',
    replace: `  process.argv = process.argv.map((arg) => arg.replace(/^${IDENTITY.protocol}:/i, 'orca:'))\n  state.deepLinks.capture(process.argv)\n`,
    expect: { exact: 1 },
    onConflict: 'Launch argument capture moved; rewrite passero: to orca: before any parser sees argv.'
  },
  {
    id: 'deep-link-second-instance',
    why: 'passero:// links that reach a running app through second-instance are read as orca://.',
    files: ['src/main/startup/profile-startup/single-instance-lock.ts'],
    find: "app.on('second-instance', (_event, argv) => onSecondInstance(argv))",
    replace: `app.on('second-instance', (_event, argv) =>\n    onSecondInstance(argv.map((arg) => arg.replace(/^${IDENTITY.protocol}:/i, 'orca:')))\n  )`,
    expect: { exact: 1 },
    onConflict: 'The second-instance handler moved; rewrite passero: to orca: before it routes argv.'
  },
  {
    id: 'deep-link-open-url',
    why: 'passero:// links that macOS delivers through open-url are read as orca://.',
    files: ['src/main/index.ts'],
    find: "app.on('open-url', (event, url) => {\n",
    replace: `app.on('open-url', (event, rawUrl) => {\n    const url = rawUrl.replace(/^${IDENTITY.protocol}:/i, 'orca:')\n`,
    expect: { exact: 1 },
    onConflict: 'The open-url handler moved; rewrite passero: to orca: before it routes the URL.'
  },
  {
    id: 'managed-policy-paths',
    why: 'Admin policy lives at /etc/passero and HKLM\\SOFTWARE\\Policies\\litterbear520\\Passero, apart from Orca\'s.',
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
    why: 'Default runtime port, so Passero and Orca can serve side by side.',
    files: ['src/main/runtime/rpc/server/runtime-rpc-pairing-types.ts'],
    find: `export const DEFAULT_WS_PORT = ${UPSTREAM.defaultServePort}`,
    replace: `export const DEFAULT_WS_PORT = ${IDENTITY.defaultServePort}`,
    expect: { exact: 1 },
    onConflict: 'The default port constant moved; set the new one to IDENTITY.defaultServePort.'
  },
  {
    id: 'serve-service-names',
    why: 'systemd unit passero-serve.service and the launchd log folder; the launchd label follows app-id.',
    files: ['src/cli/runtime/serve/supervision/serve-service-unit.ts'],
    find: /orca-serve(?=[-.])|'Logs', 'Orca'/g,
    replace: (match) =>
      match === 'orca-serve' ? `${IDENTITY.packageName}-serve` : `'Logs', ${quote(IDENTITY.productName)}`,
    expect: { exact: 3 },
    onConflict: 'Serve service naming moved; Passero\'s units must not reuse orca-serve names.'
  },
  {
    id: 'windows-install-dir-layout',
    why: 'Windows updates pin the install folder only when it holds the app exe and uninstaller, named Passero.exe here.',
    files: ['src/main/updater/lifecycle/windows-update-install-directory.ts'],
    find: /'Uninstall Orca\.exe'|'orca\.exe',/g,
    replace: (match) =>
      match.startsWith("'Uninstall")
        ? `'Uninstall ${IDENTITY.productName}.exe'`
        : `'${IDENTITY.windowsExecutable.toLowerCase()}.exe',`,
    expect: { exact: 2 },
    onConflict: 'The install-folder layout check moved; it must name Passero.exe and its uninstaller.'
  },
  {
    id: 'nsis-open-with-progids',
    why: 'Windows "Open with" registrations get Passero ProgIDs.',
    files: ['config/nsis/orca-installer-hooks.nsh'],
    find: /"Orca\.(Markdown|Tabular)"/g,
    replace: (_match, kind) => `"${IDENTITY.productName}.${kind}"`,
    expect: { exact: 2 },
    onConflict: 'The ProgID defines moved; they must not be Orca.*.'
  },
  {
    id: 'nsis-no-kill-orca-daemon',
    why: 'Passero\'s uninstaller must not taskkill orca-terminal-daemon.exe, a legacy name only Orca runs.',
    files: ['config/nsis/orca-installer-hooks.nsh'],
    find: '    nsExec::Exec \'taskkill /F /IM "orca-terminal-daemon.exe" $2\'\n    Pop $0\n',
    replace: '',
    expect: { exact: 1 },
    onConflict: 'Uninstall process cleanup changed; Passero must only kill processes it owns.'
  },
  {
    id: 'nsis-uninstall-no-early-shell-refresh',
    why: 'customUnInstall told Explorer that file associations changed before the install folder was deleted. Explorer then reloaded Passero.exe for the icons of the desktop and Start menu shortcuts, which still point at it, and the uninstaller could not delete Passero.exe while Explorer had it loaded. electron-builder\'s uninstaller announces the association change again after it has deleted the files and shortcuts.',
    files: ['config/nsis/orca-installer-hooks.nsh'],
    find: '  !insertmacro ORCA_UNREGISTER_DOCUMENT_OPEN_WITH ".tsv" "${TABULAR_PROGID}"\n  System::Call "shell32::SHChangeNotify(i,i,i,i) (0x08000000, 0x1000, 0, 0)"\n!macroend',
    replace: '  !insertmacro ORCA_UNREGISTER_DOCUMENT_OPEN_WITH ".tsv" "${TABULAR_PROGID}"\n!macroend',
    expect: { exact: 1 },
    onConflict: 'Upstream changed the end of customUnInstall; it must not refresh the shell before RMDir removes Passero.exe.'
  },
  {
    id: 'nsis-daemon-host-dir',
    why: 'The uninstaller deletes Passero\'s daemon-host mirrors, never %LOCALAPPDATA%\\Orca.',
    files: ['config/nsis/orca-installer-hooks.nsh'],
    find: '$LOCALAPPDATA\\Orca\\daemon-host',
    replace: `$LOCALAPPDATA\\${IDENTITY.productName}\\daemon-host`,
    expect: { exact: 2 },
    onConflict: 'Daemon-host cleanup moved; it must delete only the Passero folder.'
  },
  {
    id: 'updater-release-repos',
    why: 'Stable, hourly and adhoc channels, and everything derived from them (orcad releases), read Passero\'s repo.',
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
    id: 'updater-passero-suffix-is-stable',
    why: 'A -passero.N version counts as a stable release, so an up-to-date client finds a ready stable release.',
    files: ['src/shared/app-lifecycle/identity/app-version.ts'],
    find: 'return parsed !== null && parsed.prerelease.length > 0\n',
    replace: `return parsed !== null && parsed.prerelease.length > 0 && parsed.prerelease[0] !== '${IDENTITY.versionSuffix}'\n`,
    expect: { exact: 1 },
    onConflict: 'Prerelease detection moved; a version whose first prerelease part is passero must count as stable.'
  },
  {
    id: 'updater-passero-suffix-channel',
    why: 'A -passero.N version is on the stable channel, not rc.',
    files: ['src/shared/updater/release-channel.ts'],
    find: "return normalized.includes('-') ? 'rc' : 'stable'",
    replace: `return normalized.includes('-') && !normalized.includes('-${IDENTITY.versionSuffix}.') ? 'rc' : 'stable'`,
    expect: { exact: 1 },
    onConflict: 'Channel detection moved; a -passero.N version must map to stable.'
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
    id: 'builder-chmod-passero-launcher',
    why: 'afterPack makes the Linux launcher bin/passero executable.',
    files: ['config/electron-builder.config.cjs'],
    find: "for (const launcherName of ['orca', 'orca-ide'])",
    replace: `for (const launcherName of ['orca', 'orca-ide', ${quote(IDENTITY.cliCommand)}])`,
    expect: { exact: 1 },
    onConflict: 'Launcher chmod moved; it must include bin/passero.'
  },
  {
    id: 'mac-self-signed-no-team-id',
    why: 'A self-signed certificate has no Team ID, so the terminal-host check must not require one.',
    files: ['config/electron-builder.config.cjs'],
    find: 'expectedTeamId: isMacRelease ? ORCA_MAC_TEAM_ID : null',
    replace: 'expectedTeamId: null',
    expect: { exact: 1 },
    onConflict: 'The Team ID check moved; Passero\'s self-signed mac build must skip it.'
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
    onConflict: 'Helper codesign arguments moved; Passero signs with --timestamp=none and no runtime option.'
  },
  {
    id: 'static-appimage-name',
    why: 'The AppImage check after packaging accepts only the artifact names it knows; Passero names its AppImage passero-linux.',
    files: ['config/scripts/desktop-distribution/appimage/static-appimage-package-contract.cjs'],
    find: /'orca-linux((?:-arm64)?\.AppImage)'/g,
    replace: (_, rest) => `'${IDENTITY.packageName}-linux${rest}'`,
    expect: { exact: 2 },
    onConflict: 'Upstream changed how it checks the AppImage name; make it accept passero-linux.AppImage.'
  },
  {
    id: 'windows-install-lock-dir',
    why: 'The installer and the app share an install lock; official Orca watches its own, so Passero keeps its lock under %LOCALAPPDATA%\\Passero.',
    files: ['config/nsis/orca-process-check.nsh', 'src/shared/remote-runtime/serve-supervisor/serve-bundle-coordination.ts'],
    find: /"\$LOCALAPPDATA\\Orca\b|join\(localAppDataRoot, 'Orca', 'install\.lock'\)/g,
    replace: (match) => match.replace('Orca', IDENTITY.productName),
    expect: { exact: 5 },
    onConflict: 'The install lock moved; the installer and the app must both use %LOCALAPPDATA%\\Passero\\install.lock.'
  },
  {
    id: 'install-identity-other-build',
    why: 'Uninstall looks for another Passero install, which would share ~/.passero/hooks, and never offers brew uninstall for Orca\'s casks.',
    files: ['src/main/uninstall/orca-install-identity.ts'],
    ...swaps([
      ["'Programs', 'Orca')", `'Programs', ${quote(IDENTITY.productName)})`],
      ["ProgramFiles, 'Orca')", `ProgramFiles, ${quote(IDENTITY.productName)})`],
      ["'Orca.exe'", quote(`${IDENTITY.windowsExecutable}.exe`)],
      ['`Orca in ', `\`${IDENTITY.productName} in `],
      ["'Orca (system package)'", quote(`${IDENTITY.productName} (system package)`)],
      ["const ORCA_CASKS = ['orca', 'orca@rc']", 'const ORCA_CASKS: string[] = []']
    ]),
    expect: { exact: 6 },
    onConflict: 'Upstream changed how uninstall finds other builds; it must look for Passero installs only and offer no Homebrew cask.'
  },
  {
    id: 'skills-source-commit',
    why: 'Official skill installs fetch stablyai/orca at the build commit. Passero\'s commits are not in that repository, so the build pins to the upstream merge point its bundled skills came from.',
    files: ['config/scripts/build-identity/build-source-commit.mjs'],
    find: "execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()",
    replace: quote(mergePoint),
    expect: { exact: 1 },
    onConflict: 'Upstream changed how it reads the build commit; make the new code return passero/upstream.json mergePoint.'
  },
  {
    id: 'app-icon-previews',
    why: 'Settings shows upstream watercolor and blue Orca previews; every built-in choice is the Passero icon now.',
    files: ['src/renderer/src/components/settings/appearance/app-icon-urls.ts'],
    find: /'\.\.\/\.\.\/\.\.\/assets\/app-icons\/orca-(?:watercolor|blue)-preview\.webp\?url'/g,
    replace: "'../../../../../../resources/icon.png?url'",
    expect: { exact: 2 },
    onConflict: 'The app icon previews moved; point every built-in preview at resources/icon.png.'
  },
  {
    id: 'web-client-favicon',
    why: 'The web client\'s tab icon is the Passero icon, not the blue Orca preview.',
    files: ['src/renderer/web-index.html'],
    find: '<link rel="icon" type="image/webp" href="./src/assets/app-icons/orca-blue-preview.webp" />',
    replace: '<link rel="icon" type="image/png" href="../../resources/icon.png" />',
    expect: { exact: 1 },
    onConflict: 'The web client favicon moved; point it at resources/icon.png.'
  },
  {
    id: 'share-card-logo',
    why: 'The usage share card draws the Orca mark inline; it shows the Passero mark (resources/logo.svg) instead.',
    files: ['src/renderer/src/components/stats/share-card-utils.tsx'],
    find: /<g style=\{\{ display: 'inline' \}\} transform="translate\(-6\.6666669,-70\.666669\)">[\s\S]*?<\/g>/g,
    replace: '<image href={passeroLogoUrl} width="318.60232" height="202.66667" />',
    expect: { exact: 1 },
    onConflict: 'The inline Orca mark on the share card moved; replace its drawing with the Passero logo image.'
  },
  {
    id: 'share-card-logo-import',
    why: 'Imports the Passero logo for share-card-logo.',
    files: ['src/renderer/src/components/stats/share-card-utils.tsx'],
    find: "import { GitHubIcon } from '@/components/icons/GitHubIcon'\n",
    replace: "import { GitHubIcon } from '@/components/icons/GitHubIcon'\nimport passeroLogoUrl from '../../../../../resources/logo.svg'\n",
    expect: { exact: 1 },
    onConflict: 'The share card imports changed; add the logo import next to another import.'
  },
  {
    id: 'mobile-page-logo',
    why: 'The mobile page draws the Orca mark inline in currentColor; a luminance mask keeps the colour with the Passero mark.',
    files: ['src/renderer/src/components/mobile/slides/HomeSlide.tsx'],
    find: /<g transform="translate\(-6\.6666669,-70\.666669\)">[\s\S]*?<\/g>/g,
    replace:
      '<mask id="passero-mobile-logo"><image href={passeroLogoUrl} width="318.60232" height="202.66667" /></mask>\n' +
      '      <rect width="318.60232" height="202.66667" mask="url(#passero-mobile-logo)" />',
    expect: { exact: 1 },
    onConflict: 'The inline Orca mark on the mobile page moved; replace its drawing with the masked Passero logo.'
  },
  {
    id: 'mobile-page-logo-import',
    why: 'Imports the Passero logo for mobile-page-logo.',
    files: ['src/renderer/src/components/mobile/slides/HomeSlide.tsx'],
    find: "import { cn } from '../../../lib/class-names'\n",
    replace: "import { cn } from '../../../lib/class-names'\nimport passeroLogoUrl from '../../../../../../resources/logo.svg'\n",
    expect: { exact: 1 },
    onConflict: 'The mobile page imports changed; add the logo import next to another import.'
  },
  {
    id: 'product-name-labels',
    why: 'Translations that name the app itself say Passero in every language.',
    files: ['src/renderer/src/i18n/locales/*.json'],
    find: new RegExp(`"(?:${SELF_NAME_KEYS.join('|')})": "[^"\\n]*?\\bOrca\\b(?: IDE)?|"orca": "Orca"`, 'g'),
    replace: (match) => match.replace(/\bOrca\b(?: IDE)?/, IDENTITY.productName),
    expect: { exact: 264 },
    onConflict: 'A translated product label moved or changed its key; point this rule at the new key.'
  },
  {
    id: 'product-name-label-fallbacks',
    why: 'The window title, the page title and the English fallbacks of product-name-labels say Passero.',
    files: [
      'src/main/window/createMainWindow.ts',
      'src/renderer/index.html',
      'src/main/menu/register-app-menu.ts',
      'src/main/tray/system-tray.ts',
      'src/main/tray/system-tray-menu.ts',
      'src/renderer/src/app-shell/chrome/TitlebarLeftControls.tsx',
      'src/renderer/src/components/stats/ShareUsageCard.tsx',
      'src/renderer/src/components/onboarding/OnboardingFlow.tsx',
      'src/renderer/src/components/onboarding/onboarding-step-copy.ts',
      'src/renderer/src/components/crash-report/CrashReportDialogSurface.tsx',
      'src/renderer/src/components/crash-report/crash-report-dialog-copy.ts',
      'src/renderer/src/components/status-bar/attention/attention-update-notices.tsx',
      'src/renderer/src/components/status-bar/resources/popover/resource-owner-labels.ts',
      'src/renderer/src/components/status-bar/resources/popover/resource-usage-metrics.tsx',
      'src/renderer/src/components/status-bar/resources/popover/resource-usage-popover-summary.tsx'
    ],
    find: /'(?:About |Hide |Open |Expand |Collapse |Welcome to )?Orca(?: - activity waiting| IDE| onboarding| will notify you when agents are done or need help\.| v\{\{value0\}\} (?:downloading… \{\{value1\}\}%|ready to install)| hit a recoverable UI error| closed unexpectedly)?'|'(?:Checking running Orca instances before restarting\.|Committed by Orca, browser, agents and terminals)'|<title>Orca<\/title>/g,
    replace: (match) => match.replace(/Orca(?: IDE)?/, IDENTITY.productName),
    expect: { exact: 27 },
    onConflict: 'A product label fallback moved; make the new one say Passero.'
  },
  {
    id: 'packaged-cli-command-default',
    why: 'On macOS and Windows the installed command is passero; help, recovery and example commands must not send people to Orca.',
    files: [
      'src/cli/orchestration/recovery/runtime-compatibility.ts',
      'src/cli/orchestration/recovery/orchestration-recovery-command.ts',
      'native/windows-cli-launcher/src/main.rs'
    ],
    find: new RegExp(
      `platform === 'linux' \\? '${IDENTITY.linuxExecutable}' : 'orca'|platform !== 'linux'\\) \\{\\s*return 'orca'|\\} else \\{\\s*"orca"`,
      'g'
    ),
    replace: (match) => match.replace(/(['"])orca\1$/, `$1${IDENTITY.cliCommand}$1`),
    expect: { exact: 4 },
    onConflict: 'Upstream changed how the CLI names itself off Linux; make the packaged default passero.'
  },
  {
    id: 'single-built-in-app-icon',
    why: 'Every built-in app icon is the Passero icon, so Settings offers one built-in choice, not three identical ones.',
    files: ['src/renderer/src/components/settings/appearance/AppIconSelector.tsx'],
    find: 'const BUILT_IN_APP_ICON_IDS: readonly AppIconId[] = APP_ICON_OPTIONS.map((option) => option.id)',
    replace:
      'const BUILT_IN_APP_ICON_IDS: readonly AppIconId[] = APP_ICON_OPTIONS.map((option) => option.id).filter((id) => id === DEFAULT_APP_ICON_ID)',
    expect: { exact: 1 },
    onConflict: 'The icon selector lists its built-in icons differently; offer only DEFAULT_APP_ICON_ID.'
  },
  {
    id: 'agent-hook-dir-join',
    why: 'Hook scripts, Grok owner files and the uninstall cleanup use ~/.passero/hooks, locally, over SSH and in WSL.',
    files: HOOK_SOURCE,
    find: /'\.orca',(\s*)'agent-hooks'/g,
    replace: (_match, space) => `${quote(HOME_DIR)},${space}${quote(HOOK_DIR)}`,
    expect: { exact: 9 },
    onConflict: 'A path.join of .orca and agent-hooks moved; every one must build ~/.passero/hooks.'
  },
  {
    id: 'uninstall-home-dir',
    why: 'After removing ~/.passero/hooks, uninstall removes ~/.passero when nothing else is left in it, and never looks at ~/.orca.',
    files: ['src/main/uninstall/orca-uninstall-cleanup.ts'],
    find: "join(host.homeDir, '.orca')",
    replace: `join(host.homeDir, ${quote(HOME_DIR)})`,
    expect: { exact: 1 },
    onConflict: 'The uninstall cleanup of the home folder moved; it must remove ~/.passero only when empty, never ~/.orca.'
  },
  {
    id: 'agent-hook-dir-posix',
    why: 'Hook commands, SSH installs, Codex trust cleanup and the comments that describe them spell the folder as .passero/hooks.',
    files: HOOK_SOURCE,
    find: '.orca/agent-hooks',
    replace: HOOK_HOME,
    expect: { exact: 26 },
    onConflict: 'A .orca/agent-hooks path moved; every one must say .passero/hooks.'
  },
  {
    id: 'agent-hook-dir-powershell',
    why: 'PowerShell and cmd hook commands, and the matchers that read them, spell the folder as .passero\\hooks\\.',
    files: HOOK_SOURCE,
    find: String.raw`.orca\\agent-hooks\\`,
    replace: String.raw`${HOME_DIR}\\${HOOK_DIR}\\`,
    expect: { exact: 4 },
    onConflict: 'A Windows .orca\\agent-hooks\\ path moved; every one must say .passero\\hooks\\.'
  },
  {
    id: 'agent-hook-ownership',
    why: 'Passero claims, rewrites and removes only hook entries whose script sits in .passero/hooks, and only legacy OpenCode plugin files that read its own coordinates, never official Orca\'s.',
    files: HOOK_SOURCE,
    ...swaps([
      ['`(?:^|/)agent-hooks/${escapeRegExp(', `\`(?:^|/)\\\\${HOME_DIR}/${HOOK_DIR}/\${escapeRegExp(`],
      [String.raw`/(?:^|\/)agent-hooks\/([^/]+)$/`, String.raw`/(?:^|\/)${HOME_DIR_RE}\/${HOOK_DIR}\/([^/]+)$/`],
      [String.raw`\/\.orca\/agent-hooks\/`, String.raw`\/${HOME_DIR_RE}\/${HOOK_DIR}\/`],
      [String.raw`\.orca[\\/]agent-hooks[\\/]`, String.raw`${HOME_DIR_RE}[\\/]${HOOK_DIR}[\\/]`],
      ["'agent-hooks/jcode-hook'", `'${HOOK_HOME}/jcode-hook'`],
      [String.raw`\.orca.{1,2}agent-hooks|orca-agent-hook\.exe|`, String.raw`${HOME_DIR_RE}.{1,2}${HOOK_DIR}|`],
      ['"${ORCA_AGENT_HOOK_ROOT-}/agent-hooks/codex-hook.sh"', `"\${ORCA_AGENT_HOOK_ROOT-}/${HOOK_HOME}/codex-hook.sh"`],
      [
        "pathApi.basename(pathApi.dirname(scriptPath)) === 'agent-hooks'",
        `pathApi.dirname(scriptPath).replaceAll('\\\\', '/').endsWith('/${HOOK_HOME}')`
      ],
      ["OPENCODE_MARKER = 'ORCA_AGENT_HOOK_'", `OPENCODE_MARKER = '${HOOK_ENV}'`]
    ]),
    expect: { exact: 11 },
    onConflict: 'A hook ownership matcher changed; it must accept only scripts in .passero/hooks, so Passero never claims or removes official Orca\'s entries.'
  },
  {
    id: 'codex-own-saved-hashes',
    why: "Passero 1.4.309-passero.1 and older wrote official Orca's Codex command, so the Codex answers they saved hold Orca's hashes. Passero counts a saved answer only when its command runs a script in .passero/hooks, so it never drops official Orca's Codex approvals as its own stale ones.",
    files: ['src/main/codex/trust/hooks/codex-hook-trust-memo.ts'],
    ...swaps([
      [
        "import { CODEX_MANAGED_EVENT_LABELS } from '../../hooks/definitions/codex-hook-definition'",
        [
          "import { CODEX_MANAGED_EVENT_LABELS } from '../../hooks/definitions/codex-hook-definition'",
          "import { getCodexManagedScriptFileName } from '../../hooks/definitions/codex-hook-identity'",
          "import { createManagedCommandMatcher } from '../../../agent-hooks/installation/commands/managed-hook-command-matching'"
        ].join('\n')
      ],
      [
        "  return Object.values(readMemoSync().versions).flatMap((record) =>\n    'hashes' in record ? [record.hashes] : []",
        "  const isOwnCommand = createManagedCommandMatcher(getCodexManagedScriptFileName())\n  return Object.values(readMemoSync().versions).flatMap((record) =>\n    'hashes' in record && isOwnCommand(record.command) ? [record.hashes] : []"
      ]
    ]),
    expect: { exact: 2 },
    onConflict: "Upstream changed how the saved Codex answers are read back; keep only answers whose command createManagedCommandMatcher(getCodexManagedScriptFileName()) accepts, so official Orca's hashes never count as Passero's."
  },
  {
    id: 'agent-hook-env-names',
    why: 'Passero terminals and endpoint files carry PASSERO_AGENT_HOOK_*; official Orca\'s scripts find no coordinates there and report nothing, and Passero\'s scripts stay silent in Orca\'s terminals.',
    files: [...HOOK_SOURCE, 'native/windows-agent-hook/src/*.rs'],
    find: /\bORCA_AGENT_HOOK_(PORT|TOKEN|ENDPOINT|CURL_CONFIG|ROOT)\b/g,
    replace: (_match, name) => `${HOOK_ENV}${name}`,
    expect: { min: 239 },
    onConflict: 'Hook coordinate names moved; every ORCA_AGENT_HOOK_{PORT,TOKEN,ENDPOINT,CURL_CONFIG,ROOT} must become PASSERO_AGENT_HOOK_*.'
  },
  {
    id: 'agent-hook-env-strip-orca',
    why: 'A Passero started from an Orca terminal inherits Orca\'s hook coordinates; its terminals delete them so Orca\'s scripts never report Passero\'s agents to Orca.',
    files: ['src/main/ipc/pty/host-env/spawn-env-keys.ts', 'src/main/runtime/terminal/launch/terminal-workspace-scope.ts'],
    find: `'${HOOK_ENV}ENDPOINT'`,
    replace: [`'${HOOK_ENV}ENDPOINT'`, ...ORCA_HOOK_COORDINATES].join(', '),
    expect: { exact: 2 },
    onConflict: 'The lists of hook coordinates a terminal drops moved; add ORCA_AGENT_HOOK_PORT, _TOKEN and _ENDPOINT next to Passero\'s own.'
  },
  {
    id: 'agent-hook-command-code-endpoints',
    why: 'Command Code\'s hook recovers a stripped token from the endpoint files in Passero\'s data folder, not Orca\'s.',
    files: ['src/main/command-code/command-code-managed-script.ts'],
    find: /%APPDATA%\\\\orca\\\\agent-hooks|\/orca\/agent-hooks\/endpoint\.env/g,
    replace: (match) => match.replace('orca', IDENTITY.packageName),
    expect: { exact: 3 },
    onConflict: 'Command Code\'s endpoint scan moved; it must look in Passero\'s data folder (passero), not orca.'
  },
  {
    id: 'agent-hook-own-files',
    why: 'Grok, Copilot, Kiro, Amp, Hermes, Antigravity, Pi and OpenCode load every hook file, plugin or named hook group in their folders, so Passero writes its own beside official Orca\'s, on the host and in WSL, instead of overwriting them, and its uninstall finds only its own. OpenCode also turns off one of two plugins with the same id. Hermes keeps the env names official Orca\'s plugin also passes when Passero removes its plugin.',
    files: [
      'src/main/grok/hook-service.ts',
      'src/main/grok/grok-hook-remote-install.ts',
      'src/main/copilot/hook-service.ts',
      'src/main/copilot/copilot-remote-hook-install.ts',
      'src/main/kiro/standalone-hook-settings.ts',
      'src/main/kiro/hook-settings.ts',
      'src/main/amp/agent-status-plugin-source.ts',
      'src/main/hermes/hermes-managed-plugin-source.ts',
      'src/main/hermes/hook-service.ts',
      'src/main/hermes/hermes-config-yaml.ts',
      'src/main/antigravity/hook-events.ts',
      'src/main/pi/managed-extensions/agent-status/agent-status-extension-source.ts',
      'src/main/pi/managed-extensions/titlebar-extension-source.ts',
      'src/main/pi/managed-extensions/prefill-extension-source.ts',
      'src/main/opencode/status-hooks/overlay-dir-names.ts',
      'src/main/opencode/status-hooks/hook-service.ts',
      'src/main/opencode/status-hooks/plugin-source/status-plugin-factory-source.ts',
      'src/main/agent-hooks/installation/opencode-pi-plugin-hook-files.ts',
      'src/wsl-guest/plugins/overlays/plugin-overlay.ts',
      'src/wsl-guest/plugins/overlays/omp-status-extension.ts',
      'src/wsl-guest/plugins/opencode/opencode-canonical-config.ts'
    ],
    ...swaps([
      ['orca-status.json', `${IDENTITY.packageName}-status.json`],
      ['hooks/orca.json', `hooks/${IDENTITY.packageName}.json`],
      ["'hooks', 'orca.json'", `'hooks', '${IDENTITY.packageName}.json'`],
      ...OWN_FILE_NAMES.map((name) => [quote(`orca-${name}`), quote(`${IDENTITY.packageName}-${name}`)]),
      ['`orca-agent-status-${trigger}`', `\`${IDENTITY.packageName}-agent-status-\${trigger}\``],
      ["= 'orca-status'", `= '${IDENTITY.packageName}-status'`],
      ["'orca-status is", `'${IDENTITY.packageName}-status is`],
      [
        'names.filter((name) => !HERMES_CLIENT_ENV_PASSTHROUGH.includes(name))',
        `names.filter((name) => !name.startsWith('${HOOK_ENV}') || !HERMES_CLIENT_ENV_PASSTHROUGH.includes(name))`
      ]
    ]),
    expect: { exact: 30 },
    onConflict: 'An agent hook file, plugin or hook group name moved; Passero\'s must be named passero-*, never the orca-* name official Orca writes.'
  },
  {
    id: 'agent-hook-dsh-patch-region',
    why: 'DSH\'s patch file holds one marked region and patch row per app, so Passero replaces and removes only its own and never official Orca\'s.',
    files: ['src/main/dsh/dsh-home-patch.ts'],
    ...swaps([
      ['orca-managed-dsh-hooks', `${IDENTITY.packageName}-managed-dsh-hooks`],
      ['managed by Orca;', `managed by ${IDENTITY.productName};`],
      [quote('orca-agent-hooks'), quote(`${IDENTITY.packageName}-agent-hooks`)]
    ]),
    expect: { exact: 4 },
    onConflict: 'The DSH patch markers or row id moved; Passero\'s must be named passero-*, never the orca-* ones official Orca writes.'
  },
  {
    id: 'home-name-markers',
    why: 'Markers and owner tags inside files in agent homes (Kimi\'s config block, the Pi, Hermes and Amp plugin markers, the Claude agent view owner) name Passero, so Passero replaces, claims and removes only its own; the legacy Codex profile Passero cleans up is one only Passero could have written.',
    files: [
      'src/main/kimi/kimi-hook-config-toml.ts',
      'src/main/hermes/hermes-managed-plugin-source.ts',
      'src/main/amp/agent-status-plugin-source.ts',
      'src/main/codex/hooks/reconciliation/codex-hook-legacy-cleanup.ts',
      'src/main/claude/agent-view/agent-view-binding-plan.ts',
      'src/main/pi/managed-extensions/titlebar-extension-service.ts',
      'src/main/agent-hooks/installation/opencode-pi-plugin-hook-files.ts',
      'src/wsl-guest/plugins/overlays/plugin-overlay.ts',
      'src/wsl-guest/plugins/overlays/omp-status-extension.ts'
    ],
    ...swaps([
      ['orca-managed-kimi-hooks', `${IDENTITY.packageName}-managed-kimi-hooks`],
      ['managed by Orca;', `managed by ${IDENTITY.productName};`],
      ['Managed by Orca.', `Managed by ${IDENTITY.productName}.`],
      ['@orca-managed-pi-extension', `@${IDENTITY.packageName}-managed-pi-extension`],
      [quote('stablyai/orca/claude-agent-view'), quote(`${RELEASE_REPO}/claude-agent-view`)],
      ['ORCA AGENT STATUS HOOKS', `${IDENTITY.productName.toUpperCase()} AGENT STATUS HOOKS`],
      [quote('orca-agent-status'), quote(`${IDENTITY.packageName}-agent-status`)]
    ]),
    expect: { exact: 13 },
    onConflict: 'A marker or owner tag Passero writes into an agent\'s files moved; it must name Passero, never the Orca marker official Orca writes.'
  },
  {
    id: 'home-name-agent-files',
    why: 'Files, plugins, commands and folders Passero adds to agent homes (the Claude agent view command, marker and keybinding, the Claude theme file and setting, the OpenCode startup prompt plugin, the Pi MCP extension, the Hermes and Antigravity session folders, and the Cursor rule it puts in a project) take passero names beside official Orca\'s, so neither app overwrites or sweeps the other\'s.',
    files: [
      'src/shared/agent-hook-listener/providers/claude/view/claude-agent-view-constants.ts',
      'src/main/claude/agent-view/agent-view-mod-source.ts',
      'src/main/claude/agent-view/agent-view-binding-plan.ts',
      'src/main/claude/agent-view/agent-view-install.ts',
      'src/renderer/src/lib/agent-session/navigation/claude-agent-row-view.ts',
      'src/renderer/src/i18n/locales/*.json',
      'src/main/claude/theme-sync/claude-code-theme-sync.ts',
      'src/shared/agent-launch/plugins/opencode/opencode-startup-prompt-install.ts',
      'src/main/opencode/startup-prompts/opencode-startup-prompt-source.ts',
      'src/shared/agent-session/lifecycle/launch/agent-session-caller-env.ts',
      'src/main/cursor/cursor-opening-rule.ts',
      'src/main/mcp-servers/terminal/terminal-mcp-pi-adapter.ts'
    ],
    find: /\borca-(?=agent-view\b|opencode-startup-prompt\b|sessions'|standing-instructions|mcp-servers\.ts)|custom:orca'|'themes', 'orca\.json'/g,
    replace: (match) =>
      match === 'orca-' ? `${IDENTITY.packageName}-` : match.replace(/\borca\b/, IDENTITY.packageName),
    expect: { exact: 28 },
    onConflict: 'An agent-home file, plugin, command or folder name moved; Passero\'s must be named passero-*, never the orca-* name official Orca writes.'
  },
  {
    id: 'home-name-staging',
    why: 'Short-lived files and folders Passero leaves beside agent files while it writes them (credential switch, Claude sign-in helper, held agent configs, CLI command installs, the theme temp file) are named for Passero, so neither app mistakes the other\'s for a crashed one of its own and removes it. Skill staging names stay Orca\'s, with the bundled skills (HOME_NAME_ALLOW bundled-skills).',
    files: [
      'src/main/antigravity/native-file-credential-stage.ts',
      'src/main/claude-accounts/sign-in/claude-sign-in-browser.ts',
      'src/main/mcp-servers/agent-configs/agent-config-held-recovery.ts',
      'src/main/cli/installation/cli-command-filesystem-transaction.ts',
      'src/main/cli/launchers/linux-bare-orca-dispatcher.ts',
      'src/main/claude/theme-sync/claude-code-theme-sync.ts'
    ],
    find: /\.orca-(?=credential-switch|sign-in-browser|publishing|cli-\$|dispatcher-|\$\{randomUUID\(\)\}\.tmp)/g,
    replace: `.${IDENTITY.packageName}-`,
    expect: { exact: 7 },
    onConflict: 'A staging file or folder name moved; Passero\'s must start with .passero-, never .orca-.'
  },
  {
    id: 'ui-home-dir-paths',
    why: 'Settings and bot screens and the bot CLI help name the folders where Passero really keeps keybindings, bot homes and local runtime keys: ~/.passero, in every language. Text about ~/.orca-remote on a server stays, because that folder is not separated yet.',
    files: [
      'src/cli/specs/bot.ts',
      'src/renderer/src/components/settings/shortcuts/ShortcutsPane.tsx',
      'src/renderer/src/components/bots/bot-presentation.ts',
      'src/renderer/src/components/settings/voice/OpenAiTranscriptionKeyDialog.tsx',
      'src/renderer/src/components/settings/voice/OpenAiCompatibleProviderDialog.tsx',
      'src/renderer/src/i18n/locales/*.json'
    ],
    find: /(?<=~\/|%USERPROFILE%\\\\)\.orca(?![\w-])/g,
    replace: IDENTITY.homeDirName,
    expect: { exact: 28 },
    onConflict: 'A settings or bot screen or the CLI help names a ~/.orca path again; make it say ~/.passero and check that Passero really keeps that file under ~/.passero.'
  },
  {
    id: 'default-project-folders',
    why: 'New projects and workspaces default to ~/passero/projects and ~/passero/workspaces, also inside WSL, and the code that recognizes those defaults reads the same folders; a folder a person picked and existing projects stay where they are.',
    files: [
      'src/shared/orca-profiles/constants.ts',
      'src/main/runtime/repositories/default-create-project-parent.ts',
      'src/main/ipc/worktrees/paths/worktree-logic.ts',
      'src/shared/worktree/visibility/ownership.ts',
      'src/renderer/src/components/sidebar/project-admission/create/create-project-defaults.ts'
    ],
    find: /(?<=')orca(?=', '(?:projects|workspaces)')|(?<=trimmedHomeDir, ')orca(?='\), 'projects')|(?<=\[\\\\\/\])orca(?=\[\\\\\/\]projects\$)|(?<=[~}]\/)orca(?=\/(?:projects|workspaces)['`])/g,
    replace: IDENTITY.packageName,
    expect: { exact: 7 },
    onConflict: 'A default project or workspace folder moved; Passero\'s defaults and the code that recognizes them must use ~/passero, never ~/orca.'
  },
  {
    id: 'old-default-project-suggestion',
    why: 'Passero stores the whole settings object, so a person who used Passero before its defaults moved has ~/orca/workspaces stored as the workspace folder. Create project treats that old default like the untouched new one and suggests ~/passero/projects; the stored folder is not migrated, so existing workspaces stay where they are.',
    files: ['src/main/runtime/repositories/default-create-project-parent.ts'],
    find: '    normalizeRuntimePathForComparison(getDefaultWorkspaceDir(home))\n',
    replace:
      '    normalizeRuntimePathForComparison(getDefaultWorkspaceDir(home)) ||\n' +
      '    normalizeRuntimePathForComparison(configured) ===\n' +
      "    normalizeRuntimePathForComparison(join(home, 'orca', 'workspaces'))\n",
    expect: { exact: 1 },
    onConflict: 'The untouched-default check for Create project moved; a stored <home>/orca/workspaces must still count as the untouched default.'
  },
  {
    id: 'old-default-wsl-workspaces',
    why: 'Inside a WSL distro, ~/orca/workspaces was Passero\'s default workspace folder before ~/passero/workspaces, so it stays a known workspace folder next to the new one and the workspaces already there are not shown as external.',
    files: ['src/shared/worktree/visibility/ownership.ts'],
    find: '  return [...new Set(modes)].map((nestWorkspaces) => ({ path: root, nestWorkspaces }))\n',
    replace:
      '  const oldRoot = `//wsl.localhost/${parsed.distro}${linuxHome}/orca/workspaces`\n' +
      '  return [root, oldRoot].flatMap((path) =>\n' +
      '    [...new Set(modes)].map((nestWorkspaces) => ({ path, nestWorkspaces }))\n' +
      '  )\n',
    expect: { exact: 1 },
    onConflict: 'The WSL workspace layouts moved; Passero must know both ~/passero/workspaces and the old ~/orca/workspaces in each distro.'
  },
  {
    id: 'wsl-hook-relay-home',
    why: 'In a WSL distro Passero\'s hook relay, its endpoint files, plugin overlays and browser relay live in ~/.passero-wsl and ~/.passero-relay, so official Orca\'s relay in the same distro never overwrites Passero\'s endpoint file or removes its relay versions.',
    files: [
      'src/shared/agent-hook-listener/transport/wsl-hook-relay-contract.ts',
      'src/shared/browser/network/tunnels/wsl-browser-network-relay-contract.ts',
      'src/wsl-guest/agent-hooks/server/agent-hook-endpoint-coordinates.ts',
      'src/wsl-guest/plugins/overlays/plugin-overlay.ts',
      'src/wsl-guest/plugins/overlays/omp-status-extension.ts',
      'src/wsl-guest/plugins/overlays/claude-agent-view-plugin.ts',
      'src/wsl-guest/plugins/opencode/opencode-canonical-config.ts'
    ],
    find: /(?<=['/])\.orca-(?=(?:relay|wsl)['/])/g,
    replace: `.${IDENTITY.packageName}-`,
    expect: { exact: 8 },
    onConflict: 'A WSL relay folder moved; Passero\'s must be ~/.passero-wsl or ~/.passero-relay, never the .orca-* folders official Orca uses.'
  }
]

export const ICON_DIR = 'passero/icons'
export const appIconName = (size) => `passero-${size}.png`
export const ICON_SOURCES = [
  ...[16, 32, 64, 128, 256, 512, 1024].map((size) => ({ kit: `app/png/${appIconName(size)}`, size })),
  { kit: 'app/passero.ico' },
  { kit: 'app/tray/passero-menu-barTemplate.png', size: 18 },
  { kit: 'app/tray/passero-menu-barTemplate@2x.png', size: 36 },
  { kit: 'icons/passero.svg' }
]

const png = (size) => (icon) => icon(appIconName(size))
export const ICON_FILES = [
  { target: 'resources/build/icon.png', upstreamSha256: '33aafb29dafe2b7bee3ca71d002f1821bbe920ae45a5643c27fb9dded37c12e6', make: png(1024) },
  { target: 'resources/build/icon.icns', upstreamSha256: '28539efb901bac42b497fcfe25759d4928ec836ed2c0bb56014601d27c0e3b16', make: (icon) => encodeIcns((size) => icon(appIconName(size))) },
  { target: 'resources/build/icon.ico', upstreamSha256: 'efb92be160d51e6f66cc172f98f4e53068e5fbeb5aef8d7f148c8fda7b6fd397', make: (icon) => icon('passero.ico') },
  { target: 'resources/icon.png', upstreamSha256: '6fe3a556d695b5a27b70b0f8cda0ca4767390f013895c41d365a32fa4704c4cf', make: png(256) },
  { target: 'resources/icon-dev.png', upstreamSha256: '194c225152bf7ed76549b571900d5592ca9398c5169e44c13e9ae0b934988d02', make: png(256) },
  { target: 'resources/icon-dev-mac.png', upstreamSha256: '3d2cd9f319487f27ee8bd145fe582eceb1de7ca76bb1c9d6c9e2ff3be850ae0f', make: png(256) },
  { target: 'resources/app-icons/orca-watercolor.png', upstreamSha256: '43af0935a18c32e372bd0b22406a4f61b7b2e809c3c6d2062bec87b7e6b474ed', make: png(1024) },
  { target: 'resources/app-icons/orca-watercolor-mac.png', upstreamSha256: '2fa6eecaeef0c9657195821d78a11c1f4b2ef24104a1b4ba1d1129f4b73d120f', make: png(1024) },
  { target: 'resources/app-icons/orca-blue.png', upstreamSha256: '7e9d10147477115ee06812a5f358e5551bba2df8f09f45fe7227d084ede3626a', make: png(1024) },
  { target: 'resources/tray/orca-menu-barTemplate.png', upstreamSha256: '4a1ac757c8b273b68029aa5e6183956aa3d955cb3b45e5abf06ac57591bb35fb', make: (icon) => icon('passero-menu-barTemplate.png') },
  { target: 'resources/tray/orca-menu-barTemplate@2x.png', upstreamSha256: '99081237d3bf0a4ac288aa50aa77d085bdcc65791a5c4078db1d5ddc0a99baa9', make: (icon) => icon('passero-menu-barTemplate@2x.png') },
  { target: 'resources/logo.svg', upstreamSha256: '6545255de6cca93679d3419629d0fadae68432475549068e8779811c4aa21f89', make: (icon) => whiteMarkSvg(icon('passero.svg').toString('utf8')) }
]

export const RETIRED_FILES = [
  { target: 'src/renderer/src/assets/app-icons/orca-watercolor-preview.webp', upstreamSha256: 'b77f233995f862919e30115c08c4042c7f92fb0cff82e8dbce2010d8a558f3d8' },
  { target: 'src/renderer/src/assets/app-icons/orca-blue-preview.webp', upstreamSha256: 'b5b47b6ca91097acd92478cb955aacdf998c64976cbdc5e4c9a6d063a1bbfe35' }
]

const SOURCE = ['src/**', 'native/**', 'config/**', 'resources/**', ...NOT_TESTS]
const ORCA_HOOK_FOLDER_SPELLINGS = {
  joinArguments: String.raw`'\.orca',\s*'agent-hooks'`,
  slashPath: String.raw`\.orca\\*\/agent-hooks`,
  backslashPath: String.raw`\.orca\\+agent-hooks`,
  regexCharacterClass: String.raw`\.orca\[\\\\\/\]agent-hooks`,
  regexWildcard: String.raw`\.orca\.\{1,2\}agent-hooks`
}

export const LEFTOVERS = [
  {
    id: 'orca-logo-drawing',
    files: [...SOURCE, '!resources/icon-source/**'],
    pattern: /m 177\.81311,248\.33334/,
    allow: []
  },
  {
    id: 'app-id',
    files: [...SOURCE, '!config/reliability-gates.jsonc'],
    pattern: /com\.stablyai\.orca/,
    allow: [
      {
        file: 'config/electron-builder.config.cjs',
        reason: 'appId is overridden by passero/electron-builder.passero.config.cjs.'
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
    allow: []
  },
  {
    id: 'ui-home-dir-orca',
    files: ['src/renderer/**', 'src/cli/**', ...NOT_TESTS],
    pattern: /(?:~\/|%USERPROFILE%\\\\)\.orca(?![\w-])/,
    allow: []
  },
  {
    id: 'orca-agent-hook-folder',
    files: [...HOOK_SOURCE, 'native/windows-agent-hook/src/**'],
    pattern: new RegExp(Object.values(ORCA_HOOK_FOLDER_SPELLINGS).join('|')),
    allow: []
  },
  {
    id: 'orca-agent-hook-file-names',
    files: HOOK_SOURCE,
    pattern: new RegExp(
      [...OWN_FILE_NAMES.map((name) => quote(`orca-${name}`)), 'orca-managed-dsh-hooks', quote('orca-agent-hooks')]
        .map(escapeRegExp)
        .join('|')
    ),
    allow: []
  },
  {
    id: 'orca-agent-hook-coordinates',
    files: [...HOOK_SOURCE, 'native/windows-agent-hook/src/**'],
    pattern: /\bORCA_AGENT_HOOK_(?:PORT|TOKEN|ENDPOINT|CURL_CONFIG|ROOT)\b/,
    allow: ['src/main/ipc/pty/host-env/spawn-env-keys.ts', 'src/main/runtime/terminal/launch/terminal-workspace-scope.ts'].map((file) => ({
      file,
      reason: 'Terminals drop the coordinates official Orca exports, so they are named here on purpose.'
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
    files: ['passero/**', '.github/workflows/passero-*', '!passero/rebrand/**'],
    pattern: /ORCA_POSTHOG_WRITE_KEY\s*[:=]/,
    allow: []
  }
]

// Old spellings of the names the home-name, agent-hook and WSL relay rules give passero names. Any string or
// regex in the applied source that still spells one is a reader or writer the rules missed (home-names.mjs
// findRetiredNames), for example a cleanup regex that would never match Passero's own files.
export const RETIRED_HOME_NAMES = new RegExp(
  [
    String.raw`\.orca-(?:credential-switch|sign-in-browser|publishing|cli-|dispatcher-)`,
    String.raw`\.orca-(?:wsl|relay)(?![\w-])`,
    String.raw`orca-(?:agent-view|opencode-startup-prompt|sessions|standing-instructions|mcp-servers\.ts)`,
    String.raw`custom:orca(?![\w-])|(?<![\w.-])orca\.json|orca-status\.json`,
    String.raw`orca-(?:agent-status|opencode2?-status|titlebar-spinner|prefill)`,
    String.raw`orca-managed-(?:kimi-hooks|pi-extension|dsh-hooks)|stablyai\/orca\/claude-agent-view|ORCA AGENT STATUS HOOKS`
  ].join('|')
)

// What passero/rebrand/home-names.mjs may still find in the applied tree, and why each can keep an Orca name.
// Each group names the files it covers, so a new upstream write in another file fails the leftovers check.
// The first six groups are names Passero and official Orca still share on purpose or until a later change;
// every other group never reaches the user's home.
const WSL_AND_REMOTE_DATA = [
  'src/main/managed-server/**',
  'src/main/wsl/**',
  'src/main/cli/wsl/**',
  'src/main/codex-accounts/managed-homes/**',
  'src/main/codex/configuration/settings/codex-config-sync-wsl-pass.ts',
  'src/main/codex/history/shared-store/codex-account-history-wsl-entry.ts',
  'src/main/claude-accounts/profiles/wsl/**',
  'src/main/ai-vault/scanners/opencode/reader-transport/opencode-wsl-runtime-preparation.ts',
  'src/main/pty/history/worktree-history-file-path.ts',
  'src/main/ssh/**',
  'src/shared/remote-runtime/serve-supervisor/**',
  'src/main/bots/profile-state-root.ts',
  'src/renderer/src/components/bots/BotWslSetupCard.tsx',
  'src/renderer/src/components/settings/runtime-environments/managed-servers/managed-server-copy.ts',
  'src/renderer/src/ssh/ssh-host-fixable-unavailable-copy.ts'
]
const PROJECT_FILES = [
  'src/cli/plugins/**',
  'src/cli/specs/plugin*',
  'src/cli/specs/vm*',
  'src/cli/specs/core.ts',
  'src/cli/discovery/command-scoped-flag-help.ts',
  'src/cli/hosts/**',
  'src/main/workspace-hooks/**',
  'src/main/runtime/repositories/**',
  'src/main/runtime/workspaces/**',
  'src/main/runtime/project-context/**',
  'src/main/runtime/browser/downloads/**',
  'src/main/git/**',
  'src/main/ipc/hooks/**',
  'src/main/ipc/worktrees/**',
  'src/main/environment-doctor/**',
  'src/main/native-chat/checkpoints/**',
  'src/main/acp/launch/acp-instructions.ts',
  'src/main/agent-hooks/first-work/first-work-companion-branch-rename.ts',
  'src/main/workspaces/**',
  'src/shared/project/**',
  'src/shared/worktree/**',
  'src/shared/file-import/**',
  'src/shared/remote-runtime/ephemeral-vm-recipes/**',
  'src/shared/workspace-setup/**',
  'src/renderer/src/components/automations/*',
  'src/renderer/src/components/automations/listing/*',
  'src/renderer/src/components/feature-wall/workspace-storyboard/*',
  'src/renderer/src/components/new-workspace/setup/*',
  'src/renderer/src/components/settings/general/WorkspaceDirectorySetting.tsx',
  'src/renderer/src/components/settings/general/RemoteWorkspaceDirectorySetting.tsx',
  'src/renderer/src/components/settings/repository/hooks/*',
  'src/renderer/src/components/settings/repository/project/*',
  'src/renderer/src/components/settings/virtual-machines/recipes/*',
  'src/renderer/src/components/sidebar/setup-script-prompts/*',
  'src/renderer/src/components/sidebar/workspace-creation/hook-trust/*',
  'src/renderer/src/lib/editor/markdown/documents/*',
  'src/renderer/src/runtime/repo-hooks/*',
  'src/renderer/src/store/slices/worktrees/create/*',
  'src/renderer/src/store/slices/worktrees/teardown/*'
]
export const HOME_NAME_ALLOW = [
  {
    id: 'imessage-login-lock',
    reason: 'Shared on purpose: ~/Library/Caches/orca-imessage/login.lock lets one app at a time answer one iMessage account\'s self-chat. If Passero and official Orca both answered it, every message would get two replies.',
    files: ['src/main/imessage/imessage-worker.ts'],
    names: ['orca-imessage']
  },
  {
    id: 'desktop-codex-history-cleanup',
    reason: 'Shared until ticket 12 (remote and WSL server isolation): the desktop Codex history cleanup also reads ~/.local/share/orca/codex-accounts, where a headless Orca or Passero server keeps its Codex accounts. It matters only when official Orca\'s headless server runs on the same desktop computer, and it moves with the server data in ticket 12.',
    files: ['src/main/codex-accounts/managed-homes/guest-codex-account-homes.ts'],
    names: ['orca']
  },
  {
    id: 'bundled-skills',
    reason: 'Shared on purpose: Passero installs upstream Orca\'s own bundled skills unchanged, in the same folders in ~/.agents/skills and the agents\' skill folders, with the same staging, backup and digest names around them. Passero-branded skills are a separate change. Passero sees Orca\'s copy of a skill as installed and does not overwrite it.',
    files: [
      'src/main/skills/bundled-skill-install/*',
      'src/main/skills/filesystem/*',
      'src/main/skills/package-download/*',
      'src/main/skills/provider-placement/*',
      'src/main/skills/skill-delete/*',
      'src/main/skills/transaction-state/*',
      'src/shared/skills/bundled/**',
      'src/cli/specs/skills.ts',
      'src/cli/discovery/command-scoped-flag-help.ts',
      'src/renderer/src/lib/skills/installation/*',
      'src/renderer/src/components/settings/skills/linear/*',
      'src/renderer/src/components/settings/tasks/TaskSourceLinearSetup.tsx'
    ],
    names: [
      '.orca-', '.orca-stage-', '.orca-old-', '.orca-skill-backups', '.orca-skill-digests', '.orca-skill-download-process-',
      '.orca-placement-staging-', '.orca-placement-backup-', '.orca-skill-delete-', '.orca-skill-extract-',
      'orca-cli', 'orca-computer-use', 'orca-emulator', 'orca-emulator-android', 'orca-jira', 'orca-linear',
      'orca-per-workspace-env', 'orca-plugin-authoring'
    ]
  },
  {
    id: 'wsl-and-remote-server-data',
    reason: 'Not separated yet (ticket 12): the server, CLI and Codex and Claude account data that Passero keeps in an SSH host\'s or a WSL distro\'s home (~/.orca-remote, ~/.orca, ~/.orca-<machine key>, ~/.local/share/orca, ~/.cache/orca), and the screens that name ~/.orca-remote. Moving them moves an existing Passero server and its pairing key, so it is its own change, tested on a real SSH host and WSL distro.',
    files: WSL_AND_REMOTE_DATA,
    names: ['.orca-remote', '.orca', '.orca-', 'orca', 'orca-wsl-bridge', 'managed by Orca', 'orca-wsl-distro-holder', '.orca-upload-', 'orca-script-', 'orca-relay-', '.orca-fence-owner', 'orca-wsl-hosts-kept-for-peers', 'orca-wsl-host-wake']
  },
  {
    id: 'old-default-folders',
    reason: 'Read, never created: ~/orca/workspaces was Passero\'s default workspace folder before it moved to ~/passero, also inside WSL, so an upgraded Passero still recognizes it as its own old default.',
    files: ['src/main/runtime/repositories/default-create-project-parent.ts', 'src/shared/worktree/visibility/ownership.ts'],
    names: ['orca']
  },
  {
    id: 'per-user-system-folders',
    reason: 'Shared, and harmless to share: one folder per user outside the home, /var/tmp/orca-managed-hooks-<uid> with the host id that names this computer, and /private/var/tmp/orca-port-scan-<uid> with the lock that keeps two macOS port scans from running at once. Both apps on one computer agree on its id and take turns scanning, and the lock around agent settings edits is no longer here but in each app\'s own home folder.',
    files: ['src/main/agent-hooks/installation/locking/managed-hook-owner-identity.ts', 'src/main/ports/darwin-port-scan-lock.ts'],
    names: ['orca-managed-hooks-', 'orca-port-scan-']
  },
  {
    id: 'bundled-skill-text',
    reason: 'The text of the bundled skills (bundled-skills), installed unchanged: it names Orca\'s CLI, plugin and project files and examples, not a path Passero writes.',
    files: ['src/main/skills/bundled-skill-install/bundled-skill-sources.ts', 'src/cli/skills/bundled-skill-guides.ts'],
    names: [
      'orca-cli', 'orca', '.orca', 'orca-vm', 'orca-base', 'orca-pairing-code-or-url', 'orca-docker-ssh-entrypoint', 'orca-dev',
      'orca-plugin', 'orca-catalog', 'orca-devices', 'orca-e2ee-keypair'
    ]
  },
  {
    id: 'hook-command-form',
    reason: 'A version number inside each hook command an app writes into an agent\'s settings. Which app owns an entry depends on its script folder (~/.passero/hooks), not on this word, so Passero never takes over official Orca\'s entries (agent-hooks.test.mjs).',
    files: ['src/main/codex/hooks/definitions/codex-hook-command-form.ts'],
    names: ['orca-agent-hook-form']
  },
  {
    id: 'own-data',
    reason: 'Inside Passero\'s own data: its userData folder, ~/.passero (bots, MCP host lists), the Codex homes and history store it keeps under userData, and the agent overlays it builds there.',
    files: [
      'config/nsis/*',
      'native/windows-cli-launcher/src/main.rs',
      'src/cli/plugins/authoring/*',
      'src/cli/runtime/serve/startup/*',
      'src/cli/specs/*',
      'src/main/bots/*',
      'src/main/browser/extensions/profile-storage/*',
      'src/main/claude/hooks/*',
      'src/main/codex-accounts/account-management/*',
      'src/main/codex-accounts/managed-homes/*',
      'src/main/codex-accounts/runtime-home/legacy-host/*',
      'src/main/codex-usage/*',
      'src/main/codex/configuration/homes/*',
      'src/main/codex/configuration/settings/*',
      'src/main/codex/history/bridges/*',
      'src/main/codex/history/cleanup/*',
      'src/main/codex/history/disk-usage/*',
      'src/main/codex/history/import/*',
      'src/main/codex/history/shared-store/*',
      'src/main/codex/trust/hooks/*',
      'src/main/git/worktrees/creation/*',
      'src/main/host/*',
      'src/main/ipc/*',
      'src/main/ipc/ephemeral-vm/*',
      'src/main/managed-server/host-state/*',
      'src/main/mimo/*',
      'src/main/node-runtime/*',
      'src/main/opencode/status-hooks/*',
      'src/main/orca-profiles/*',
      'src/main/orcad/browser-providers/chromium/*',
      'src/main/persistence/loading-store/*',
      'src/main/persistence/profile-state/access/*',
      'src/main/pi/managed-extensions/*',
      'src/main/pi/rpc/background-work/*',
      'src/main/pty/shell-startup/*',
      'src/main/rate-limits/service/*',
      'src/main/runtime/*',
      'src/main/runtime/mobile-cloud-relay/region-selection/*',
      'src/main/runtime/rpc/server/*',
      'src/main/runtime/rpc/server/pairing/*',
      'src/main/runtime/terminal/input/*',
      'src/main/startup/network-compatibility/*',
      'src/main/text-generation/policies/*',
      'src/main/workspaces/cleanup/*',
      'src/main/workspaces/removal/*',
      'src/main/workspaces/space-analysis/*',
      'src/shared/agent-hook-listener/providers/claude/*',
      'src/shared/browser/extensions/*',
      'src/shared/plugins/frames/*',
      'src/shared/remote-runtime/bootstrap/*',
      'src/shared/remote-runtime/ephemeral-vm-store/*',
      'src/shared/remote-runtime/host-store/*',
      'src/shared/remote-runtime/orcad-distribution/*',
      'src/shared/web-client/*'
    ],
    names: [
      'orca-data', 'orca-profile-index', 'orca-github-cache', 'orca-claude-usage', 'orca-codex-usage', 'orca-opencode-usage',
      '.orca-managed-home', '.orca-managed-home-linked', 'orca-text-generation', 'orca-secret-protection', 'orca-devices', 'orca-e2ee-keypair',
      'orca-environments', 'orca-environment-sidecar', 'orca-ephemeral-vm-runtime-features', 'orca-ephemeral-vm-runtimes',
      'orca-ephemeral-vm-runtimes-write-ahead', 'orca-local-build', 'orca-runtime', 'orca-runtime-restarting', 'orca-wsl-host-deployments',
      'orca-relay-region-preference', 'orca-terminal-attribution', 'orca-identity-backups', 'orca-host-instance',
      'orca-workspace-cleanup-progress', 'orca-workspace-cleanup-runs', 'orca-workspace-cleanup-scan', 'orca-workspace-space-analysis',
      'orca-worktree-removals',
      '.orca-users', '.orca-history-cleanup', '.orca-history-cleanup-stamp', '.orca-history-copies-kept',
      '.orca-history-copies-oversized', '.orca-history-copies-quiet', '.orca-history-settled-conflicts', '.orca-pre-share-db',
      '.orca-set-aside-rollouts', '.orca-session-copies', '.orca-resource-copies', '.orca-hook-trust-provenance',
      '.orca-config-settings-baseline', '.orca-reauth-login', '.orca-import-', 'orca-status-hooks', 'orca-mimocode-status',
      '.orca-opencode-overlay-manifest', '.orca-omp-overlay-migration-complete', '.orca-pi-overlay-manifest', 'orca-bot-tools',
      'orca-background-work', '.orca-memory-pilot', '.orca-shell-wrapper', 'orca-shell-integration', 'orca-extension-api',
      'orca-extension-api-token', 'orca-original-manifest', 'orca-original-worker', 'orca-content-script-api', 'orca-background',
      'orca-uninstalled', 'orca-claude-statusline-', 'orca-claude-statusline-last-',
      'orca-checkout-identity', 'orca-diagnostic-bundle-previews', 'orca-antigravity-prompts', 'orca-browser-', '.orca-web-client-files',
      '.orca-profile-merge', '.orca-legacy-copy', '.orca-memories-migration'
    ]
  },
  {
    id: 'own-data-ambiguous',
    reason: 'An .orca or orca-managed name inside a Passero-owned folder: a bot home or MCP host folder under ~/.passero, Passero\'s own Claude agent view folder (~/.claude/skills/passero-agent-view), or bot skill copies in a bot home.',
    files: [
      'src/main/bots/**',
      'src/main/mcp-servers/agent-files/mcp-agent-file-sync.ts',
      'src/main/runtime/rpc/methods/mcp-servers.ts',
      'src/main/claude/agent-view/agent-view-install.ts',
      'src/main/cli/launchers/linux-terminal-orca-cli-shim.ts',
      'src/main/cli/launchers/orca-cli-child-path.ts'
    ],
    names: ['.orca', 'orca-managed', '.orca-stage-', 'orca']
  },
  {
    id: 'dev-builds',
    reason: 'Upstream\'s development-build names (pnpm dev). A released Passero never writes them, and Command Code\'s scan of those folders only accepts PASSERO_AGENT_HOOK_ endpoint lines.',
    files: [
      'src/main/command-code/command-code-managed-script.ts',
      'src/main/bots/profile-state-root.ts',
      'src/main/runtime/terminal/launch/claude-agent-teams-shim-env.ts'
    ],
    names: ['orca-dev', 'orca-dev-wt']
  },
  {
    id: 'per-instance-markers',
    reason: 'The MCP server block in an agent\'s config file carries a hash of the app\'s userData path, so Passero\'s block and official Orca\'s never match each other.',
    files: ['src/main/mcp-servers/agent-files/mcp-agent-file-entry.ts'],
    names: ['BEGIN ORCA', 'END ORCA']
  },
  {
    id: 'temp',
    reason: 'In the system temp folder, named per process or per random id, and swept only by the process that made it.',
    files: [
      'src/cli/bot-automation-eval/*',
      'src/main/acp/launch/*',
      'src/main/browser/agent-browser/helper-process/*',
      'src/main/browser/agent-browser/session-lifecycle/*',
      'src/main/browser/cdp/commands/*',
      'src/main/codex-cli/*',
      'src/main/computer/macos-permissions/*',
      'src/main/daemon/process-scopes/*',
      'src/main/foreign-sqlite-readers/readers/*',
      'src/main/jcode/*',
      'src/main/lib/*',
      'src/main/native-chat/checkpoints/*',
      'src/main/orcad/native-runtime/*',
      'src/main/plugins/installation/*',
      'src/main/pty/rust-pty-host/*',
      'src/main/window/clipboard/*',
      'src/main/window/file-drop/*',
      'src/main/windows/*',
      'src/shared/agent-session/*',
      'src/shared/native-chat/attachments/*',
      'src/shared/shell/launch/*'
    ],
    names: [
      'orca-ab-', 'orca-agent-', 'orca-bot-eval-home-', 'orca-checkpoint-index-', 'orca-clipboard-file-', 'orca-clipboard-files',
      'orca-daemon-', 'orca-drop-', 'orca-drops', 'orca-export-', 'orca-history-import-', 'orca-jcode-hook-', 'orca-launch-',
      'orca-napi-', '.orca-owner', 'orca-paste-', 'orca-pdf-', 'orca-plugin-git-', 'orca-plugin-ls-remote-',
      'orca-pty-host-v1-', 'orca-rate-limit-pty-cwd', 'orca-rewind-backup-', 'orca-tab-', 'orca-terminal-host-',
      '.orca-default-codex-home', 'orca-plugin-', 'orca-computer-use-permissions-'
    ]
  },
  {
    id: 'cli-temp-output',
    reason: 'Folders the CLI makes under the system temp folder for screenshots it saves.',
    files: ['src/cli/browser/**', 'src/cli/computer/**'],
    names: ['orca-browser-screenshots', 'orca-computer-use']
  },
  {
    id: 'project',
    reason: 'Inside the user\'s repository, worktree, task folder or plugin project, as part of the project format both apps read the same way (orca.yaml, .orca/issue-command, .orca/types, .orca/templates, refs/orca/*), and the screens and help that name those files; not app state in the home.',
    files: PROJECT_FILES,
    names: [
      '.orca', 'orca', '.orca-task-folder', '.orca-prep', '.orca-preparing', '.orca-trash-', '.orca-worktree-trash', '.orca-clone-',
      'orca-instructions', 'orca-vm', 'orca-managed', 'orca-env-doctor-push-probe', 'orca_after', 'orca_m', 'orca_meta', 'orca_target'
    ]
  },
  {
    id: 'plugin-format',
    reason: 'Orca\'s plugin format (orca-plugin.json, its catalog and marketplace files, the typings a plugin project gets), which Passero reads the same way so Orca plugins work in Passero; the files live in plugin projects or Passero\'s userData.',
    files: [
      'src/cli/plugins/authoring/*',
      'src/cli/plugins/view/*',
      'src/cli/specs/plugin*',
      'src/main/plugins/catalog/*',
      'src/main/plugins/view/*',
      'src/renderer/src/components/plugins/dialogs/*',
      'src/renderer/src/components/plugins/presentation/*',
      'src/shared/plugins/authoring/*',
      'src/shared/plugins/catalog/*',
      'src/shared/plugins/manifest/*'
    ],
    names: [
      'orca-plugin', 'orca-catalog', 'orca-marketplace', 'orca-components', 'orca-components-data', 'orca-components-layout',
      'orca-frame', 'orca-host', 'orca-services', 'orca-testing', 'orca-test-hooks', 'orca-test-register', 'orca-worker', 'orca-dusk-theme'
    ]
  },
  {
    id: 'bundle-and-binaries',
    reason: 'A file inside the app bundle, the server archive or a native binary\'s own resources, not in the home.',
    files: [
      'native/orca-sidecar/src/*',
      'native/orca-terminal-host/src/*',
      'native/windows-agent-hook/*',
      'native/windows-agent-hook/src/*',
      'src/main/agent-hooks/installation/commands/*',
      'src/main/computer/macos-native/*',
      'src/main/computer/macos-permissions/*',
      'src/main/daemon/endpoint/identity/*',
      'src/main/daemon/launch/*',
      'src/main/ipc/filesystem/watcher-process/child-lifecycle/*',
      'src/main/native-chat/conversation-files/*',
      'src/main/orcad/artifact-slots/*',
      'src/main/orcad/updates/*',
      'src/main/pty/rust-pty-host/*',
      'src/main/ripgrep/*',
      'src/main/updater/releases/*',
      'src/main/windows/*',
      'src/shared/remote-runtime/orcad-distribution/*',
      'src/shared/remote-runtime/serve-supervisor/*'
    ],
    names: [
      'orca-agent-hook', 'orca-administrator-restart', 'orca-chat-visuals', 'orca-computer-use-macos', 'orca-provider-exec',
      'orca-server-sha256sums', 'orca-sidecar', 'orca-sidecar-canary', 'orca-terminal-host', 'orca-terminal-host-v',
      'orca-ripgrep-unavailable', 'orca-definitely-missing-binary'
    ]
  },
  {
    id: 'not-a-file',
    reason: 'Not a file name: a shell variable, process or pipe name, log tag, protocol id, crypto label, ownership value or message text.',
    files: [
      'src/cli/accounts/*',
      'src/main/agent-hooks/installation/scripts/*',
      'src/main/codex-cli/*',
      'src/main/daemon/executable-host/windows/*',
      'src/main/daemon/shell-readiness/*',
      'src/main/lark/*',
      'src/main/managed-server/install/remote-node-runtime-host-download.ts',
      'src/main/orca-profiles/managed-policy/*',
      'src/main/orcad/credentials/*',
      'src/main/plugins/artifacts/*',
      'src/main/plugins/catalog/*',
      'src/main/providers/local-pty/*',
      'src/main/pty/history/*',
      'src/main/pty/shell-startup/*',
      'src/main/window/*',
      'src/main/workspace-hooks/*',
      'src/preload/api/profiles/*',
      'src/renderer/src/components/sidebar/workspace-visibility/dialog/worktree-visibility-list-model.ts',
      'src/renderer/src/store/slices/worktrees/listing/detected-worktree-provider-request.ts',
      'src/renderer/src/web/preload-api/workspaces/web-runtime-worktree-catalog.ts',
      'src/shared/agent-launch/startup/*',
      'src/shared/agent-session/journal/*',
      'src/shared/agent-session/options/catalog-providers/*',
      'src/shared/agent-session/view/messages/*',
      'src/shared/bots/*',
      'src/shared/connectors/*',
      'src/shared/plugins/manifest/*',
      'src/shared/shell/wsl/*'
    ],
    names: [
      'orca_agent_pid', 'orca_agent_ppid', 'orca_agent_start', 'orca_candidate_dir', 'orca_real', 'orca_context', 'orca_hook_metadata',
      'orca_msys_restored', 'orca_relay_', 'orca_setup_script', 'orca_windows_registry', 'orca-shell-ready', 'orca-headless-secret-store',
      'orca-plugin-marketplace-source-v1', 'orca-plugin-tree-v1', 'orca-lark-ws', 'orca-mention', 'orca-model', 'orca-oversized',
      'orca-managed-device', 'orca-managed-policy', 'orca-plugins', 'orca-opencode2', 'orca-agent-cli-installed-only-on-windows',
      'orca_dl_out', 'orca-managed'
    ]
  },
  {
    id: 'not-a-file-in-place',
    reason: 'Text that reads like a name but is an error message or a feature-tip id in this one file.',
    files: [
      'src/main/plugins/catalog/plugin-marketplace-service.ts',
      'src/shared/feature-education/explore/feature-wall-tiles.ts',
      'src/renderer/src/components/status-bar/workspace-storage/table/workspace-space-worktree-actions.tsx'
    ],
    names: ['managed by Orca', 'orca-cli']
  },
  {
    id: 'examples',
    reason: 'Example paths and sample screens in CLI help and the renderer (a mobile page mock, the terminal theme preview, an MCP app\'s user agent), never a file Passero writes.',
    files: [
      'src/cli/discovery/root-help-text-secondary.ts',
      'src/cli/specs/project.ts',
      'src/cli/specs/search.ts',
      'src/renderer/src/components/mobile/**',
      'src/renderer/src/components/native-chat/mcp-apps/NativeChatMcpAppFrame.tsx',
      'src/renderer/src/components/settings/terminal/appearance/terminal-preview-content.ts'
    ],
    names: ['orca', 'orca-mobile-sidebar-mock-v3']
  },
  {
    id: 'not-a-file-ambiguous',
    reason: 'A bare orca that is a module specifier, named pipe, label, SDK name, CLI command name or example text, not a path in the home.',
    files: [
      'src/main/plugins/**',
      'src/shared/plugins/**',
      'src/main/codex/app-server/**',
      'src/main/lark/**',
      'src/main/runtime/rpc/server/runtime-rpc-socket-metadata.ts',
      'src/shared/agent-status/title/terminal-title-classification-corpus.ts',
      'src/shared/cli/orca-cli-command-name.ts',
      'src/shared/remote-runtime/orcad-distribution/**',
      'src/main/orcad/serve-startup/orcad-cli-launcher.ts',
      'src/main/cli/launchers/linux-bare-orca-dispatcher.ts',
      'src/cli/bot-automation-eval/**',
      'src/cli/bot-orchestration-eval/**',
      'src/main/theme/external-palette-watcher.ts',
      'native/orca-sidecar/src/filter.rs'
    ],
    names: ['orca']
  }
]
