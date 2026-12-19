// A small open version of the Skydive loop, on a local test page.
// The screen is headless Chrome, and the model is any vision model in pi.
//
//   node loop.mjs step            one command for each picture
//   node loop.mjs stream          a script that runs while it arrives
//   node loop.mjs stream --moves  the page moves while the model thinks
//   node loop.mjs guard --moves   the same, with a check before each click
//   node loop.mjs diff --moves    the click follows its button
//   node loop.mjs stream --order  a longer task, with a full picture each turn
//   node loop.mjs diff --order    the same, and the model sees only the changes
//
// Add --save to keep the pictures that the model gets, in a new temp folder.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import sharp from 'sharp'

import { compare, contains, follow, size, withContext } from './diff.mjs'

const mode = process.argv[2] ?? 'stream'
const moves = process.argv.includes('--moves')
const pictures = process.argv.includes('--save')
  ? mkdtempSync(join(tmpdir(), 'skydive-pictures-'))
  : undefined
const order = process.argv.includes('--order')
const PROVIDER = process.env.PI_PROVIDER ?? 'fireworks'
const MODEL =
  process.env.PI_MODEL ?? 'accounts/fireworks/models/deepseek-v4p1-flash'
const CHROME =
  process.env.CHROME ??
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const TURNS = 20
const WIDTH = 1280
const HEIGHT = 800

const GOAL = order
  ? 'Task: Create and send a new invoice. Customer: Northwind Ltd. Item: Design. Hours: 12. Rate: 95. If it asks for a PO number, it is 4471.'
  : 'Task: Create an invoice. Customer: Northwind Ltd. Amount: 1240. Note: Net 30. Set priority to Urgent, then save the invoice.'
const SYSTEM = `You control a ${WIDTH}x${HEIGHT} screen that you see in a picture. Reply with commands only, one per line, nothing else.
click X,Y      click at picture pixels
text WORDS     set the text of the focused field
done           the task is complete
${
  mode === 'step'
    ? 'Send exactly ONE command, then stop. You get a new picture after it.'
    : order
      ? 'Send every command you can already decide, in order. Fill in all the empty fields that you see in one reply. Never guess the place of something that is not on the screen yet. After your reply you get a new picture. Send done alone, when you see that the task worked.'
      : 'Send every command you can already decide from this picture, in order. Send done as the last line when nothing is left.'
}${
  mode === 'diff'
    ? `
After the first picture you get only the parts of the screen that changed. Each part has a number, such as #3. Everything outside the parts is still as you saw it before.
click #3 X,Y   click inside part 3, at pixels of that small picture
A part keeps its number and its place, so you can click in an older part too. One reply can use many parts.`
    : ''
}`

/* ---------------- the screen: Chrome over its debug port ---------------- */

const profile = mkdtempSync(join(tmpdir(), 'skydive-loop-'))
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--user-data-dir=${profile}`,
    // Chrome picks a free port and writes it into the profile.
    '--remote-debugging-port=0',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

async function connect() {
  for (let tries = 0; tries < 50; tries += 1) {
    await sleep(200)
    try {
      const [port] = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8')
        .trim()
        .split('\n')
      const list = await fetch(`http://127.0.0.1:${port}/json`)
      const page = (await list.json()).find((target) => target.type === 'page')
      if (page) return new WebSocket(page.webSocketDebuggerUrl)
    } catch {
      // Chrome is still starting.
    }
  }
  throw new Error('Chrome did not start')
}

process.on('exit', () => chrome.kill())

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

/** One picture of the screen, as plain pixels. */
async function look() {
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' })
  const { data: pixels } = await sharp(Buffer.from(data, 'base64'))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { data: pixels, width: WIDTH, height: HEIGHT }
}

/** Look until two pictures in a row are the same, for one second at most. */
async function settled() {
  let last = await look()
  for (let tries = 0; tries < 10; tries += 1) {
    await sleep(60)
    const next = await look()
    const { parts, moved } = compare(last, next)
    last = next
    if (!parts.length && !moved) break
  }
  return last
}

/** A frame, or one part of it, as the JPEG that goes to the model. */
async function jpeg(frame, box) {
  const image = sharp(frame.data, {
    raw: { width: WIDTH, height: HEIGHT, channels: 3 },
  })
  if (box) {
    image.extract({
      left: box.left,
      top: box.top,
      width: box.right - box.left,
      height: box.bottom - box.top,
    })
  }
  return (await image.jpeg({ quality: 70 }).toBuffer()).toString('base64')
}

async function runCommand(line, at) {
  const [name] = line.split(' ')
  const rest = line.slice(name.length).trim()
  if (name === 'text') {
    // Replace the old text, so that a second try does not type it twice.
    // With no field in focus the text goes nowhere, as on a real screen.
    const focused = await inPage(
      "document.activeElement.matches('input') && (document.activeElement.select(), true)",
    )
    if (focused) await cdp('Input.insertText', { text: rest })
  } else if (name === 'click') {
    const { x, y } = at ?? place(line)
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

/* ---------------- what the model sees ---------------- */

// The parts of the screen that the model got, by number.
const parts = []

/** The whole screen, or only what changed since the last look. */
async function view(before, after) {
  const whole = { text: 'This is the whole screen.', images: [] }
  if (!before) return { ...whole, images: [await jpeg(after)] }

  const change = compare(before, after)
  if (!change.parts.length && !change.moved) {
    // The commands had no effect, so the model needs to see where it is.
    return {
      text: 'Nothing on the screen changed. This is the whole screen.',
      images: [await jpeg(after)],
    }
  }
  // A change inside a part that the model knows keeps that part, so places
  // that the model remembers stay right. Other changes make new parts.
  const shown = new Set()
  const fresh = []
  for (const box of change.parts) {
    const known = parts.findLastIndex((part) => contains(part, box))
    if (known === -1) fresh.push(box)
    else shown.add(known)
  }
  for (const box of withContext(fresh, after)) shown.add(parts.push(box) - 1)
  const area = [...shown].reduce((sum, index) => sum + size(parts[index]), 0)
  if (area > WIDTH * HEIGHT * 0.6) {
    return { ...whole, images: [await jpeg(after)] }
  }

  const lines = []
  const { moved } = change
  if (moved) {
    lines.push(
      `The content between x ${moved.left} and ${moved.right}, y ${moved.top} and ${moved.bottom}, moved ${moved.by < 0 ? 'up' : 'down'} by ${Math.abs(moved.by)} pixels.`,
    )
  }
  for (const index of shown) {
    const box = parts[index]
    const where = change.parts
      .filter((part) => contains(box, part))
      .map(
        (part) =>
          `x ${part.left - box.left} to ${part.right - box.left}, y ${part.top - box.top} to ${part.bottom - box.top}`,
      )
    lines.push(
      `This is part #${index + 1}, ${box.right - box.left}x${box.bottom - box.top} pixels. New in it: ${where.join('; ')}.`,
    )
  }
  return {
    text: lines.join('\n'),
    images: await Promise.all(
      [...shown].map((index) => jpeg(after, parts[index])),
    ),
  }
}

/** "click #3 10,20" is a place in part 3. Turn it into a place on the screen. */
function place(line) {
  const [, part, x, y] = line.match(/^click (?:#(\d+) )?(\d+), ?(\d+)$/) ?? []
  if (!y) throw new Error(`Unknown command: ${line}`)
  const box = part ? parts[part - 1] : { left: 0, top: 0 }
  if (!box) throw new Error(`Unknown part: ${line}`)
  return { x: box.left + Number(x), y: box.top + Number(y) }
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
let tokens = 0
let onEvent = () => {}
let partial = ''
pi.stdout.setEncoding('utf8').on('data', (chunk) => {
  partial += chunk
  const lines = partial.split('\n')
  partial = lines.pop()
  for (const line of lines) if (line) onEvent(JSON.parse(line))
})

/** Send the pictures, and call `onLine` for each command as it completes. */
function ask(message, images, onLine) {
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
        tokens += input + cacheRead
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
}

/* ---------------- the loop ---------------- */

await cdp('Emulation.setDeviceMetricsOverride', {
  width: WIDTH,
  height: HEIGHT,
  deviceScaleFactor: 1,
  mobile: false,
})
await cdp('Page.navigate', {
  url: new URL(order ? 'order.html' : 'page.html', import.meta.url).href,
})
await sleep(500)
if (moves) await inPage('showBanner()')

const start = performance.now()
const log = (text) =>
  console.log(`${Math.round(performance.now() - start)} ms`.padStart(9), text)

let message = GOAL
let done = false
let seen
let turn = 0
for (; turn < TURNS && !done; turn += 1) {
  const now = turn === 0 ? await look() : await settled()
  const { text, images } = await view(mode === 'diff' ? seen : undefined, now)
  seen = now
  if (moves && turn === 0) setTimeout(() => inPage('hideBanner()'), 600)
  log(`${images.length} picture(s) sent. ${text}`)

  if (pictures) {
    images.forEach((data, index) =>
      writeFileSync(join(pictures, `${turn}-${index}.jpg`), data, 'base64'),
    )
  }

  const ran = []
  let skipped
  let queue = Promise.resolve()
  await ask(`${message}\n${text}`, images, (raw) => {
    const line = raw.trim()
    if (!line) return
    // One command after the other, while the next ones still arrive.
    queue = queue.then(async () => {
      if (skipped || done) return
      if (line === 'done') {
        // In the longer task, done only counts after a look at the result.
        done = !order || ran.length === 0
        return
      }
      if (!/^(click (#\d+ )?\d+, ?\d+|text .+)$/.test(line)) {
        log(`not a command: ${line}`)
        return
      }
      let target
      if (line.startsWith('click')) {
        const wanted = place(line)
        target = wanted
        if (mode === 'guard' || mode === 'diff') {
          target = follow(seen, await look(), wanted)
          // The guard does not follow. It stops when anything moved.
          if (mode === 'guard' && target?.y !== wanted.y) target = null
        }
        if (!target) {
          skipped = line
          send({ type: 'abort' })
          log(`skipped: ${line}`)
          return
        }
        if (target.y !== wanted.y) log(`followed to ${target.x},${target.y}`)
      }
      await runCommand(line, target)
      ran.push(line)
      log(line)
    })
  })
  await queue
  message = skipped
    ? `The screen changed before "${skipped}" ran. It and the rest of the reply were skipped. Already done: ${ran.join('; ') || 'nothing'}. Decide what to do next. Do not repeat commands blindly.`
    : 'The commands ran.'
}

log(`end: ${turn} turns, ${tokens} input tokens`)
if (pictures) log(`pictures in ${pictures}`)
console.log(await inPage('result()'))
socket.close()
chrome.kill()
pi.stdin.end()
