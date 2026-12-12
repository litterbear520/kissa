#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, openSync, readFileSync, closeSync } from 'node:fs'
import { connect } from 'node:net'
import { basename, join, resolve } from 'node:path'
import { IDENTITY, UPSTREAM } from '../../identity.mjs'
import {
  Checks,
  checkOrcaHomeUntouched,
  entries,
  expectedVersion,
  killProcessesUnder,
  makeTempHome,
  onlyFile,
  run
} from './lib.mjs'

const checks = new Checks()
const version = expectedVersion()
const archive = onlyFile(resolve(process.argv[2] ?? 'out/orca-server'), /\.tar\.gz$/)
const home = makeTempHome()
const install = join(home.root, 'install')
const project = join(home.root, 'project')
mkdirSync(install)
mkdirSync(project)
console.log(`Checking ${archive}`)

if (existsSync(`${archive}.sha256`)) {
  const [expected, name] = readFileSync(`${archive}.sha256`, 'utf8').trim().split(/\s+/)
  const actual = createHash('sha256').update(readFileSync(archive)).digest('hex')
  checks.equal('checksum file', `${expected} ${name}`, `${actual} ${basename(archive)}`)
}
const untar = run('tar', ['-xzf', archive, '-C', install, '--strip-components=1'])
if (untar.status !== 0) {
  throw new Error(`tar failed:\n${untar.stderr}`)
}

const cli = join(install, 'bin', IDENTITY.cliCommand)
checks.ok(`bin/${IDENTITY.cliCommand}`, existsSync(cli), cli, entries(join(install, 'bin'))?.join(', '))
const env = { ...process.env, ...home.env, ORCA_BACKGROUND_LAUNCH: '1' }
const cliVersion = run(cli, ['--version'], { env })
checks.equal(`${IDENTITY.cliCommand} --version`, version, cliVersion.stdout.trim() || cliVersion.stderr.trim())

const orcaPortTakenBefore = await canConnect('127.0.0.1', UPSTREAM.defaultServePort)
try {
  // --recipe-json prints how to pair and leaves the server running; no --port, so the default one.
  // stderr goes to a file: the detached server keeps it open, and a pipe would block until timeout.
  const stderrPath = join(home.root, 'serve.stderr.log')
  const stderr = openSync(stderrPath, 'a')
  const serve = run(cli, ['serve', '--recipe-json', '--project-root', project], {
    cwd: project,
    env,
    timeout: 180_000,
    stdio: ['ignore', 'pipe', stderr]
  })
  closeSync(stderr)
  checks.ok(
    `${IDENTITY.cliCommand} serve --recipe-json`,
    serve.status === 0,
    'exit 0',
    `exit ${serve.status}\n${serve.stdout.slice(-1000)}\n${readFileSync(stderrPath, 'utf8').slice(-2000)}`
  )
  const listening = await canConnect('127.0.0.1', IDENTITY.defaultServePort)
  checks.ok(
    `server listens on port ${IDENTITY.defaultServePort}`,
    listening,
    `a TCP connection to 127.0.0.1:${IDENTITY.defaultServePort}`,
    `no connection; recipe: ${serve.stdout.trim().split('\n').at(-1)}`
  )
  if (orcaPortTakenBefore) {
    console.log(`SKIP port ${UPSTREAM.defaultServePort} was already in use before the server started`)
  } else {
    checks.ok(
      `server does not take Orca's port ${UPSTREAM.defaultServePort}`,
      !(await canConnect('127.0.0.1', UPSTREAM.defaultServePort)),
      'nothing listening',
      'a server is listening'
    )
  }

  const dataDirs = [home.root, ...['XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'XDG_STATE_HOME', 'XDG_CACHE_HOME'].map((name) => home.env[name])]
  const named = (names) =>
    dataDirs.flatMap((dir) => (entries(dir) ?? []).filter((entry) => names.includes(entry)).map((entry) => join(dir, entry)))
  const passeroDirs = named([IDENTITY.homeDirName, IDENTITY.orcadXdgDirName, IDENTITY.packageName])
  const orcaDirs = named([UPSTREAM.productName, UPSTREAM.packageName])
  console.log(`Server data folders: ${passeroDirs.join(', ') || 'none'}`)
  checks.ok('server data goes to Passero folders', passeroDirs.length > 0, `a ${IDENTITY.productName} folder in ${dataDirs.join(', ')}`, 'none')
  checks.ok(`server creates no ${UPSTREAM.productName} data folder`, orcaDirs.length === 0, 'none', orcaDirs.join(', '))
  checkOrcaHomeUntouched(checks, home.root, UPSTREAM)
} finally {
  killProcessesUnder(install)
}

checks.finish('Server package')

function canConnect(host, port) {
  return new Promise((done) => {
    const socket = connect({ host, port, timeout: 3000 })
    socket.once('connect', () => {
      socket.destroy()
      done(true)
    })
    socket.once('timeout', () => {
      socket.destroy()
      done(false)
    })
    socket.once('error', () => done(false))
  })
}
