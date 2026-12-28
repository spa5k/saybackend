import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'

import { Figure, HandNote, LINES, MARKS } from '@/components/paper/Figure'
import type { MarkName } from '@/components/paper/Figure'

import './claude-code.css'

/*
 * Figures for "How Code Mode works in Claude Code". As in part 1, a figure
 * is sand with one accent, and never one tint inside another:
 *   sand   everything else: the model, the tools, Code Mode off
 *   lilac  the REPL script, its turns, and Code Mode on
 *   amber  the checks every call goes through, or the code line that runs now
 *   rose   a refused call or a stopped script
 * The vm context is an ink wall, as the sandbox is in part 1.
 */

const INK = 'var(--ink)'

function reducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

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
  className,
}: {
  x: number
  y: number
  children: ReactNode
  size?: number
  anchor?: 'start' | 'middle' | 'end'
  bold?: boolean
  mono?: boolean
  muted?: boolean
  className?: string
}) {
  const style: CSSProperties = {
    fill: muted ? 'var(--muted)' : INK,
    fontSize: size,
    fontWeight: bold ? 600 : undefined,
    fontFamily: mono ? 'var(--font-mono)' : undefined,
  }
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      style={style}
      className={className}
      xmlSpace="preserve"
    >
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

function Arrow({ d, dashed = false }: { d: string; dashed?: boolean }) {
  return (
    <path
      className="ink-stroke"
      markerEnd="url(#pp-ink-arrow)"
      strokeDasharray={dashed ? '5 5' : undefined}
      d={d}
    />
  )
}

function Outline({
  x,
  y,
  w,
  h,
  dashed = true,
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
      rx="8"
      strokeDasharray={dashed ? '5 5' : undefined}
    />
  )
}

/** A wash panel of source code. Active lines get a marker under them. */
function CodeLines({
  x,
  y,
  w,
  lines,
  active = [],
  mark = 'lilac',
  size = 11.5,
  lineHeight = 20,
}: {
  x: number
  y: number
  w: number
  lines: Array<string>
  active?: Array<number>
  mark?: MarkName
  size?: number
  lineHeight?: number
}) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={lines.length * lineHeight + 14}
        rx="8"
        style={{ fill: 'var(--wash)' }}
      />
      {lines.map((line, index) => {
        const top = y + 7 + index * lineHeight
        return (
          <g key={`${index}-${line}`}>
            <Mark
              x={x + 8}
              y={top}
              w={w - 16}
              h={lineHeight - 2}
              mark={mark}
              opacity={active.includes(index) ? 0.9 : 0}
            />
            <T x={x + 14} y={top + lineHeight - 6} size={size} mono>
              {line}
            </T>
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
    step: Math.min(step, count - 1),
    go: (next: number) => {
      setPlaying(false)
      setStep(Math.max(0, Math.min(count - 1, next)))
    },
    replay: () => {
      setStep(0)
      setPlaying(!reducedMotion())
    },
  }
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
    <span className="paper-widget cc-controls">
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          className={item.active ? 'is-active' : undefined}
          aria-pressed={item.active === undefined ? undefined : item.active}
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
/* The Claude Code mark                                                */
/* ------------------------------------------------------------------ */

/** The Claude spark, path for path from https://claude.com/favicon.svg. */
const CLAUDE_SPARK =
  'M52.4285 162.873L98.7844 136.879L99.5485 134.602L98.7844 133.334H96.4921L88.7237 132.862L62.2346 132.153L39.3113 131.207L17.0249 130.026L11.4214 128.844L6.2 121.873L6.7094 118.447L11.4214 115.257L18.171 115.847L33.0711 116.911L55.485 118.447L71.6586 119.392L95.728 121.873H99.5485L100.058 120.337L98.7844 119.392L97.7656 118.447L74.5877 102.732L49.4995 86.1905L36.3823 76.62L29.3779 71.7757L25.8121 67.2858L24.2839 57.3608L30.6515 50.2716L39.3113 50.8623L41.4763 51.4531L50.2636 58.1879L68.9842 72.7209L93.4357 90.6804L97.0015 93.6343L98.4374 92.6652L98.6571 91.9801L97.0015 89.2625L83.757 65.2772L69.621 40.8192L63.2534 30.6579L61.5978 24.632C60.9565 22.1032 60.579 20.0111 60.579 17.4246L67.8381 7.49965L71.9133 6.19995L81.7193 7.49965L85.7946 11.0443L91.9074 24.9865L101.714 46.8451L116.996 76.62L121.453 85.4816L123.873 93.6343L124.764 96.1155H126.292V94.6976L127.566 77.9197L129.858 57.3608L132.15 30.8942L132.915 23.4505L136.608 14.4708L143.994 9.62643L149.725 12.344L154.437 19.0788L153.8 23.4505L150.998 41.6463L145.522 70.1215L141.957 89.2625H143.994L146.414 86.7813L156.093 74.0206L172.266 53.698L179.398 45.6635L187.803 36.802L193.152 32.5484H203.34L210.726 43.6549L207.415 55.1159L196.972 68.3492L188.312 79.5739L175.896 96.2095L168.191 109.585L168.882 110.689L170.738 110.53L198.755 104.504L213.91 101.787L231.994 98.7149L240.144 102.496L241.036 106.395L237.852 114.311L218.495 119.037L195.826 123.645L162.07 131.592L161.696 131.893L162.137 132.547L177.36 133.925L183.855 134.279H199.774L229.447 136.524L237.215 141.605L241.8 147.867L241.036 152.711L229.065 158.737L213.019 154.956L175.45 145.977L162.587 142.787H160.805V143.85L171.502 154.366L191.242 172.089L215.82 195.011L217.094 200.682L213.91 205.172L210.599 204.699L188.949 188.394L180.544 181.069L161.696 165.118H160.422V166.772L164.752 173.152L187.803 207.771L188.949 218.405L187.294 221.832L181.308 223.959L174.813 222.777L161.187 203.754L147.305 182.486L136.098 163.345L134.745 164.2L128.075 235.42L125.019 239.082L117.887 241.8L111.902 237.31L108.718 229.984L111.902 215.452L115.722 196.547L118.779 181.541L121.58 162.873L123.291 156.636L123.14 156.219L121.773 156.449L107.699 175.752L86.304 204.699L69.3663 222.777L65.291 224.431L58.2867 220.768L58.9235 214.27L62.8713 208.48L86.304 178.705L100.44 160.155L109.551 149.507L109.462 147.967L108.959 147.924L46.6977 188.512L35.6182 189.93L30.7788 185.44L31.4156 178.115L33.7079 175.752L52.4285 162.873Z'

/** The Claude Code mark in its terracotta, sized for use inside an SVG. */
function ClaudeCodeMark({
  x,
  y,
  size,
}: {
  x: number
  y: number
  size: number
}) {
  return (
    <svg
      className="cc-logo"
      x={x}
      y={y}
      width={size}
      height={size}
      viewBox="0 0 248 248"
      aria-hidden="true"
    >
      <path fill="#D97757" d={CLAUDE_SPARK} />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* 1. The tool list becomes one definition                             */
/* ------------------------------------------------------------------ */

// Characters of the REPL description in 2.1.333, by part. Drawn to scale.
const REPL_PARTS = { prose: 4561, helpers: 8931, tools: 16740 }

/** Code Mode off: a list of tool definitions. On: one REPL definition that holds them as types. */
export function ReplDefinition() {
  const total = REPL_PARTS.prose + REPL_PARTS.helpers + REPL_PARTS.tools
  const height = 196
  const prose = Math.round((REPL_PARTS.prose / total) * height)
  const helpers = Math.round((REPL_PARTS.helpers / total) * height)
  const tools = height - prose - helpers
  const top = 92
  const rows = ['Bash', 'Read', 'Edit', 'Write', 'Agent', 'ToolSearch']

  return (
    <Figure
      title="What the model gets as tools"
      legend={[{ label: 'the tools, as TypeScript', mark: 'lilac' }]}
      caption="The three parts of the REPL description are drawn to scale."
    >
      <svg
        viewBox="0 0 640 330"
        role="img"
        aria-label="With Code Mode off, the model gets one definition per tool: Bash, Read, Edit, Write, Agent, ToolSearch and ten more. With Code Mode on, it gets one tool, REPL, whose input is code, description and timeout. Its description has three parts: short rules about the sealed context and the cost of a call, the declarations of helper functions such as $, file, edit and searchTools, and the largest part, an interface Tools that writes every tool as a typed function."
      >
        <T x={20} y={26} bold size={13}>
          Code Mode off
        </T>
        <T x={20} y={44} muted>
          a definition for each tool
        </T>
        {rows.map((name, index) => (
          <g key={name}>
            <Mark x={20} y={62 + index * 30} w={196} h={22} mark="sand" />
            <T x={30} y={77 + index * 30} mono size={11.5}>
              {name}
            </T>
          </g>
        ))}
        <T x={20} y={258} muted>
          and 10 more
        </T>

        <Arrow d="M232 172H282" />

        <T x={300} y={26} bold size={13}>
          Code Mode on
        </T>
        <T x={300} y={44} muted>
          one tool, REPL
        </T>
        <T x={300} y={68} mono size={11.5}>
          {'input: { code, description, timeout? }'}
        </T>
        <T x={300} y={86} muted>
          description:
        </T>

        <Mark x={300} y={top} w={320} h={prose - 2} mark="sand" />
        <T x={310} y={top + prose / 2 + 3}>
          rules: one tool, a sealed context, the cost of a call
        </T>

        <Mark x={300} y={top + prose} w={320} h={helpers - 2} mark="sand" />
        <T x={310} y={top + prose + 20} bold>
          helper declarations
        </T>
        <T x={310} y={top + prose + 38} mono size={11}>
          $ · file · edit · write · log · searchTools
        </T>

        <Mark x={300} y={top + prose + helpers} w={320} h={tools} mark="lilac" />
        <T x={310} y={top + prose + helpers + 22} bold>
          interface Tools
        </T>
        <T x={310} y={top + prose + helpers + 40}>
          every tool of the session as a typed function
        </T>
        <T x={310} y={top + prose + helpers + 62} mono size={11}>
          {'Bash(input: { command: string, … })'}
        </T>
        <T x={310} y={top + prose + helpers + 80} mono size={11}>
          {'mcp__server__tool(input: { … })'}
        </T>

        <HandNote
          x={460}
          y={318}
          text="same tools, now typed"
          rotate={-2}
          anchor="middle"
        />
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 2. Where a script runs                                              */
/* ------------------------------------------------------------------ */

const GONE: Array<[string, number, number]> = [
  ['eval', 196, 238],
  ['new Function', 240, 238],
  ['import', 340, 238],
  ['require', 396, 238],
  ['process', 196, 262],
  ['WebAssembly', 262, 262],
  ['ShadowRealm', 360, 262],
]

/** The vm context inside the Claude Code process, and the one way out of it. */
export function SealedRealm() {
  return (
    <Figure
      bleed
      title="Where a REPL script runs"
      legend={[{ label: 'checks on every call', mark: 'amber' }]}
      caption="Struck out: globals that do not exist in the context, or that throw. The shell sandbox setting covers only what Bash runs."
    >
      <svg
        viewBox="0 0 760 400"
        role="img"
        aria-label="The model sends a script in a REPL call. The script runs inside the Claude Code process, in one node:vm context that stays between scripts. eval, new Function, import, require, process, WebAssembly and ShadowRealm are not available there. The only way out is the tool globals: each call passes the hooks and the permission rules under its own tool name, then reaches Bash, the file tools, web fetch or an MCP server. The return value and the log lines go back to the model."
      >
        <Mark x={10} y={166} w={110} h={52} mark="sand" />
        <T x={65} y={197} anchor="middle" bold size={13}>
          model
        </T>
        <T x={14} y={152} muted>
          script
        </T>
        <T x={14} y={240} muted>
          result, logs
        </T>
        <Arrow d="M122 180H178" />
        <Arrow d="M178 204H124" />

        <Outline x={150} y={22} w={600} h={346} />
        <ClaudeCodeMark x={164} y={32} size={18} />
        <T x={190} y={46} bold size={13}>
          Claude Code process
        </T>

        <Outline x={180} y={64} w={290} h={284} dashed={false} />
        <T x={196} y={90} bold size={13}>
          node:vm context
        </T>
        <T x={196} y={107}>
          one per session, kept between scripts
        </T>
        <CodeLines
          x={190}
          y={118}
          w={270}
          size={11}
          lineHeight={19}
          lines={[
            'const d = await $`git diff --stat`',
            'await tools.mcp__mock__get_order({id})',
            'await edit("a.ts", "old", "new")',
            'self.log(preview(d))',
          ]}
        />
        <T x={196} y={220} bold>
          not in the context
        </T>
        {GONE.map(([word, x, y]) => {
          const width = word.length * 6.6
          return (
            <g key={word}>
              <T x={x} y={y} mono size={11}>
                {word}
              </T>
              <path
                className="cc-strike"
                d={`M${x - 2} ${y - 4}L${x + width + 2} ${y - 3}`}
              />
            </g>
          )
        })}
        <T x={196} y={300}>
          built-ins frozen, so a script cannot patch them
        </T>
        <T x={196} y={318}>
          values copied when they cross the edge
        </T>

        <Arrow d="M472 140H500" />
        <Arrow d="M472 206H500" />
        <Arrow d="M472 272H500" />

        <Mark x={502} y={64} w={104} h={284} mark="amber" />
        <T x={554} y={150} anchor="middle" bold>
          hooks
        </T>
        <T x={554} y={180} anchor="middle" bold>
          permission
        </T>
        <T x={554} y={196} anchor="middle" bold>
          rules
        </T>
        <T x={554} y={240} anchor="middle" size={11}>
          each call,
        </T>
        <T x={554} y={255} anchor="middle" size={11}>
          under its own
        </T>
        <T x={554} y={270} anchor="middle" size={11}>
          tool name
        </T>

        <Arrow d="M608 110H630" />
        <Arrow d="M608 206H630" />
        <Arrow d="M608 300H630" />

        <Mark x={632} y={80} w={108} h={60} mark="sand" />
        <T x={686} y={106} anchor="middle" bold>
          Bash
        </T>
        <T x={686} y={124} anchor="middle" size={11}>
          shell sandbox
        </T>
        <Mark x={632} y={176} w={108} h={60} mark="sand" />
        <T x={686} y={202} anchor="middle" bold>
          Read, Edit,
        </T>
        <T x={686} y={220} anchor="middle" bold>
          Write, fetch
        </T>
        <Mark x={632} y={270} w={108} h={60} mark="sand" />
        <T x={686} y={296} anchor="middle" bold>
          MCP
        </T>
        <T x={686} y={314} anchor="middle" bold>
          servers
        </T>

        <HandNote
          x={554}
          y={392}
          text="the only way out"
          rotate={-2}
          anchor="middle"
        />
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 3. One script, three calls, one deny rule (stepper)                 */
/* ------------------------------------------------------------------ */

const GATE_STEPS = ['the script', 'echo one', 'touch', 'echo two', 'result']

const GATE_SEEN = [
  'REPL { code: "const one = …" }',
  'Bash { command: "echo one" }',
  'Bash { command: "touch denied.txt" }',
  'Bash { command: "echo two" }',
]

/** Each call a script makes goes through the hook and the rules on its own. */
export function CallGate() {
  const { ref, step, go, replay } = useSteps(GATE_STEPS.length, 1700)
  const denied = step === 2
  const done = step === 4
  const ruleText = [
    'REPL: allowed',
    'Bash(echo *): allowed',
    'deny: Bash(touch *)',
    'Bash(echo *): allowed',
    '',
  ][step]
  const outcome = [
    'the script starts',
    'runs → "one"',
    'refused, script goes on',
    'runs → "two"',
    'value goes to the model',
  ][step]
  const values = [
    'one: "one",',
    'touch: { exitCode: 1, error: "Permission',
    '  denied for Bash: …touch denied.txt…" },',
    'three: "two",',
  ]
  const shown = [step >= 1, step >= 2, step >= 2, step >= 3]

  return (
    <Figure
      title='One script, three shell commands, and a deny rule for "touch"'
      legend={[
        { label: 'the line that runs now', mark: 'amber' },
        { label: 'refused', mark: 'rose' },
      ]}
      caption={
        <Pills
          items={[
            ...GATE_STEPS.map((label, index) => ({
              label: `${index + 1}. ${label}`,
              active: index === step,
              onClick: () => go(index),
            })),
            { label: 'Replay', onClick: replay },
          ]}
        />
      }
    >
      <svg
        ref={ref}
        className="cc-fig"
        viewBox="0 0 640 380"
        role="img"
        aria-label="A REPL script runs echo one, touch denied.txt and echo two with the $ helper. The settings deny Bash(touch *). The PreToolUse hook first sees the REPL call with the whole script, then each of the three Bash calls under the name Bash. The rules allow both echo calls and refuse the touch call. The script gets an exitCode of 1 and the permission error as a value, goes on, and returns one, the refused touch and two to the model. The file is not created."
      >
        <CodeLines
          x={10}
          y={6}
          w={620}
          mark="amber"
          active={done ? [4] : ([[0, 1, 2, 3], [0], [1], [2]][step] ?? [])}
          lines={[
            'const one = await $`echo one`.nothrow()',
            'const two = await $`touch denied.txt`.nothrow()',
            'const three = await $`echo two`.nothrow()',
            '({ one, touch: two, three })',
          ]}
        />

        <T x={20} y={118} muted>
          {done ? 'the model reads:' : 'the hook sees:'}
        </T>
        <T x={120} y={118} mono size={11.5}>
          {done
            ? 'the returned object, and a <refused> block'
            : GATE_SEEN[step]}
        </T>

        <path className={`cc-path${done ? '' : ' is-live'}`} d="M190 160H232" />
        <path className={`cc-path${done ? '' : ' is-live'}`} d="M412 160H452" />

        <Mark x={20} y={136} w={170} h={48} mark="sand" />
        <T x={105} y={157} anchor="middle" bold>
          PreToolUse hook
        </T>
        <T x={105} y={174} anchor="middle" size={11}>
          {done ? 'saw 4 calls' : 'logs the call'}
        </T>

        <Mark x={232} y={136} w={180} h={48} mark="sand" />
        <T x={322} y={157} anchor="middle" bold>
          permission rules
        </T>
        <T x={322} y={174} anchor="middle" size={11} mono>
          {ruleText}
        </T>

        <Mark
          x={452}
          y={136}
          w={168}
          h={48}
          mark={denied ? 'rose' : 'sand'}
        />
        <T x={536} y={165} anchor="middle" bold>
          {outcome}
        </T>

        <T x={20} y={216} bold>
          hook log
        </T>
        <rect
          x={20}
          y={224}
          width={270}
          height={104}
          rx="8"
          style={{ fill: 'var(--wash)' }}
        />
        {[
          'REPL',
          'Bash  echo one',
          'Bash  touch denied.txt',
          'Bash  echo two',
        ].map((entry, index) => (
          <T key={entry} x={32} y={246 + index * 22} mono size={11.5}>
            {index <= Math.min(step, 3) ? entry : ''}
          </T>
        ))}

        <T x={310} y={216} bold>
          value in the script
        </T>
        <rect
          x={310}
          y={224}
          width={310}
          height={104}
          rx="8"
          style={{ fill: 'var(--wash)' }}
        />
        {values.map((line, index) => (
          <g key={line}>
            {index === 1 && shown[1] ? (
              <Mark x={316} y={252} w={298} h={42} mark="rose" opacity={0.75} />
            ) : null}
            <T x={322} y={246 + index * 22} mono size={11}>
              {shown[index] ? line : ''}
            </T>
          </g>
        ))}

        <T x={320} y={360} anchor="middle" bold size={13}>
          {
            [
              'The hook first sees the REPL call, with the whole script.',
              'Each call reaches the hook again, under its own tool name.',
              'The rule refuses touch. The script gets the error as a value.',
              'The script goes on. denied.txt was never created.',
              'One REPL call made three checked calls. One was refused.',
            ][step]
          }
        </T>
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 4. Turns, and the step budget                                       */
/* ------------------------------------------------------------------ */

/** A script runs in turns between tool results. Each turn has its own budget. */
export function TurnBudget() {
  const turns: Array<[number, number, number]> = [
    // x, width, share of the step budget used
    [20, 70, 0.08],
    [220, 44, 0.05],
    [404, 54, 0.06],
  ]
  const waits: Array<[number, number]> = [
    [94, 122],
    [268, 132],
  ]
  return (
    <Figure
      title="A script runs in turns, and every turn has its own step budget"
      legend={[
        { label: 'a turn: script code runs', mark: 'lilac' },
        { label: 'steps used of the budget', mark: 'sand' },
        { label: 'stopped', mark: 'rose' },
      ]}
      caption="A step is one pass through a loop or one call of a function. Time spent inside a tool call counts toward no budget."
    >
      <svg
        viewBox="0 0 640 270"
        role="img"
        aria-label="Top: a script that calls tools runs as three short turns. Between them, tool calls run and nothing is counted. Each turn starts with a fresh step budget and a fresh clock, and uses a small part of it. Bottom: while (true) { i++ } never awaits, so it is one turn. Its step meter fills, and Claude Code stops it at 300,000,000 steps with a RangeError, in under a second."
      >
        <T x={20} y={24} bold>
          a script that awaits tools
        </T>
        {turns.map(([x, w, used]) => (
          <g key={x}>
            <Mark x={x} y={36} w={w} h={30} mark="lilac" />
            <rect
              x={x}
              y={72}
              width={w}
              height={6}
              rx="3"
              style={{ fill: 'var(--wash)' }}
            />
            <Mark x={x} y={72} w={Math.max(4, w * used)} h={6} mark="sand" />
          </g>
        ))}
        {waits.map(([x, w]) => (
          <g key={x}>
            <Outline x={x} y={40} w={w} h={22} />
            <T x={x + w / 2} y={55} anchor="middle" size={11}>
              tool call runs
            </T>
          </g>
        ))}
        <T x={480} y={50}>
          a tool result starts
        </T>
        <T x={480} y={66}>
          a new turn: new budget,
        </T>
        <T x={480} y={82}>
          new clock
        </T>

        <T x={20} y={132} bold mono size={12}>
          {'while (true) { i++ }'}
        </T>
        <Mark x={20} y={144} w={520} h={30} mark="lilac" />
        <rect
          x={20}
          y={180}
          width={520}
          height={6}
          rx="3"
          style={{ fill: 'var(--wash)' }}
        />
        <Mark x={20} y={180} w={520} h={6} mark="sand" />
        <Mark x={546} y={144} w={74} h={42} mark="rose" />
        <T x={583} y={169} anchor="middle" bold>
          stopped
        </T>
        <T x={20} y={210} mono size={11}>
          RangeError: REPL: a turn ran 300000000 steps, its budget …
        </T>

        <path className="fig-axis" d="M20 236H620" />
        <T x={620} y={254} anchor="end" muted>
          time
        </T>
        <HandNote
          x={583}
          y={214}
          text="under a second"
          rotate={-2}
          anchor="middle"
        />
      </svg>
    </Figure>
  )
}

/* ------------------------------------------------------------------ */
/* 5. The ten-call chain, request by request (stepper)                 */
/* ------------------------------------------------------------------ */

// The median run of three per setting, Haiku 5.5. Input = uncached + cache writes + cache reads.
const CHAIN = [
  'O-1',
  'O-7',
  'O-3',
  'O-10',
  'O-4',
  'O-9',
  'O-2',
  'O-8',
  'O-5',
  'O-6',
]
const OFF_INPUT = [
  37941, 38194, 39090, 39979, 40866, 41750, 42645, 43545, 44442, 45347, 46248,
  47119,
]
const OFF_LABEL = ['search', ...CHAIN, 'answer']
const ON_INPUT = [21611, 23117, 32133]
const ON_LABEL = ['search', 'script', 'answer']

type Mode = 'off' | 'on'

function format(value: number) {
  return value.toLocaleString('en-US')
}

/** The same ten dependent MCP calls with Code Mode off and on. */
export function ChainRun() {
  const [mode, setMode] = useState<Mode>('on')
  const input = mode === 'off' ? OFF_INPUT : ON_INPUT
  const labels = mode === 'off' ? OFF_LABEL : ON_LABEL
  const { ref, step, go, replay } = useSteps(
    input.length,
    mode === 'off' ? 750 : 1500,
  )
  const mark: MarkName = mode === 'off' ? 'sand' : 'lilac'
  const read = input.slice(0, step + 1).reduce((sum, value) => sum + value, 0)
  const calls = mode === 'off' ? Math.min(10, step) : step >= 1 ? 10 : 0
  const scale = 190 / 48000
  const base = 300
  const slot = (index: number) => 208 + index * 45
  const dotX = (index: number) => 228 + index * 52

  const status =
    mode === 'off'
      ? step === 0
        ? 'Request 1 loads the get_order tool with ToolSearch.'
        : step <= 10
          ? `Request ${step + 1} reads the whole conversation again, then asks for ${CHAIN[step - 1]}.`
          : 'Request 12 reads it all once more and answers.'
      : step === 0
        ? 'Request 1 runs a short script that finds the tool with searchTools.'
        : step === 1
          ? 'Request 2 writes one loop. All ten calls run inside the script.'
          : 'Request 3 reads the logged orders and answers.'

  return (
    <Figure
      bleed
      title="Ten dependent MCP calls: model requests and input tokens"
      legend={[
        { label: 'Code Mode off', mark: 'sand' },
        { label: 'Code Mode on', mark: 'lilac' },
      ]}
      caption={
        <>
          <Pills
            items={[
              {
                label: 'Code Mode off',
                active: mode === 'off',
                onClick: () => {
                  setMode('off')
                  replay()
                },
              },
              {
                label: 'Code Mode on',
                active: mode === 'on',
                onClick: () => {
                  setMode('on')
                  replay()
                },
              },
            ]}
          />
          <Pills
            items={[
              {
                label: 'Back',
                disabled: step === 0,
                onClick: () => go(step - 1),
              },
              {
                label: 'Next request',
                disabled: step === input.length - 1,
                onClick: () => go(step + 1),
              },
              { label: 'Replay', onClick: replay },
            ]}
          />
          <span className="fig-caption-after">
            The median run of three for each setting, Haiku 5.5. Input counts
            uncached tokens, cache writes and cache reads.
          </span>
        </>
      }
    >
      <svg
        ref={ref}
        className="cc-fig"
        viewBox="0 0 760 350"
        role="img"
        aria-label="An MCP chain of ten orders, O-1, O-7, O-3, O-10, O-4, O-9, O-2, O-8, O-5 and O-6, where each order names the next. With Code Mode off, Claude made 12 model requests: one tool search, one per order and one answer. Each request read the whole conversation again, from 37,941 input tokens to 47,119, 507,166 in total. With Code Mode on, Claude made 3 requests: a search script, one script that ran all ten calls in a loop, and the answer, 76,861 input tokens in total."
      >
        <T x={20} y={34} bold>
          the chain
        </T>
        {CHAIN.map((id, index) => {
          const x = dotX(index)
          const done = index < calls
          return (
            <g key={id}>
              {index > 0 ? (
                <path
                  d={`M${x - 42} 30H${x - 10}`}
                  stroke={LINES.sand}
                  strokeWidth="1.4"
                />
              ) : null}
              <circle
                cx={x}
                cy={30}
                r={9}
                filter="url(#pp-marker)"
                style={{ fill: done ? MARKS.sand : 'var(--wash)' }}
              />
              <circle
                cx={x}
                cy={30}
                r={9}
                fill="none"
                stroke={done ? 'var(--ink)' : 'var(--line)'}
                strokeWidth="1.2"
              />
              <T x={x} y={56} anchor="middle" size={11} mono>
                {id}
              </T>
            </g>
          )
        })}

        <T x={20} y={104} muted>
          model requests
        </T>
        <T x={20} y={140} className="fig-num">
          <tspan style={{ fontSize: 34 }}>{step + 1}</tspan>
          <tspan style={{ fontSize: 15 }}> of {input.length}</tspan>
        </T>
        <T x={20} y={182} muted>
          input read so far
        </T>
        <T x={20} y={210} className="fig-num">
          <tspan style={{ fontSize: 22 }}>{format(read)}</tspan>
        </T>
        <T x={20} y={250} muted>
          orders fetched
        </T>
        <T x={20} y={276} className="fig-num">
          <tspan style={{ fontSize: 22 }}>{calls}</tspan>
        </T>

        {input.map((value, index) => {
          const h = value * scale
          const x = slot(index)
          const on = index <= step
          return (
            <g key={`${mode}-${index}`} opacity={on ? 1 : 0.18}>
              <Mark x={x} y={base - h} w={36} h={h} mark={mark} />
              <T x={x + 18} y={base + 16} anchor="middle" size={10.5} mono>
                {labels[index]}
              </T>
            </g>
          )
        })}
        <path className="fig-axis" d={`M200 ${base}H750`} />

        {mode === 'on' && step === 1 ? (
          <path
            className="cc-path is-live"
            d={`M${slot(1) + 18} ${base - ON_INPUT[1] * scale - 6}C${slot(1) + 40} 120 ${dotX(4)} 110 ${dotX(4)} 44`}
          />
        ) : null}
        {mode === 'off' && step >= 1 && step <= 10 ? (
          <path
            className="cc-path is-live"
            d={`M${slot(step) + 18} ${base - OFF_INPUT[step] * scale - 6}L${dotX(step - 1)} 44`}
          />
        ) : null}

        {mode === 'on' && step >= 1 ? (
          <T x={slot(1) + 60} y={140} size={11}>
            all ten calls ran in 342 ms
          </T>
        ) : null}

        <T x={475} y={340} anchor="middle" bold size={13}>
          {status}
        </T>
      </svg>
    </Figure>
  )
}
