const { passeroBuilderConfig, skipBootChecksForCrossBuilds } = require('./builder-overrides.cjs')

const checks = '../config/scripts/desktop-distribution/runtime-verification'
skipBootChecksForCrossBuilds({
  daemonEntry: require(`${checks}/verify-packaged-daemon-entry.cjs`),
  rustTerminalHost: require(`${checks}/verify-packaged-rust-terminal-host.cjs`)
})

module.exports = passeroBuilderConfig(require('../config/electron-builder.config.cjs'))
