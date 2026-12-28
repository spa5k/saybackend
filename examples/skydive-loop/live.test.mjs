import assert from 'node:assert/strict'
import { test } from 'node:test'

import { again, choose, parse, risk, sortThings, spot, YES } from './live.mjs'

const word = (text, left, right) => ({ text, box: [left, 10, right, 20] })
const line = {
  kind: 'text',
  text: '42 points | 760 comments',
  box: [0, 10, 100, 20],
  words: [
    word('42', 0, 10),
    word('points', 12, 40),
    word('|', 42, 44),
    word('760', 50, 60),
    word('comments', 62, 100),
  ],
}

test('finds the words inside a line', () => {
  assert.deepEqual(spot(line, '760 comments'), [50, 10, 100, 20])
  assert.deepEqual(spot(line), line.box)
  assert.equal(spot(line, 'hide'), undefined)
})

test('follows a thing that moved, and knows when it is gone', () => {
  const moved = { ...line, box: [0, 60, 100, 70] }
  assert.equal(again(line, [moved]), moved)
  assert.equal(again(line, []), undefined)
})

test('lists a button once', () => {
  const button = { kind: 'button', text: 'Save', box: [0, 0, 50, 20] }
  const text = { kind: 'text', text: 'Save', box: [10, 5, 40, 15] }
  assert.deepEqual(sortThings([text, button]), [button])
})

test('reads the commands', () => {
  assert.deepEqual(parse('click 3 "760 comments"'), {
    name: 'click',
    number: 3,
    words: '760 comments',
  })
  assert.deepEqual(parse('click 10,20'), {
    name: 'click',
    at: { x: 10, y: 20 },
  })
  assert.deepEqual(parse('drag 2 "Crit" to 30,40'), {
    name: 'drag',
    number: 2,
    words: 'Crit',
    to: { x: 30, y: 40 },
  })
  assert.deepEqual(parse('scroll 4 down 25'), {
    name: 'scroll',
    number: 4,
    by: -25,
  })
  assert.deepEqual(parse('open Safari'), { name: 'open', rest: 'Safari' })
  assert.equal(parse('I will click it'), undefined)
})

test('asks before it does something that you can not take back', () => {
  assert.ok(risk('click', undefined, 'Send', 'Mail'))
  assert.ok(risk('click', undefined, "Don't Save", 'TextEdit'))
  assert.ok(risk('key', 'return', '', 'Slack'))
  assert.ok(risk('key', 'cmd+return', '', 'Safari'))
  assert.ok(risk('key', 'delete', '', 'Mail', false))
  assert.ok(risk('key', 'cmd+shift+d', '', 'Mail'))
  assert.ok(risk('key', 'backspace', '', 'Safari', false, true))
  assert.equal(risk('key', 'delete', '', 'Notes', true), undefined)
  assert.equal(risk('key', 'return', '', 'Safari'), undefined)
  assert.equal(risk('click', undefined, 'Full map', 'Safari'), undefined)
})

test('takes only a clear yes', () => {
  for (const text of ['Yes.', 'Yes, send it.', 'Okay, go ahead']) {
    assert.match(text, YES)
  }
  for (const text of ["Okay, actually don't.", 'Yes but later', 'No.']) {
    assert.doesNotMatch(text, YES)
  }
})

test('trusts the words more than the number', () => {
  const field = { kind: 'field', text: '', box: [0, 30, 100, 60] }
  const send = { kind: 'button', text: 'Send', box: [0, 70, 50, 90] }
  const things = [line, field, send]
  assert.equal(choose(things, 2, 'Send'), send)
  assert.equal(choose(things, 2, 'empty field'), field)
  assert.equal(choose(things, 1, '760 comments'), line)
  assert.equal(choose(things, 2, 'Delete'), undefined)
  assert.equal(choose([send, { ...send }, field], 3, 'Send'), undefined)
})

test('cuts a line between two buttons', () => {
  const row = {
    ...line,
    text: 'Archive Delete',
    words: [word('Archive', 0, 40), word('Delete', 60, 100)],
  }
  const texts = sortThings([row]).map((thing) => thing.text)
  assert.deepEqual(texts, ['Archive', 'Delete'])
})
