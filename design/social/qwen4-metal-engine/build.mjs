// Share cards for the Qwen4 Metal engine post, in the paper style of design/og.
//
//   node design/social/qwen4-metal-engine/build.mjs          writes the .html files
//   node design/social/qwen4-metal-engine/build.mjs --png    and exports .png with headless Chrome
//
// Each card is 1200 x 675 (exported at 2x); og.html is 1200 x 630 at 1x for public/images.
// Numbers: one M5 Pro MacBook Pro with 64 GB, Qwen4-35B-A3B at 4 bits, greedy decoding.

import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const INK = '#141413'
const MUTED = '#73726c'
const LILAC = '#93b2f2'
const SAND = '#c8c4b2'
const AMBER = '#f1cd80'
const SAGE = '#abd3a6'
const ROSE = '#f2a48f'
const TEAL = '#86cfc5'

const defs = `<svg width="0" height="0" style="position: absolute"><defs>
  <filter id="marker" x="-6%" y="-6%" width="112%" height="112%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="3" result="g" />
    <feColorMatrix in="g" type="luminanceToAlpha" result="a" />
    <feComposite in="SourceGraphic" in2="a" operator="arithmetic" k1="0" k2="1" k3="-.15" k4="0" result="i" />
    <feTurbulence type="fractalNoise" baseFrequency=".1" numOctaves="2" seed="8" result="w" />
    <feDisplacementMap in="i" in2="w" scale="2.8" xChannelSelector="R" yChannelSelector="G" />
  </filter>
  <filter id="rule" x="-2%" y="-2%" width="104%" height="104%">
    <feTurbulence type="fractalNoise" baseFrequency=".06" numOctaves="2" seed="5" result="w" />
    <feDisplacementMap in="SourceGraphic" in2="w" scale="1.6" xChannelSelector="R" yChannelSelector="G" />
  </filter>
  <filter id="pline" x="-3%" y="-10%" width="106%" height="120%">
    <feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="2" seed="2" result="g" />
    <feColorMatrix in="g" type="luminanceToAlpha" result="a" />
    <feComposite in="SourceGraphic" in2="a" operator="arithmetic" k1="0" k2="1" k3="-.1" k4="0" result="i" />
    <feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="6" result="w" />
    <feDisplacementMap in="i" in2="w" scale="1.4" xChannelSelector="R" yChannelSelector="G" />
  </filter>
  <pattern id="plus" width="44" height="44" patternUnits="userSpaceOnUse">
    <path d="M22 18v8M18 22h8" stroke="${INK}" stroke-opacity=".13" fill="none" />
  </pattern>
  <marker id="pa" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
    <path d="M1 1L9 5L1 9" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" />
  </marker>
</defs></svg>`

const circle = `<svg viewBox="0 0 200 100" preserveAspectRatio="none"><path d="M12 56C6 26 44 7 104 8C162 9 196 26 193 54C190 82 148 95 94 93C42 91 9 78 9 50C9 32 24 17 52 11" /></svg>`
const circled = (text) => `<span class="circled">${text}${circle}</span>`
const logo = `<svg viewBox="2 2 44 44"><path fill="${INK}" d="M6 6 43 3 42.78 11.66 18.24 13.38 18.66 19.36 42.62 17.69 42 42 5 45 5.22 36.34 29.76 34.62 29.34 28.64 5.38 30.31Z" /></svg>`

// SVG helpers. Every mark goes through the marker filter, as on the site.
const bar = (x, y, w, h, fill) =>
  `<rect class="m" x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" />`
const text = (x, y, s, { anchor = 'start', cls = '', size } = {}) =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}"${cls ? ` class="${cls}"` : ''}${size ? ` style="font-size: ${size}px"` : ''}>${s}</text>`
const hand = (x, y, s, rot = -3, anchor = 'start', size) =>
  `<text x="${x}" y="${y}" class="hand" text-anchor="${anchor}"${size ? ` style="font-size: ${size}px"` : ''} transform="rotate(${rot} ${x} ${y})">${s}</text>`
const pen = (d, arrow = true) =>
  `<path class="pen" d="${d}"${arrow ? ' marker-end="url(#pa)"' : ''} />`
const line = (d, cls = 'line') => `<path class="${cls}" d="${d}" />`

function card({
  file,
  height = 675,
  layout = 'split',
  title,
  art,
  artBox,
  topic = 'AI',
  topicColor = LILAC,
}) {
  const html = `<!doctype html>
<meta charset="utf-8" />
<title>${file}</title>
<link rel="stylesheet" href="social.css" />
<body class="${layout} h${height}">
${defs}
<svg class="paper" viewBox="0 0 1200 ${height}"><rect width="1200" height="${height}" fill="url(#plus)" /></svg>
<div class="brand">${logo}SayBackend</div>
<h1>${title}</h1>
<svg class="art" viewBox="${artBox}">${art}</svg>
<div class="topic"><svg viewBox="0 0 20 20"><rect x="2" y="2" width="16" height="16" fill="${topicColor}" filter="url(#marker)" /></svg>${topic}</div>
<div class="sign">— Kamran</div>
</body>
`
  writeFileSync(join(here, `${file}.html`), html)
  return { file, height }
}

// ---- 1. Speed in a 100k-token chat (also the og card) ----------------------------------
function speedArt() {
  const rows = [
    ['q4', 'this engine', 81.5, LILAC],
    ['mlx-lm', '', 41.9, SAND],
    ['llama.cpp', '', 41.8, SAND],
  ]
  const x0 = 128
  let s = line(`M${x0} 96V330`)
  rows.forEach(([name, sub, v, fill], i) => {
    const y = 112 + i * 74
    const w = (v / 81.5) * 262
    s += text(x0 - 14, y + (sub ? 22 : 31), name, { anchor: 'end', size: 20 })
    if (sub)
      s += text(x0 - 14, y + 42, sub, { anchor: 'end', cls: 'dim', size: 14 })
    s += bar(x0, y, w, 48, fill)
    s += text(x0 + w + 12, y + 35, v.toFixed(1), { cls: 'num', size: 32 })
  })
  s += text(x0, 362, 'tokens per second while generating,', { cls: 'dim' })
  s += text(x0, 385, 'with 100,000 tokens of chat history', { cls: 'dim' })
  s += hand(232, 52, 'written from scratch,', -3)
  s += hand(262, 84, 'in Metal', -3)
  s += pen('M222 60C196 70 180 84 172 104')
  return s
}

// ---- 2. One chat grown to 248k tokens -----------------------------------------------
function flatArt() {
  const pts = [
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
  const L = 64,
    R = 700,
    T = 50,
    B = 250
  const px = (v) => L + (v / 250000) * (R - L),
    py = (v) => B - (v / 100) * (B - T)
  let s = ''
  for (const t of [25, 50, 75, 100]) s += line(`M${L} ${py(t)}H${R}`, 'grid')
  s += line(`M${L} ${B}H${R}`, 'axis')
  for (const t of [0, 25, 50, 75, 100])
    s += text(L - 10, py(t) + 6, t, { anchor: 'end', cls: 'dim' })
  for (const t of [50000, 100000, 150000, 200000, 250000])
    s += text(px(t), B + 26, `${t / 1000}k`, { anchor: 'middle', cls: 'dim' })
  s += text((L + R) / 2, B + 54, 'tokens already in the chat', {
    anchor: 'middle',
    cls: 'dim',
  })
  s += `<path class="series" stroke="${LILAC}" d="${pts.map(([x, y], i) => `${i ? 'L' : 'M'}${px(x).toFixed(1)} ${py(y).toFixed(1)}`).join('')}" />`
  s += text(px(26862), py(93.8) - 16, '93.8', {
    cls: 'num',
    size: 26,
    anchor: 'middle',
  })
  s += text(px(247661) + 4, py(89.6) - 16, '89.6', {
    cls: 'num',
    size: 26,
    anchor: 'middle',
  })
  s += text(L, 14, 'tokens per second, generating', { cls: 'dim' })
  s += hand(420, 170, 'barely moves', -3)
  s += pen('M520 142C546 126 566 108 584 80')
  // the right column: what the run was
  const cx = 770
  s += text(cx, 44, '327 turns', { cls: 'num', size: 34 })
  s += text(cx, 70, 'one chat, saved after every turn', { cls: 'dim' })
  s += text(cx, 128, '0.55 s → 0.62 s', { cls: 'num', size: 34 })
  s += text(cx, 154, 'to read each new ~700-token message', { cls: 'dim' })
  s += text(cx, 212, '14 of 14', { cls: 'num', size: 34 })
  s += text(cx, 238, 'planted facts recalled at the end', { cls: 'dim' })
  return s
}

// ---- 3. Why depth costs so little: sparse attention ---------------------------------
function sparseArt() {
  const cols = 80,
    sq = 10,
    gap = 3.2
  const picked = new Set([
    3,
    11,
    12,
    27,
    41,
    58,
    66,
    79,
    80 + 6,
    80 + 19,
    80 + 33,
    80 + 34,
    80 + 52,
    80 + 71,
    80 + 77,
    80 + 78,
    80 + 79,
  ])
  let s = text(
    0,
    18,
    '248,000 tokens of history, in blocks of 4: 62,000 blocks',
    { size: 19 },
  )
  const top = 36
  const centers = []
  for (let i = 0; i < cols * 2; i++) {
    const x = (i % cols) * (sq + gap),
      y = top + Math.floor(i / cols) * (sq + gap + 2)
    const on = picked.has(i)
    s += bar(x, y, sq, sq, on ? LILAC : SAND)
    if (on) {
      s += `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" fill="none" stroke="${INK}" stroke-width="1.4" />`
      centers.push([x + sq / 2, y + sq])
    }
  }
  s += text(
    1056,
    18,
    'drawn 160 squares; really 512 of 62,000 are kept (0.8%)',
    { anchor: 'end', cls: 'dim', size: 15 },
  )
  // arrows from a few picked blocks down to the attention box
  const boxX = 348,
    boxY = 176,
    boxW = 360,
    boxH = 64
  for (const [x, y] of centers.filter((_, i) => i % 3 === 0)) {
    const tx = boxX + 30 + (x / 1056) * (boxW - 60)
    s += `<path class="thin" d="M${x.toFixed(1)} ${y + 3}C${x.toFixed(1)} ${y + 50} ${tx.toFixed(1)} ${boxY - 50} ${tx.toFixed(1)} ${boxY - 4}" marker-end="url(#pa)" />`
  }
  s += bar(boxX, boxY, boxW, boxH, LILAC)
  s += `<rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" fill="none" stroke="${INK}" stroke-width="2" />`
  s += text(boxX + boxW / 2, boxY + 28, 'attention reads 2,048 keys', {
    anchor: 'middle',
    size: 21,
    cls: 'strong',
  })
  s += text(boxX + boxW / 2, boxY + 51, 'plus the block being written', {
    anchor: 'middle',
    size: 15,
  })
  s += text(0, 196, 'every block gets a score', { size: 17 })
  s += text(0, 219, 'from a small key of 128 numbers;', {
    cls: 'dim',
    size: 15,
  })
  s += text(0, 240, 'the best 512 are read in full', { cls: 'dim', size: 15 })
  s += hand(760, 196, 'same work at token 2,000', -3)
  s += hand(784, 230, 'and at token 248,000', -3)
  s += text(
    boxX + boxW / 2,
    286,
    'what still grows with the chat is the scoring pass, and that is the part worth making cheap',
    { anchor: 'middle', cls: 'dim', size: 15 },
  )
  return s
}

// ---- 4. The exact prefilter -----------------------------------------------------------
function prefilterArt() {
  const W = 880,
    x0 = 0
  const rows = [
    [
      62071,
      'blocks to score for one token, in one attention layer',
      'first pass: an 8-bit copy of each key (128 bytes, not 512) gives a lower and an upper bound',
      SAND,
    ],
    [
      2233,
      'blocks whose bounds overlap the cut-off (3.6%)',
      'second pass: the exact 32-bit score, same arithmetic as a full scan',
      AMBER,
    ],
    [
      512,
      'blocks selected',
      'the same 512 as scoring all 62,071: 0 mismatches in 75,000 checks',
      LILAC,
    ],
  ]
  let s = ''
  rows.forEach(([n, a, b, fill], i) => {
    const y = 6 + i * 96
    const w = Math.max(6, (n / 62071) * W)
    s += bar(x0, y + 30, w, 30, fill)
    if (i > 0)
      s += `<rect x="${x0}" y="${y + 30}" width="${w}" height="30" fill="none" stroke="${INK}" stroke-width="1.6" />`
    s += text(
      x0,
      y + 20,
      `<tspan class="num" style="font-size: 27px">${n.toLocaleString('en-US')}</tspan>  ${a}`,
      { size: 18 },
    )
    s += text(i === 0 ? x0 : x0 + w + 16, i === 0 ? y + 82 : y + 51, b, {
      cls: 'dim',
      size: 15,
    })
  })
  s += hand(906, 44, 'bars are', -3)
  s += hand(906, 74, 'to scale', -3)
  s += hand(600, 252, 'exact, not approximate', -2)
  return s
}

// ---- 5. Time to first token -------------------------------------------------------------
function ttftArt() {
  const groups = [
    [
      'A new ~700-token message, history cached',
      [
        ['q4', 0.55, LILAC],
        ['mlx-lm', 0.78, SAND],
        ['llama.cpp', 1.06, SAND],
      ],
      (v) => `${v.toFixed(2)} s`,
      1.06,
    ],
    [
      'The whole 100k history, read from scratch',
      [
        ['q4', 62, LILAC],
        ['mlx-lm', 79, SAND],
        ['llama.cpp', 121, SAND],
      ],
      (v) => `${v} s`,
      121,
    ],
  ]
  const x0 = 104
  let s = ''
  groups.forEach(([title, rows, fmt, max], g) => {
    const top = 14 + g * 208
    s += text(0, top + 14, title, { cls: 'strong', size: 18 })
    s += line(`M${x0} ${top + 30}V${top + 160}`)
    rows.forEach(([name, v, fill], i) => {
      const y = top + 40 + i * 40
      const w = (v / max) * 270
      s += text(x0 - 12, y + 21, name, { anchor: 'end', size: 17 })
      s += bar(x0, y, w, 28, fill)
      s += text(x0 + w + 10, y + 23, fmt(v), { cls: 'num', size: 24 })
    })
  })
  s += text(0, 418, 'seconds until the first token of the reply', {
    cls: 'dim',
  })
  return s
}

// ---- 6. Sessions: reopen without re-reading ----------------------------------------------
function sessionArt() {
  let s = ''
  s += bar(96, 60, 96, 250, SAND)
  s += bar(250, 306.8, 96, 3.2, LILAC)
  s += line('M60 312H386')
  s += text(144, 44, '2 min 15 s', { anchor: 'middle', cls: 'num', size: 28 })
  s += text(298, 292, '1.7 s', { anchor: 'middle', cls: 'num', size: 28 })
  s += text(144, 340, 'read the 248k', { anchor: 'middle' })
  s += text(144, 362, 'tokens again', { anchor: 'middle' })
  s += text(298, 340, 'load the', { anchor: 'middle' })
  s += text(298, 362, 'saved session', { anchor: 'middle' })
  s += hand(300, 150, '77x', -4, 'start', 46)
  s += pen('M330 164C332 200 322 240 306 268')
  s += text(
    60,
    408,
    'the attention cache is appended to disk after every turn:',
    { cls: 'dim', size: 15 },
  )
  s += text(60, 429, '12 GB for 248,000 tokens, about 0.03 s per turn', {
    cls: 'dim',
    size: 15,
  })
  return s
}

// ---- 7. Memory as the chat grows -----------------------------------------------------------
function memoryArt() {
  const before = [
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
  ]
  const after = [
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
  ]
  const L = 64,
    R = 700,
    T = 24,
    B = 250
  const px = (v) => L + (v / 250000) * (R - L),
    py = (v) => B - (v / 36) * (B - T)
  const path = (pts) =>
    pts
      .map(
        ([x, y], i) =>
          `${i ? 'L' : 'M'}${px(x).toFixed(1)} ${py(y).toFixed(1)}`,
      )
      .join('')
  let s = ''
  for (const t of [12, 24, 36]) s += line(`M${L} ${py(t)}H${R}`, 'grid')
  s += line(`M${L} ${B}H${R}`, 'axis')
  for (const t of [0, 12, 24, 36])
    s += text(L - 10, py(t) + 6, t, { anchor: 'end', cls: 'dim' })
  for (const t of [50000, 100000, 150000, 200000, 250000])
    s += text(px(t), B + 26, `${t / 1000}k`, { anchor: 'middle', cls: 'dim' })
  s += text((L + R) / 2, B + 54, 'tokens in the chat', {
    anchor: 'middle',
    cls: 'dim',
  })
  s += text(
    L + 6,
    T - 4,
    'GB at the peak of each stage, without the 20 GB of weights',
    { cls: 'dim' },
  )
  s += `<path class="series dashed" stroke="${MUTED}" d="${path(before)}" />`
  s += `<path class="series" stroke="${LILAC}" d="${path(after)}" />`
  s += text(px(132547) + 12, py(33.3) + 6, '33.3', { cls: 'num', size: 26 })
  s += text(px(133676) + 44, py(22.4) - 9, '22.4', { cls: 'num', size: 26 })
  s += text(R + 10, py(24.9) + 2, 'before', { cls: 'dim' })
  s += text(R + 10, py(19.8) + 10, 'after', { size: 17 })
  s += hand(440, 196, 'the cache doubles here', -3)
  s += pen('M470 166C456 150 438 134 416 122')
  const cx = 790
  s += text(cx, 44, '53 GB → 42 GB', { cls: 'num', size: 32 })
  s += text(cx, 70, 'worst moment, weights included,', { cls: 'dim' })
  s += text(cx, 92, 'on a 64 GB Mac', { cls: 'dim' })
  s += text(cx, 150, '24.9 → 19.8 GB', { cls: 'num', size: 32 })
  s += text(cx, 176, 'steady at 248k tokens', { cls: 'dim' })
  s += text(cx, 226, 'the old cache is now freed as soon', {
    cls: 'dim',
    size: 15,
  })
  s += text(cx, 247, 'as it is copied, and one copy of the', {
    cls: 'dim',
    size: 15,
  })
  s += text(cx, 268, 'values is no longer kept at all', {
    cls: 'dim',
    size: 15,
  })
  return s
}

// ---- 8. One token through the model --------------------------------------------------------
function loopArt() {
  let s = ''
  const y = 58,
    h = 70
  const box = (x, w, fill, l1, l2) => {
    let t = bar(x, y, w, h, fill)
    t += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${INK}" stroke-width="1.8" />`
    t += text(x + w / 2, y + (l2 ? 31 : 42), l1, {
      anchor: 'middle',
      cls: 'strong',
      size: 18,
    })
    if (l2) t += text(x + w / 2, y + 53, l2, { anchor: 'middle', size: 14 })
    return t
  }
  const arrow = (x1, x2) => pen(`M${x1} ${y + h / 2}H${x2}`)
  s += text(34, y + 31, 'token', { anchor: 'middle', size: 18 })
  s += text(34, y + 53, 'in', { anchor: 'middle', cls: 'dim', size: 15 })
  s += arrow(66, 104)
  const gx = 112
  for (let i = 0; i < 3; i++)
    s += box(gx + i * 136, 106, SAGE, 'DeltaNet', 'running state')
  s += arrow(gx + 109, gx + 132) + arrow(gx + 245, gx + 268)
  s += arrow(gx + 381, gx + 404)
  s += box(gx + 408, 182, LILAC, 'sparse attention', '2,048 keys of history')
  // the repeat bracket
  s += `<path class="pen" d="M${gx - 6} ${y - 14}V${y - 26}H${gx + 596}V${y - 14}" />`
  s += hand(gx + 240, y - 36, 'ten times: 40 layers', -1)
  s += arrow(gx + 594, 760)
  s += box(766, 150, SAND, 'vocabulary', '248k logits')
  s += arrow(920, 962)
  s += text(1010, y + 31, 'next', { anchor: 'middle', size: 18 })
  s += text(1010, y + 53, 'token', { anchor: 'middle', size: 18 })
  // the experts under every layer
  const ey = y + h + 30
  s += `<path class="thin" d="M${gx + 53} ${y + h + 4}V${ey - 6}M${gx + 189} ${y + h + 4}V${ey - 6}M${gx + 325} ${y + h + 4}V${ey - 6}M${gx + 499} ${y + h + 4}V${ey - 6}" />`
  s += bar(gx, ey, 590, 40, AMBER)
  s += text(
    gx + 295,
    ey + 26,
    'after every layer: 8 of 256 expert networks, picked for this token',
    { anchor: 'middle', size: 16 },
  )
  const fy = ey + 78
  const facts = [
    ['≈ 630', 'GPU dispatches per token,', 'in one command buffer'],
    ['20 GB', 'of weights, mapped from disk', 'and never copied'],
    ['3 B of 35 B', 'parameters touched', 'per token'],
  ]
  facts.forEach(([n, a, b], i) => {
    const x = 20 + i * 352
    s += text(x, fy + 8, n, { cls: 'num', size: 34 })
    s += text(x, fy + 34, a, { cls: 'dim' })
    s += text(x, fy + 56, b, { cls: 'dim' })
  })
  return s
}

const boldLead = (lead, rest) =>
  `<span><b>${lead}</b><span>${rest}</span></span>`
const cards = [
  card({
    file: 'og',
    height: 630,
    title: boldLead(
      'Qwen4 on a Mac:',
      `a from-scratch Metal engine, ${circled('1.9×')} faster in a long chat`,
    ),
    art: speedArt(),
    artBox: '0 0 480 420',
  }),
  card({
    file: '01-speed',
    title: boldLead(
      'Qwen4 on a Mac:',
      `a from-scratch Metal engine, ${circled('1.9×')} faster in a long chat`,
    ),
    art: speedArt(),
    artBox: '0 0 480 420',
  }),
  card({
    file: '02-one-long-chat',
    layout: 'wide',
    title: `<b>One chat, grown to 248,000 tokens:</b> still ${circled('90')} tokens a second at the end`,
    art: flatArt(),
    artBox: '0 0 1056 310',
  }),
  card({
    file: '03-sparse-attention',
    layout: 'wide',
    title: `<b>Why token 248,000 costs about the same as token 2,000:</b> attention only reads what the indexer picks`,
    art: sparseArt(),
    artBox: '0 0 1056 300',
  }),
  card({
    file: '04-exact-prefilter',
    layout: 'wide',
    title: `<b>Picking 512 blocks out of 62,000</b> without scoring them all, and still getting ${circled('exactly')} the same 512`,
    art: prefilterArt(),
    artBox: '0 0 1056 300',
  }),
  card({
    file: '05-first-token',
    title: boldLead(
      'A 100k-token chat:',
      `the next reply<br />starts in ${circled('0.55 s')}`,
    ),
    art: ttftArt(),
    artBox: '0 0 480 430',
  }),
  card({
    file: '06-sessions',
    title: boldLead(
      'Saved sessions:',
      `reopen a 248k-token chat in ${circled('1.7 s')}, not two minutes`,
    ),
    art: sessionArt(),
    artBox: '0 0 480 440',
  }),
  card({
    file: '07-memory',
    layout: 'wide',
    title: `<b>Past 128k tokens,</b> the cache used to peak at 33 GB. Now ${circled('22')}`,
    art: memoryArt(),
    artBox: '0 0 1056 310',
  }),
  card({
    file: '08-one-token',
    layout: 'wide',
    title: `<b>One token through Qwen4-35B-A3B,</b> as the engine runs it`,
    art: loopArt(),
    artBox: '0 0 1056 310',
  }),
]

if (process.argv.includes('--png')) {
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  const profile = mkdtempSync(join(tmpdir(), 'cards-'))
  for (const { file, height } of cards) {
    const scale = file === 'og' ? 1 : 2
    execFileSync(
      chrome,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        `--user-data-dir=${profile}`,
        `--force-device-scale-factor=${scale}`,
        `--window-size=1200,${height}`,
        '--virtual-time-budget=4000',
        `--screenshot=${join(here, `${file}.png`)}`,
        `file://${join(here, `${file}.html`)}`,
      ],
      { stdio: 'ignore' },
    )
    console.log(`${file}.png`)
  }
}
