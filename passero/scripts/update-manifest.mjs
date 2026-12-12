#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'

function scalar(raw) {
  const value = raw.trim()
  return /^'.*'$|^".*"$/.test(value) ? value.slice(1, -1) : value
}

export function parseManifest(text) {
  const manifest = { files: [] }
  let inFiles = false
  for (const line of text.split(/\r?\n/)) {
    const top = /^([A-Za-z][\w]*):\s*(.*)$/.exec(line)
    if (top) {
      inFiles = top[1] === 'files'
      if (!inFiles && top[2] !== '') {
        manifest[top[1]] = scalar(top[2])
      }
      continue
    }
    const item = /^\s*(-\s+)?(url|sha512|size):\s*(.*)$/.exec(line)
    if (inFiles && item) {
      if (item[1]) {
        manifest.files.push({})
      }
      manifest.files.at(-1)[item[2]] = scalar(item[3])
    }
  }
  return manifest
}

function manifestNames(dir) {
  return readdirSync(dir).filter((name) => /^latest.*\.yml$/.test(name))
}

function readManifest(dir, name) {
  return parseManifest(readFileSync(join(dir, name), 'utf8'))
}

function collect(dist, out) {
  const names = manifestNames(dist)
  if (names.length === 0) {
    throw new Error(`No latest*.yml in ${dist}`)
  }
  mkdirSync(out, { recursive: true })
  for (const name of names) {
    const copies = [name]
    for (const file of readManifest(dist, name).files) {
      copies.push(file.url)
      if (existsSync(join(dist, `${file.url}.blockmap`))) {
        copies.push(`${file.url}.blockmap`)
      }
    }
    for (const copy of copies) {
      copyFileSync(join(dist, copy), join(out, basename(copy)))
      console.log(`collected ${copy}`)
    }
  }
}

function sha512Base64(path) {
  return createHash('sha512').update(readFileSync(path)).digest('base64')
}

function releaseAssetSizes(repo, tag) {
  const json = execFileSync('gh', ['release', 'view', tag, '-R', repo, '--json', 'assets'], {
    encoding: 'utf8'
  })
  return new Map(JSON.parse(json).assets.map((asset) => [asset.name, asset.size]))
}

function verify(dir, required, release) {
  const problems = []
  const remote = release ? releaseAssetSizes(release.repo, release.tag) : null
  for (const name of required) {
    if (!existsSync(join(dir, name))) {
      problems.push(`${name}: expected in ${dir}, not found`)
      continue
    }
    const manifest = readManifest(dir, name)
    if (manifest.files.length === 0) {
      problems.push(`${name}: expected a files list, found none`)
    }
    if (remote && !remote.has(name)) {
      problems.push(`${name}: expected on release ${release.tag}, not uploaded`)
    }
    for (const file of manifest.files) {
      const path = join(dir, file.url)
      if (!existsSync(path)) {
        problems.push(`${name} names ${file.url}: expected in ${dir}, not found`)
        continue
      }
      const size = statSync(path).size
      if (String(size) !== file.size) {
        problems.push(`${name} names ${file.url}: expected size ${file.size}, found ${size}`)
      }
      const sha512 = sha512Base64(path)
      if (sha512 !== file.sha512) {
        problems.push(`${name} names ${file.url}: expected sha512 ${file.sha512}, found ${sha512}`)
      }
      if (remote && remote.get(file.url) !== size) {
        problems.push(
          `${name} names ${file.url}: expected on release ${release.tag} with size ${size}, found ${remote.get(file.url) ?? 'no such asset'}`
        )
      }
    }
    console.log(`${name}: ${manifest.files.map((file) => file.url).join(', ')}`)
  }
  return problems
}

function argValue(args, name) {
  const index = args.indexOf(name)
  return index === -1 ? undefined : args[index + 1]
}

function main([command, ...args]) {
  if (command === 'collect' && args.length === 2) {
    collect(args[0], args[1])
    return 0
  }
  if (command === 'verify' && args[0] && argValue(args, '--require')) {
    const tag = argValue(args, '--release')
    const release = tag ? { tag, repo: argValue(args, '--repo') } : null
    const problems = verify(args[0], argValue(args, '--require').split(','), release)
    for (const problem of problems) {
      console.error(`FAIL ${problem}`)
    }
    return problems.length === 0 ? 0 : 1
  }
  console.error('usage: update-manifest.mjs collect <dist> <out> | verify <dir> --require a.yml,b.yml [--release <tag> --repo <owner/name>]')
  return 2
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2))
}
