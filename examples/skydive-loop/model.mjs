// A model is pi in RPC mode, with no tools.
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'

const PROVIDER = process.env.PI_PROVIDER ?? 'fireworks'
const MODEL =
  process.env.PI_MODEL ??
  'accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast'

export function openModel(system) {
  const pi = spawn(
    'pi',
    [
      ['--mode', 'rpc'],
      ['--provider', PROVIDER],
      ['--model', MODEL],
      ['--thinking', 'off'],
      ['--system-prompt', system],
      ['--no-session', '--no-tools', '--no-extensions', '--no-skills'],
      ['--no-context-files', '--no-mcp'],
    ].flat(),
    { cwd: tmpdir(), stdio: ['pipe', 'pipe', 'inherit'] },
  )
  process.on('exit', () => pi.kill())
  const send = (command) => pi.stdin.write(`${JSON.stringify(command)}\n`)
  let onEvent = () => {}
  let partial = ''
  pi.stdout.setEncoding('utf8').on('data', (chunk) => {
    partial += chunk
    const lines = partial.split('\n')
    partial = lines.pop()
    for (const line of lines) if (line) onEvent(JSON.parse(line))
  })

  const model = {
    /** Input tokens so far. */
    tokens: 0,
    /** Send the pictures, and call `onLine` for each line as it completes. */
    ask(message, images, onLine) {
      return new Promise((resolve, reject) => {
        let text = ''
        onEvent = (event) => {
          const update = event.assistantMessageEvent
          if (update?.type === 'text_delta') {
            text += update.delta
            const lines = text.split('\n')
            text = lines.pop()
            lines.forEach(onLine)
          }
          if (event.type === 'message_end' && event.message.usage) {
            const { input, cacheRead } = event.message.usage
            model.tokens += input + cacheRead
          }
          if (event.message?.stopReason === 'error') {
            reject(new Error(event.message.errorMessage))
          }
          if (event.type === 'agent_settled') {
            onLine(text)
            resolve()
          }
        }
        send({
          type: 'prompt',
          message,
          images: images.map((data) => ({
            type: 'image',
            data,
            mimeType: 'image/jpeg',
          })),
        })
      })
    },
    /** Stop the reply. The question then ends with what it has. */
    stop: () => send({ type: 'abort' }),
    /** Forget everything that was said. */
    forget: () =>
      new Promise((resolve) => {
        onEvent = (event) => {
          if (event.type === 'response' && event.command === 'new_session') {
            resolve()
          }
        }
        send({ type: 'new_session' })
      }),
    close: () => pi.kill(),
  }
  return model
}
