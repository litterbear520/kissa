import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import type { ProjectFile } from '../model'
import { homeActions, useHomeStore } from '../store'
import { joinPath, makeDir } from './home-fs'
import { currentHomePath, currentRecord } from './home-state'
import { rpc } from './lead-launch'
import { messageOf } from './project-leads'

const FILL_MEMORY = `读一遍这个 Project 所有 Worker 的记录，包括已经解决的：它们的任务、回复和报告。
把以后做事还用得上的事实、约定和踩过的坑补进 memory/MEMORY.md，一条一行。
已经记过的不要重复；只对某一个 Worker 有用的不要记。补完告诉我加了哪几条。`

function homeOrThrow(): string {
  const home = currentHomePath()
  if (!home) {
    throw new Error(translate('passero.homeBackend.noHome', 'Set up the Router first'))
  }
  return home
}

function failed(error: unknown): void {
  toast.error(messageOf(error))
}

/** Mails the Project's running Lead the request to fill its memory from every Worker. */
export function fillMemoryFromWorkers(projectId: string): void {
  void (async () => {
    const address = currentRecord().projects[projectId]?.address
    if (!address) {
      throw new Error(translate('passero.homeBackend.leadNotRunning', 'The Lead is not running'))
    }
    await rpc('orchestration.send', {
      to: address,
      subject: '从所有 Worker 补记忆',
      body: FILL_MEMORY,
      type: 'status'
    })
    toast.success(translate('passero.homeBackend.sentToLead', 'Sent to the Lead'))
  })().catch(failed)
}

/** A file or folder of the Home, opened with the system's default app. */
export function openHomePath(...parts: string[]): void {
  void (async () => {
    const path = joinPath(homeOrThrow(), ...parts)
    if (!(await window.api.shell.openFilePath(path, LOCAL_EXECUTION_HOST_ID))) {
      throw new Error(
        translate('passero.homeBackend.openFailed', 'Could not open {{name}}', {
          name: parts.at(-1) ?? path
        })
      )
    }
  })().catch(failed)
}

/** Copies the files the user picks into the Project's files/ folder and lists them. */
export function uploadProjectFiles(projectId: string): void {
  void (async () => {
    const folder = joinPath(homeOrThrow(), 'projects', projectId, 'files')
    const picked = await window.api.shell.pickAttachments()
    if (picked.length === 0) {
      return
    }
    await makeDir(folder)
    const added: ProjectFile[] = []
    for (const source of picked) {
      const name = source.split(/[\\/]/).pop() ?? source
      await window.api.fs.copy({ sourcePath: source, destinationPath: joinPath(folder, name) })
      added.push({ name, kind: name.split('.').pop() ?? '', updatedAt: Date.now() })
    }
    const project = useHomeStore.getState().projects.find((p) => p.id === projectId)
    if (project) {
      const kept = project.files.filter((f) => !added.some((a) => a.name === f.name))
      homeActions.updateProject(projectId, { files: [...added, ...kept] })
    }
  })().catch(failed)
}
