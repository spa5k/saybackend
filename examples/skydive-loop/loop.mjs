// A small open version of the Skydive loop, on a local test page.
// The screen is headless Chrome, and the model is any vision model in pi.
//
//   node loop.mjs step            one command for each picture
//   node loop.mjs stream          a script that runs while it arrives
//   node loop.mjs stream --moves  the page moves while the model thinks
//   node loop.mjs guard --moves   the same, with a check before each click
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import sharp from 'sharp'

const mode = process.argv[2] ?? 'stream'
const moves = process.argv.includes('--moves')
const PROVIDER = process.env.PI_PROVIDER ?? 'fireworks'
const MODEL =
  process.env.PI_MODEL ?? 'accounts/fireworks/models/deepseek-v4p1-flash'
const CHROME =
  process.env.CHROME ??
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PORT = 9480
const WIDTH = 1280
const HEIGHT = 800

const GOAL =
  'Task: Create an invoice. Customer: Northwind Ltd. Amount: 1240. Note: Net 30. Set priority to Urgent, then save the invoice.'
const SYSTEM = `You control a ${WIDTH}x${HEIGHT} screen that you see in a picture. Reply with commands only, one per line, nothing else.
click X,Y      click at picture pixels
text WORDS     type into the focused field
done           the task is complete
${
  mode === 'step'
    ? 'Send exactly ONE command, then stop. You get a new picture after it.'
    : 'Send every command you can already decide from this picture, in order. Send done as the last line when nothing is left.'
}`

/* ---------------- the screen: Chrome over its debug port ---------------- */

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'skydive-loop-'))}`,
    `--remote-debugging-port=${PORT}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
)

async function connect() {
  for (let tries = 0; tries < 50; tries += 1) {
    await sleep(200)
    try {
      const list = await fetch(`http://127.0.0.1:${PORT}/json`)
      const page = (await list.json()).find((target) => target.type === 'page')
      if (page) return new WebSocket(page.webSocketDebuggerUrl)
    } catch {
      // Chrome is still starting.
    }
  }
  throw new Error('Chrome did not start')
}

const socket = await connect()
await new Promise((resolve) => (socket.onopen = resolve))
const waiting = new Map()
let calls = 0
socket.onmessage = ({ data }) => {
  const reply = JSON.parse(data)
  waiting.get(reply.id)?.(reply.result ?? {})
  waiting.delete(reply.id)
}
const cdp = (method, params = {}) =>
  new Promise((resolve) => {
    calls += 1
    waiting.set(calls, resolve)
    socket.send(JSON.stringify({ id: calls, method, params }))
  })
const inPage = async (expression) =>
  (await cdp('Runtime.evaluate', { expression, returnByValue: true })).result
    ?.value

const picture = async () =>
  (await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 70 })).data

async function runCommand(line) {
  const [name] = line.split(' ')
  const rest = line.slice(name.length).trim()
  if (name === 'text') {
    await cdp('Input.insertText', { text: rest })
  } else if (name === 'click') {
    const [x, y] = rest.split(',').map(Number)
    for (const type of ['mousePressed', 'mouseReleased']) {
      await cdp('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        clickCount: 1,
      })
    }
  } else {
    throw new Error(`Unknown command: ${line}`)
  }
}

/* ---------------- the freshness check ---------------- */

const pixels = (jpeg) =>
  sharp(Buffer.from(jpeg, 'base64')).greyscale().raw().toBuffer()

/** Did the pixels round this click change since the model saw them? */
async function moved(line, seen) {
  const [x, y] = line.slice('click'.length).split(',').map(Number)
  const now = await pixels(await picture())
  let sum = 0
  let count = 0
  for (
    let row = Math.max(0, y - 12);
    row <= Math.min(HEIGHT - 1, y + 12);
    row += 1
  ) {
    for (
      let col = Math.max(0, x - 30);
      col <= Math.min(WIDTH - 1, x + 30);
      col += 1
    ) {
      sum += Math.abs(seen[row * WIDTH + col] - now[row * WIDTH + col])
      count += 1
    }
  }
  return sum / count > 6
}

/* ---------------- the model: pi in RPC mode, with no tools ---------------- */

const pi = spawn(
  'pi',
  [
    ['--mode', 'rpc'],
    ['--provider', PROVIDER],
    ['--model', MODEL],
    ['--thinking', 'off'],
    ['--system-prompt', SYSTEM],
    ['--no-session', '--no-tools', '--no-extensions', '--no-skills'],
    ['--no-context-files', '--no-mcp'],
  ].flat(),
  { cwd: tmpdir(), stdio: ['pipe', 'pipe', 'inherit'] },
)
const send = (command) => pi.stdin.write(`${JSON.stringify(command)}\n`)
let onEvent = () => {}
let partial = ''
pi.stdout.setEncoding('utf8').on('data', (chunk) => {
  partial += chunk
  const lines = partial.split('\n')
  partial = lines.pop()
  for (const line of lines) if (line) onEvent(JSON.parse(line))
})

/** Send one picture, and call `onLine` for each command as it completes. */
function ask(message, jpeg, onLine) {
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
      images: [{ type: 'image', data: jpeg, mimeType: 'image/jpeg' }],
    })
  })
}

/* ---------------- the loop ---------------- */

await cdp('Emulation.setDeviceMetricsOverride', {
  width: WIDTH,
  height: HEIGHT,
  deviceScaleFactor: 1,
  mobile: false,
})
await cdp('Page.navigate', { url: new URL('page.html', import.meta.url).href })
await sleep(500)
if (moves) await inPage('showBanner()')

const start = performance.now()
const log = (text) =>
  console.log(`${Math.round(performance.now() - start)} ms`.padStart(9), text)

let message = GOAL
let done = false
for (let turn = 0; turn < 14 && !done; turn += 1) {
  const jpeg = await picture()
  const seen = mode === 'guard' ? await pixels(jpeg) : undefined
  if (moves && turn === 0) setTimeout(() => inPage('hideBanner()'), 600)
  log('picture sent')

  const ran = []
  let skipped
  let queue = Promise.resolve()
  await ask(message, jpeg, (raw) => {
    const line = raw.trim()
    if (!line) return
    // One command after the other, while the next ones still arrive.
    queue = queue.then(async () => {
      if (skipped || done) return
      if (line === 'done') {
        done = true
      } else if (
        seen &&
        line.startsWith('click') &&
        (await moved(line, seen))
      ) {
        skipped = line
        send({ type: 'abort' })
        log(`skipped: ${line}`)
      } else {
        await runCommand(line)
        ran.push(line)
        log(line)
      }
    })
  })
  await queue
  message = skipped
    ? `The screen changed before "${skipped}" ran. It and the rest of the reply were skipped. Already done: ${ran.join('; ') || 'nothing'}. Use this new picture to decide what to do next. Do not repeat commands blindly.`
    : 'The commands ran. This is the new picture.'
}

console.log(await inPage('result()'))
socket.close()
chrome.kill()
pi.stdin.end()
