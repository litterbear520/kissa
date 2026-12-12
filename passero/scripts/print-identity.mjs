#!/usr/bin/env node
import { IDENTITY } from '../identity.mjs'

const key = process.argv[2]
const value = key?.split('.').reduce((node, part) => node?.[part], IDENTITY)
if (value === undefined || typeof value === 'object') {
  console.error(`usage: print-identity.mjs <key>; "${key}" is not a value in passero/identity.mjs`)
  process.exit(2)
}
console.log(value)
