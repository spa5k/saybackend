// The loop for a voice. Old pictures in a conversation make every answer
// slower, so two models share the work:
//
//   the eyes   one for each window. After a change, it turns the picture of
//              its window into a list of what is there, with the places.
//   the hands  it gets these lists and your words, and never a picture.
//
// So the screen is already read when you start to talk.
import { compare, crop, follow } from './diff.mjs'
import { listen } from './mac.mjs'
import { openModel } from './model.mjs'

// The model points much better when it writes the words first and then a box.
// With the middle of the thing first, it was 60 pixels off.
const EYES = (
  width,
  height,
) => `You get a picture of one window, ${width}x${height} pixels. List everything in it that a person could click, type in, drag or read, from top to bottom, one per line:
kind "words" LEFT,TOP,RIGHT,BOTTOM
The four numbers are the box of the thing, in pixels of the picture. The kind is one word, such as button, field, text, event, column or link. For an event in a calendar, write its day after the words, such as event "Lunch 1 PM" (Tue 4) LEFT,TOP,RIGHT,BOTTOM. Write down all text, also long text. A chart, a map or a drawing is one line. An empty place for text in a form is a field too. Write (selected) after the words of a thing that is switched on. No other words.
The first line is always the main area of the window, the large part below its title and its toolbars, also when it is empty: main "area" LEFT,TOP,RIGHT,BOTTOM`

/** The hands need the middle of a thing, not its box. */
const middle = (line) =>
  line.replace(
    /(\d+), ?(\d+), ?(\d+), ?(\d+)$/,
    (_, left, top, right, bottom) =>
      `${Math.round((+left + +right) / 2)},${Math.round((+top + +bottom) / 2)}`,
  )

const HANDS = (
  windows,
) => `You control the windows of some apps for a user who talks to you. You get a list of what is in each window, with the middle of each thing, and then what the user says. Reply with commands only, one per line, nothing else.
click #1 X,Y          click in window 1
double #1 X,Y         double click
drag #1 X,Y X,Y       press, move and release, such as to move an event in a calendar to another day
scroll #1 X,Y down N  scroll N lines, down or up. A page is about 25 lines
text WORDS            type at the text cursor
key COMBO             such as key return, key tab or key cmd+a
done                  you did all that the user said

${windows.map(({ app, readOnly }, index) => `Window #${index + 1} is ${app}${readOnly ? '. You can only read it' : ''}.`).join('\n')}
Do what the user just said, at once, with as few commands as possible. Do only that. You hear the words while the user still talks, so a sentence can come in pieces. If a piece does not say enough yet, such as "Now tell Sam", send only done and wait for the rest. If more of a text comes later, type only the new part. A remark such as "nice" needs only done. The words come from speech recognition, so a word can be a similar one. Use the names that you see in the windows.
Click in a field before you type in it. In a text editor, the main area is the field, and the title is not.Click in the field or the page before you type in it, not on a title. Write a message as the user would write it, in the first person, with the words of the user. Never write something that the user did not say.`

const COMMAND =
  /^(click P|double P|drag P P|scroll P (?:down|up) \d+|text .+|key [\w+]+)$/
const PLACE = /(?:#\d+ )?\d+, ?\d+/g
const isCommand = (line) =>
  new RegExp(COMMAND.source.replaceAll('P', PLACE.source)).test(line)

export async function talk({ voice, screen, jpeg, run, whenUser, log, save }) {
  const { width, height } = screen
  const windows = (
    screen.windows ?? [
      { app: 'a page', left: 0, top: 0, right: width, bottom: height },
    ]
  ).map((box) => ({
    ...box,
    scale: Math.min(
      2,
      1000 / (box.right - box.left),
      900 / (box.bottom - box.top),
    ),
  }))
  const events = []
  const note = (event) => events.push({ at: performance.now(), ...event })
  let wake = () => {}

  /* ---------------- the eyes ---------------- */

  const eyes = windows.map((window, index) => {
    const model = openModel(
      EYES(
        Math.round((window.right - window.left) * window.scale),
        Math.round((window.bottom - window.top) * window.scale),
      ),
    )
    let next
    let busy = false
    const eye = {
      model,
      // The picture that the list belongs to, and if the hands got the list.
      seen: undefined,
      list: '',
      told: true,
      /** Is the list older than the screen? */
      behind: () => busy,
      async read(frame) {
        next = frame
        if (busy) return model.stop()
        busy = true
        while (next) {
          const picture = next
          next = undefined
          const image = await jpeg(picture, window, window.scale)
          const file = save(image)
          note({ look: index, file })
          const lines = []
          await model.forget()
          await model.ask('This is the window.', [image], (line) =>
            lines.push(middle(line.trim())),
          )
          if (next) continue
          Object.assign(eye, {
            seen: picture,
            list: lines.filter(Boolean).join('\n'),
            told: false,
          })
          log(`read #${index + 1} ${window.app}, ${lines.length} lines`)
          note({ read: index, lines: lines.length })
        }
        busy = false
        wake()
      },
    }
    return eye
  })

  let latest = await screen.look()
  /** Read every window that is not as it was. False when nothing changed. */
  async function lookAgain() {
    const now = await settled()
    const { parts } = compare(latest, now)
    latest = now
    windows.forEach((window, index) => {
      const changed = parts.some(
        (box) =>
          box.left < window.right &&
          box.right > window.left &&
          box.top < window.bottom &&
          box.bottom > window.top,
      )
      if (changed) eyes[index].read(now)
    })
    return parts.length > 0
  }
  /** Look until two pictures in a row are the same, for a second at most. */
  async function settled() {
    let last = await screen.look()
    for (let tries = 0; tries < 10; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 60))
      const next = await screen.look()
      const { parts, moved } = compare(last, next)
      last = next
      if (!parts.length && !moved) break
    }
    return last
  }

  /* ---------------- the hands ---------------- */

  const hands = openModel(HANDS(windows))
  await Promise.all(eyes.map((eye) => eye.read(latest)))
  log('ready')

  /** "#2 10,20" as a window and a place on the screen. */
  function place(text, from) {
    const [, number, x, y] = text.match(/(?:#(\d+) )?(\d+), ?(\d+)/)
    const index = number ? number - 1 : (from ?? windows.length - 1)
    const window = windows[index]
    if (!window || (!number && from === undefined && windows.length > 1)) {
      return undefined
    }
    return {
      index,
      x: Math.round(window.left + x / window.scale),
      y: Math.round(window.top + y / window.scale),
    }
  }

  /** Where is this thing now? Null when the list is too old to know. */
  async function find({ index, x, y }) {
    const { left, top } = windows[index]
    const { seen } = eyes[index]
    const now = crop(await screen.look(), windows[index])
    const there = follow(crop(seen, windows[index]), now, {
      x: x - left,
      y: y - top,
    })
    return there && { x: there.x + left, y: there.y + top }
  }

  const said = []
  let listening = true
  let onMore = () => {}
  let userMoved = () => {}
  whenUser(() => userMoved())
  listen(voice, {
    onText(text) {
      log(`you said: ${text}`)
      note({ said: text })
      said.push(text)
      wake()
      onMore()
    },
    onEnd() {
      listening = false
      wake()
    },
  })

  let message = ''
  let typing = false
  // After commands, the hands look at the new list once, unless you go on.
  let check = false
  for (;;) {
    const news = () => eyes.some((eye) => !eye.told)
    const reading = () => eyes.some((eye) => eye.behind())
    while (!said.length && !(check && news() && !reading())) {
      if (!listening && !reading() && !(check && news())) {
        await screen.close()
        for (const model of [hands, ...eyes.map((eye) => eye.model)]) {
          model.close()
        }
        const tokens = [hands, ...eyes.map((eye) => eye.model)].reduce(
          (sum, model) => sum + model.tokens,
          0,
        )
        log(`end: ${tokens} input tokens`)
        return events
      }
      await new Promise((resolve) => (wake = resolve))
    }
    await screen.ready?.()

    const words = said.splice(0)
    const lists = eyes.flatMap((eye, index) => {
      const name = `Window #${index + 1}, ${windows[index].app}`
      if (!eye.told) {
        eye.told = true
        return [`${name}, now shows:\n${eye.list}`]
      }
      return eye.behind()
        ? [`${name}, is changing. You get a new list soon.`]
        : []
    })
    const speech = words.map((text) => `The user says: "${text}"`)
    if (!words.length) {
      speech.push(
        'The user did not say more. If your last commands worked, send done.',
      )
    }
    check = false

    const ran = []
    let started = false
    let more = false
    let skipped
    let why
    const stop = (line, reason) => {
      skipped ??= line
      why ??= reason
      hands.stop()
    }
    onMore = () => {
      if (started || skipped || more) return
      more = true
      hands.stop()
    }
    userMoved = () => {
      if (skipped) return
      log('the user took the mouse')
      note({ user: true })
      stop('the next command', 'The user took the mouse')
    }
    let queue = Promise.resolve()
    await hands.ask(
      [message, ...lists, ...speech].filter(Boolean).join('\n\n'),
      [],
      (raw) => {
        const line = raw.trim()
        if (!line || line === 'done') return
        queue = queue.then(async () => {
          if (skipped || more) return
          if (!isCommand(line)) {
            log(`not a command: ${line}`)
            return
          }
          started = true
          const places = line.match(/^(text|key)/) ? [] : line.match(PLACE)
          const from = places[0] && place(places[0])
          if (places[0] && !from) {
            stop(line, 'A place needs the number of its window, such as #1')
            return
          }
          const to = places[1] && place(places[1], from.index)
          let target = from
          // You can scroll at any place, but a click needs the right thing.
          if (from && !line.startsWith('scroll')) {
            target = await find(from)
            // Wait for a list that is on its way, and for a button that fades.
            for (let tries = 0; !target && tries < 4; tries += 1) {
              await new Promise((resolve) => setTimeout(resolve, 100))
              target = await find(from)
            }
            if (!target) {
              log(`skipped: ${line}`)
              note({ line, skipped: true })
              stop(line, 'The screen changed')
              return
            }
          }
          // A second piece of text needs a space after the first one.
          let command = line
            .replace(/ down (\d+)$/, ' -$1')
            .replace(/ up (\d+)$/, ' $1')
          if (line.startsWith('text ')) {
            if (typing) command = line.replace(/^text +/, 'text  ')
            typing = true
          } else {
            typing = false
          }
          const error = await run(command, target, to)
          if (error) {
            log(`${line} did not run: ${error}`)
            if (error !== 'user') stop(line, `It did not run, because ${error}`)
            return
          }
          ran.push(line)
          note({ line })
          log(line)
        })
      },
    )
    await queue
    onMore = () => {}
    if (more) {
      // Nothing ran yet, so ask again with all of the words.
      said.unshift(...words)
      message = ''
      continue
    }
    message = skipped
      ? `${why} before "${skipped}" ran. It and the rest of the reply were skipped. Already done: ${ran.join('; ') || 'nothing'}. Do not repeat commands blindly.`
      : ''
    if (ran.length || skipped) {
      check = true
      const changed = await lookAgain()
      if (!changed && !skipped) {
        message = `Nothing on the screen changed after: ${ran.join('; ')}. If it should have, it went to the wrong place, so do it again in the right one.`
      }
      if (skipped || !changed) {
        eyes.forEach((eye) => eye.behind() || (eye.told = false))
      }
    }
  }
}
