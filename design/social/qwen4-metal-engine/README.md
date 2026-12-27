# Share cards: Qwen4 Metal engine

Cards for LinkedIn and X, 1200 x 675 (exported at 2x), in the paper style of `design/og`.
`og.png` is the 1200 x 630 share image of the post; a copy is in `public/images/qwen4-metal-engine-og.png`.

Rebuild after a change to `build.mjs` or `social.css`:

```sh
node design/social/qwen4-metal-engine/build.mjs --png
```

The post's live figures are in `src/components/react/blog/qwen4/EngineFigures.tsx`.
`preview-figures.tsx` renders them to one static page (the command is in its header).

## Alt text

| File | Alt text |
| --- | --- |
| `01-speed.png` | Bar chart. Generation speed with 100,000 tokens of chat history: q4, a from-scratch Metal engine, 81.5 tokens per second; mlx-lm 41.9; llama.cpp 41.8. |
| `02-one-long-chat.png` | Line chart. Generation speed in one chat of 327 turns stays between 93.8 and 89.6 tokens per second as the chat grows to 248,000 tokens. |
| `03-sparse-attention.png` | Diagram. A history of 62,000 blocks; the indexer keeps 512 of them and attention reads their 2,048 keys, at any chat length. |
| `04-exact-prefilter.png` | Three bars to scale: 62,071 blocks get a bound from 8-bit keys, 2,233 get an exact score, 512 are selected, the same 512 as a full scan. |
| `05-first-token.png` | Two bar charts. First token of a new message in a 100k-token chat: q4 0.55 s, mlx-lm 0.78 s, llama.cpp 1.06 s. Whole history from scratch: 62 s, 79 s, 121 s. |
| `06-sessions.png` | Two bars. Reading a 248k-token history again takes 2 min 15 s; loading the saved session takes 1.7 s. |
| `07-memory.png` | Line chart. Peak cache memory as a chat grows to 248k tokens, before and after: the peak falls from 33.3 GB to 22.4 GB. |
| `08-one-token.png` | Diagram. One token passes through three DeltaNet layers and one sparse attention layer, ten times, with 8 of 256 experts after each layer. |

## Where the numbers come from

One MacBook Pro (M5 Pro, 64 GB), Qwen4-35B-A3B at 4 bits, greedy decoding, 5 and 6 December 2026.

- Three engines: one 100k-token chat of two turns per engine, plus a 70-token prompt with three trials. All ran within half an hour while the machine was in other use. q4 is the median of three runs at 100k; mlx-lm and llama.cpp ran once.
- One long chat: 327 turns in 10 stages, each stage a new process that loads the saved session.
- Before and after: both builds back to back, twice, at 52k, 100k and 248k tokens.
- Sessions: 1.75 s to load 247,661 tokens; 135.5 s to read 249,917 tokens from scratch.
- llama.cpp ran its own Q4_K_M weights. q4 and mlx-lm ran the same 4-bit weights.
