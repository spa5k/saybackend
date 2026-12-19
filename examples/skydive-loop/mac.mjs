// The screen is one or more apps on this Mac. The Swift helper in
// mac/screen.swift captures their windows, and moves the real mouse.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Compile a Swift file once, and again when it changes. */
export function build(name) {
  const from = new URL(`mac/${name}.swift`, import.meta.url).pathname
  const to = join(tmpdir(), `skydive-${name}`)
  if (!existsSync(to) || statSync(to).mtimeMs < statSync(from).mtimeMs) {
    execFileSync('swiftc', ['-O', from, '-o', to], { stdio: 'inherit' })
  }
  return to
}

export async function openMac({ app, record, onUser, onStop }) {
  const file = join(mkdtempSync(join(tmpdir(), 'skydive-frame-')), 'frame.rgb')
  const helper = spawn(
    build('screen'),
    [app, file, ...(record ? [record] : [])],
    { stdio: ['pipe', 'pipe', 'inherit'] },
  )
  process.on('exit', () => helper.kill())

  const waiting = new Map()
  let calls = 0
  let opened
  let recordingSince
  const open = new Promise((resolve, reject) => {
    opened = resolve
    helper.on('exit', () => reject(new Error('The Mac helper stopped')))
  })
  open.catch(() => {})
  let partial = ''
  helper.stdout.setEncoding('utf8').on('data', (chunk) => {
    partial += chunk
    const lines = partial.split('\n')
    partial = lines.pop()
    for (const line of lines) {
      const reply = JSON.parse(line)
      if (reply.event === 'open') opened(reply)
      else if (reply.event === 'recording') recordingSince = performance.now()
      else if (reply.event === 'user') onUser()
      else if (reply.event === 'stop') onStop()
      else {
        waiting.get(reply.id)(reply)
        waiting.delete(reply.id)
      }
    }
  })
  const call = (op, options = {}) =>
    new Promise((resolve) => {
      calls += 1
      waiting.set(calls, resolve)
      helper.stdin.write(`${JSON.stringify({ id: calls, op, ...options })}\n`)
    })
  /** The reason that a command did not run, or undefined. */
  const act = async (op, options) => (await call(op, options)).error

  const { width, height, windows } = await open
  return {
    windows,
    width,
    height,
    recordingSince: () => recordingSince,
    async look() {
      for (;;) {
        const reply = await call('look')
        if (reply.ok) {
          return { data: readFileSync(file), width, height }
        }
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
    },
    click: (at) => act('click', at),
    double: (at) => act('click', { ...at, times: 2 }),
    drag: (from, to) => act('drag', { ...from, toX: to.x, toY: to.y }),
    scroll: (at, by) => act('scroll', { ...at, by }),
    text: (text) => act('text', { text }),
    key: (key) => act('key', { key }),
    ready: () => call('ready'),
    async close() {
      const ended = new Promise((resolve) => helper.on('exit', resolve))
      helper.stdin.end()
      await ended
    },
  }
}

/** Turn a sound file into text, at the speed of speech. */
export function listen(file, { onText, onEnd }) {
  const helper = spawn(build('listen'), [file], {
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  process.on('exit', () => helper.kill())
  let partial = ''
  helper.stdout.setEncoding('utf8').on('data', (chunk) => {
    partial += chunk
    const lines = partial.split('\n')
    partial = lines.pop()
    for (const line of lines) {
      const { text } = JSON.parse(line)
      if (text) onText(text)
    }
  })
  helper.on('close', onEnd)
}
