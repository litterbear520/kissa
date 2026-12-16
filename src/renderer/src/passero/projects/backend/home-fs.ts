// Files in the Home repo, read and written on this computer through Orca's file bridge.

export function joinPath(base: string, ...parts: string[]): string {
  const sep = base.includes('\\') && !base.includes('/') ? '\\' : '/'
  return [base.replace(/[\\/]+$/, ''), ...parts].join(sep)
}

export async function exists(path: string): Promise<boolean> {
  return window.api.fs.pathExists({ filePath: path }).catch(() => false)
}

export async function readText(path: string): Promise<string | null> {
  if (!(await exists(path))) {
    return null
  }
  const file = await window.api.fs.readFile({ filePath: path })
  return file.isBinary ? null : file.content
}

export async function writeText(path: string, content: string): Promise<void> {
  await window.api.fs.writeFile({ filePath: path, content })
}

/** Writes only when the file is missing, so a file the user already has is never replaced. */
export async function writeIfMissing(path: string, content: string): Promise<void> {
  if (!(await exists(path))) {
    await writeText(path, content)
  }
}

export async function makeDir(path: string): Promise<void> {
  if (!(await exists(path))) {
    await window.api.fs.createDir({ dirPath: path })
  }
}

export async function listDir(path: string): Promise<{ name: string; isDirectory: boolean }[]> {
  if (!(await exists(path))) {
    return []
  }
  return window.api.fs.readDir({ dirPath: path })
}

/** Writes `fresh` into a missing file, or rewrites the user's existing file through `edit`. */
export async function writeOrEdit(
  path: string,
  fresh: string,
  edit: (text: string) => string
): Promise<void> {
  const before = await readText(path)
  const after = before === null ? fresh : edit(before)
  if (after !== before) {
    await writeText(path, after)
  }
}
