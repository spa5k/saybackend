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
//   node loop.mjs diff --mac "Calendar,Mail:Lunch:read" --voice speech.aiff
//       two apps. The model can only read the Mail window with "Lunch" in its
//       title. The task comes from a voice (also without --mac).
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
import { listen, openMac } from './mac.mjs'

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
const voice = value('--voice')
const PROVIDER = process.env.PI_PROVIDER ?? 'fireworks'
const MODEL =
  process.env.PI_MODEL ?? 'accounts/fireworks/models/deepseek-v4p1-flash'
const TURNS = voice ? 40 : 20

const GOAL = voice
  ? 'The user talks to you while you work. Do only what the user said so far. Never make up a value that the user did not say and the screen does not show. When you did all of it, send done, and you get the next words of the user.'
  : mac
    ? `Task: ${value('--task')}`
    : order
      ? 'Task: Create and send a new invoice. Customer: Northwind Ltd. Item: Design. Hours: 12. Rate: 95. If it asks for a PO number, it is 4471.'
      : 'Task: Create an invoice. Customer: Northwind Ltd. Amount: 1240. Note: Net 30. Set priority to Urgent, then save the invoice.'
const longer = order || mac || voice
const SYSTEM = (
  WIDTH,
  HEIGHT,
) => `${split ? 'You control the windows of some apps that you see in pictures.' : `You control a ${WIDTH}x${HEIGHT} screen that you see in a picture.`} Reply with commands only, one per line, nothing else.
click X,Y      click at picture pixels
${
  mac
    ? `double X,Y     double click, such as on an empty place in a calendar
drag X,Y X,Y   press, move and release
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
  mode === 'diff' && split
    ? `
You get a picture of each window, enlarged: ${parts.map(({ app, readOnly }, index) => `#${index + 1} is ${app}${readOnly ? ' (only for reading)' : ''}`).join(', ')}. After that you get only the windows that changed. The others are still as you saw them before.
Every place needs the number of its window, such as click #1 X,Y. X and Y are pixels of the picture of that window. Text goes to the window that you clicked last.`
    : mode === 'diff'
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

let typed = false

/** Run one command. The answer is the reason that it did not run, if any. */
async function runCommand(line, at) {
  const [name] = line.split(' ')
  const rest = line.slice(name.length).trim()
  if (name === 'click') return screen.click(at)
  if (name === 'double') return screen.double(at)
  if (name === 'text') {
    typed = true
    return screen.text(rest)
  }
  if (name === 'key') {
    // An app needs a moment to read the new text before return or tab.
    if (mac && typed) await sleep(300)
    typed = false
    return screen.key(rest)
  }
  if (name === 'wait') {
    await sleep(Math.min(Number(rest), 3000))
    return undefined
  }
  const places = rest.match(PLACE)
  if (name === 'drag') return screen.drag(place(places[0]), place(places[1]))
  return screen.scroll(at, Number(rest.split(' ').pop()))
}

/* ---------------- what the model sees ---------------- */

// What you said and the model did not get yet.
const said = []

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

// The model also points badly in one wide picture of many windows, so each
// window is a part of its own.
const split = mode === 'diff' && screen.windows?.length > 1
if (split) {
  for (const box of screen.windows) {
    const width = box.right - box.left
    const height = box.bottom - box.top
    parts.push({ ...box, scale: Math.min(2, 1280 / width, 1100 / height) })
  }
}

/** All the windows, or only the ones that changed since the last look. */
async function viewWindows(before, after) {
  const changes = before ? compare(before, after).parts : []
  // You said something new and the model knows this screen. Without a picture,
  // the first command comes back about twice as fast.
  if (before && !changes.length && said.length) {
    return { text: 'The windows are still as you saw them.', images: [] }
  }
  const changed = parts.filter((part) =>
    changes.some(
      (box) =>
        box.left < part.right &&
        box.right > part.left &&
        box.top < part.bottom &&
        box.bottom > part.top,
    ),
  )
  const shown = changed.length ? changed : parts
  newest = shown.length === 1 ? shown[0] : undefined
  const names = shown.map((part) => {
    const width = Math.round((part.right - part.left) * part.scale)
    const height = Math.round((part.bottom - part.top) * part.scale)
    return `#${parts.indexOf(part) + 1} ${part.app}, ${width}x${height} pixels`
  })
  const what = changed.length
    ? 'Only this changed'
    : before
      ? 'Nothing on the screen changed. These are all the windows'
      : 'These are all the windows'
  return {
    text: `${what}: ${names.join('; ')}.`,
    images: await Promise.all(
      shown.map((part) => jpeg(after, part, part.scale)),
    ),
  }
}

/** The whole screen, or only what changed since the last look. */
async function view(before, after) {
  if (split) return viewWindows(before, after)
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
  ? /^(click P|double P|drag P P|scroll P -?\d+|text .+|key [\w+]+|wait \d+)$/
  : /^(click P|text .+)$/
const isCommand = (line) =>
  new RegExp(COMMAND.source.replaceAll('P', PLACE.source)).test(line)

function place(text) {
  const [, part, x, y] = text.match(/(?:#(\d+) )?(\d+), ?(\d+)/)
  const box = (part && parts[part - 1]) || newest
  if (!box) return undefined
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

// The parts and the commands with their times, for --save.
const events = []
let listening = false
let onSpeech = () => {}
if (voice) {
  listening = true
  listen(voice, {
    onText(text) {
      log(`you said: ${text}`)
      events.push({ at: performance.now() - start, said: text })
      said.push(text)
      onSpeech()
    },
    onEnd() {
      listening = false
      onSpeech()
    },
  })
}

let message = GOAL
let done = false
let idle = true
let seen
let turn = 0
for (; turn < TURNS && !done; turn += 1) {
  // With nothing left to do, wait for the next thing that you say.
  if (voice && idle) {
    while (!said.length && listening) {
      await new Promise((resolve) => (onSpeech = resolve))
    }
    if (!said.length) break
    idle = false
  }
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
  const speech = said.splice(0).map((words) => `The user says: "${words}"`)
  await ask([message, ...speech, text].join('\n'), images, (raw) => {
    const line = raw.trim()
    if (!line) return
    // One command after the other, while the next ones still arrive.
    queue = queue.then(async () => {
      if (skipped || done || (voice && idle)) return
      if (line === 'done') {
        // In the longer task, done only counts after a look at the result.
        const finished = !longer || ran.length === 0
        if (voice) idle = finished
        else done = finished
        return
      }
      if (!isCommand(line)) {
        log(`not a command: ${line}`)
        return
      }
      let target
      if (/^(click|double|drag|scroll)/.test(line) && !place(line)) {
        why = 'A place needs the number of its window, such as #1'
        stop(line)
        log(`${line} has no window`)
        return
      }
      if (/^(click|double|scroll)/.test(line)) {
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
