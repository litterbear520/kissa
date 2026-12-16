import { getDiskBaselineSignature } from '../../../../../shared/file-write/disk-baseline-signature'
import { parseFileWriteResult } from '../../../../../shared/file-write/file-write-disk-precondition'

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

export async function movePath(from: string, to: string): Promise<void> {
  const result = await window.api.fs.rename({ oldPath: from, newPath: to })
  if (result && !result.ok) {
    throw new Error(result.message)
  }
}

export async function removeFile(path: string): Promise<void> {
  await window.api.fs.deletePath({ targetPath: path })
}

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

const EDIT_TRIES = 3

/** Edits the file as it is on disk now; a write that finds it changed since this read reads it again,
 *  so another writer's text is never lost. A missing file gets `fresh`. */
export async function writeOrEdit(
  path: string,
  fresh: string,
  edit: (text: string) => string
): Promise<void> {
  for (let tries = 1; ; tries++) {
    const before = await readText(path)
    const after = before === null ? fresh : edit(before)
    if (after === before) {
      return
    }
    const result = parseFileWriteResult(
      await window.api.fs.writeFile({
        filePath: path,
        content: after,
        diskPrecondition: {
          expectedSignature: getDiskBaselineSignature(before ?? ''),
          ...(before === null ? { allowMissing: true } : {})
        }
      })
    )
    if (result.ok) {
      return
    }
    if (tries >= EDIT_TRIES) {
      throw new Error(`${path} kept changing while Passero wrote it`)
    }
  }
}
