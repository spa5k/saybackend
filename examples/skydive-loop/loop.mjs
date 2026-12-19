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
//   node loop.mjs diff --mac "TextEdit" --task "..."   a real app on this Mac
//
// Add --save to keep the pictures that the model gets, in a new temp folder.
// Add --record with a file (Mac) or a folder (Chrome) to keep what happened.
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import sharp from 'sharp'

import { openChrome } from './chrome.mjs'
import { compare, contains, follow, size, withContext } from './diff.mjs'
import { openMac } from './mac.mjs'

const mode = process.argv[2] ?? 'stream'
const moves = process.argv.includes('--moves')
const pictures = process.argv.includes('--save')
  ? mkdtempSync(join(tmpdir(), 'skydive-pictures-'))
  : undefined
const order = process.argv.includes('--order')
const value = (name) =>
  process.argv.includes(name)
    ? process.argv[process.argv.indexOf(name) + 1]
    : undefined
const mac = value('--mac')
const PROVIDER = process.env.PI_PROVIDER ?? 'fireworks'
const MODEL =
  process.env.PI_MODEL ?? 'accounts/fireworks/models/deepseek-v4p1-flash'
const TURNS = 20

const GOAL = mac
  ? `Task: ${value('--task')}`
  : order
    ? 'Task: Create and send a new invoice. Customer: Northwind Ltd. Item: Design. Hours: 12. Rate: 95. If it asks for a PO number, it is 4471.'
    : 'Task: Create an invoice. Customer: Northwind Ltd. Amount: 1240. Note: Net 30. Set priority to Urgent, then save the invoice.'
const longer = order || mac
const SYSTEM = (
  WIDTH,
  HEIGHT,
) => `You control a ${WIDTH}x${HEIGHT} screen that you see in a picture. Reply with commands only, one per line, nothing else.
click X,Y      click at picture pixels
${
  mac
    ? `drag X,Y X,Y   press, move and release
scroll X,Y N   scroll N lines, below zero is down
text WORDS     type at the text cursor
key COMBO      such as key return, key tab or key cmd+a
wait MS        wait some milliseconds`
    : 'text WORDS     set the text of the focused field'
}
done           the task is complete
${
  mode === 'step'
    ? 'Send exactly ONE command, then stop. You get a new picture after it.'
    : longer
      ? 'Send every command you can already decide, in order. Fill in all the empty fields that you see in one reply. Never guess the place of something that is not on the screen yet. After your reply you get a new picture. Send done alone, when you see that the task worked.'
      : 'Send every command you can already decide from this picture, in order. Send done as the last line when nothing is left.'
}${
  mode === 'diff'
    ? `
After the first picture you get only the parts of the screen that changed, enlarged. Each part has a number, such as #3. Everything outside the parts is still as you saw it before.
click #3 X,Y   click inside part 3, at pixels of the picture of that part
A part keeps its number and its place, so you can click in an older part too. One reply can use many parts.`
    : ''
}`

/* ---------------- the screen ---------------- */

let onUser = () => {}
const screen = mac
  ? await openMac({
      app: mac,
      record: value('--record'),
      onUser: () => onUser(),
      onStop: () => {
        console.log('You pressed Esc twice. The loop stops.')
        process.exit(1)
      },
    })
  : await openChrome(
      new URL(order ? 'order.html' : 'page.html', import.meta.url).href,
      value('--record'),
    )
const { look, width: WIDTH, height: HEIGHT } = screen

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
async function jpeg(frame, box, scale = 1) {
  const image = sharp(frame.data, {
    raw: { width: WIDTH, height: HEIGHT, channels: 3 },
  })
  if (box) {
    const width = box.right - box.left
    const height = box.bottom - box.top
    image
      .extract({ left: box.left, top: box.top, width, height })
      .resize(Math.round(width * scale), Math.round(height * scale))
  }
  return (await image.jpeg({ quality: 70 }).toBuffer()).toString('base64')
}

/** Run one command. The answer is the reason that it did not run, if any. */
async function runCommand(line, at) {
  const [name] = line.split(' ')
  const rest = line.slice(name.length).trim()
  if (name === 'click') return screen.click(at)
  if (name === 'text') return screen.text(rest)
  if (name === 'key') return screen.key(rest)
  if (name === 'wait') {
    await sleep(Math.min(Number(rest), 3000))
    return undefined
  }
  const places = rest.match(PLACE)
  if (name === 'drag') return screen.drag(place(places[0]), place(places[1]))
  return screen.scroll(at, Number(rest.split(' ').pop()))
}

/* ---------------- what the model sees ---------------- */

// The parts of the screen that the model got, by number, and how much each
// was enlarged. A part is at least a quarter of the screen, and it fills a
// picture as large as the screen, so the model sees the new things better.
const parts = []
const LEAST = [Math.round(WIDTH / 2), Math.round(HEIGHT / 2)]
// The model points badly in a small picture, so a small window is enlarged.
const room = Math.min(1280 / WIDTH, 800 / HEIGHT)
const ZOOM = room > 1.25 ? room : 1
const SCREEN = { left: 0, top: 0, right: WIDTH, bottom: HEIGHT, scale: ZOOM }
const onWhole = (pixels) => Math.round(pixels * ZOOM)
const scaleOf = (box) =>
  ZOOM *
  Math.min(2, WIDTH / (box.right - box.left), HEIGHT / (box.bottom - box.top))
// The part that a place without a number belongs to, if any.
let newest = SCREEN

/** The whole screen, or only what changed since the last look. */
async function view(before, after) {
  newest = SCREEN
  const whole = { text: 'This is the whole screen.', images: [] }
  if (!before) return { ...whole, images: [await jpeg(after, SCREEN, ZOOM)] }

  const change = compare(before, after)
  if (!change.parts.length && !change.moved) {
    // The commands had no effect, so the model needs to see where it is.
    return {
      text: 'Nothing on the screen changed. This is the whole screen.',
      images: [await jpeg(after, SCREEN, ZOOM)],
    }
  }
  // A change inside a part that the model knows keeps that part, so places
  // that the model remembers stay right. Other changes make new parts.
  const shown = new Set()
  const fresh = []
  for (const box of change.parts) {
    const known = parts.findLastIndex(
      (part) => part.scale > ZOOM * 1.5 && contains(part, box),
    )
    if (known === -1) fresh.push(box)
    else shown.add(known)
  }
  const added = withContext(fresh, after, { least: LEAST }).map((box) => ({
    ...box,
    scale: scaleOf(box),
  }))
  const area = [...[...shown].map((index) => parts[index]), ...added].reduce(
    (sum, box) => sum + size(box),
    0,
  )
  if (area > WIDTH * HEIGHT * 0.6) {
    return { ...whole, images: [await jpeg(after, SCREEN, ZOOM)] }
  }
  for (const box of added) shown.add(parts.push(box) - 1)

  const lines = []
  const { moved } = change
  if (moved) {
    lines.push(
      `The content between x ${onWhole(moved.left)} and ${onWhole(moved.right)}, y ${onWhole(moved.top)} and ${onWhole(moved.bottom)} of the whole screen, moved ${moved.by < 0 ? 'up' : 'down'} by ${onWhole(Math.abs(moved.by))} pixels.`,
    )
  }
  for (const index of shown) {
    const box = parts[index]
    const inPart = (pixels) => Math.round(pixels * box.scale)
    const where = change.parts
      .filter((part) => contains(box, part))
      .map(
        (part) =>
          `x ${inPart(part.left - box.left)} to ${inPart(part.right - box.left)}, y ${inPart(part.top - box.top)} to ${inPart(part.bottom - box.top)}`,
      )
    lines.push(
      `This is part #${index + 1}, ${inPart(box.right - box.left)}x${inPart(box.bottom - box.top)} pixels. New in it: ${where.join('; ')}.`,
    )
  }
  newest = parts[[...shown].pop()]
  return {
    text: lines.join('\n'),
    images: await Promise.all(
      [...shown].map((index) => jpeg(after, parts[index], parts[index].scale)),
    ),
  }
}

// "10,20" is a place in the newest picture, and "#3 10,20" is one in part 3.
const PLACE = /(?:#\d+ )?\d+, ?\d+/g
const COMMAND = mac
  ? /^(click P|drag P P|scroll P -?\d+|text .+|key [\w+]+|wait \d+)$/
  : /^(click P|text .+)$/
const isCommand = (line) =>
  new RegExp(COMMAND.source.replaceAll('P', PLACE.source)).test(line)

function place(text) {
  const [, part, x, y] = text.match(/(?:#(\d+) )?(\d+), ?(\d+)/)
  const box = (part && parts[part - 1]) || newest
  return {
    x: Math.round(box.left + x / box.scale),
    y: Math.round(box.top + y / box.scale),
  }
}

/* ---------------- the model: pi in RPC mode, with no tools ---------------- */

const pi = spawn(
  'pi',
  [
    ['--mode', 'rpc'],
    ['--provider', PROVIDER],
    ['--model', MODEL],
    ['--thinking', 'off'],
    [
      '--system-prompt',
      SYSTEM(Math.round(WIDTH * ZOOM), Math.round(HEIGHT * ZOOM)),
    ],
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

if (moves && !mac) await screen.inPage('showBanner()')

const start = performance.now()
const log = (text) =>
  console.log(`${Math.round(performance.now() - start)} ms`.padStart(9), text)

let message = GOAL
let done = false
let seen
let turn = 0
// The parts and the commands with their times, for --save.
const events = []
for (; turn < TURNS && !done; turn += 1) {
  // Wait until you leave the mouse alone.
  await screen.ready?.()
  const now = turn === 0 ? await look() : await settled()
  const { text, images } = await view(mode === 'diff' ? seen : undefined, now)
  seen = now
  if (moves && !mac && turn === 0) {
    setTimeout(() => screen.inPage('hideBanner()'), 600)
  }
  log(`${images.length} picture(s) sent. ${text}`)

  if (pictures) {
    images.forEach((data, index) =>
      writeFileSync(join(pictures, `${turn}-${index}.jpg`), data, 'base64'),
    )
  }

  events.push({ at: performance.now() - start, text, images: images.length })

  const ran = []
  let skipped
  let why = 'The screen changed'
  const stop = (line) => {
    skipped ??= line
    send({ type: 'abort' })
  }
  onUser = () => {
    if (skipped) return
    why = 'The user took the mouse'
    log('the user took the mouse')
    events.push({ at: performance.now() - start, user: true })
    stop('the next command')
  }
  let queue = Promise.resolve()
  await ask(`${message}\n${text}`, images, (raw) => {
    const line = raw.trim()
    if (!line) return
    // One command after the other, while the next ones still arrive.
    queue = queue.then(async () => {
      if (skipped || done) return
      if (line === 'done') {
        // In the longer task, done only counts after a look at the result.
        done = !longer || ran.length === 0
        return
      }
      if (!isCommand(line)) {
        log(`not a command: ${line}`)
        return
      }
      let target
      if (/^(click|scroll)/.test(line)) {
        const wanted = place(line)
        target = wanted
        if (mode === 'guard' || mode === 'diff') {
          target = follow(seen, await look(), wanted)
          // A button that was just pressed can still be fading back.
          for (let tries = 0; !target && tries < 3; tries += 1) {
            await sleep(100)
            target = follow(seen, await look(), wanted)
          }
          // The guard does not follow. It stops when anything moved.
          if (mode === 'guard' && target?.y !== wanted.y) target = null
        }
        if (!target) {
          stop(line)
          log(`skipped: ${line}`)
          events.push({ at: performance.now() - start, line, skipped: true })
          return
        }
        if (target.y !== wanted.y) log(`followed to ${target.x},${target.y}`)
      }
      const error = await runCommand(line, target)
      if (error) {
        if (error !== 'user') why = `It did not run, because ${error}`
        stop(line)
        log(`${line} did not run: ${error}`)
        return
      }
      ran.push(line)
      events.push({ at: performance.now() - start, line, target })
      log(line)
    })
  })
  await queue
  message = skipped
    ? `${why} before "${skipped}" ran. It and the rest of the reply were skipped. Already done: ${ran.join('; ') || 'nothing'}. Decide what to do next. Do not repeat commands blindly.`
    : 'The commands ran.'
}

log(`end: ${turn} turns, ${tokens} input tokens`)
if (pictures) {
  writeFileSync(
    join(pictures, 'events.json'),
    JSON.stringify({ offset: start - screen.recordingSince?.(), events }),
  )
  log(`pictures in ${pictures}`)
}
if (screen.inPage) console.log(await screen.inPage('result()'))
await screen.close()
pi.stdin.end()
