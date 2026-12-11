export const IDENTITY = Object.freeze({
  productName: 'Kissa',
  appId: 'com.litterbear520.kissa',
  // Common name of the self-signed certificate that signs Kissa for macOS. Never change it: the
  // certificate is made once (kissa/scripts/setup/make-mac-cert.sh) and updates need the same one.
  macSigningIdentity: 'Kissa Self-Signed',
  // npm package name: Electron derives the data directory from it (~/.config/kissa,
  // ~/Library/Application Support/kissa, %APPDATA%\kissa).
  packageName: 'kissa',
  homeDirName: '.kissa',
  orcadXdgDirName: 'Kissa',
  cliCommand: 'kissa',
  protocol: 'kissa',
  linuxExecutable: 'kissa',
  windowsExecutable: 'Kissa',
  defaultServePort: 6868,
  managedPolicy: {
    linuxPath: '/etc/kissa/managed-policy.json',
    windowsRegistryVendor: 'litterbear520',
    windowsRegistryProduct: 'Kissa'
  },
  releaseRepo: { owner: 'litterbear520', repo: 'kissa' },
  versionSuffix: 'kissa'
})

export const UPSTREAM = Object.freeze({
  repo: 'stablyai/orca',
  productName: 'Orca',
  appId: 'com.stablyai.orca',
  packageName: 'orca',
  homeDirName: '.orca',
  defaultServePort: 6768
})
