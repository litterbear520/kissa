import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'

const require = createRequire(import.meta.url)
const { skipBootChecksForCrossBuilds } = require('./builder-overrides.cjs')
const checks = '../config/scripts/desktop-distribution/runtime-verification'
const rustTerminalHost = require(`${checks}/verify-packaged-rust-terminal-host.cjs`)
const daemonEntry = require(`${checks}/verify-packaged-daemon-entry.cjs`)
skipBootChecksForCrossBuilds({ daemonEntry, rustTerminalHost })

const scratch = mkdtempSync(join(tmpdir(), 'passero-boot-checks-'))
after(() => rmSync(scratch, { recursive: true, force: true }))
const crossArch = process.arch === 'arm64' ? 'x64' : 'arm64'

function resourcesWithHost() {
  mkdirSync(join(scratch, 'bin'), { recursive: true })
  const binary = join(scratch, 'bin', 'orca-terminal-host')
  writeFileSync(binary, '#!/bin/sh\necho orca-terminal-host 0.0.0\n')
  chmodSync(binary, 0o755)
  return scratch
}

test('a required terminal host boot check is skipped for a slice this host cannot run', () => {
  const resources = resourcesWithHost()
  assert.doesNotThrow(() =>
    rustTerminalHost.verifyPackagedRustTerminalHostBoots(resources, {
      platform: 'darwin',
      arch: crossArch,
      required: true,
      hostPlatform: 'darwin',
      hostArch: process.arch
    })
  )
})

test('the same check stays required for a slice that matches this host', () => {
  const resources = resourcesWithHost()
  let ran = null
  rustTerminalHost.verifyPackagedRustTerminalHostBoots(resources, {
    platform: process.platform,
    arch: process.arch,
    required: true,
    run: (command, args) => {
      ran = [command, ...args]
      return { status: 0, stdout: 'orca-terminal-host 0.0.0\n', stderr: '' }
    }
  })
  assert.ok(ran?.at(-1) === '--version', `expected a --version run, got ${JSON.stringify(ran)}`)
})
