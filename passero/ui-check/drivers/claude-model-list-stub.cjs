// A stand-in claude for the UI check: prints a version newer than any model needs and answers the model list
// probe with a fixed list, so the model picker has a Claude tab with models on a runner without the real CLI.
// Anything else exits.
const args = process.argv.slice(2)

if (args.includes('--version') || args.includes('-v')) {
  process.stdout.write('2.1.999 (Claude Code)\n')
  process.exit(0)
}
if (!args.includes('stream-json')) {
  process.exit(0)
}

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max']
const model = (value, displayName, efforts) => ({
  value,
  displayName,
  description: '',
  supportsEffort: efforts.length > 0,
  supportedEffortLevels: efforts,
  supportsFastMode: value.includes('opus'),
  supportsAutoMode: true
})
const MODELS = [
  { ...model('default', 'Default', EFFORTS), resolvedModel: 'claude-opus-5-5' },
  model('claude-opus-5-5', 'Opus 5.5', EFFORTS),
  model('claude-sonnet-5-5', 'Sonnet 5.5', EFFORTS),
  model('claude-haiku-5-5', 'Haiku 5.5', [])
]

let buffered = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (chunk) => {
  buffered += chunk
  let newline = buffered.indexOf('\n')
  while (newline !== -1) {
    const line = buffered.slice(0, newline)
    buffered = buffered.slice(newline + 1)
    newline = buffered.indexOf('\n')
    let frame = null
    try {
      frame = JSON.parse(line)
    } catch {
      continue
    }
    if (frame?.type !== 'control_request') {
      continue
    }
    const subtype = frame.request?.subtype
    const response =
      subtype === 'list_models' || subtype === 'initialize' ? { models: MODELS } : {}
    process.stdout.write(
      `${JSON.stringify({
        type: 'control_response',
        response: { subtype: 'success', request_id: frame.request_id, response }
      })}\n`
    )
  }
})
process.stdin.on('end', () => process.exit(0))
