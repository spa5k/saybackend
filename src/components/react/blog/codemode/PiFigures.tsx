import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { Figure, HandNote, MARKS } from '@/components/paper/Figure'
import type { MarkName } from '@/components/paper/Figure'
import { PiLogo } from './BrandLogos'

import './codemode.css'
import './pi.css'

/*
 * Figures for "How code mode works in pi". As in part 1, a figure is sand
 * with one accent, and never one tint inside another:
 *   sand    everything else: the model, messages, the host, tools, hooks
 *   lilac   the script, and the codemode tool
 *   amber   the code line that runs now
 *   rose    a failure, where a figure shows one
 * Struck-out names and refusals are drawn in ink.
 */

// Every label sets its fill, so the light-mode paper halo of figure text stays off.
const INK = 'var(--ink)'
const TINY = { fontSize: 10.5, fill: INK }
const SMALL = { fontSize: 11, fill: INK }
const LABEL = { fontSize: 12, fill: INK }
const MONO = { fontSize: 11, fontFamily: 'var(--font-mono)', fill: INK }
const NUM = { fill: INK }

function reducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/* ------------------------------------------------------------------ */
/* Drawing parts                                                       */
/* ------------------------------------------------------------------ */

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
      width={Math.max(w, 0)}
      height={h}
      filter="url(#pp-marker)"
      style={{ fill: MARKS[mark] }}
      opacity={opacity}
    />
  )
}

/** A marker box with one or two centred lines of text. */
function Box({
  x,
  y,
  w,
  h = 40,
  mark,
  title,
  sub,
  ring = false,
  mono = false,
  opacity = 1,
}: {
  x: number
  y: number
  w: number
  h?: number
  mark: MarkName
  title: ReactNode
  sub?: ReactNode
  ring?: boolean
  mono?: boolean
  opacity?: number
}) {
  const style = mono ? MONO : LABEL
  return (
    <g opacity={opacity}>
      <Mark x={x} y={y} w={w} h={h} mark={mark} />
      {ring ? (
        <rect
          className="pi-ring"
          x={x - 4}
          y={y - 4}
          width={w + 8}
          height={h + 8}
          rx="6"
        />
      ) : null}
      <text
        className="fig-strong"
        x={x + w / 2}
        y={sub === undefined ? y + h / 2 + 4 : y + h / 2 - 3}
        textAnchor="middle"
        style={style}
      >
        {title}
      </text>
      {sub === undefined ? null : (
        <text
          x={x + w / 2}
          y={y + h / 2 + 12}
          textAnchor="middle"
          style={TINY}
        >
          {sub}
        </text>
      )}
    </g>
  )
}

function Outline({
  x,
  y,
  w,
  h,
  dashed = false,
}: {
  x: number
  y: number
  w: number
  h: number
  dashed?: boolean
}) {
  return (
    <rect
      className="fig-axis"
      x={x}
      y={y}
      width={w}
      height={h}
      rx="6"
      strokeDasharray={dashed ? '5 5' : undefined}
    />
  )
}

function Arrow({
  d,
  live = false,
  faint = false,
}: {
  d: string
  live?: boolean
  faint?: boolean
}) {
  return (
    <path
      className={live ? 'ink-stroke pi-live' : 'ink-stroke'}
      markerEnd="url(#pp-ink-arrow)"
      opacity={faint ? 0.25 : 1}
      d={d}
    />
  )
}

/** The one sentence in a figure that says what happens now. */
function Status({
  x = 320,
  y,
  children,
}: {
  x?: number
  y: number
  children: ReactNode
}) {
  return (
    <text
      className="fig-strong"
      x={x}
      y={y}
      textAnchor="middle"
      style={{ fontSize: 13, fill: INK }}
    >
      {children}
    </text>
  )
}

function Controls({
  label,
  children,
}: {
  label?: string
  children: ReactNode
}) {
  return (
    <span className="paper-widget pi-controls">
      {label ? <span className="pi-controls-label">{label}</span> : null}
      {children}
    </span>
  )
}

function Pill({
  on,
  onClick,
  children,
}: {
  on: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={on ? 'is-active' : undefined}
      aria-pressed={on}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Code drawn in a figure                                              */
/* ------------------------------------------------------------------ */

type CodeLine = { text: string; note?: string }

const LINE_HEIGHT = 21
const CODE = { fontSize: 11.5, fontFamily: 'var(--font-mono)', fill: INK }
/** The token classes and colours of part 1's figures, in codemode.css. */
const TOKEN =
  /("[^"]*")|\b(const|for|of|await|return|if)\b|\b(\d+)\b|([A-Za-z_$][\w$]*)(?=\()/g
const TOKEN_CLASS = ['cm-s', 'cm-k', 'cm-n', 'cm-f']

function highlight(text: string): Array<ReactNode> {
  const parts: Array<ReactNode> = []
  let last = 0
  for (const match of text.matchAll(TOKEN)) {
    const index = match.index ?? 0
    if (index > last) parts.push(text.slice(last, index))
    const kind = match.slice(1).findIndex((group) => group !== undefined)
    parts.push(
      <tspan key={index} className={TOKEN_CLASS[kind]}>
        {match[0]}
      </tspan>,
    )
    last = index + match[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

function CodePanel({
  x,
  y,
  w,
  lines,
  active,
}: {
  x: number
  y: number
  w: number
  lines: Array<CodeLine>
  active: Array<number>
}) {
  const h = lines.length * LINE_HEIGHT + 16
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx="8"
        style={{ fill: 'var(--wash)' }}
      />
      {lines.map((line, index) => {
        const top = y + 8 + index * LINE_HEIGHT
        const on = active.includes(index)
        return (
          <g key={`${index}-${line.text}`}>
            <rect
              x={x + 10}
              y={top}
              width={w - 20}
              height={LINE_HEIGHT - 2}
              filter="url(#pp-marker)"
              style={{ fill: MARKS.amber }}
              opacity={on ? 0.9 : 0}
            />
            <text
              className={on ? 'fig-strong' : undefined}
              x={x + 18}
              y={top + 14}
              style={CODE}
              xmlSpace="preserve"
            >
              {highlight(line.text)}
              {on && line.note ? (
                <tspan className="cm-c">{`  // ${line.note}`}</tspan>
              ) : null}
            </text>
          </g>
        )
      })}
    </g>
  )
}

/* ------------------------------------------------------------------ */
/* Step player: plays once when the figure scrolls into view           */
/* ------------------------------------------------------------------ */

function useSteps(count: number, ms: number) {
  const ref = useRef<SVGSVGElement>(null)
  // The server renders the last step, so a reader without JavaScript sees the result.
  const [step, setStep] = useState(count - 1)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element || reducedMotion()) return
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
      if (step >= count - 1) setPlaying(false)
      else setStep(step + 1)
    }, ms)
    return () => window.clearTimeout(timer)
  }, [playing, step, count, ms])

  return {
    ref,
    step,
    go: (next: number) => {
      setPlaying(false)
      setStep(next)
    },
    replay: () => {
      setStep(0)
      setPlaying(!reducedMotion())
    },
  }
}

/* ------------------------------------------------------------------ */
/* 1. The first request, by mode and MCP exposure (interactive)        */
/* ------------------------------------------------------------------ */

type Mode = 'off' | 'on' | 'only'
type Exposure = 'none' | 'direct' | 'codemode'

type Piece = { tokens: number; mark: MarkName }
type Group = {
  label: string
  mark: MarkName
  pieces: Array<Piece>
  /** Sections listed inside the codemode description. */
  inner?: Array<Piece>
}

/*
 * o200k_base tokens of each declaration in the first request of pi 1.7.0,
 * with no skills loaded and a fake MCP server of 40 tools. Totals are
 * messages plus tools, as measured.
 */
const BUILTIN_OFF = [159, 116, 245, 91]
const BUILTIN_ON = [197, 151, 260, 106]
const SECTIONS_ONLY = [345, 186, 202, 268, 97]
const SECTIONS_ONLY_MCP = [345, 186, 202, 268, 112]

function requestOf(mode: Mode, exposure: Exposure) {
  const builtins = (tokens: Array<number>): Group => ({
    label: 'read, bash, edit, write',
    mark: 'sand',
    pieces: tokens.map((value) => ({ tokens: value, mark: 'sand' })),
  })
  const mcp = (tokens: number): Group => ({
    label: '40 MCP tools, declared',
    mark: 'sand',
    pieces: Array.from({ length: 40 }, () => ({ tokens, mark: 'sand' })),
  })
  const codemode = (
    tokens: number,
    sections?: Array<number>,
    mcpSections = 0,
  ): Group => ({
    label: sections
      ? mcpSections
        ? `codemode, listing the 4 tools and ${mcpSections} of 40 MCP tools`
        : 'codemode, listing the 4 tools inside'
      : 'codemode',
    mark: 'lilac',
    pieces: [{ tokens, mark: 'lilac' }],
    inner: sections
      ? [
          ...sections.slice(1).map((value) => ({
            tokens: value,
            mark: 'lilac' as MarkName,
          })),
          ...Array.from({ length: mcpSections }, () => ({
            tokens: 156,
            mark: 'lilac' as MarkName,
          })),
        ]
      : undefined,
  })

  // A server with codemode exposure turns the tool on by itself.
  const effective: Mode = mode === 'off' && exposure === 'codemode' ? 'on' : mode
  const line = exposure === 'codemode' ? 50 : 0

  if (effective === 'off') {
    return exposure === 'direct'
      ? { messages: 583, line, total: 4592, groups: [builtins(BUILTIN_OFF), mcp(86)] }
      : { messages: 583, line, total: 1192, groups: [builtins(BUILTIN_OFF)] }
  }
  if (effective === 'on') {
    if (exposure === 'direct') {
      return {
        messages: 625,
        line,
        total: 6413,
        groups: [builtins(BUILTIN_ON), codemode(397), mcp(118)],
      }
    }
    return {
      messages: 625,
      line,
      total: exposure === 'codemode' ? 1783 : 1733,
      groups: [builtins(BUILTIN_ON), codemode(397)],
    }
  }
  if (exposure === 'direct') {
    return {
      messages: 466,
      line,
      total: 4266,
      groups: [codemode(3799, SECTIONS_ONLY_MCP, 15)],
    }
  }
  return {
    messages: 466,
    line,
    total: exposure === 'codemode' ? 1750 : 1700,
    groups: [codemode(1233, SECTIONS_ONLY)],
  }
}

const REQUEST_STATUS: Record<string, string> = {
  'off-none': 'Four tools are declared. No script can run.',
  'on-none': 'codemode joins them, and each tool gets one line on how a script calls it.',
  'only-none': 'The four declarations move into the codemode description.',
  'off-direct': 'Direct MCP tools are declared like built-in tools, one by one.',
  'on-direct': 'Direct MCP tools stay declared, and each gets the codemode line too.',
  'only-direct': 'The description lists what fits its budget. searchTools() finds the rest.',
  'off-codemode': 'This server turns codemode on by itself. Its tools stay out of the request.',
  'on-codemode': 'The 40 MCP tools add one line to the system prompt, nothing to the tools.',
  'only-codemode': 'The 40 MCP tools add one line to the system prompt, nothing to the tools.',
}

const PX = 560 / 6413
const GAP = 1.2

/** Toggle the mode and an MCP server, and watch the first request change. */
export function RequestToggle() {
  const [mode, setMode] = useState<Mode>('off')
  const [exposure, setExposure] = useState<Exposure>('none')
  const request = requestOf(mode, exposure)

  let cursor = 20
  const groups = request.groups.map((group) => {
    const start = cursor
    const pieces = group.pieces.map((piece) => {
      const x = cursor
      const w = piece.tokens * PX
      cursor += w + GAP
      return { ...piece, x, w }
    })
    return { ...group, start, end: cursor - GAP, pieces }
  })
  const messagesWidth = request.messages * PX

  return (
    <Figure
      title="pi's first request, in o200k_base tokens"
      legend={[{ label: 'codemode', mark: 'lilac' }]}
      caption={
        <>
          <Controls label="codemode">
            {(['off', 'on', 'only'] as const).map((value) => (
              <Pill key={value} on={mode === value} onClick={() => setMode(value)}>
                {value}
              </Pill>
            ))}
          </Controls>
          <Controls label="MCP server, 40 tools">
            {(['none', 'direct', 'codemode'] as const).map((value) => (
              <Pill
                key={value}
                on={exposure === value}
                onClick={() => setExposure(value)}
              >
                {value}
              </Pill>
            ))}
          </Controls>
        </>
      }
    >
      <svg
        className="pi-fig"
        viewBox="0 0 640 280"
        role="img"
        aria-label={`The first request with codemode ${mode} and ${
          exposure === 'none' ? 'no MCP server' : `an MCP server of 40 tools with ${exposure} exposure`
        }: ${request.total.toLocaleString('en-US')} tokens. With codemode off and no server it is 1,192 tokens. Direct MCP tools add a declaration each, up to 6,413 tokens with codemode on. With codemode exposure the 40 tools add one line to the system prompt and the request stays near 1,800 tokens.`}
      >
        <text className="fig-strong" x="20" y="22" style={LABEL}>
          system prompt and task
        </text>
        <Mark x={20} y={30} w={messagesWidth} h={28} mark="sand" />
        {request.line ? (
          <>
            <Mark
              x={20 + messagesWidth + GAP}
              y={30}
              w={request.line * PX}
              h={28}
              mark="lilac"
            />
            <path
              className="fig-axis"
              d={`M${20 + messagesWidth + 3} 62V72`}
              strokeWidth="1"
            />
            <text x={20 + messagesWidth - 2} y="86" style={MONO}>
              - mcp__tracker (codemode): Issue tracker
            </text>
          </>
        ) : null}

        <text className="fig-strong" x="20" y="116" style={LABEL}>
          tools array
        </text>
        {groups.map((group) =>
          group.pieces.map((piece, index) => (
            <Mark
              key={`${group.label}-${index}`}
              x={piece.x}
              y={124}
              w={piece.w}
              h={40}
              mark={piece.mark}
            />
          )),
        )}
        {groups.map((group) => {
          if (!group.inner) return null
          // One section per listed tool: a thin paper cut, not a second tint.
          let x = group.start + 345 * PX
          return group.inner.map((piece, index) => {
            const at = x
            x += piece.tokens * PX
            return (
              <path
                key={`inner-${index}`}
                d={`M${at} 136V152`}
                style={{ stroke: 'var(--paper)', strokeWidth: 1.4 }}
              />
            )
          })
        })}
        {groups.map((group, index) => {
          const y = 182 + (groups.length - 1 - index) * 18
          return (
            <g key={group.label}>
              <path
                className="fig-axis"
                strokeWidth="1"
                d={`M${group.start} 170V${y - 4}M${group.start} 170H${group.end}`}
              />
              <text x={group.start + 6} y={y} style={SMALL}>
                {group.label}
              </text>
            </g>
          )
        })}

        <text
          className="fig-num"
          x="20"
          y="246"
          style={NUM}
        >
          {request.total.toLocaleString('en-US')} tokens
        </text>
        <Status y={272}>{REQUEST_STATUS[`${mode}-${exposure}`]}</Status>
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 2. Where the script runs                                            */
/* ------------------------------------------------------------------ */

const MISSING = ['fetch', 'require', 'import', 'setTimeout', 'process']

export function WhereItRuns() {
  return (
    <Figure
      title="One codemode call: the pi process, a worker thread, a QuickJS VM"
      legend={[{ label: 'the script', mark: 'lilac' }]}
    >
      <svg
        className="pi-fig"
        viewBox="0 0 640 330"
        role="img"
        aria-label="The pi process holds the agent loop, the tool pipeline with its hooks, and the tools. Each script gets a worker thread with a new QuickJS VM compiled to WebAssembly. Inside the VM, a prelude builds tools, console, store and load on one bridge function. The bridge is the only way out: a call message goes to the main thread and a result comes back. fetch, require, import, setTimeout and process do not exist in the VM."
      >
        <Outline x={10} y={30} w={270} h={290} />
        <PiLogo x={20} y={10} size={15} />
        <text className="fig-strong" x="41" y="22" style={LABEL}>
          pi process, main thread
        </text>
        <Box x={30} y={52} w={230} h={40} mark="sand" title="agent loop and model" />
        <Box
          x={30}
          y={112}
          w={230}
          h={46}
          mark="sand"
          title="runToolCall"
          sub="validate, then hooks, then execute"
        />
        {['read', 'bash', 'edit', 'write'].map((name, index) => (
          <Box
            key={name}
            x={30 + index * 58}
            y={182}
            w={52}
            h={34}
            mark="sand"
            title={name}
            mono
          />
        ))}
        <Box x={30} y={226} w={110} h={34} mark="sand" title="MCP tools" />
        <Box x={150} y={226} w={110} h={34} mark="sand" title="extension tools" />
        <text x="145" y="296" textAnchor="middle" style={SMALL}>
          credentials, files and network stay here
        </text>

        <Outline x={330} y={30} w={300} h={290} dashed />
        <text className="fig-strong" x="340" y="22" style={LABEL}>
          worker thread, one per script
        </text>
        <Outline x={360} y={52} w={250} h={176} />
        <text className="fig-strong" x="372" y="72" style={SMALL}>
          QuickJS VM, WebAssembly
        </text>
        <Box
          x={378}
          y={84}
          w={214}
          h={46}
          mark="sand"
          title="prelude, built-ins frozen"
          sub="tools, console, store, load, models"
        />
        <Box x={378} y={148} w={214} h={62} mark="lilac" title="the model's script" />
        <Mark x={352} y={120} w={16} h={44} mark="lilac" />
        <text x="378" y="222" style={MONO}>
          bridge(): the only way out
        </text>

        {MISSING.map((name, index) => {
          const x = 372 + (index % 3) * 84
          const y = 276 + Math.floor(index / 3) * 24
          return (
            <g key={name}>
              <text x={x} y={y} style={MONO}>
                {name}
              </text>
              <path
                className="ink-stroke"
                d={`M${x - 3} ${y - 4}H${x + name.length * 6.8 + 3}`}
              />
            </g>
          )
        })}

        <Arrow d="M350 128C320 128 300 128 264 128" />
        <text x="306" y="120" textAnchor="middle" style={TINY}>
          call
        </text>
        <Arrow d="M264 146C300 146 320 150 350 152" />
        <text x="306" y="166" textAnchor="middle" style={TINY}>
          result
        </text>
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 3. One nested call, step by step (animated)                         */
/* ------------------------------------------------------------------ */

const SCRIPT_LINES: Array<CodeLine> = [
  { text: 'const names = ["f1.txt", "f2.txt", "f3.txt", "f4.txt", "f5.txt"];' },
  { text: 'const hits = [];' },
  { text: 'for (const name of names) {' },
  { text: '  const body = await tools.read({ path: name });', note: 'a nested call' },
  { text: '  if (body.includes("NEEDLE")) hits.push(name);', note: 'text stays here' },
  { text: '}' },
  { text: 'return hits.join("\\n");', note: 'the only output' },
]

const CALL_STEPS = ['call', 'worker', 'bridge', 'pipeline', 'result', 'loop', 'return']

const CALL_ACTIVE: Array<Array<number>> = [[], [0, 1], [3], [3], [4], [2, 3, 4, 5], [6]]

const CALL_STATUS = [
  'The model sends one codemode call. Its only argument is the script.',
  'pi takes a worker slot and starts a new QuickJS VM for this script.',
  'tools.read() crosses the bridge as a call message to the main thread.',
  'ctx.executeTool runs it like a call from the model, hooks included.',
  'The file text comes back into the VM. The model does not see it.',
  'The loop repeats for the other four files, each on the same path.',
  'Only the return value goes back to the model: f3.txt.',
]

const STAGES: Array<{ name: string; w: number }> = [
  { name: 'validate', w: 62 },
  { name: 'tool_call', w: 70 },
  { name: 'read', w: 52 },
  { name: 'tool_result', w: 78 },
]

export function NestedCall() {
  const { ref, step, go, replay } = useSteps(CALL_STEPS.length, 1900)
  const top = SCRIPT_LINES.length * LINE_HEIGHT + 16 + 24
  const read = step < 4 ? 0 : step === 4 ? 1 : 5
  const done = step === 6

  let stageX = 162
  const stages = STAGES.map((stage) => {
    const x = stageX
    stageX += stage.w + 6
    return { ...stage, x }
  })

  return (
    <Figure
      bleed
      title="One codemode call that reads five files"
      legend={[
        { label: 'the script', mark: 'lilac' },
        { label: 'the line that runs now', mark: 'amber' },
      ]}
      caption={
        <Controls>
          {CALL_STEPS.map((label, index) => (
            <Pill key={label} on={index === step} onClick={() => go(index)}>
              {index + 1}. {label}
            </Pill>
          ))}
          <button type="button" onClick={replay}>
            Replay
          </button>
        </Controls>
      }
    >
      <svg
        ref={ref}
        className="pi-fig"
        viewBox={`0 0 640 ${top + 236}`}
        role="img"
        aria-label="A script loops over five file names and calls tools.read for each. The model sends one codemode call. pi starts a worker with a QuickJS VM. Each tools.read call crosses the bridge to the main thread, where ctx.executeTool runs validation, the tool_call hook, the read tool and the tool_result hook, then the file text goes back into the VM. After five reads the script returns f3.txt, and only that string goes back to the model."
      >
        <CodePanel x={10} y={6} w={620} lines={SCRIPT_LINES} active={CALL_ACTIVE[step]} />

        <g transform={`translate(0 ${top})`}>
          <Box
            x={10}
            y={30}
            w={110}
            h={56}
            mark="sand"
            title="model"
            sub={done ? 'reads: f3.txt' : 'waits'}
            ring={step === 0 || done}
          />

          <Outline x={150} y={10} w={316} h={180} />
          <text className="fig-strong" x="160" y="0" style={SMALL}>
            pi, main thread
          </text>
          <Box
            x={180}
            y={30}
            w={256}
            h={36}
            mark="sand"
            title="codemode tool"
            ring={step === 1}
          />
          <text x="302" y="164" textAnchor="middle" style={MONO}>
            ctx.executeTool(&quot;read&quot;, args)
          </text>
          {stages.map((stage) => (
            <Box
              key={stage.name}
              x={stage.x}
              y={110}
              w={stage.w}
              h={34}
              mark="sand"
              title={stage.name}
              mono
              ring={step === 3}
            />
          ))}
          <text x="302" y="182" textAnchor="middle" style={TINY}>
            events carry parentToolCallId
          </text>

          <Outline x={490} y={10} w={140} h={180} dashed />
          <text className="fig-strong" x="500" y="0" style={SMALL}>
            worker thread
          </text>
          <Box
            x={502}
            y={30}
            w={116}
            h={70}
            mark="lilac"
            title="QuickJS VM"
            sub={read >= 3 ? 'hits: ["f3.txt"]' : 'hits: []'}
            ring={step === 1 || step === 5}
            opacity={step === 0 ? 0.35 : 1}
          />
          {[1, 2, 3, 4, 5].map((n, index) => (
            <g key={n}>
              <Mark
                x={504 + index * 23}
                y={124}
                w={18}
                h={22}
                mark={n <= read && n === 3 ? 'lilac' : 'sand'}
                opacity={n <= read ? 1 : 0.35}
              />
              <text x={513 + index * 23} y="162" textAnchor="middle" style={TINY}>
                f{n}
              </text>
            </g>
          ))}

          <Arrow d="M122 50H176" live={step === 0} faint={step > 1 && !done} />
          <Arrow d="M440 48H498" live={step === 1} faint={step > 1} />
          <Arrow
            d="M500 92C470 92 210 84 196 106"
            live={step === 2 || step === 5}
            faint={step < 2 || done}
          />
          <text x="360" y="80" textAnchor="middle" style={MONO} opacity={step < 2 || done ? 0.3 : 1}>
            {'{ type: "call", name: "read" }'}
          </text>
          <Arrow
            d="M444 128C470 128 482 124 500 120"
            live={step === 4 || step === 5}
            faint={step < 4 || done}
          />
          <Arrow d="M498 62H440" live={done} faint={!done} />
          <Arrow d="M176 62H124" live={done} faint={!done} />

          <Status y={226}>{CALL_STATUS[step]}</Status>
        </g>
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 4. The same task as three sessions                                  */
/* ------------------------------------------------------------------ */

const SESSIONS: Array<{
  label: Array<string>
  mark: MarkName
  total: string
  requests: Array<number>
}> = [
  {
    label: ['one read', 'per turn'],
    mark: 'sand',
    total: '138,494',
    requests: [1192, 9943, 18711, 27461, 36218, 44969],
  },
  {
    label: ['five reads', 'in one turn'],
    mark: 'sand',
    total: '46,109',
    requests: [1192, 44917],
  },
  {
    label: ['one codemode', 'script'],
    mark: 'lilac',
    total: '3,643',
    requests: [1733, 1910],
  },
]

export function SessionRequests() {
  const base = 220
  const scale = 180 / 45000
  const column = 20
  const groupX = [56, 232, 324]
  return (
    <Figure
      title="Input tokens of each request to the model, for the same task"
      caption="pi 1.7.0 against a mock model that plays the same moves each time. o200k_base tokens, messages plus tools, no prompt caching. Each file is about 8,700 tokens."
    >
      <svg
        className="pi-fig"
        viewBox="0 0 520 290"
        role="img"
        aria-label="Three sessions find which of five log files holds NEEDLE. One read per turn sends six requests that grow from 1,192 to 44,969 tokens, 138,494 in total. Five reads in one turn sends two requests, 46,109 tokens. One codemode script sends two requests of 1,733 and 1,910 tokens, 3,643 in total, because the file text never enters a request."
      >
        {[10000, 20000, 30000, 40000].map((value) => (
          <g key={value}>
            <path
              className="fig-grid-minor"
              d={`M48 ${base - value * scale}H510`}
            />
            <text x="40" y={base - value * scale + 4} textAnchor="end" style={TINY}>
              {value / 1000}k
            </text>
          </g>
        ))}
        <path className="fig-axis" d={`M48 ${base}H510`} />
        {SESSIONS.map((session, group) => (
          <g key={session.total}>
            {session.requests.map((value, index) => {
              const h = value * scale
              return (
                <Mark
                  key={index}
                  x={groupX[group] + index * (column + 6)}
                  y={base - h}
                  w={column}
                  h={h}
                  mark={session.mark}
                />
              )
            })}
            {session.label.map((line, index) => (
              <text
                key={line}
                className="fig-strong"
                x={groupX[group]}
                y={base + 20 + index * 15}
                style={LABEL}
              >
                {line}
              </text>
            ))}
            <text x={groupX[group]} y={base + 52} style={SMALL}>
              {session.total} tokens
            </text>
          </g>
        ))}
        <HandNote
          x={392}
          y={150}
          text={'the files never\nenter a request'}
          arrowTo={[364, 204]}
          arrowToFrom="left"
        />
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 5. Which tools a script can call                                    */
/* ------------------------------------------------------------------ */

type Reach = 'yes' | 'no' | 'later'

const REACH: Array<{
  group: string
  tools: [string, string]
  exposure: string
  model: Reach
  script: Reach
}> = [
  { group: 'built-ins', tools: ['read, bash,', 'edit, write'], exposure: 'direct', model: 'yes', script: 'yes' },
  { group: 'extensions', tools: ['active ones', ''], exposure: 'direct', model: 'yes', script: 'yes' },
  { group: 'inactive', tools: ['grep, find,', 'ls'], exposure: 'direct', model: 'no', script: 'no' },
  { group: 'MCP', tools: ['the default', ''], exposure: 'codemode', model: 'no', script: 'yes' },
  { group: 'MCP', tools: ['', ''], exposure: 'deferred', model: 'later', script: 'yes' },
  { group: 'codemode', tools: ['itself', ''], exposure: 'model-only', model: 'yes', script: 'no' },
]

function ReachCell({ x, y, reach, mark }: { x: number; y: number; reach: Reach; mark: MarkName }) {
  if (reach === 'yes') return <Mark x={x - 14} y={y - 14} w={28} h={28} mark={mark} />
  if (reach === 'later') {
    return (
      <g>
        <rect
          x={x - 14}
          y={y - 14}
          width="28"
          height="28"
          rx="3"
          className="fig-axis"
          strokeDasharray="4 3"
        />
        <text x={x} y={y + 30} textAnchor="middle" style={TINY}>
          after tool_search
        </text>
      </g>
    )
  }
  return (
    <path
      className="ink-stroke"
      d={`M${x - 8} ${y - 8}L${x + 8} ${y + 8}M${x + 8} ${y - 8}L${x - 8} ${y + 8}`}
    />
  )
}

export function ScriptReach() {
  const colX = (index: number) => 150 + index * 90
  return (
    <Figure
      title="What the model sees, and what a script can call"
    >
      <svg
        className="pi-fig"
        viewBox="0 0 640 238"
        role="img"
        aria-label="Active built-in tools and active extension tools are declared to the model and callable from a script. Inactive tools such as grep, find and ls are neither. MCP tools with the default codemode exposure are not declared, but a script can call them. Deferred MCP tools are declared only after tool_search loads them, and a script can call them. The codemode tool is declared, but a script cannot call it."
      >
        {REACH.map((column, index) => (
          <g key={`${column.group}-${column.exposure}`}>
            <text className="fig-strong" x={colX(index)} y="18" textAnchor="middle" style={SMALL}>
              {column.group}
            </text>
            <text x={colX(index)} y="34" textAnchor="middle" style={TINY}>
              {column.tools[0]}
            </text>
            <text x={colX(index)} y="48" textAnchor="middle" style={TINY}>
              {column.tools[1]}
            </text>
            <text x={colX(index)} y="68" textAnchor="middle" style={MONO}>
              {column.exposure}
            </text>
            <ReachCell x={colX(index)} y={108} reach={column.model} mark="sand" />
            <ReachCell x={colX(index)} y={178} reach={column.script} mark="lilac" />
          </g>
        ))}
        <text x="10" y="68" style={TINY}>
          exposure
        </text>
        <text className="fig-strong" x="10" y="104" style={LABEL}>
          declared to
        </text>
        <text className="fig-strong" x="10" y="119" style={LABEL}>
          the model
        </text>
        <text className="fig-strong" x="10" y="174" style={LABEL}>
          callable from
        </text>
        <text className="fig-strong" x="10" y="189" style={LABEL}>
          a script
        </text>
        <path className="fig-grid-major" d="M10 80H630M10 143H630" />
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 6. store() and load() across branches (interactive)                 */
/* ------------------------------------------------------------------ */

export function StoreBranches() {
  const [branch, setBranch] = useState<'a' | 'b'>('a')
  const onA = branch === 'a'
  const dim = (on: boolean) => (on ? 1 : 0.3)

  return (
    <Figure
      title="One session with two branches. Each script reads the store of its own path."
      legend={[
        { label: 'script that succeeded', mark: 'lilac' },
        { label: 'script that failed', mark: 'rose' },
      ]}
      caption={
        <Controls label="next script runs on">
          <Pill on={onA} onClick={() => setBranch('a')}>
            branch A
          </Pill>
          <Pill on={!onA} onClick={() => setBranch('b')}>
            branch B
          </Pill>
        </Controls>
      }
    >
      <svg
        className="pi-fig"
        viewBox="0 0 640 250"
        role="img"
        aria-label={`A session starts with a task. A script stores cursor 1, and pi writes a codemode-store entry. The session then branches. On branch A a script stores cursor 2 and succeeds, so the next script loads 2. On branch B a script stores cursor 9 and then throws, so nothing is written, and the next script loads 1. The selected branch is ${onA ? 'A' : 'B'}.`}
      >
        <Box x={10} y={95} w={90} h={44} mark="sand" title="task" />
        <Box
          x={130}
          y={95}
          w={140}
          h={44}
          mark="lilac"
          title={<tspan style={MONO}>store("cursor", 1)</tspan>}
        />
        <text x="200" y="156" textAnchor="middle" style={TINY}>
          codemode-store entry
        </text>

        <g opacity={dim(onA)}>
          <text className="fig-strong" x="300" y="22" style={SMALL}>
            branch A
          </text>
          <Box
            x={300}
            y={30}
            w={140}
            h={44}
            mark="lilac"
            title={<tspan style={MONO}>store("cursor", 2)</tspan>}
          />
          <text x="370" y="90" textAnchor="middle" style={TINY}>
            codemode-store entry
          </text>
          <Box
            x={470}
            y={30}
            w={110}
            h={44}
            mark="sand"
            title={<tspan style={MONO}>load("cursor")</tspan>}
            ring={onA}
          />
          <text className="fig-num" x="596" y="58" style={NUM}>
            2
          </text>
        </g>

        <g opacity={dim(!onA)}>
          <text className="fig-strong" x="300" y="152" style={SMALL}>
            branch B
          </text>
          <Box
            x={300}
            y={160}
            w={140}
            h={44}
            mark="rose"
            title={<tspan style={MONO}>store("cursor", 9)</tspan>}
            sub="then throws"
          />
          <text x="370" y="220" textAnchor="middle" style={TINY}>
            nothing written
          </text>
          <Box
            x={470}
            y={160}
            w={110}
            h={44}
            mark="sand"
            title={<tspan style={MONO}>load("cursor")</tspan>}
            ring={!onA}
          />
          <text className="fig-num" x="596" y="188" style={NUM}>
            1
          </text>
        </g>

        <Arrow d="M102 117H126" />
        <Arrow d="M272 108C286 100 286 60 296 54" live={onA} faint={!onA} />
        <Arrow d="M272 126C286 134 286 176 296 182" live={!onA} faint={onA} />
        <Arrow d="M442 52H466" faint={!onA} />
        <Arrow d="M442 182H466" faint={onA} />
        <Status y={244}>
          {onA
            ? 'load() rebuilds the store from the entries on this path: 2.'
            : 'The failed script wrote nothing, so load() still sees 1.'}
        </Status>
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 7. Promise.all against Promise.allSettled (interactive)             */
/* ------------------------------------------------------------------ */

const PARALLEL = [
  { call: 'bash  sleep 0.15; echo a', fails: false },
  { call: 'bash  sleep 0.15; echo b', fails: false },
  { call: 'read  missing.txt', fails: true },
  { call: 'bash  sleep 0.15; echo c', fails: false },
]

export function ParallelFailure() {
  const [settled, setSettled] = useState(false)
  const start = 220
  const end = 560
  const cut = 234
  return (
    <Figure
      title="Four calls in parallel, one of them fails"
      legend={[{ label: 'call that failed', mark: 'rose' }]}
      caption={
        <Controls>
          <Pill on={!settled} onClick={() => setSettled(false)}>
            Promise.all
          </Pill>
          <Pill on={settled} onClick={() => setSettled(true)}>
            Promise.allSettled
          </Pill>
        </Controls>
      }
    >
      <svg
        className="pi-fig"
        viewBox="0 0 640 250"
        role="img"
        aria-label={
          settled
            ? 'With Promise.allSettled, the read of a missing file fails at once and the three bash commands run to the end. The script completes with fulfilled, fulfilled, rejected, fulfilled.'
            : 'With Promise.all, the read of a missing file fails at once, the script throws, and pi cancels the three bash commands that are still running. The error lists bash cancelled, bash cancelled, read error, bash cancelled.'
        }
      >
        {PARALLEL.map((row, index) => {
          const y = 24 + index * 40
          const runEnd = row.fails ? start + 10 : settled ? end : cut
          return (
            <g key={row.call}>
              <text x="10" y={y + 17} style={MONO} xmlSpace="preserve">
                {row.call}
              </text>
              {!row.fails && !settled ? (
                <rect
                  x={start}
                  y={y + 3}
                  width={end - start}
                  height={20}
                  rx="2"
                  className="fig-axis"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                  opacity="0.4"
                />
              ) : null}
              <Mark
                x={start}
                y={y + 3}
                w={runEnd - start}
                h={20}
                mark={row.fails ? 'rose' : 'sand'}
              />
              <text x={runEnd + 10} y={y + 17} style={SMALL}>
                {row.fails ? 'error' : settled ? 'ok' : 'cancelled'}
              </text>
            </g>
          )
        })}
        <path
          className="fig-axis"
          d={`M${settled ? end : cut} 18V184`}
          strokeDasharray="3 4"
        />
        <text
          className="fig-strong"
          x={settled ? end : cut}
          y="200"
          textAnchor={settled ? 'end' : 'start'}
          style={SMALL}
        >
          {settled ? 'the script returns' : 'the script throws'}
        </text>
        <text x="320" y="236" textAnchor="middle" style={MONO}>
          {settled
            ? 'fulfilled:a fulfilled:b rejected fulfilled:c'
            : 'bash (cancelled), bash (cancelled), read (error), bash (cancelled)'}
        </text>
      </svg>
    </Figure>
  )
}
