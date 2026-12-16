import { describe, expect, it } from 'vitest'
import { SKIPPED_ANSWER, answerText, parseAsk } from './ask-format'

describe('parseAsk', () => {
  it('reads option lines as a card and answers with the picked name', () => {
    const ask = parseAsk(
      [
        '评估用哪份数据？',
        '数据决定报告能不能和上次比。',
        '- 内部录音 | 上个月录的真实对话 | +最接近真实使用 | -没有别人的结果可以对照',
        '- AISHELL-3 (推荐) | 公开集 | +能和论文对照 | +现成 | -口音单一',
        '- 两个都跑 | -时间翻倍'
      ].join('\n'),
      ['内部录音', 'AISHELL-3', '两个都跑']
    )
    expect(ask).toEqual({
      question: '评估用哪份数据？',
      context: '数据决定报告能不能和上次比。',
      options: [
        {
          label: '内部录音',
          detail: '上个月录的真实对话',
          pros: ['最接近真实使用'],
          cons: ['没有别人的结果可以对照'],
          warnings: []
        },
        {
          label: 'AISHELL-3',
          detail: '公开集',
          pros: ['能和论文对照', '现成'],
          cons: ['口音单一'],
          warnings: []
        },
        { label: '两个都跑', pros: [], cons: ['时间翻倍'], warnings: [] }
      ],
      recommended: 1,
      picked: null
    })
    expect(answerText({ ...ask, picked: 1 })).toBe('AISHELL-3')
  })

  it('falls back to the plain options when the lines are not in the format', () => {
    const ask = parseAsk('Should I update the shared component?\nonly one | line', [
      'shared',
      'page-only (recommended)'
    ])
    expect(ask.options.map((o) => o.label)).toEqual(['shared', 'page-only'])
    expect(ask.recommended).toBe(1)
    expect(ask.context).toBeUndefined()
    expect(answerText({ ...ask, picked: 'own', ownAnswer: ' both ' })).toBe('both')
    expect(answerText({ ...ask, picked: 'own' })).toBe(SKIPPED_ANSWER)
  })
})
