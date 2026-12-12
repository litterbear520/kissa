const { IDENTITY } = require('./identity.mjs')

const RENAMED_BIN = {
  'bin/orca.cmd': `bin/${IDENTITY.cliCommand}.cmd`,
  'bin/orca.exe': `bin/${IDENTITY.cliCommand}.exe`,
  'bin/orca-ide': `bin/${IDENTITY.linuxExecutable}`
}
const renameBin = (resource) =>
  typeof resource === 'object' && RENAMED_BIN[resource.to] ? { ...resource, to: RENAMED_BIN[resource.to] } : resource
const renameArtifact = (name) => name.replace(/^orca(?:-ide)?/, IDENTITY.packageName)
const ARM64_ONLY = ['arm64']

function passeroBuilderConfig(upstream) {
  // Unsigned Windows builds: no publisher check, or the updater rejects every Passero update.
  const { publisherName: _unsignedWindows, ...signtoolOptions } = upstream.win.signtoolOptions ?? {}
  return {
    ...upstream,
    appId: IDENTITY.appId,
    productName: IDENTITY.productName,
    protocols: [{ name: IDENTITY.productName, schemes: [IDENTITY.protocol] }],
    // Only `name`: Electron prefers productName for the data folder, which must stay lowercase `passero`
    // to match the folder name the CLI and the data-dir-name-copies rule rebuild.
    extraMetadata: { ...upstream.extraMetadata, name: IDENTITY.packageName },
    win: {
      ...upstream.win,
      executableName: IDENTITY.windowsExecutable,
      signtoolOptions,
      verifyUpdateCodeSignature: false,
      extraResources: upstream.win.extraResources.map(renameBin)
    },
    nsis: { ...upstream.nsis, artifactName: renameArtifact(upstream.nsis.artifactName) },
    mac: {
      ...upstream.mac,
      // Self-signed, never notarized: hardened runtime off so library validation accepts the
      // self-signed frameworks, and no Apple timestamp server for a non-Apple certificate.
      hardenedRuntime: false,
      notarize: false,
      timestamp: 'none',
      target: upstream.mac.target.map((entry) =>
        typeof entry === 'string' ? { target: entry, arch: ARM64_ONLY } : { ...entry, arch: ARM64_ONLY }
      )
    },
    dmg: { ...upstream.dmg, artifactName: renameArtifact(upstream.dmg.artifactName) },
    linux: {
      ...upstream.linux,
      executableName: IDENTITY.linuxExecutable,
      maintainer: IDENTITY.releaseRepo.owner,
      desktop: {
        ...upstream.linux.desktop,
        entry: { ...upstream.linux.desktop?.entry, StartupWMClass: IDENTITY.packageName }
      },
      extraResources: upstream.linux.extraResources.map(renameBin)
    },
    appImage: { ...upstream.appImage, artifactName: renameArtifact(upstream.appImage.artifactName) },
    deb: {
      ...upstream.deb,
      packageName: IDENTITY.linuxExecutable,
      artifactName: renameArtifact(upstream.deb.artifactName)
    },
    rpm: {
      ...upstream.rpm,
      packageName: IDENTITY.linuxExecutable,
      artifactName: renameArtifact(upstream.rpm.artifactName)
    },
    publish: {
      ...upstream.publish,
      owner: IDENTITY.releaseRepo.owner,
      repo: IDENTITY.releaseRepo.repo
    }
  }
}

// The packaged terminal host is booted once as a check, which a cross build cannot do: an Intel
// runner cannot run the arm64 slice. Passero builds arm64 on Intel because no free arm64 runner is
// available, so the check stays required only when the slice matches this host.
function skipBootChecksForCrossBuilds(modules) {
  const sameArch = (options) => options.arch === undefined || options.arch === process.arch
  const daemon = modules.daemonEntry
  const bootTerminalHost = daemon.verifyPackagedMacTerminalHostBoots
  daemon.verifyPackagedMacTerminalHostBoots = (appPath, options = {}) =>
    bootTerminalHost(appPath, { ...options, required: options.required && sameArch(options) })
  const rust = modules.rustTerminalHost
  const bootRustHost = rust.verifyPackagedRustTerminalHostBoots
  rust.verifyPackagedRustTerminalHostBoots = (resourcesDir, options = {}) =>
    bootRustHost(resourcesDir, { ...options, required: options.required && sameArch(options) })
}

module.exports = { passeroBuilderConfig, skipBootChecksForCrossBuilds }
