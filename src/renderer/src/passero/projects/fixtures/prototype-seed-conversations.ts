import type { ConversationEntry } from '../model'

// What the Router and the two Leads said in the prototype; the terminal stubs and chat seeds print the same lines.
export function prototypeConversations(): Record<string, ConversationEntry[]> {
  return {
    router: [
      { kind: 'user', source: 'qq', text: '帮我看看今天充值正常吗' },
      { kind: 'agent', text: '好，派了一个 Worker 去对账。', workerRef: 'r2' },
      { kind: 'user', source: 'discord', text: '博客那篇 Fable 指南第三节有错字' },
      { kind: 'agent', text: '收到，交给 Blog 的 Worker 了。', workerRef: 'r1' },
      {
        kind: 'agent',
        workerRef: 'r1',
        text: '改好了：第 3 节“推里”改成“推理”，“上下问”改成“上下文”。预览已经更新，等你验收。'
      },
      { kind: 'user', source: 'passero', text: 'cst-ros 那边评估做到哪了' },
      {
        kind: 'agent',
        projectRef: 'p1',
        text: '语音评估：在做 2 件，等你 2 件。“选数据集”要你拿主意，“报告 v1”写好了等你看。第二轮对照跑到 312/500。'
      },
      {
        kind: 'agent',
        workerRef: 'r2',
        text: '充值对到 14:00，有 2 笔支付回调没到账。这是这周第三次了，我想把对账开成一个 Project，选项在下面。'
      }
    ],
    'project:p1': [
      { kind: 'day', text: '昨天' },
      {
        kind: 'agent',
        text: '你好，这里是 cst-ros 语音评估。你交代的事我开 Worker 去做，做完或要你拿主意时我在这里说。'
      },
      { kind: 'user', text: '先把评估跑起来，数据你帮我看看用哪份。另外把失败的录音整理一下。' },
      { kind: 'agent', text: '好，开了两个 Worker：', workerList: ['w11', 'w14'] },
      { kind: 'day', text: '今天' },
      {
        kind: 'agent',
        workerRef: 'w12',
        text: '报告 v1 写好了：识别率 94.1%，首字延迟 P50 820ms、P95 1.4s，打断成功率 88%。',
        file: { name: '评估报告-v1.md', kind: 'md', title: '语音评估报告 v1' }
      },
      { kind: 'user', text: '再用新的 VAD 参数跑一轮对照' },
      {
        kind: 'agent',
        text: '好，交给一个新的 Worker，跑在 Windows 那台连着板子的电脑上。',
        workerRef: 'w13'
      },
      { kind: 'card', workerId: 'w11' }
    ],
    'project:p2': [
      {
        kind: 'agent',
        text: '早上的上游合并做完了：1.4.312 合进 main，测试全过。发不发布要你定，选项在下面。',
        workerRef: 'w21'
      },
      { kind: 'user', text: 'Windows 安装包签名还是失败，修一下' },
      { kind: 'agent', text: '交给 Codex 在 Windows 上修，已经是第三轮了。', workerRef: 'w22' },
      { kind: 'user', text: '照 Claude 的 Project 做三种原型' },
      { kind: 'agent', text: '好，开了一个 Worker。', workerRef: 'w23' }
    ]
  }
}
