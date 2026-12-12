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
  releaseRepo: { owner: 'litterbear520', repo: 'passero' },
  versionSuffix: 'passero'
})

// Names that keep the product's first name on purpose: the Mac certificate and its backup files are
// made once, and renaming the repository's secret or variable means making it again.
export const KEPT_OLD_NAMES = Object.freeze(['Kissa Self-Signed', 'kissa-mac-signing', 'KISSA_SYNC_TOKEN', 'KISSA_SYNC_PUBLISHES'])

export const UPSTREAM = Object.freeze({
  repo: 'stablyai/orca',
  productName: 'Orca',
  appId: 'com.stablyai.orca',
  packageName: 'orca',
  homeDirName: '.orca',
  defaultServePort: 6768
})
