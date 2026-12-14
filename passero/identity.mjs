export const IDENTITY = Object.freeze({
  productName: 'Passero',
  appId: 'com.litterbear520.passero',
  // Common name of the self-signed certificate that signs Passero for macOS. Never change it: the
  // certificate is made once (passero/scripts/setup/make-mac-cert.sh) and updates need the same one.
  macSigningIdentity: 'Kissa Self-Signed',
  // npm package name: Electron derives the data directory from it (~/.config/passero,
  // ~/Library/Application Support/passero, %APPDATA%\passero).
  packageName: 'passero',
  homeDirName: '.passero',
  // Agent hook scripts live in ~/.passero/hooks. The folder must not be named agent-hooks: official
  // Orca claims every hook entry whose script sits in a folder of that name.
  agentHookDirName: 'hooks',
  agentHookEnvPrefix: 'PASSERO_AGENT_HOOK_',
  orcadXdgDirName: 'Passero',
  cliCommand: 'passero',
  protocol: 'passero',
  linuxExecutable: 'passero',
  windowsExecutable: 'Passero',
  defaultServePort: 6868,
  managedPolicy: {
    linuxPath: '/etc/passero/managed-policy.json',
    windowsRegistryVendor: 'litterbear520',
    windowsRegistryProduct: 'Passero'
  },
  releaseRepo: { owner: 'passero-ade', repo: 'passero' },
  versionSuffix: 'passero'
})

export const KEPT_OLD_NAMES = Object.freeze(['Kissa Self-Signed', 'kissa-mac-signing', 'KISSA_SYNC_TOKEN', 'KISSA_SYNC_PUBLISHES'])

export const UPSTREAM = Object.freeze({
  repo: 'stablyai/orca',
  productName: 'Orca',
  appId: 'com.stablyai.orca',
  packageName: 'orca',
  homeDirName: '.orca',
  defaultServePort: 6768
})
