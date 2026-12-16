// Plain fixed-width table: the first row is the header.
export function table(rows) {
  const width = (s) => [...String(s)].reduce((n, c) => n + (c.codePointAt(0) > 0x2e80 ? 2 : 1), 0)
  const cols = Math.max(...rows.map((r) => r.length))
  const w = Array.from({ length: cols }, (_, i) => Math.max(...rows.map((r) => width(r[i] ?? ''))))
  const line = (r) =>
    r
      .map((c, i) => String(c ?? '') + ' '.repeat(w[i] - width(c ?? '')))
      .join('  ')
      .trimEnd()
  return [line(rows[0]), w.map((n) => '-'.repeat(n)).join('  '), ...rows.slice(1).map(line)].join(
    '\n'
  )
}

export const f3 = (n) => (n == null || Number.isNaN(n) ? '-' : n.toFixed(3))
