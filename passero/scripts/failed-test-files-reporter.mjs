export default async function* failedTestFiles(source) {
  for await (const { type, data } of source) {
    if (type === 'test:fail' && data.file && !data.todo) {
      yield `${data.file}\n`
    }
  }
}
