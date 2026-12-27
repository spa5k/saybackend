import { BeforeAfterBars } from '@/components/paper/BeforeAfterBars'
import { Chain } from '@/components/paper/Chain'
import { LineFigure } from '@/components/paper/LineFigure'
import { RankBars } from '@/components/paper/RankBars'

/*
 * Figures for the Qwen4 Metal engine post.
 *   lilac  this engine (q4), or the engine after the deep-context work
 *   sand   mlx-lm and llama.cpp, or the engine before that work
 *   amber  the blocks that need an exact score
 *   sage   the recurrent layers
 *
 * All numbers: Qwen4-35B-A3B at 4 bits, greedy decoding, one MacBook Pro
 * (M5 Pro, 64 GB), December 2026. The three-engine runs and the depth runs
 * were made while the machine was in other use, each pair back to back.
 */

const thousands = (value: number) => (value === 0 ? '0' : `${value / 1000}k`)

const ENGINES = [
  { label: 'q4 (this engine)', mark: 'lilac' },
  { label: 'mlx-lm and llama.cpp', mark: 'sand' },
] as const

/* ------------------------------------------------------------------ */
/* Three engines                                                       */
/* ------------------------------------------------------------------ */

export function GenerationAt100k() {
  return (
    <RankBars
      title="Generating with 100,000 tokens of chat history"
      unit="tokens per second"
      legend={[...ENGINES]}
      rows={[
        { label: 'q4', value: 81.5, mark: 'lilac', note: '1.9× either one' },
        { label: 'mlx-lm', value: 41.9 },
        { label: 'llama.cpp', value: 41.8 },
      ]}
      caption="256 generated tokens after a ~700-token message. q4 is the median of three runs; the other two ran once."
    />
  )
}

export function GenerationShortPrompt() {
  return (
    <RankBars
      title="Generating after a 70-token prompt"
      unit="tokens per second"
      legend={[...ENGINES]}
      rows={[
        { label: 'q4', value: 87.7, mark: 'lilac' },
        { label: 'mlx-lm', value: 57.0 },
        { label: 'llama.cpp', value: 48.9 },
      ]}
      caption="256 generated tokens, median of three trials for each engine."
    />
  )
}

export function NextMessageWait() {
  return (
    <RankBars
      title="A new ~700-token message in a 100k-token chat"
      unit="seconds to the first token"
      legend={[...ENGINES]}
      rows={[
        { label: 'q4', value: 0.55, mark: 'lilac' },
        { label: 'mlx-lm', value: 0.78 },
        { label: 'llama.cpp', value: 1.06 },
      ]}
      caption="The history is already cached by each engine, so only the new message is processed."
    />
  )
}

export function ColdReadWait() {
  return (
    <RankBars
      title="Reading a 100k-token history from scratch"
      unit="seconds to the first token"
      legend={[...ENGINES]}
      rows={[
        { label: 'q4', value: 62, mark: 'lilac' },
        { label: 'mlx-lm', value: 79 },
        { label: 'llama.cpp', value: 121 },
      ]}
      caption="99,441 prompt tokens. All three engines then answered with the 8 codes planted in the history."
    />
  )
}

/* ------------------------------------------------------------------ */
/* One chat, grown from empty to 248k tokens                            */
/* ------------------------------------------------------------------ */

const SOAK_GENERATION: Array<[number, number]> = [
  [26862, 93.8],
  [52409, 93.4],
  [78147, 92.7],
  [105381, 92.4],
  [133676, 91.7],
  [163273, 90.7],
  [190258, 90.6],
  [216380, 90.4],
  [245437, 90.0],
  [247661, 89.6],
]

export function OneLongChat() {
  return (
    <LineFigure
      title="Generation speed as one chat grows to 248,000 tokens"
      description="Generation speed in one chat of 327 turns falls from 93.8 tokens per second at 27,000 tokens of history to 89.6 at 248,000."
      series={[
        {
          name: 'tokens per second, median of each stage',
          mark: 'lilac',
          points: SOAK_GENERATION,
          endLabel: '89.6',
        },
      ]}
      xTicks={[0, 50000, 100000, 150000, 200000, 250000]}
      yTicks={[0, 25, 50, 75, 100]}
      xFormat={thousands}
      xLabel="tokens already in the chat"
      caption="327 turns in 10 stages. Each stage is a new process that loads the saved session. The model recalled 14 of 14 planted facts at the end."
    />
  )
}

/* ------------------------------------------------------------------ */
/* Before and after the deep-context work                               */
/* ------------------------------------------------------------------ */

export function TurnSpeedByDepth() {
  return (
    <LineFigure
      title="Reading a new ~700-token message, by chat length"
      description="Before the work, a 700-token message was read at 1,036 tokens per second in a 52,000-token chat and 662 in a 248,000-token chat. After it, at 1,392 and 1,257."
      series={[
        {
          name: 'after',
          mark: 'lilac',
          points: [
            [52883, 1392],
            [100241, 1352],
            [248529, 1257],
          ],
          endLabel: '1,257',
        },
        {
          name: 'before',
          mark: 'sand',
          dashed: true,
          points: [
            [52883, 1036],
            [100241, 906],
            [248529, 662],
          ],
          endLabel: '662',
        },
      ]}
      xTicks={[0, 50000, 100000, 150000, 200000, 250000]}
      yTicks={[0, 400, 800, 1200, 1600]}
      xFormat={thousands}
      yFormat={(value) => value.toLocaleString('en-US')}
      xLabel="tokens already in the chat"
      notes={[{ x: 248529, y: 1257, text: '1.9× at 248k', dx: -150, dy: -46 }]}
      caption="Tokens per second up to the first token of the reply. Both builds ran back to back, twice."
    />
  )
}

export function GenerationByDepth() {
  return (
    <LineFigure
      title="Generating the reply, by chat length"
      description="Before the work, generation ran at 79.0 tokens per second in a 52,000-token chat and 69.4 in a 248,000-token chat. After it, at 83.2 and 80.9."
      series={[
        {
          name: 'after',
          mark: 'lilac',
          points: [
            [52883, 83.2],
            [100241, 82.6],
            [248529, 80.9],
          ],
          endLabel: '80.9',
        },
        {
          name: 'before',
          mark: 'sand',
          dashed: true,
          points: [
            [52883, 79.0],
            [100241, 74.7],
            [248529, 69.4],
          ],
          endLabel: '69.4',
        },
      ]}
      xTicks={[0, 50000, 100000, 150000, 200000, 250000]}
      yTicks={[0, 25, 50, 75, 100]}
      xFormat={thousands}
      xLabel="tokens already in the chat"
      caption="Tokens per second, 256 generated tokens. The output is bitwise identical in both builds."
    />
  )
}

export function MemoryGrowth() {
  return (
    <LineFigure
      title="Peak memory as one chat grows, without the 20 GB of weights"
      description="Peak memory of the attention caches as a chat grows to 248,000 tokens. Before the work it peaked at 33.3 GB when the cache grew past 128,000 tokens and settled at 24.9 GB. After it, 22.4 GB and 19.8 GB."
      series={[
        {
          name: 'after',
          mark: 'lilac',
          points: [
            [26862, 4.3],
            [52409, 7.1],
            [78147, 11.9],
            [105381, 11.1],
            [133676, 22.4],
            [163273, 21.6],
            [190258, 21.2],
            [216380, 19.7],
            [245437, 20.5],
            [247661, 19.8],
          ],
          endLabel: '19.8 GB',
        },
        {
          name: 'before',
          mark: 'sand',
          dashed: true,
          points: [
            [26862, 5.2],
            [52246, 8.7],
            [77652, 17.0],
            [104621, 13.8],
            [132547, 33.3],
            [161877, 26.6],
            [188139, 26.1],
            [213908, 25.0],
            [242412, 25.8],
            [247842, 24.9],
          ],
          endLabel: '24.9 GB',
        },
      ]}
      xTicks={[0, 50000, 100000, 150000, 200000, 250000]}
      yTicks={[0, 12, 24, 36]}
      xFormat={thousands}
      yFormat={(value) => `${value} GB`}
      xLabel="tokens in the chat"
      notes={[
        {
          x: 132547,
          y: 33.3,
          text: 'the cache doubles here',
          dx: 40,
          dy: -4,
        },
      ]}
      caption="Peak of each stage. With the weights, the worst moment on a 64 GB Mac went from 53 GB to 42 GB."
    />
  )
}

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* ------------------------------------------------------------------ */

export function SessionReload() {
  return (
    <BeforeAfterBars
      title="Coming back to a 248,000-token chat"
      unit="seconds"
      beforeLabel="Read the history again"
      afterLabel="Load the saved session"
      data={[{ label: 'time until the chat is ready', before: 135.5, after: 1.75 }]}
      caption="The saved session is 12 GB on disk. Each turn appends to it in about 0.03 s."
    />
  )
}

/* ------------------------------------------------------------------ */
/* Inside the engine                                                   */
/* ------------------------------------------------------------------ */

export function PrefilterFunnel() {
  return (
    <RankBars
      title="Blocks of history handled for one token, in one attention layer"
      rows={[
        {
          label: 'bounded from 8-bit keys',
          value: 62071,
          sub: 'every block: a lower and an upper bound on its score',
        },
        {
          label: 'scored exactly',
          value: 2233,
          mark: 'amber',
          sub: 'only the blocks whose bounds overlap the cut-off (3.6%)',
        },
        {
          label: 'read by attention',
          value: 512,
          mark: 'lilac',
          sub: 'the same 512 that a full scan selects',
        },
      ]}
      caption="A 248,000-token chat. In 75,000 comparisons with the full scan, the selection never differed."
    />
  )
}

export function OneToken() {
  return (
    <Chain
      title="One token through Qwen4-35B-A3B: this group repeats ten times"
      steps={[
        { label: 'DeltaNet 1', mark: 'sage', sub: 'running state' },
        { label: 'DeltaNet 2', mark: 'sage', sub: 'running state' },
        { label: 'DeltaNet 3', mark: 'sage', sub: 'running state' },
        {
          label: 'sparse attention',
          mark: 'lilac',
          sub: '2,048 keys\nof history',
        },
      ]}
      note={{ at: 0, text: 'after each: 8 of 256 experts' }}
      caption="40 layers, about 630 GPU dispatches, one command buffer per token."
    />
  )
}
