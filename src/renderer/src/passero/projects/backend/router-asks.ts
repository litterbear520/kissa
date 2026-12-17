import type { Ask, WorkItem } from '../model'
import { answerText, parseAskFile } from './ask-format'
import { joinPath, listDir, makeDir, movePath, readText } from './home-fs'
import { currentRecord } from './home-state'
import { rpc } from './lead-launch'

const PREFIX = 'router-ask:'

const asksDir = (home: string): string => joinPath(home, '.passero', 'asks')

export const isRouterAsk = (id: string): boolean => id.startsWith(PREFIX)

/** The Router's open questions, one per `<Home>/.passero/asks/<id>.md`; a file still being written waits. */
export async function readRouterAsks(
  home: string,
  prior: Readonly<Record<string, WorkItem>>
): Promise<WorkItem[]> {
  const dir = asksDir(home)
  const files = (await listDir(dir)).filter((f) => !f.isDirectory && f.name.endsWith('.md'))
  const items: WorkItem[] = []
  for (const f of files) {
    const stem = f.name.slice(0, -'.md'.length)
    const id = `${PREFIX}${stem}`
    const was = prior[id]
    // A pick being sent keeps its card answered until the file is gone.
    if (was?.ask && was.ask.picked !== null) {
      items.push(was)
      continue
    }
    const text = await readText(joinPath(dir, f.name)).catch(() => null)
    const parsed = text === null ? null : parseAskFile(text)
    if (!parsed) {
      continue
    }
    items.push({
      id,
      owner: 'router',
      kind: 'router-ask',
      title: parsed.title,
      summary: '',
      origin: '',
      status: 'decide',
      updatedAt: was?.updatedAt ?? Date.now(),
      unread: was?.unread ?? true,
      repo: null,
      host: '',
      agent: currentRecord().router?.launch.agent ?? 'claude',
      model: null,
      effort: null,
      surface: 'chat',
      todo: [],
      messages: [],
      ask: { ...parsed.ask, id: stem },
      file: null,
      session: null
    })
  }
  return items
}

/** Mails the user's answer to the Router, then files the question under done/ so its card goes. */
export async function answerRouterAsk(home: string, ask: Ask & { id: string }): Promise<void> {
  const to = currentRecord().router?.address
  if (!to) {
    throw new Error('The Router is not running')
  }
  const own = ask.picked === 'own'
  const option = typeof ask.picked === 'number' ? ask.options[ask.picked] : undefined
  const body = own ? answerText(ask) : option && [option.label, option.detail].filter(Boolean).join('：')
  if (!body) {
    throw new Error('No answer picked')
  }
  await rpc('orchestration.send', {
    to,
    subject: `用户回答：${ask.question}`,
    body: own ? `用户自己写的：${body}` : `用户选了：${body}`
  })
  const done = joinPath(asksDir(home), 'done')
  await makeDir(done)
  await movePath(joinPath(asksDir(home), `${ask.id}.md`), joinPath(done, `${ask.id}.md`))
}
