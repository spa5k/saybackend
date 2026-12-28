// What changed between two pictures of the screen?
//
// A frame is { data, width, height }, with three bytes for each pixel.
// compare() answers with the parts that are new, and with the content that
// only moved. No model is needed for any of this.

const TILE = 16
// A smaller colour change than this is noise.
const NOISE = 12

const same = (a, i, b, j) =>
  Math.abs(a[i] - b[j]) <= NOISE &&
  Math.abs(a[i + 1] - b[j + 1]) <= NOISE &&
  Math.abs(a[i + 2] - b[j + 2]) <= NOISE

/**
 * How far did the content move up or down? Each short piece of a row votes
 * with the distance to the one place where the old picture had it. Pieces in
 * one colour, and pieces that the old picture had twice, can't vote.
 */
function findShift(before, after) {
  const { width, height } = after
  const piece = 64
  const votes = new Map()
  let voters = 0
  for (let x = 0; x + piece <= width; x += piece) {
    const places = new Map()
    const read = (frame, y) => {
      const from = (y * width + x) * 3
      return frame.data.toString('latin1', from, from + piece * 3)
    }
    for (let y = 0; y < height; y += 1) {
      const key = read(before, y)
      places.set(key, places.has(key) ? -1 : y)
    }
    for (let y = 0; y < height; y += 1) {
      const key = read(after, y)
      if (key === read(before, y)) continue
      if (key === key.slice(0, 3).repeat(piece)) continue
      voters += 1
      const old = places.get(key)
      if (old === undefined || old === -1) continue
      votes.set(y - old, (votes.get(y - old) ?? 0) + 1)
    }
  }
  const [shift, count] = [...votes].sort((a, b) => b[1] - a[1])[0] ?? [0, 0]
  return count >= 24 && count > voters * 0.2 ? shift : 0
}

const grow = (box, x, y) => {
  box.left = Math.min(box.left, x)
  box.top = Math.min(box.top, y)
  box.right = Math.max(box.right, x + 1)
  box.bottom = Math.max(box.bottom, y + 1)
}
const emptyBox = () => ({ left: 1e9, top: 1e9, right: 0, bottom: 0 })
const join = (a, b) => ({
  left: Math.min(a.left, b.left),
  top: Math.min(a.top, b.top),
  right: Math.max(a.right, b.right),
  bottom: Math.max(a.bottom, b.bottom),
})
const near = (a, b, gap) =>
  a.left - gap < b.right &&
  b.left - gap < a.right &&
  a.top - gap < b.bottom &&
  b.top - gap < a.bottom

export const contains = (outer, inner) =>
  outer.left <= inner.left &&
  outer.top <= inner.top &&
  outer.right >= inner.right &&
  outer.bottom >= inner.bottom
const isInside = (box, { x, y }) =>
  x >= box.left && x < box.right && y >= box.top && y < box.bottom
export const size = (box) => (box.right - box.left) * (box.bottom - box.top)

/** Join boxes until no two of them are closer than `gap`. */
function merge(boxes, gap) {
  const left = [...boxes]
  for (let i = 0; i < left.length; i += 1) {
    for (let j = i + 1; j < left.length; j += 1) {
      if (near(left[i], left[j], gap)) {
        left[i] = join(left[i], left[j])
        left.splice(j, 1)
        i = -1
        break
      }
    }
  }
  return left
}

/** `gap` is how close two changes must be to count as one part. */
export function compare(before, after, gap = TILE * 2) {
  const { width, height } = after
  const a = before.data
  const b = after.data
  if (a.equals(b)) return { parts: [], moved: null }

  const shift = findShift(before, after)
  const tiles = new Map()
  const movedBox = emptyBox()
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 3
      if (same(b, i, a, i)) continue
      const from = y - shift
      if (shift && from >= 0 && from < height) {
        if (same(b, i, a, (from * width + x) * 3)) {
          grow(movedBox, x, y)
          continue
        }
      }
      const key = Math.floor(y / TILE) * 1000 + Math.floor(x / TILE)
      if (!tiles.has(key)) tiles.set(key, emptyBox())
      grow(tiles.get(key), x, y)
    }
  }

  const parts = merge(tiles.values(), gap)
    // A blinking text cursor is not news.
    .filter((box) => box.right - box.left > 2)
    .sort((p, q) => p.top - q.top || p.left - q.left)
  return {
    parts,
    moved: shift && movedBox.right ? { ...movedBox, by: shift } : null,
  }
}

/** Make one side of a box at least `least` long, inside 0 to `limit`. */
function stretch(from, to, room, least, limit) {
  const size = Math.min(limit, Math.max(to - from + room * 2, least))
  const start = Math.round((from + to - size) / 2)
  const first = Math.max(0, Math.min(limit - size, start))
  return [first, first + size]
}

/**
 * Add the surroundings of each part. The model needs them to know what the
 * part belongs to, and it points much better in a large picture than in a
 * small one.
 */
export function withContext(
  parts,
  { width, height },
  { room = 24, least = [500, 720] } = {},
) {
  const wide = parts.map((box) => {
    const [left, right] = stretch(box.left, box.right, room, least[0], width)
    const [top, bottom] = stretch(box.top, box.bottom, room, least[1], height)
    return { left, top, right, bottom }
  })
  return merge(wide, 0)
}

/** Is a small box round `old` the same as the box round `now`? */
function sameBox(before, old, after, now) {
  const { width, height } = after
  for (let dy = -12; dy <= 12; dy += 1) {
    for (let dx = -30; dx <= 30; dx += 1) {
      const oldX = old.x + dx
      const oldY = old.y + dy
      const nowY = now.y + dy
      if (oldX < 0 || oldX >= width) continue
      if (oldY < 0 || oldY >= height) continue
      if (nowY < 0 || nowY >= height) return false
      if (
        !same(
          before.data,
          (oldY * width + oldX) * 3,
          after.data,
          (nowY * width + oldX) * 3,
        )
      ) {
        return false
      }
    }
  }
  return true
}

/** One part of a picture, as a picture. */
export function crop({ data, width }, { left, top, right, bottom }) {
  const rows = []
  for (let y = top; y < bottom; y += 1) {
    rows.push(data.subarray((y * width + left) * 3, (y * width + right) * 3))
  }
  return {
    data: Buffer.concat(rows),
    width: right - left,
    height: bottom - top,
  }
}

/**
 * Where is the thing that the model wanted to click? The same place, a new
 * place when the content moved, or null when the model has to look again.
 */
export function follow(before, after, point) {
  const { moved, parts } = compare(before, after, 8)
  let now = point
  if (moved) {
    // Rows of equal fields look the same after a move, so the place that the
    // content moved to goes first.
    const there = { x: point.x, y: point.y + moved.by }
    if (isInside(moved, there)) now = there
  }
  // An empty area looks the same when something empty covers it, so a place
  // inside a changed part is never safe.
  if (parts.some((part) => isInside(part, now))) return null
  return sameBox(before, point, after, now) ? now : null
}
