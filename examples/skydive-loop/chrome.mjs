// The screen is a local page in headless Chrome, over its debug port.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import sharp from 'sharp'

const CHROME =
  process.env.CHROME ??
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const WIDTH = 1280
const HEIGHT = 800

async function connect(profile) {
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

export async function openChrome(url, record) {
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

  process.on('exit', () => chrome.kill())

  const socket = await connect(profile)
  await new Promise((resolve) => (socket.onopen = resolve))
  const recordingSince = performance.now()
  const waiting = new Map()
  let calls = 0
  socket.onmessage = ({ data }) => {
    const reply = JSON.parse(data)
    if (reply.method === 'Page.screencastFrame') {
      const at = Math.round(performance.now() - recordingSince)
      const name = `${String(at).padStart(6, '0')}.jpg`
      writeFileSync(join(record, name), reply.params.data, 'base64')
      cdp('Page.screencastFrameAck', { sessionId: reply.params.sessionId })
      return
    }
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

  await cdp('Emulation.setDeviceMetricsOverride', {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await cdp('Page.navigate', { url })
  await sleep(500)
  // Chrome sends a picture each time that the page changes.
  if (record) {
    await cdp('Page.startScreencast', { format: 'jpeg', quality: 90 })
  }

  return {
    recordingSince: () => recordingSince,
    width: WIDTH,
    height: HEIGHT,
    look,
    inPage,
    async click({ x, y }) {
      for (const type of ['mousePressed', 'mouseReleased']) {
        await cdp('Input.dispatchMouseEvent', {
          type,
          x,
          y,
          button: 'left',
          clickCount: 1,
        })
      }
    },
    async text(text) {
      // Replace the old text, so that a second try does not type it twice.
      // With no field in focus the text goes nowhere, as on a real screen.
      const focused = await inPage(
        "document.activeElement.matches('input') && (document.activeElement.select(), true)",
      )
      if (focused) await cdp('Input.insertText', { text })
    },
    close() {
      socket.close()
      chrome.kill()
    },
  }
}
