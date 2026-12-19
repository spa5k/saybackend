import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'

import { Figure, HandNote, MARKS } from '@/components/paper/Figure'
import type { MarkName } from '@/components/paper/Figure'

import './skydive.css'

/*
 * Figures for "How OpenAI's Skydive works". A figure is sand with one accent:
 *   sand   everything else: the old loop, the Mac, work that is done
 *   lilac  what the model sees, and the stream that carries it
 *   amber  the command or the check that runs now
 *   rose   a command that was skipped or blocked
 */

const INK = 'var(--ink)'

/* ------------------------------------------------------------------ */
/* Drawing parts                                                       */
/* ------------------------------------------------------------------ */

/** A figure label in ink. An explicit fill keeps the paper halo off. */
function T({
  x,
  y,
  children,
  size = 12,
  anchor = 'start',
  bold = false,
  mono = false,
  muted = false,
}: {
  x: number
  y: number
  children: ReactNode
  size?: number
  anchor?: 'start' | 'middle' | 'end'
  bold?: boolean
  mono?: boolean
  muted?: boolean
}) {
  const style: CSSProperties = {
    fill: muted ? 'var(--muted)' : INK,
    fontSize: size,
    fontWeight: bold ? 600 : undefined,
    fontFamily: mono ? 'var(--font-mono)' : undefined,
  }
  return (
    <text x={x} y={y} textAnchor={anchor} style={style} xmlSpace="preserve">
      {children}
    </text>
  )
}

/** A flat marker shape. */
function Mark({
  x,
  y,
  w,
  h,
  mark,
  opacity = 1,
}: {
  x: number
  y: number
  w: number
  h: number
  mark: MarkName
  opacity?: number
}) {
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      filter="url(#pp-marker)"
      style={{ fill: MARKS[mark] }}
      opacity={opacity}
    />
  )
}

function Arrow({ d }: { d: string }) {
  return <path className="ink-stroke" markerEnd="url(#pp-ink-arrow)" d={d} />
}

function Outline({
  x,
  y,
  w,
  h,
}: {
  x: number
  y: number
  w: number
  h: number
}) {
  return <rect className="fig-axis" x={x} y={y} width={w} height={h} rx="8" />
}

function Pills({
  items,
}: {
  items: Array<{
    label: string
    onClick: () => void
    active?: boolean
    disabled?: boolean
  }>
}) {
  return (
    <span className="paper-widget sd-controls">
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          className={item.active ? 'is-active' : undefined}
          aria-pressed={item.active}
          disabled={item.disabled}
          onClick={item.onClick}
        >
          {item.label}
        </button>
      ))}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* 1. The screenshot loop and the stream                               */
/* ------------------------------------------------------------------ */

const LEFT = 110
const RIGHT = 620
const CYCLE = 170
// One turn of the old loop, in drawing units: picture, wait, act.
const SHOT = 12
const THINK = 112
const ACT = 34

/** Drag the clock: how old is the newest picture the model has? */
export function LoopVsStream() {
  const [now, setNow] = useState(50)
  const x = LEFT + 14 + (now / 100) * (RIGHT - LEFT - 20)
  const turn = Math.min(2, Math.floor((x - LEFT) / CYCLE))
  const shotEnd = LEFT + turn * CYCLE + SHOT

  return (
    <Figure
      title="When does the model see the screen?"
      legend={[
        { label: 'the model gets a picture', mark: 'lilac' },
        { label: 'an action', mark: 'amber' },
      ]}
      caption={
        <>
          <span className="paper-widget sd-controls">
            <input
              type="range"
              min={0}
              max={100}
              value={now}
              aria-label="Move the clock"
              onChange={(event) => setNow(Number(event.target.value))}
            />
          </span>
          <span className="fig-caption-after">
            Drag the clock. The bracket is the time since the newest picture.
            Not drawn to scale.
          </span>
        </>
      }
    >
      <svg
        viewBox="0 0 640 300"
        role="img"
        aria-label="Two timelines. In the screenshot loop, the model gets one picture, thinks, acts, and only then asks for the next picture, so the newest picture gets older during each turn. In Skydive the picture stream never stops, so the newest picture is always recent, and actions run while pictures still arrive."
      >
        <T x={20} y={28} bold size={13}>
          Screenshot loop
        </T>
        <T x={20} y={62}>
          pictures
        </T>
        <T x={20} y={96}>
          model
        </T>
        <T x={20} y={130}>
          mouse
        </T>
        {[0, 1, 2].map((index) => {
          const start = LEFT + index * CYCLE
          return (
            <g key={index}>
              <Mark x={start} y={46} w={SHOT} h={24} mark="lilac" />
              <Mark x={start + SHOT + 4} y={80} w={THINK} h={24} mark="sand" />
              <T
                x={start + SHOT + 4 + THINK / 2}
                y={96}
                anchor="middle"
                size={11}
              >
                think
              </T>
              <Mark
                x={start + SHOT + THINK + 8}
                y={114}
                w={ACT}
                h={24}
                mark="amber"
              />
            </g>
          )
        })}

        <T x={20} y={184} bold size={13}>
          Skydive
        </T>
        <T x={20} y={218}>
          pictures
        </T>
        <T x={20} y={252}>
          mouse
        </T>
        {Array.from({ length: 30 }, (_, index) => (
          <Mark
            key={index}
            x={LEFT + index * 17}
            y={202}
            w={SHOT}
            h={24}
            mark="lilac"
          />
        ))}
        {[34, 82, 116, 176, 210, 262, 296, 352, 390, 424, 472].map((left) => (
          <Mark
            key={left}
            x={LEFT + left}
            y={236}
            w={20}
            h={24}
            mark="amber"
          />
        ))}

        <path className="sd-now" d={`M${x} 38V150M${x} 194V272`} />
        <T x={x} y={288} anchor="middle" size={11}>
          now
        </T>
        {x - shotEnd > 4 ? (
          <path
            className="sd-gap"
            d={`M${shotEnd} 72V77M${shotEnd} 74.5H${x}`}
          />
        ) : null}
        <T x={RIGHT} y={28} anchor="end" muted>
          {x - shotEnd > 70
            ? 'the newest picture is old now'
            : 'the newest picture is fresh'}
        </T>
        <T x={RIGHT} y={184} anchor="end" muted>
          the newest picture is fresh
        </T>
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 2. One session, three lanes                                         */
/* ------------------------------------------------------------------ */

/** The Mac and the model, with everything that crosses between them. */
export function OneSession() {
  return (
    <Figure
      title="One WebRTC session"
      legend={[
        { label: 'media, always on', mark: 'lilac' },
        { label: 'commands', mark: 'amber' },
      ]}
    >
      <svg
        viewBox="0 0 640 304"
        role="img"
        aria-label="The Skydive app on the left and the model on the right share one WebRTC session. The screen goes up as H.264 video and the microphone goes up as Opus audio. A data channel carries JSON in both directions: commands come down to the app, and one result per command goes back up. On the left, the app captures the screen and posts mouse and keyboard events to macOS."
      >
        <Outline x={14} y={40} w={176} h={250} />
        <T x={24} y={28} bold size={13}>
          Your Mac
        </T>
        <Mark x={26} y={62} w={152} h={36} mark="sand" />
        <T x={102} y={85} anchor="middle" size={12.5}>
          screen capture
        </T>
        <Mark x={26} y={120} w={152} h={36} mark="sand" />
        <T x={102} y={143} anchor="middle" size={12.5}>
          microphone
        </T>
        <Mark x={26} y={196} w={152} h={74} mark="sand" />
        <T x={102} y={229} anchor="middle" size={12.5}>
          mouse and keyboard
        </T>
        <T x={102} y={247} anchor="middle" size={11}>
          events into macOS
        </T>
        <Outline x={466} y={40} w={160} h={250} />
        <T x={476} y={28} bold size={13}>
          OpenAI
        </T>
        <Mark x={478} y={62} w={136} h={208} mark="sand" />
        <T x={546} y={162} anchor="middle" size={13.5} bold>
          GPT-6.1 Terra
        </T>
        <T x={546} y={181} anchor="middle" size={11}>
          and safety monitors
        </T>
        <Mark x={222} y={67} w={212} h={26} mark="lilac" />
        <T x={328} y={84} anchor="middle" size={12.5}>
          video, H.264
        </T>
        <Arrow d="M182 80H216" />
        <Arrow d="M438 80H472" />
        <Mark x={222} y={125} w={212} h={26} mark="lilac" />
        <T x={328} y={142} anchor="middle" size={12.5}>
          voice, Opus
        </T>
        <Arrow d="M182 138H216" />
        <Arrow d="M438 138H472" />
        <Mark x={222} y={204} w={212} h={26} mark="amber" />
        <T x={328} y={221} anchor="middle" size={12.5}>
          commands, JSON
        </T>
        <Arrow d="M218 217H184" />
        <Arrow d="M474 217H440" />
        <Mark x={222} y={238} w={212} h={26} mark="amber" />
        <T x={328} y={255} anchor="middle" size={12.5}>
          one result per command
        </T>
        <Arrow d="M182 251H216" />
        <Arrow d="M438 251H472" />
        <T x={328} y={54} anchor="middle" muted>
          media tracks
        </T>
        <T x={328} y={188} anchor="middle" muted>
          data channel, in order, both ways
        </T>
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 3. A reply runs while it is written                                 */
/* ------------------------------------------------------------------ */

type Update = { op: 'begin' | 'delta' | 'ready'; text: string; mac?: string }

// Short forms of the JSON updates. The text command runs piece by piece.
const UPDATES: Array<Update> = [
  { op: 'begin', text: 'move' },
  { op: 'ready', text: 'move 412,96', mac: 'the pointer moves' },
  { op: 'ready', text: 'click', mac: 'it clicks' },
  { op: 'begin', text: 'text' },
  { op: 'delta', text: '"inv"', mac: 'types inv' },
  { op: 'delta', text: '"oice"', mac: 'types oice' },
  { op: 'ready', text: 'text "invoice"', mac: 'the text is complete' },
  { op: 'ready', text: 'press return', mac: 'presses return' },
]

/** Step through one reply: the Mac acts before the reply is complete. */
export function CommandStream() {
  const ref = useRef<SVGSVGElement>(null)
  // The server renders the last step, so a reader without JavaScript sees all of it.
  const [step, setStep] = useState(UPDATES.length - 1)
  const [playing, setPlaying] = useState(false)

  const reduced = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  useEffect(() => {
    const element = ref.current
    if (!element || reduced()) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        setStep(0)
        setPlaying(true)
      },
      { threshold: 0.5 },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (step >= UPDATES.length - 1) setPlaying(false)
      else setStep(step + 1)
    }, 800)
    return () => window.clearTimeout(timer)
  }, [playing, step])

  const go = (next: number) => {
    setPlaying(false)
    setStep(next)
  }
  return (
    <Figure
      title="One reply, as it arrives"
      legend={[
        { label: 'arrives now', mark: 'amber' },
        { label: 'done on the Mac', mark: 'sand' },
      ]}
      caption={
        <Pills
          items={[
            { label: 'Back', onClick: () => go(step - 1), disabled: step === 0 },
            {
              label: 'Next',
              onClick: () => go(step + 1),
              disabled: step === UPDATES.length - 1,
            },
            {
              label: 'Replay',
              onClick: () => {
                setStep(0)
                setPlaying(!reduced())
              },
            },
          ]}
        />
      }
    >
      <svg
        ref={ref}
        className="sd-fig"
        viewBox="0 0 640 300"
        role="img"
        aria-label="Eight updates arrive one after another for a reply of four commands: move, click, type invoice, press return. A begin opens a command, a delta adds a piece, and a ready closes it. The pointer moves and clicks before the model has written the text, and the text is typed piece by piece."
      >
        <T x={20} y={26} bold size={13}>
          On the data channel
        </T>
        <T x={380} y={26} bold size={13}>
          On your Mac
        </T>
        {UPDATES.map((update, index) => {
          const y = 42 + index * 30
          const seen = index <= step
          return (
            <g key={index} opacity={seen ? 1 : 0.25}>
              <Mark
                x={20}
                y={y}
                w={270}
                h={24}
                mark="amber"
                opacity={index === step ? 1 : 0}
              />
              <T x={30} y={y + 16} mono bold={update.op === 'ready'}>
                {update.op}
              </T>
              <T x={92} y={y + 16} mono>
                {update.text}
              </T>
            </g>
          )
        })}
        {UPDATES.map((update, index) => {
          if (!update.mac) return null
          const y = 42 + index * 30
          const done = index <= step
          const live = index === step
          return (
            <g key={index} opacity={done ? 1 : 0.35}>
              <path
                className={live ? 'sd-path is-live' : 'sd-path'}
                d={`M298 ${y + 12}H368`}
                opacity={done ? 1 : 0}
              />
              <Mark
                x={380}
                y={y}
                w={230}
                h={24}
                mark={live ? 'amber' : 'sand'}
              />
              <T x={392} y={y + 16}>
                {update.mac}
              </T>
            </g>
          )
        })}
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 4. You move the mouse in the middle of a reply                      */
/* ------------------------------------------------------------------ */

const DRAG = ['move to the file', 'hold the button', 'move to the folder', 'release', 'click "Share"']

/** Choose when you take the mouse, and see what happens to the reply. */
export function TakeTheMouse() {
  const [cut, setCut] = useState(2)
  const stopped = cut < DRAG.length

  return (
    <Figure
      title="You move the mouse in the middle of a reply"
      legend={[
        { label: 'ran', mark: 'sand' },
        { label: 'skipped', mark: 'rose' },
      ]}
      caption={
        <Pills
          items={[
            { label: 'After line 1', value: 1 },
            { label: 'After line 2', value: 2 },
            { label: 'After line 4', value: 4 },
            { label: 'Hands off', value: DRAG.length },
          ].map(({ label, value }) => ({
            label,
            active: cut === value,
            onClick: () => setCut(value),
          }))}
        />
      }
    >
      <svg
        className="sd-fig"
        viewBox="0 0 640 262"
        role="img"
        aria-label="A reply of five commands drags a file into a folder and clicks Share. When you move the mouse after the second line, the rest of the reply is skipped, the held mouse button is released, and the model gets the feedback together with a new picture. When you keep your hands off, all five commands run."
      >
        <T x={20} y={26} bold size={13}>
          The reply
        </T>
        {DRAG.map((label, index) => {
          const y = 42 + index * 40 + (index >= cut ? 10 : 0)
          const skipped = index >= cut
          return (
            <g key={label}>
              <Mark
                x={20}
                y={y}
                w={250}
                h={30}
                mark={skipped ? 'rose' : 'sand'}
              />
              <T x={32} y={y + 20} size={12.5}>
                {index + 1}. {label}
              </T>
            </g>
          )
        })}
        {stopped ? (
          <>
            <path className="sd-now" d={`M12 ${41 + cut * 40}H292`} />
            <T x={300} y={45 + cut * 40} size={12.5} bold>
              you move the mouse
            </T>
          </>
        ) : null}
        <T x={460} y={26} bold size={13}>
          What the app does
        </T>
        {(stopped
          ? [
              `skips ${DRAG.length - cut === 1 ? 'the last line' : `lines ${cut + 1} to ${DRAG.length}`}`,
              ...(cut === 2 ? ['lets go of the button'] : []),
              'reports it to the model',
              'sends a new picture',
            ]
          : ['runs all five lines', 'reports each result']
        ).map((label, index) => (
          <T key={label} x={460} y={56 + index * 24} size={12.5}>
            {label}
          </T>
        ))}
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 5. The check in the path of an action                               */
/* ------------------------------------------------------------------ */

const CASES = {
  ordinary: {
    label: 'Ordinary click',
    second: false,
    allowed: true,
    text: 'Nothing to look at, so it goes straight on.',
  },
  cleared: {
    label: 'Flagged, then cleared',
    second: true,
    allowed: true,
    text: 'The slower check runs only for what the probe flagged.',
  },
  blocked: {
    label: 'Flagged and blocked',
    second: true,
    allowed: false,
    text: 'The check steps in before the action runs.',
  },
} as const

type CaseName = keyof typeof CASES

/** A fast probe looks at everything. A reasoning model looks at what it flags. */
export function ActionGate() {
  const [name, setName] = useState<CaseName>('cleared')
  const { second, allowed, text } = CASES[name]

  return (
    <Figure
      title="What an action passes before it runs"
      legend={[
        { label: 'checks this action', mark: 'amber' },
        ...(allowed
          ? []
          : [{ label: 'blocked', mark: 'rose' } as const]),
      ]}
      caption={
        <>
          <Pills
            items={(Object.keys(CASES) as Array<CaseName>).map((key) => ({
              label: CASES[key].label,
              active: name === key,
              onClick: () => setName(key),
            }))}
          />
          <span className="fig-caption-after">{text}</span>
        </>
      }
    >
      <svg
        className="sd-fig"
        viewBox="0 0 640 230"
        role="img"
        aria-label="An action from the model meets a fast first-tier probe. If the probe does not flag it, it goes straight to the Mac. If the probe flags it, a second-tier reasoning system looks at it and either lets it through or blocks it."
      >
        <Mark x={20} y={50} w={130} h={48} mark="sand" />
        <T x={85} y={79} anchor="middle" size={13}>
          the action
        </T>
        <Arrow d="M156 74H212" />
        <Mark x={220} y={50} w={150} h={48} mark="amber" />
        <T x={295} y={71} anchor="middle" size={13} bold>
          probe
        </T>
        <T x={295} y={88} anchor="middle" size={11}>
          fast, on everything
        </T>
        <path
          className={second ? 'sd-path' : 'sd-path is-live'}
          markerEnd={second ? undefined : 'url(#pp-ink-arrow)'}
          d="M376 74H482"
        />
        <T x={429} y={64} anchor="middle" size={11} muted={second}>
          fine
        </T>
        <path
          className={second ? 'sd-path is-live' : 'sd-path'}
          markerEnd={second ? 'url(#pp-ink-arrow)' : undefined}
          d="M295 102V148"
        />
        <T x={304} y={130} size={11} muted={!second}>
          flagged
        </T>
        <Mark
          x={220}
          y={152}
          w={150}
          h={48}
          mark={second ? 'amber' : 'sand'}
        />
        <T x={295} y={173} anchor="middle" size={13} bold>
          reasoning model
        </T>
        <T x={295} y={190} anchor="middle" size={11}>
          slower, looks closer
        </T>
        <path
          className={second ? 'sd-path is-live' : 'sd-path'}
          markerEnd={second ? 'url(#pp-ink-arrow)' : undefined}
          d={
            name === 'blocked' ? 'M376 176H482' : 'M376 176H555V106'
          }
        />
        <Mark
          x={490}
          y={50}
          w={130}
          h={48}
          mark="sand"
          opacity={allowed ? 1 : 0.35}
        />
        <T x={555} y={79} anchor="middle" size={13}>
          runs on the Mac
        </T>
        {allowed ? null : (
          <>
            <Mark x={490} y={152} w={130} h={48} mark="rose" />
            <T x={555} y={181} anchor="middle" size={13} bold>
              blocked
            </T>
          </>
        )}
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 6. Why 17x becomes 5x                                               */
/* ------------------------------------------------------------------ */

/** The time for one task, from the launch post. Bars are to scale. */
export function TaskTime() {
  const unit = 46
  return (
    <Figure title="Minutes for one OSWorld 2.1 task, same model">
      <svg
        viewBox="0 0 640 170"
        role="img"
        aria-label="One OSWorld 2.1 task takes 11 minutes with the existing ChatGPT computer use and around 2 minutes with Skydive, with the same GPT-6.1 Terra model."
      >
        <T x={20} y={26}>
          Existing computer use
        </T>
        <Mark x={20} y={36} w={11 * unit} h={34} mark="sand" />
        <T x={20 + 11 * unit + 12} y={59} size={17} bold>
          11
        </T>
        <T x={20} y={102}>
          Skydive
        </T>
        <Mark x={20} y={112} w={2 * unit} h={34} mark="lilac" />
        <T x={20 + 2 * unit + 12} y={135} size={17} bold>
          2
        </T>
        <HandNote
          x={230}
          y={132}
          text="apps still need time to load"
          arrowTo={[150, 130]}
          arrowToFrom="left"
        />
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 7. The open loop, from its own log                                  */
/* ------------------------------------------------------------------ */

// Milliseconds since the first picture. DeepSeek V4.1 Flash on Fireworks,
// the run closest to the median of ten for each design.
const STEP_RUN = {
  waits: [
    [15, 1368],
    [1517, 2612],
    [2666, 3765],
    [3831, 5212],
    [5251, 6499],
    [6549, 8191],
    [8232, 9789],
    [9850, 11113],
  ],
  actions: [1471, 2631, 3799, 5218, 6520, 8201, 9816, 11141],
}
const STREAM_RUN = {
  waits: [[19, 1001]],
  actions: [1011, 1049, 1146, 1155, 1155, 1156, 1177, 1374],
}

/** Two runs of the same task on one time axis. */
export function OpenLoopTrace() {
  const [zoom, setZoom] = useState(false)
  const span = zoom ? 2000 : 12000
  const at = (ms: number) => 20 + (ms / span) * 590
  const ticks = zoom ? [0, 500, 1000, 1500, 2000] : [0, 3000, 6000, 9000, 12000]

  return (
    <Figure
      title="The same form, filled in by the same model"
      legend={[
        { label: 'waiting for the model', mark: 'sand' },
        { label: 'a command runs', mark: 'amber' },
      ]}
      caption={
        <Pills
          items={[
            {
              label: 'Whole run',
              active: !zoom,
              onClick: () => setZoom(false),
            },
            {
              label: 'First two seconds',
              active: zoom,
              onClick: () => setZoom(true),
            },
          ]}
        />
      }
    >
      <svg
        viewBox="0 0 640 230"
        role="img"
        aria-label="Two measured runs of one form. With one command for each picture, the model is asked again before every command, and the invoice is saved after 11.1 seconds. With a streamed script there is one wait of about one second, then all eight commands run, and the invoice is saved after 1.4 seconds."
      >
        {[
          {
            name: 'One command for each picture',
            end: '11.1 s',
            y: 40,
            run: STEP_RUN,
          },
          {
            name: 'A script, run as it arrives',
            end: '1.4 s',
            y: 126,
            run: STREAM_RUN,
          },
        ].map(({ name, end, y, run }) => (
          <g key={name}>
            <T x={20} y={y - 12} bold size={13}>
              {name}
            </T>
            <T x={610} y={y - 12} anchor="end" size={13}>
              saved after {end}
            </T>
            {run.waits
              .filter(([from]) => from < span)
              .map(([from, to]) => (
                <Mark
                  key={from}
                  x={at(from)}
                  y={y + 6}
                  w={at(Math.min(to, span)) - at(from)}
                  h={18}
                  mark="sand"
                />
              ))}
            {run.actions
              .filter((ms) => ms < span)
              .map((ms, index) => (
                <Mark
                  key={index}
                  x={at(ms)}
                  y={y}
                  w={zoom ? 5 : 4}
                  h={30}
                  mark="amber"
                />
              ))}
          </g>
        ))}
        <path className="fig-axis" d="M20 186H610" />
        {ticks.map((ms) => (
          <T
            key={ms}
            x={at(ms)}
            y={206}
            anchor={ms === 0 ? 'start' : ms === span ? 'end' : 'middle'}
            size={11}
            muted
          >
            {ms / 1000} s
          </T>
        ))}
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 8. The page moves while the model thinks                            */
/* ------------------------------------------------------------------ */

const BUTTONS = ['Preview', 'Save invoice', 'Delete invoice']

function TestPage({ x, banner }: { x: number; banner: boolean }) {
  const top = banner ? 88 : 52
  return (
    <g>
      <Outline x={x} y={44} w={240} h={164} />
      {banner ? (
        <>
          <Mark x={x + 8} y={52} w={224} h={26} mark="sand" />
          <T x={x + 18} y={69} size={11}>
            Maintenance tonight
          </T>
        </>
      ) : null}
      {BUTTONS.map((label, index) => (
        <g key={label}>
          <rect
            className="fig-axis"
            x={x + 16}
            y={top + 6 + index * 36}
            width={130}
            height={28}
            rx="6"
          />
          <T x={x + 28} y={top + 24 + index * 36} size={12}>
            {label}
          </T>
        </g>
      ))}
    </g>
  )
}

/** The same click, with and without a look at the pixels under it. */
export function MovedScreen() {
  const [check, setCheck] = useState(false)
  // The centre of "Save invoice" in the picture with the banner.
  const y = 88 + 6 + 36 + 14

  return (
    <Figure
      title="The banner closes while the model is thinking"
      legend={[
        check
          ? { label: 'skipped', mark: 'amber' }
          : { label: 'the click lands here', mark: 'rose' },
      ]}
      caption={
        <>
          <Pills
            items={[
              {
                label: 'No check',
                active: !check,
                onClick: () => setCheck(false),
              },
              {
                label: 'Look before the click',
                active: check,
                onClick: () => setCheck(true),
              },
            ]}
          />
          <span className="fig-caption-after">
            {check
              ? 'The pixels are different, so the reply stops and the model gets a new picture.'
              : 'The coordinates are right for the old picture, and wrong for the screen.'}
          </span>
        </>
      }
    >
      <svg
        className="sd-fig"
        viewBox="0 0 640 224"
        role="img"
        aria-label="On the left, the picture that the model saw: a banner above three buttons, Preview, Save invoice and Delete invoice, and the model aims at Save invoice. On the right, the screen when the click runs: the banner is gone and the buttons moved up, so the same coordinates are now on Delete invoice. With a check of the pixels before the click, the click is skipped."
      >
        <T x={40} y={28} bold size={13}>
          The picture the model saw
        </T>
        <T x={360} y={28} bold size={13}>
          The screen when the click runs
        </T>
        <Mark x={60} y={y - 12} w={122} h={24} mark="sand" />
        <Mark
          x={380}
          y={y - 12}
          w={122}
          h={24}
          mark={check ? 'amber' : 'rose'}
        />
        <TestPage x={40} banner />
        <TestPage x={360} banner={false} />
        <circle cx={172} cy={y} r={5} style={{ fill: INK }} />
        <Arrow d={`M186 ${y}H370`} />
        <T x={320} y={y - 10} anchor="middle" size={11}>
          same X,Y
        </T>
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 9. Only the changed part goes to the model                          */
/* ------------------------------------------------------------------ */

// Places on the 1280x800 test page. `part` is what the model gets, and
// `zoom` is how much it is enlarged.
const CHANGES = [
  {
    label: 'The form opens',
    fresh: { x: 800, y: 56, w: 452, h: 744 },
    part: { x: 634, y: 0, w: 646, h: 800 },
    zoom: 1,
    note: 'The new panel is as high as the screen, so there is no room to enlarge it.',
  },
  {
    label: 'The list opens',
    fresh: { x: 829, y: 144, w: 423, h: 242 },
    part: { x: 640, y: 65, w: 640, h: 400 },
    zoom: 2,
    note: 'Only the list is new, so the model gets a quarter of the screen, twice as large.',
  },
  {
    label: 'The page asks for a PO number',
    fresh: { x: 829, y: 318, w: 423, h: 86 },
    part: { x: 640, y: 150, w: 640, h: 400 },
    zoom: 2,
    note: 'The PO field is new and the buttons moved down, so the part shows both.',
  },
]

/** The test page, as blocks. `left` and `top` place its corner. */
function OrderPage({
  left,
  top,
  step,
  scale,
}: {
  left: number
  top: number
  step: number
  scale: number
}) {
  const at = (x: number, y: number, w: number, h: number) => ({
    x: left + x * scale,
    y: top + y * scale,
    w: w * scale,
    h: h * scale,
  })
  const buttons = step === 2 ? 468 : 363
  return (
    <g>
      <Mark {...at(0, 0, 1280, 56)} mark="sand" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((row) => (
        <Mark
          key={row}
          {...at(230, 110 + row * 62, 500, 26)}
          mark="sand"
          opacity={0.6}
        />
      ))}
      <Mark {...at(...box(CHANGES[step].fresh))} mark="amber" />
      <Outline {...at(800, 56, 476, 742)} />
      <Outline {...at(829, 101, 423, 40)} />
      {step === 1 ? null : (
        // The open list covers these.
        <>
          <Outline {...at(829, 180, 423, 40)} />
          <Outline {...at(829, 259, 203, 40)} />
          <Outline {...at(1048, 259, 203, 40)} />
          <Outline {...at(829, buttons, 100, 40)} />
          <Mark {...at(938, buttons, 128, 40)} mark="sand" />
        </>
      )}
      {step === 1
        ? [160, 198, 236, 274, 312, 350].map((y) => (
            <path
              key={y}
              className="ink-stroke"
              d={`M${left + 845 * scale} ${top + (y + 8) * scale}h${y === 274 ? 34 : 24}`}
            />
          ))
        : null}
      {step === 2 ? <Outline {...at(829, 362, 423, 40)} /> : null}
    </g>
  )
}

const box = ({ x, y, w, h }: (typeof CHANGES)[number]['fresh']): [number, number, number, number] => [
  x,
  y,
  w,
  h,
]

/** The whole screen next to the one part that the model gets. */
export function OnlyTheChange() {
  const [step, setStep] = useState(0)
  const { part, zoom, note } = CHANGES[step]
  const top = 44
  const partLeft = 385
  const partScale = 0.1875 * zoom
  const partSize = { w: part.w * partScale, h: part.h * partScale }

  return (
    <Figure
      title="What the model gets after each step"
      legend={[
        { label: 'new on the screen', mark: 'amber' },
        { label: 'already there', mark: 'sand' },
      ]}
      caption={
        <>
          <Pills
            items={CHANGES.map(({ label }, index) => ({
              label,
              active: step === index,
              onClick: () => setStep(index),
            }))}
          />
          <span className="fig-caption-after">{note}</span>
        </>
      }
    >
      <svg
        className="sd-fig"
        viewBox="0 0 640 250"
        role="img"
        aria-label="On the left, the whole screen of the test page, with a table of invoices and a form panel on the right side. On the right, the only picture that the model gets: the area around the new content, enlarged. The rest did not change, so it is not sent."
      >
        <defs>
          <clipPath id="sd-part">
            <rect x={partLeft} y={top} width={partSize.w} height={partSize.h} />
          </clipPath>
        </defs>
        <T x={30} y={28} bold size={13}>
          The screen
        </T>
        <T x={partLeft} y={28} bold size={13}>
          What the model gets
        </T>
        <Outline x={30} y={top} w={300} h={188} />
        <OrderPage left={30} top={top} step={step} scale={0.234} />
        <g clipPath="url(#sd-part)">
          <OrderPage
            left={partLeft - part.x * partScale}
            top={top - part.y * partScale}
            step={step}
            scale={partScale}
          />
        </g>
        <Outline x={partLeft} y={top} w={partSize.w} h={partSize.h} />
        <Arrow d="M338 118H376" />
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 10. Recordings                                                      */
/* ------------------------------------------------------------------ */

/** A recording of a real run. It loads and plays only when asked. */
export function Recording({
  name,
  title,
  width = 1600,
  height = 760,
  label,
  sound = false,
  children,
}: {
  name: string
  title: string
  width?: number
  height?: number
  sound?: boolean
  label: string
  children: ReactNode
}) {
  return (
    <Figure bleed title={title} caption={children}>
      <video
        className="sd-video"
        controls
        muted={!sound}
        playsInline
        preload="none"
        poster={`/videos/${name}.jpg`}
        width={width}
        height={height}
        aria-label={label}
      >
        <source src={`/videos/${name}.mp4`} type="video/mp4" />
      </video>
    </Figure>
  )
}
