import type { WorkItem } from '../model'

const MIN = 60_000

type Partial2 = Partial<WorkItem> & Pick<WorkItem, 'id' | 'owner' | 'title' | 'status'>

function item(now: number, minutesAgo: number, w: Partial2): WorkItem {
  return {
    kind: 'worker',
    summary: '',
    origin: '',
    unread: false,
    repo: null,
    host: 'kvm',
    agent: 'claude',
    model: 'Opus 5.5',
    effort: 'high',
    surface: 'chat',
    todo: [],
    messages: [],
    ask: null,
    file: null,
    session: null,
    ...w,
    updatedAt: now - minutesAgo * MIN
  }
}

const steps = (list: [string, boolean][]) => list.map(([text, done]) => ({ text, done }))

export function prototypeItems(now: number): WorkItem[] {
  const P1 = 'project:p1' as const
  const P2 = 'project:p2' as const
  const codex = { agent: 'codex', model: 'gpt-6.3-astra', surface: 'terminal' as const }
  return [
    item(now, 3, {
      id: 'w11',
      owner: P1,
      repo: 'cst-ros',
      title: '选评估用哪个数据集',
      status: 'decide',
      unread: true,
      summary: '评估要先定数据：内部录音、公开集，还是两个都跑？',
      origin: '把评估跑起来，先定用哪份数据。',
      todo: steps([
        ['列出能用的数据', true],
        ['估每份数据跑一遍的时间', true],
        ['等你选数据', false],
        ['跑第一轮', false]
      ]),
      ask: {
        question: '评估用哪份数据？',
        context: '数据决定报告能不能拿去和上次比。内部录音最接近真实，公开集能和别人的结果对上。',
        options: [
          {
            label: '内部录音 200 条',
            detail: '上个月从板子上录的真实对话',
            pros: ['最接近真实使用'],
            cons: ['没有别人的结果可以对照'],
            warnings: []
          },
          {
            label: 'AISHELL-3 抽 500 条',
            detail: '公开集，按说话人均匀抽',
            pros: ['能和公开结果直接比'],
            cons: ['口音和噪声和板子上不一样'],
            warnings: []
          },
          {
            label: '两个都跑',
            detail: '先跑公开集，再跑内部录音',
            pros: ['报告最完整'],
            cons: [],
            warnings: ['板子要排两轮，约多 40 分钟']
          }
        ],
        recommended: 1,
        picked: null
      }
    }),
    item(now, 12, {
      id: 'w12',
      owner: P1,
      repo: 'cst-ros',
      title: '语音评估报告 v1',
      status: 'review',
      summary: '识别率 94.1%，首字延迟 P50 820ms。回一句“没问题”，或者说要改哪里。',
      origin: '把第一轮的结果写成报告。',
      todo: steps([
        ['汇总三项指标', true],
        ['画延迟分布', true],
        ['写结论和下一步', true]
      ]),
      file: { name: '评估报告-v1.md', kind: 'md', title: '语音评估报告 v1' },
      messages: [
        {
          kind: 'agent',
          text: '报告写好了：识别率 94.1%，首字延迟 P50 820ms、P95 1.4s，打断成功率 88%。'
        }
      ]
    }),
    item(now, 6, {
      id: 'w13',
      owner: P1,
      repo: 'cst-ros',
      title: '跑第二轮对照',
      status: 'run',
      host: 'win',
      summary: '板子上跑到 312/500，打断成功率 91%',
      origin: '用新的 VAD 参数再跑一轮，和第一轮对照。',
      todo: steps([
        ['切到新 VAD 参数', true],
        ['跑 500 条', false],
        ['和第一轮对照', false]
      ])
    }),
    item(now, 2, {
      id: 'w14',
      owner: P1,
      repo: 'cst-ros',
      title: '整理失败用例',
      status: 'run',
      ...codex,
      summary: '读第一轮的 29 条失败录音',
      origin: '把识别失败的录音分类。',
      todo: steps([
        ['导出失败录音', true],
        ['按原因分类', false],
        ['写进报告附录', false]
      ])
    }),
    item(now, 60 * 26, {
      id: 'w15',
      owner: P1,
      repo: 'cst-ros',
      title: '接入 TTS 新接口',
      status: 'done',
      origin: '接入新的 TTS 接口。'
    }),
    item(now, 25, {
      id: 'w21',
      owner: P2,
      repo: 'passero',
      title: '发不发布 1.4.312-passero.1',
      status: 'decide',
      ...codex,
      summary: 'main 合进了上游 1.4.312，还没发布。',
      origin: '上游 1.4.312 合进来了，看要不要发布。',
      todo: steps([
        ['合并上游 1.4.312', true],
        ['跑 passero-tests', true],
        ['等你决定发不发布', false]
      ]),
      ask: {
        question: '现在发布 1.4.312-passero.1 吗？',
        context:
          '上游这版修了 Windows 上终端偶尔卡住的问题。我们的测试全过了，Mac 的 golden 截图还没跑。',
        options: [
          {
            label: '先跑 golden 再发',
            detail: '在 Mac 上跑一遍截图，过了就发',
            pros: ['和以前每次发布一样稳'],
            cons: ['要多等约 25 分钟'],
            warnings: []
          },
          {
            label: '现在就发',
            detail: '测试已经全过',
            pros: ['Windows 卡住的修复马上到手'],
            cons: [],
            warnings: ['界面有变化的话发布后才发现']
          },
          {
            label: '等明天一起发',
            detail: '和明天的上游合在一起',
            pros: ['少发一次版'],
            cons: ['Windows 的问题多留一天'],
            warnings: []
          }
        ],
        recommended: 0,
        picked: null
      }
    }),
    item(now, 9, {
      id: 'w22',
      owner: P2,
      repo: 'passero',
      title: '修 Windows 打包签名',
      status: 'run',
      ...codex,
      host: 'win',
      summary: '第三轮：换成 signtool 的 /fd sha256',
      origin: 'Windows 安装包签名失败，修好它。'
    }),
    item(now, 1, {
      id: 'w23',
      owner: P2,
      repo: 'super-agent',
      title: '三种原型',
      status: 'run',
      summary: '做网格对比页',
      origin: '照 Claude 的 Project 做三种原型。'
    }),
    item(now, 60 * 5, {
      id: 'w24',
      owner: P2,
      repo: 'super-agent',
      title: 'ci-passero 规则同步',
      status: 'done'
    }),
    item(now, 60 * 7, {
      id: 'w25',
      owner: P2,
      repo: 'passero',
      title: '截图页记下发布',
      status: 'done'
    }),
    item(now, 18, {
      id: 'r1',
      owner: 'router',
      repo: 'Blog',
      title: '改博客错字',
      status: 'review',
      unread: true,
      summary: 'Fable 指南第 3 节两处错字改好了，已推到预览。',
      origin: '博客那篇 Fable 指南第三节有错字。'
    }),
    item(now, 4, {
      id: 'r2',
      owner: 'router',
      repo: 'littlebear-api',
      title: '查今天的充值',
      status: 'run',
      summary: '对到 14:00：有 2 笔支付回调没到账',
      origin: '帮我看看今天充值正常吗'
    }),
    item(now, 60 * 6, {
      id: 'r3',
      owner: 'router',
      repo: 'littlebear-api',
      title: '小熊API 每日小结',
      status: 'done'
    }),
    item(now, 1, {
      id: 'r4',
      owner: 'router',
      kind: 'router-ask',
      repo: 'littlebear-api',
      title: '要不要开成 Project',
      status: 'decide',
      unread: true,
      summary: '充值对账这周第三次出异常',
      ask: {
        question: '把“小熊API 对账”开成一个 Project 吗？',
        context:
          '这周第三次对出支付回调没到账，每次都是我临时派人从头查。开成 Project 以后，有一个 Lead 一直跟着，记得前几次查到的原因。',
        options: [
          {
            label: '开成 Project',
            detail: '叫“小熊API 对账”，把今天这件挪进去',
            pros: ['前几次的原因有人记着'],
            cons: ['多一个一直开着的 Lead'],
            warnings: []
          },
          {
            label: '先不用',
            detail: '照旧每次有异常再派人查',
            pros: ['什么都不用加'],
            cons: ['每次都从头查'],
            warnings: []
          },
          {
            label: '再看一周',
            detail: '下周还出现就开',
            pros: ['先确认是不是常态'],
            cons: [],
            warnings: ['这一周的异常还是临时查']
          }
        ],
        recommended: 0,
        picked: null
      }
    })
  ]
}
