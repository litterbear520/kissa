const { kissaBuilderConfig } = require('./builder-overrides.cjs')

module.exports = kissaBuilderConfig(require('../config/electron-builder.config.cjs'))
