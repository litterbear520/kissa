#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { IDENTITY } from '../identity.mjs'

export function nextVersion(upstreamVersion, existingNames) {
  if (!/^\d+\.\d+\.\d+$/.test(upstreamVersion)) {
    throw new Error(`passero/upstream.json version "${upstreamVersion}" is not X.Y.Z`)
  }
  const ours = new RegExp(`^v${upstreamVersion.replaceAll('.', '\\.')}-${IDENTITY.versionSuffix}\\.(\\d+)$`)
  const highest = existingNames.reduce((max, name) => {
    const match = ours.exec(name)
    return match ? Math.max(max, Number(match[1])) : max
  }, 0)
  return `${upstreamVersion}-${IDENTITY.versionSuffix}.${highest + 1}`
}

export function readUpstreamVersion(cwd) {
  return JSON.parse(readFileSync(join(cwd, 'passero', 'upstream.json'), 'utf8')).version
}

export function remoteTagNames(cwd, remote) {
  return execFileSync('git', ['ls-remote', '--tags', '--refs', remote], { cwd, encoding: 'utf8' })
    .split('\n')
    .map((line) => line.split('\t')[1]?.replace(/^refs\/tags\//, ''))
    .filter(Boolean)
}

export function releaseTagNames(repo) {
  return execFileSync('gh', ['api', '--paginate', `repos/${repo}/releases`, '--jq', '.[].tag_name'], {
    encoding: 'utf8'
  })
    .split('\n')
    .filter(Boolean)
}

function argValue(args, name) {
  const index = args.indexOf(name)
  return index === -1 ? undefined : args[index + 1]
}

function main([command, ...args]) {
  if (command !== 'next') {
    console.error('usage: version.mjs next [--remote origin] [--repo owner/name]')
    return 2
  }
  const cwd = process.cwd()
  const remote = argValue(args, '--remote') ?? 'origin'
  const repo = argValue(args, '--repo')
  const names = [...remoteTagNames(cwd, remote), ...(repo ? releaseTagNames(repo) : [])]
  const version = nextVersion(readUpstreamVersion(cwd), names)
  console.log(version)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2))
}
