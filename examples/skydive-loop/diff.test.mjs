// node --test examples/skydive-loop/
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { compare, follow, withContext } from './diff.mjs'

const WIDTH = 320
const HEIGHT = 240

/** A white frame with boxes. Each box has its own pattern, like text has. */
function frame(...boxes) {
  const data = Buffer.alloc(WIDTH * HEIGHT * 3, 255)
  for (const { x, y, w, h, seed } of boxes) {
    for (let row = 0; row < h; row += 1) {
      for (let col = 0; col < w; col += 1) {
        const value = (seed * 31 + row * row * 7 + col * (row + seed)) % 200
        data.fill(
          value,
          ((y + row) * WIDTH + x + col) * 3,
          ((y + row) * WIDTH + x + col) * 3 + 3,
        )
      }
    }
  }
  return { data, width: WIDTH, height: HEIGHT }
}
const button = (y, seed) => ({ x: 64, y, w: 128, h: 30, seed })

test('equal frames have no changes', () => {
  assert.deepEqual(compare(frame(button(40, 1)), frame(button(40, 1))), {
    parts: [],
    moved: null,
  })
})

test('a new box is one part, and the rest is left out', () => {
  const { parts, moved } = compare(
    frame(button(40, 1)),
    frame(button(40, 1), { x: 200, y: 180, w: 60, h: 20, seed: 5 }),
  )
  assert.equal(moved, null)
  assert.deepEqual(parts, [{ left: 200, top: 180, right: 260, bottom: 200 }])
})

test('a blinking cursor is not a change', () => {
  const caret = { x: 100, y: 100, w: 1, h: 18, seed: 3 }
  assert.deepEqual(compare(frame(), frame(caret)).parts, [])
})

test('moved content is reported as moved, not as new', () => {
  const { parts, moved } = compare(
    frame(button(60, 1), button(110, 2)),
    frame(button(20, 1), button(70, 2)),
  )
  assert.equal(moved.by, -40)
  assert.deepEqual(parts, [])
})

test('a click follows its button', () => {
  const before = frame(button(60, 1), button(110, 2))
  const after = frame(button(20, 1), button(70, 2))
  assert.deepEqual(follow(before, after, { x: 128, y: 125 }), { x: 128, y: 85 })
})

test('a click stops when its button is gone or covered', () => {
  const before = frame(button(60, 1), button(110, 2))
  const gone = frame(button(60, 1))
  const covered = frame(button(60, 1), button(110, 9))
  assert.equal(follow(before, gone, { x: 128, y: 125 }), null)
  assert.equal(follow(before, covered, { x: 128, y: 125 }), null)
  assert.deepEqual(follow(before, gone, { x: 128, y: 75 }), { x: 128, y: 75 })
})

test('a click stops when an empty menu covers an empty place', () => {
  // A menu is a border with white inside, and the old place was white too.
  const menu = [
    { x: 40, y: 40, w: 200, h: 3, seed: 1 },
    { x: 40, y: 157, w: 200, h: 3, seed: 1 },
    { x: 40, y: 40, w: 3, h: 120, seed: 1 },
    { x: 237, y: 40, w: 3, h: 120, seed: 1 },
  ]
  assert.equal(follow(frame(), frame(...menu), { x: 140, y: 100 }), null)
  assert.notEqual(follow(frame(), frame(...menu), { x: 140, y: 200 }), null)
})

test('a part gets its surroundings, and stays on the screen', () => {
  const size = { width: WIDTH, height: HEIGHT }
  const least = [160, 120]
  const small = [{ left: 10, top: 100, right: 50, bottom: 120 }]
  assert.deepEqual(withContext(small, size, { least }), [
    { left: 0, top: 50, right: 160, bottom: 170 },
  ])
  // Two parts that now touch become one part.
  const two = [...small, { left: 90, top: 100, right: 130, bottom: 120 }]
  assert.equal(withContext(two, size, { least }).length, 1)
})
