// COMPILES A LAYOUT (WHERE EACH CHIP SITS) INTO THE BOARD THE MOD DRAWS: BUSES, DEVICES, TRACKS AND SMALL PARTS
import { CORNER_SIZE, DEVICES, DEVICE_CORNER_SIZE, OPUS_3, PITCH_SIZE, SITES, SOCKET_PAD_SIZE } from '../clawd-chips/hooks/chips.js'

// GEOMETRY: EVERY POINT SITS ON A 6 PX RASTER, BUSES ON A 12 PX GRID
const WIDTH = 1_600
const HEIGHT = 1_000
const UNIT_SIZE = 6
const COLS = Math.floor(WIDTH / UNIT_SIZE) + 1
const ROWS = Math.floor(HEIGHT / UNIT_SIZE) + 1
const EDGE_SIZE = 18 // BUSES STAY THIS FAR INSIDE THE BOARD
const CLEAR_SIZE = 12 // GAP LEFT BETWEEN A BUS AND ANYTHING ELSE
const TITLE_WIDTH = 210

// LANES PER BUS: THE CORE SPEAKS WIDE TO EVERY CHIP, CHIPS SPEAK NARROW TO EACH OTHER
const CORE_LANES = 4
const PEER_LANES = 2

// ROUTING COSTS
const BEND_COST = 2.2
const RIGHT_BEND_COST = 7
const NOISE_COST = 0.9
const CROSS_COST = 60
const CROP_COST = 6

// EIGHT COMPASS STEPS, CLOCKWISE FROM EAST, THE ODD ONES DIAGONAL
const STEPS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]
// THE DIRECTION EACH SIDE OF A CHIP FACES: RIGHT, BOTTOM, LEFT, TOP
const SIDES = [0, 2, 4, 6]

const SITE_GAP_SIZE = 72
const TRACK_SIZE = 11 // GROUND A SINGLE TRACK CLAIMS TO EACH SIDE
const LOOSE_ATTEMPTS = 260
const PARTS = 18
// WHAT KEEPS THE EDGES BUSY, SO MANY PER EDGE: DIVERS GO UNDER OTHER TRACKS, DELAY LINES FOLD BACK AND FORTH TO MAKE A SIGNAL ARRIVE LATER
// A WIDE WINDOW CROPS THE BOARD'S TOP AND BOTTOM, SO ALL OF IT STAYS BETWEEN THESE TWO
const CROP_TOP = 72
const CROP_BOTTOM = 924
const EDGES = [
  { left: 24, right: 540, top: CROP_TOP, bottom: CROP_BOTTOM, divers: 6, delays: 2 },
  { left: 560, right: 1_330, top: CROP_TOP, bottom: 420, divers: 5, delays: 2 },
  { left: 1_260, right: 1_576, top: CROP_TOP, bottom: CROP_BOTTOM, divers: 6, delays: 2 },
  { left: 480, right: 1_400, top: 700, bottom: CROP_BOTTOM, divers: 5, delays: 2 },
]
const EDGE_ATTEMPTS = 6_000
const DIVER_LENGTH_CELLS = 30
const MITER_SIZE = 3.5 // HOW FAR FROM ITS CORNER A FOLD IS CUT
const UNDER_LENGTH_CELLS = 9 // THE LONGEST STRETCH A DIVER RUNS UNDERNEATH
// WHETHER A WIDE WINDOW CROPS THIS HEIGHT AWAY, AND WHETHER A POINT KEEPS CLEAR OF THE BOARD'S RIM
const isCropped = y => y < CROP_TOP || y > CROP_BOTTOM
const isInside = (x, y, margin = EDGE_SIZE) => x >= margin && y >= margin && x <= WIDTH - margin && y <= HEIGHT - margin
// WHO MAY HOLD A POINT OF THE BOARD
const CHIP = 1
const BUS = 2
const TRACK = 3
const ENDINGS = ['via', 'via', 'pad', 'dot', 'part']

// A SEEDED RANDOM SOURCE IN [0, 1), SO A LAYOUT ALWAYS COMPILES TO THE SAME BOARD
function random(seed) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

// THE HALF EXTENTS A SITE TAKES: A CHIP'S BODY, OR THE CORE'S SOCKET AROUND THE KING SIZE
function half(site) {
  const pad = site === 0 ? SOCKET_PAD_SIZE : 0
  return [SITES[site].w / 2 + pad, SITES[site].h / 2 + pad]
}

/** Compiles a layout, returning the board and what is wrong with it. */
export function compile(layout) {
  const rand = random(layout.seed)
  const problems = []
  // WHO HOLDS EACH RASTER POINT, 0 WHILE IT IS FREE
  const held = new Uint8Array(COLS * ROWS)
  // HOW DEEP THE DEEPEST LANE THERE LIES, SO ONE THAT DIVES UNDER IT LIES DEEPER STILL
  const depths = new Uint8Array(COLS * ROWS)
  const mark = (x, y, radius, owner) => {
    const reach = Math.ceil(radius / UNIT_SIZE)
    const i = Math.round(x / UNIT_SIZE)
    const j = Math.round(y / UNIT_SIZE)
    for (let dj = -reach; dj <= reach; dj++)
      for (let di = -reach; di <= reach; di++) {
        if (Math.hypot(di, dj) * UNIT_SIZE > radius || i + di < 0 || j + dj < 0 || i + di >= COLS || j + dj >= ROWS) continue
        const at = (j + dj) * COLS + i + di
        if (held[at] === 0) held[at] = owner
      }
  }
  const markLine = (points, radius, owner) => {
    for (let n = 1; n < points.length; n++) {
      const [ax, ay] = points[n - 1]
      const [bx, by] = points[n]
      const steps = Math.max(1, Math.round(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / UNIT_SIZE))
      for (let s = 0; s <= steps; s++) mark(ax + (bx - ax) * s / steps, ay + (by - ay) * s / steps, radius, owner)
    }
  }
  const isFree = (x, y, radius) => {
    if (x < 0 || y < 0 || x > WIDTH || y > HEIGHT) return false
    const reach = Math.ceil(radius / UNIT_SIZE)
    const i = Math.round(x / UNIT_SIZE)
    const j = Math.round(y / UNIT_SIZE)
    for (let dj = -reach; dj <= reach; dj++)
      for (let di = -reach; di <= reach; di++) {
        if (Math.hypot(di, dj) * UNIT_SIZE > radius || i + di < 0 || j + dj < 0 || i + di >= COLS || j + dj >= ROWS) continue
        if (held[(j + dj) * COLS + i + di] !== 0) return false
      }
    return true
  }

  // CHIPS CLAIM THEIR GROUND FIRST
  // NONE MAY TOUCH ANOTHER OR STAND WHERE THE CORE'S CHIP SLIDES IN FROM THE RIGHT
  const sites = layout.sites.map(([x, y]) => ({ x, y }))
  for (let a = 0; a < sites.length; a++) {
    const [aw, ah] = half(a)
    if (sites[a].x % PITCH_SIZE !== 0 || sites[a].y % PITCH_SIZE !== 0) problems.push(`site ${a} is off the ${PITCH_SIZE} px grid`)
    if (sites[a].x - aw < EDGE_SIZE || sites[a].x + aw > WIDTH - EDGE_SIZE || sites[a].y - ah < EDGE_SIZE || sites[a].y + ah > HEIGHT - EDGE_SIZE) problems.push(`site ${a} leaves the board`)
    for (let b = a + 1; b < sites.length; b++) {
      const [bw, bh] = half(b)
      const isApart = Math.abs(sites[a].x - sites[b].x) >= aw + bw + SITE_GAP_SIZE || Math.abs(sites[a].y - sites[b].y) >= ah + bh + SITE_GAP_SIZE
      if (!isApart) problems.push(`sites ${a} and ${b} are closer than ${SITE_GAP_SIZE} px`)
      if (a === 0 && sites[b].x > sites[0].x && Math.abs(sites[b].y - sites[0].y) < SITES[0].h / 2 + bh) problems.push(`site ${b} stands in the core's slide`)
    }
    for (let x = -aw; x <= aw; x += UNIT_SIZE) for (let y = -ah; y <= ah; y += UNIT_SIZE) mark(sites[a].x + x, sites[a].y + y, 1, CHIP)
  }

  // BUSES, THE CORE'S FIRST
  // ONE BETWEEN TWO CHIPS MAY DIVE UNDER ANOTHER BUS BUT NEVER UNDER A CHIP
  const used = new Set()
  const buses = []
  const chipBody = site => ({ id: site, ...sites[site], half: half(site), pins: [SITES[site].w / 2 - CORNER_SIZE, SITES[site].h / 2 - CORNER_SIZE] })
  const sink = lanes => {
    const along = ([ax, ay], [bx, by], visit) => {
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / UNIT_SIZE))
      for (let s = 0; s <= steps; s++)
        for (const [dx, dy] of [[0, 0], [UNIT_SIZE, 0], [-UNIT_SIZE, 0], [0, UNIT_SIZE], [0, -UNIT_SIZE]]) visit(Math.round((ay + (by - ay) * s / steps + dy) / UNIT_SIZE) * COLS + Math.round((ax + (bx - ax) * s / steps + dx) / UNIT_SIZE))
    }
    let depth = 0
    for (const { vias } of lanes) for (let n = 0; n < vias.length; n += 2) along(vias[n], vias[n + 1], at => depth = Math.max(depth, depths[at] + 1))
    for (const { points } of lanes) for (let n = 1; n < points.length; n++) along(points[n - 1], points[n], at => depths[at] = Math.max(depths[at], depth))
    return lanes.map(({ points, ...lane }) => ({ ...lane, depth }))
  }
  const lay = (from, to, lanes, canCross, isLink = false) => {
    const center = route({ held, used, rand, from, to, lanes, canCross, isLink })
    if (center === undefined) return undefined
    const spread = (lanes - 1) / 2 * PITCH_SIZE
    markLine(center.points, spread + CLEAR_SIZE - 1, BUS)
    return {
      end: center.points.at(-1),
      lanes: sink(Array.from({ length: lanes }, (_, n) => {
        const points = offset(center.points, n * PITCH_SIZE - spread)
        // EVERY PIN A LANE LANDS ON IS TAKEN
        for (const [id, point] of [[from.id, points[0]], [to.id, points.at(-1)]]) used.add(`${id} ${Math.round(point[0])} ${Math.round(point[1])}`)
        return { points, d: draw(points), length: measure(points), ...cutDives(points, center.dives, n * PITCH_SIZE - spread) }
      })),
    }
  }
  const order = layout.order ?? [[0, 1], [0, 2], [0, 3], [0, 4], [1, 4], [2, 3], [2, 4], [1, 3], [1, 2], [3, 4]]
  for (const [a, b] of order) {
    const laid = lay(chipBody(a), chipBody(b), a === 0 ? CORE_LANES : PEER_LANES, a !== 0)
    if (laid === undefined) problems.push(`no route from site ${a} to site ${b}`)
    else buses.push({ a, b, lanes: laid.lanes })
  }

  // THE SILKSCREEN TITLE TAKES THE LOWEST FREE GROUND LEFT WHERE THE APP SHOWS THE BOARD BARE, BEFORE ANY TRACK DOES
  let title
  for (let y = 918; y > 100 && title === undefined; y -= PITCH_SIZE)
    for (let x = 264; x < WIDTH - TITLE_WIDTH - 60 && title === undefined; x += PITCH_SIZE) {
      let isOpen = true
      for (let at = x; at <= x + TITLE_WIDTH && isOpen; at += UNIT_SIZE) isOpen = isFree(at, y + 9, 18)
      if (isOpen) title = [x, y]
    }
  if (title === undefined) problems.push('no room for the title')
  else for (let x = title[0]; x <= title[0] + TITLE_WIDTH; x += UNIT_SIZE) mark(x, title[1] + 9, 18, TRACK)

  // OPUS 3 SLEEPS UNDER THE CORE, HUNG FROM ONE OF ITS PINS BY A STRAIGHT TRACK
  let opus3
  if (layout.opus3 !== undefined) {
    const [pin, y] = layout.opus3
    const floor = sites[0].y + half(0)[1]
    const [w, h] = [OPUS_3.w / 2 * OPUS_3.scale, OPUS_3.h / 2 * OPUS_3.scale]
    if (!isFree(pin, y, w + PITCH_SIZE)) problems.push('no room for Opus 3')
    // ITS TOP PINS STAND HALF A PITCH OFF ITS MIDDLE
    opus3 = { x: pin - PITCH_SIZE / 2 * OPUS_3.scale, y, d: `M${pin} ${floor}V${y - h}` }
    markLine([[pin, floor], [pin, y]], TRACK_SIZE, TRACK)
    mark(pin, y, w + PITCH_SIZE, CHIP)
    used.add(`0 ${pin} ${floor}`)
  }

  // DEVICES: THE TOOLS WIRED TO THE CORE, OR TO A DEVICE NAMED BEFORE THEM
  const devices = []
  const links = []
  const tools = layout.devices ?? []
  const deviceBody = n => {
    const [kind, x, y] = tools[n]
    const [w, h] = [DEVICES[kind].w / 2, DEVICES[kind].h / 2]
    return { id: `device ${n}`, x, y, half: [w, h], pins: [w - DEVICE_CORNER_SIZE, h - DEVICE_CORNER_SIZE] }
  }
  for (const [n, [kind, x, y]] of tools.entries()) {
    const { half: [w, h] } = deviceBody(n)
    let isOpen = true
    for (let dx = -w; dx <= w; dx += UNIT_SIZE) for (let dy = -h; dy <= h; dy += UNIT_SIZE) isOpen &&= isFree(x + dx, y + dy, 1)
    if (!isOpen) problems.push(`no room for the ${kind} at ${x} ${y}`)
    for (let dx = -w; dx <= w; dx += UNIT_SIZE) for (let dy = -h; dy <= h; dy += UNIT_SIZE) mark(x + dx, y + dy, 1, CHIP)
  }
  for (const [n, [kind, x, y, lanes, host]] of tools.entries()) {
    const laid = lay(host === undefined ? chipBody(0) : deviceBody(host), deviceBody(n), lanes, true, true)
    if (laid === undefined) {
      problems.push(`no route to the ${kind} at ${x} ${y}`)
      continue
    }
    links.push(laid.lanes)
    // THE SIDE ITS LANES COME IN BY, WHICH A TRANSISTOR TURNS ITS TWO LEGS TO
    const [ex, ey] = laid.end
    devices.push({ kind, x, y, side: Math.abs(ex - x) === DEVICES[kind].w / 2 ? [Math.sign(ex - x), 0] : [0, Math.sign(ey - y)] })
  }

  // CHIP TRACKS: NEIGHBORING FREE PINS LEAVE TOGETHER AND END IN A STAIR OF PADS
  const tracks = []
  const ends = []
  const close = ([x, y], kind) => ends.push({ kind, x, y })
  const pick = () => ENDINGS[Math.floor(rand() * ENDINGS.length)]
  for (let site = 0; site < sites.length; site++)
    for (const side of SIDES)
      for (const group of groups(sites[site], site, side, used, rand)) {
        const lanes = grow({ isFree, rand, from: group.at, dir: side, lanes: group.lanes, length: 5 + Math.floor(rand() * 9) })
        if (lanes === undefined) continue
        const ending = pick()
        for (const points of lanes) {
          tracks.push({ site, d: draw(points), length: measure(points) })
          close(points.at(-1), ending)
          markLine(points, TRACK_SIZE, TRACK)
        }
      }

  // THE EDGES: DELAY LINES FIRST, SINCE THEY NEED OPEN GROUND, THEN DIVERS
  const place = (low, high) => Math.round((low + rand() * (high - low)) / PITCH_SIZE) * PITCH_SIZE
  const delays = []
  const divers = []
  const addEdgeTracks = (edge, count, find) => {
    for (let n = 0, found = 0; n < EDGE_ATTEMPTS && found < count; n++) {
      const track = find([place(edge.left, edge.right), place(edge.top, edge.bottom)])
      if (track === undefined || track.points.some(([, y]) => isCropped(y))) continue
      found++
      close(track.points[0], 'via')
      close(track.points.at(-1), pick())
      markLine(track.points, TRACK_SIZE, TRACK)
      if (track.dives === undefined) delays.push({ d: draw(track.points), length: measure(track.points) })
      else divers.push(...sink([{ points: track.points, d: draw(track.points), length: measure(track.points), ...cutDives(track.points, track.dives, 0) }]))
    }
  }
  for (const edge of EDGES) addEdgeTracks(edge, edge.delays, from => fold({ isFree, rand, from }))
  for (const edge of EDGES) addEdgeTracks(edge, edge.divers, from => plunge({ isFree, held, rand, from, dir: Math.floor(rand() * 8) }))

  // THE REST OF THE BOARD FILLS WITH LOOSE TRACKS, BOTH ENDS CLOSED
  for (let n = 0; n < LOOSE_ATTEMPTS; n++) {
    const lanes = grow({ isFree, rand, from: [place(0, WIDTH), place(0, HEIGHT)], dir: Math.floor(rand() * 8), lanes: 1 + Math.floor(rand() * 4), length: 5 + Math.floor(rand() * 14), isLoose: true })
    if (lanes === undefined) continue
    const ending = pick()
    for (const points of lanes) {
      tracks.push({ site: -1, d: draw(points), length: measure(points) })
      close(points[0], 'via')
      close(points.at(-1), ending)
      markLine(points, TRACK_SIZE, TRACK)
    }
  }

  // SMALL PARTS WHERE NOTHING ELSE FITS
  const parts = []
  for (let n = 0; n < 900 && parts.length < PARTS; n++) {
    const x = Math.round(rand() * WIDTH / UNIT_SIZE) * UNIT_SIZE
    const y = Math.round(rand() * HEIGHT / UNIT_SIZE) * UNIT_SIZE
    const kind = ['chip', 'coil', 'res'][Math.floor(rand() * 3)]
    const radius = kind === 'chip' ? 34 : 24
    if (!isInside(x, y, 40) || !isFree(x, y, radius)) continue
    mark(x, y, radius, TRACK)
    parts.push({ kind, x, y, isTurned: rand() < 0.5 })
  }
  return { board: { sites, buses, tracks, divers, delays, ends, parts, title, opus3, devices, links }, problems }
}

// FOLDS A TRACK INTO A DELAY LINE, LYING OR UPRIGHT, WITH A STRAIGHT LEAD AT EACH END, OR RETURNS NOTHING WHERE IT DOES NOT FIT
function fold({ isFree, rand, from: [x, y] }) {
  const isUpright = rand() < 0.4
  const lead = PITCH_SIZE * (2 + Math.floor(rand() * 3))
  // AN EVEN COUNT ENDS THE LINE ON THE SIDE IT STARTED
  const folds = 2 * (3 + Math.floor(rand() * 4))
  const depth = PITCH_SIZE * (2 + Math.floor(rand() * 3))
  const span = 2 * lead + folds * PITCH_SIZE
  const at = (along, across) => isUpright ? [x + across, y + along] : [x + along, y + across]
  for (let along = -PITCH_SIZE; along <= span + PITCH_SIZE; along += UNIT_SIZE)
    for (let across = -PITCH_SIZE; across <= depth + PITCH_SIZE; across += UNIT_SIZE) {
      const isLead = along < lead - PITCH_SIZE || along > span - lead + PITCH_SIZE
      if ((!isLead || across <= PITCH_SIZE) && !isFree(...at(along, across), 1)) return undefined
    }
  // EVERY CORNER IS CUT AT 45 DEGREES, AS ON A REAL BOARD
  const corners = [[0, 0]]
  for (let n = 0; n <= folds; n++) corners.push([lead + n * PITCH_SIZE, n % 2 === 0 ? 0 : depth], [lead + n * PITCH_SIZE, n % 2 === 0 ? depth : 0])
  corners[corners.length - 1] = [span, 0]
  const points = [corners[0]]
  for (let n = 1; n < corners.length - 1; n++)
    for (const other of [corners[n - 1], corners[n + 1]]) points.push([0, 1].map(axis => corners[n][axis] + Math.sign(other[axis] - corners[n][axis]) * MITER_SIZE))
  points.push(corners.at(-1))
  // LONG LEADS AND SHALLOW FOLDS WOULD DELAY NOTHING
  return measure(points) < 2 * span ? undefined : { points: points.map(([along, across]) => at(along, across)) }
}

// WALKS A SINGLE TRACK THAT DIVES WHERE ITS WAY IS TAKEN, OR RETURNS NOTHING WHEN IT NEVER HAD TO
function plunge({ isFree, held, rand, from, dir }) {
  const reach = TRACK_SIZE - 1
  let [x, y] = from
  // BOTH ENDS KEEP CLEAR OF THE PINS OF A CHIP TOO
  if (!isFree(x, y, reach + PITCH_SIZE)) return undefined
  const points = [from]
  const dives = []
  let run = 0
  const step = cells => [x + STEPS[dir][0] * PITCH_SIZE * cells, y + STEPS[dir][1] * PITCH_SIZE * cells]
  for (let cells = 0; cells < DIVER_LENGTH_CELLS;) {
    if (run >= 3 && dives.length > 0 && rand() < 0.3) break
    if (run >= 3 && rand() < 0.15) {
      points.push([x, y])
      dir = (dir + (rand() < 0.5 ? 1 : 7)) % 8
      run = 0
    }
    let ahead = 1
    while (ahead <= UNDER_LENGTH_CELLS && !isFree(...step(ahead), reach)) ahead++
    // NOTHING DIVES UNDER A CHIP, NOR RIGHT AFTER A BEND OR A VIA
    const isBlocked = Array.from({ length: ahead }, (_, n) => step(n + 1)).some(([u, v]) => !isInside(u, v) || held[Math.round(v / UNIT_SIZE) * COLS + Math.round(u / UNIT_SIZE)] === CHIP)
    if (ahead > UNDER_LENGTH_CELLS || isBlocked || (ahead > 1 && run < 2)) break
    if (ahead > 1) dives.push({ point: [x, y], dir: STEPS[dir] }, { point: step(ahead), dir: STEPS[dir] })
    ;[x, y] = step(ahead)
    run = ahead > 1 ? 0 : run + 1
    cells += ahead
  }
  if (dives.length === 0 || run < 2 || !isFree(x, y, reach + PITCH_SIZE)) return undefined
  points.push([x, y])
  return { points, dives }
}

// FINDS THE CHEAPEST OCTILINEAR CENTERLINE BETWEEN ANY FREE PORT OF TWO BODIES (DIJKSTRA OVER CELL, DIRECTION AND RUN)
function route({ held, used, rand, from: start, to: end, lanes, canCross, isLink = false }) {
  const cols = Math.floor(WIDTH / PITCH_SIZE) + 1
  const rows = Math.floor(HEIGHT / PITCH_SIZE) + 1
  const reach = (lanes - 1) / 2 * PITCH_SIZE
  // DEVICES STAND CLOSER THAN CHIPS, SO A LINK MAY BEND A CELL SOONER
  const stub = Math.ceil((reach + CLEAR_SIZE) / PITCH_SIZE) + (isLink ? 0 : 1)
  const noise = Float32Array.from({ length: cols * rows }, () => rand() * NOISE_COST)
  // A LINK KEEPS TO THE PART OF THE BOARD EVERY WINDOW SHOWS
  if (isLink) for (let j = 0; j < rows; j++) if (isCropped(j * PITCH_SIZE)) for (let i = 0; i < cols; i++) noise[j * cols + i] += CROP_COST
  // WHAT A CENTERLINE MEETS AT EACH CELL: 0 NOTHING, 1 A WALL, 2 A BUS IT WOULD HAVE TO DIVE UNDER
  const walls = new Uint8Array(cols * rows)
  const span = Math.ceil((reach + CLEAR_SIZE) / UNIT_SIZE)
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x = i * PITCH_SIZE
      const y = j * PITCH_SIZE
      let met = isInside(x, y, EDGE_SIZE + reach) ? 0 : 1
      for (let dj = -span; dj <= span && met !== 1; dj++)
        for (let di = -span; di <= span; di++) {
          if (Math.hypot(di, dj) * UNIT_SIZE > reach + CLEAR_SIZE) continue
          const u = x / UNIT_SIZE + di
          const v = y / UNIT_SIZE + dj
          if (u < 0 || v < 0 || u >= COLS || v >= ROWS) continue
          const owner = held[v * COLS + u]
          if (owner === CHIP || owner === TRACK) {
            met = 1
            break
          }
          if (owner === BUS) met = 2
        }
      walls[j * cols + i] = met
    }

  // PORTS: ONE PER PITCH ALONG EACH SIDE WHOSE PINS ARE ALL FREE, WITH A STRAIGHT STUB BEFORE THE FIRST BEND
  const ports = ({ id, x: cx, y: cy, half: [w, h], pins: [pw, ph] }) => {
    const found = []
    for (const side of SIDES) {
      const [sx, sy] = STEPS[side]
      const room = Math.floor(((sx === 0 ? pw : ph) - reach) / PITCH_SIZE)
      for (let k = -room; k <= room; k++) {
        const x = cx + (sx === 0 ? k * PITCH_SIZE : sx * w)
        const y = cy + (sx === 0 ? sy * h : k * PITCH_SIZE)
        // A PIN LEFT FREE BETWEEN TWO BUSES KEEPS THEM TELLABLE APART
        const isTaken = Array.from({ length: lanes + 2 }, (_, n) => (n - 1) * PITCH_SIZE - reach)
          .some(at => used.has(`${id} ${sx === 0 ? x + at : x} ${sx === 0 ? y : y + at}`))
        if (isTaken) continue
        const cells = Array.from({ length: stub }, (_, n) => [x + sx * (n + 1) * PITCH_SIZE, y + sy * (n + 1) * PITCH_SIZE])
        const isClear = cells.every(([px, py], n) => {
          const wall = walls[Math.round(py / PITCH_SIZE) * cols + Math.round(px / PITCH_SIZE)]
          return px > EDGE_SIZE && py > EDGE_SIZE && px < WIDTH - EDGE_SIZE && py < HEIGHT - EDGE_SIZE && (n < stub - 1 ? wall !== 2 : wall === 0)
        })
        if (isClear) found.push({ side, x, y, cell: [Math.round(cells.at(-1)[0] / PITCH_SIZE), Math.round(cells.at(-1)[1] / PITCH_SIZE)] })
      }
    }
    return found
  }
  const starts = ports(start)
  const goals = new Map(ports(end).map(port => [`${port.cell[0]} ${port.cell[1]} ${(port.side + 4) % 8}`, port]))

  const best = new Float64Array(cols * rows * 16).fill(Infinity)
  const before = new Int32Array(cols * rows * 16).fill(-1)
  const heap = []
  const push = (cost, state) => {
    let n = heap.push([cost, state]) - 1
    while (n > 0 && heap[(n - 1) >> 1][0] > heap[n][0]) {
      const up = (n - 1) >> 1
      ;[heap[n], heap[up]] = [heap[up], heap[n]]
      n = up
    }
  }
  const pop = () => {
    const top = heap[0]
    const last = heap.pop()
    if (heap.length === 0) return top
    heap[0] = last
    for (let n = 0; ;) {
      const left = 2 * n + 1
      const least = left + 1 < heap.length && heap[left + 1][0] < heap[left][0] ? left + 1 : left
      if (left >= heap.length || heap[least][0] >= heap[n][0]) return top
      ;[heap[n], heap[least]] = [heap[least], heap[n]]
      n = least
    }
  }
  const origin = new Map()
  for (const port of starts) {
    // RUN IS 1 ONCE A DIRECTION HELD FOR TWO CELLS, SO NO TWO BENDS SHARE A MITER
    const state = ((port.cell[1] * cols + port.cell[0]) * 8 + port.side) * 2 + 1
    const cost = rand() * 6
    if (cost < best[state]) {
      best[state] = cost
      origin.set(state, port)
      push(cost, state)
    }
  }
  while (heap.length > 0) {
    const [cost, state] = pop()
    if (cost > best[state]) continue
    const run = state & 1
    const dir = (state >> 1) % 8
    const cell = state >> 4
    const i = cell % cols
    const j = (cell - i) / cols
    const goal = run === 1 ? goals.get(`${i} ${j} ${dir}`) : undefined
    if (goal !== undefined) {
      const cells = []
      let at = state
      while (at !== -1) {
        cells.unshift(at >> 4)
        if (before[at] === -1) break
        at = before[at]
      }
      const port = origin.get(at)
      const raw = [[port.x, port.y], ...cells.map(one => [one % cols * PITCH_SIZE, Math.floor(one / cols) * PITCH_SIZE]), [goal.x, goal.y]]
      // WHERE THE CENTERLINE ENTERS AND LEAVES ANOTHER BUS
      const dives = []
      for (let n = 1; n < cells.length; n++)
        if ((walls[cells[n]] === 2) !== (walls[cells[n - 1]] === 2)) {
          const isEntry = walls[cells[n]] === 2
          dives.push({ point: raw[isEntry ? n : n + 1], dir: [Math.sign(raw[n + 1][0] - raw[n][0]), Math.sign(raw[n + 1][1] - raw[n][1])] })
        }
      return { points: raw.filter((point, n) => n === 0 || n === raw.length - 1 || Math.sign(point[0] - raw[n - 1][0]) !== Math.sign(raw[n + 1][0] - point[0]) || Math.sign(point[1] - raw[n - 1][1]) !== Math.sign(raw[n + 1][1] - point[1])), dives }
    }
    // A VIA NEEDS A STRAIGHT CELL ON EACH SIDE, SO NO BEND FOLLOWS A DIVE AT ONCE
    const met = before[state] === -1 ? 0 : walls[before[state] >> 4]
    for (const turn of run === 1 && met !== 2 ? [0, 1, 7, 2, 6] : [0]) {
      const next = (dir + turn) % 8
      const ni = i + STEPS[next][0]
      const nj = j + STEPS[next][1]
      if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue
      const wall = walls[nj * cols + ni]
      if (wall === 1 || (wall === 2 && (!canCross || turn !== 0 || run === 0))) continue
      const price = cost + (next % 2 === 1 ? Math.SQRT2 : 1) + (turn === 0 ? 0 : turn === 1 || turn === 7 ? BEND_COST : RIGHT_BEND_COST) + noise[nj * cols + ni] + (wall === 2 ? CROSS_COST / 8 : 0)
      const to = ((nj * cols + ni) * 8 + next) * 2 + (turn === 0 ? 1 : 0)
      if (price >= best[to]) continue
      best[to] = price
      before[to] = state
      push(price, to)
    }
  }
  return undefined
}

// MOVES A POLYLINE SIDEWAYS, MITERING EACH BEND
function offset(points, by) {
  const dirs = points.slice(1).map((point, n) => {
    const length = Math.hypot(point[0] - points[n][0], point[1] - points[n][1])
    return [(point[0] - points[n][0]) / length, (point[1] - points[n][1]) / length]
  })
  return points.map((point, n) => {
    const [ax, ay] = dirs[Math.max(0, n - 1)]
    const [bx, by_] = dirs[Math.min(dirs.length - 1, n)]
    const scale = by / (1 + ax * bx + ay * by_)
    return [point[0] - (ay + by_) * scale, point[1] + (ax + bx) * scale]
  })
}

// CUTS A LANE WHERE ITS BUNDLE DIVES: THE COPPER LEFT ON TOP, THE STRETCHES UNDERNEATH AND THE VIAS BETWEEN THEM
function cutDives(points, dives, by) {
  const vias = []
  let top = ''
  let under = ''
  let left = [points[0]]
  let n = 1
  for (const [turn, { point, dir }] of dives.entries()) {
    const length = Math.hypot(...dir)
    const aimed = [point[0] - dir[1] / length * by, point[1] + dir[0] / length * by]
    // THE VIA GOES WHERE THE LANE COMES CLOSEST TO IT, SINCE AN INNER LANE BENDS SOONER THAN THE MIDDLE OF ITS BUNDLE
    let best = { gap: Infinity }
    for (let k = n; k < points.length; k++) {
      const [ax, ay] = k === n ? left.at(-1) : points[k - 1]
      const [bx, by_] = points[k]
      const size = (bx - ax) ** 2 + (by_ - ay) ** 2
      const share = size === 0 ? 0 : Math.min(1, Math.max(0, ((aimed[0] - ax) * (bx - ax) + (aimed[1] - ay) * (by_ - ay)) / size))
      const at = [ax + (bx - ax) * share, ay + (by_ - ay) * share]
      const gap = Math.hypot(at[0] - aimed[0], at[1] - aimed[1])
      if (gap < best.gap - 0.01) best = { gap, at, k }
    }
    const via = best.at.map(round)
    left.push(...points.slice(n, best.k), via)
    if (turn % 2 === 0) top += draw(left)
    else under += draw(left)
    vias.push(via)
    left = [via]
    n = best.k
  }
  left.push(...points.slice(n))
  return { top: top + draw(left), under, vias }
}

// SPLITS A SIDE'S FREE PINS INTO RUNS OF ONE TO FIVE THAT LEAVE THE CHIP TOGETHER
function groups(site, index, side, used, rand) {
  const [w, h] = half(index)
  const [sx, sy] = STEPS[side]
  const room = (sx === 0 ? SITES[index].w : SITES[index].h) / 2 - CORNER_SIZE
  const runs = []
  let run = []
  for (let at = -room; at <= room; at += PITCH_SIZE) {
    const x = site.x + (sx === 0 ? at : sx * w)
    const y = site.y + (sx === 0 ? sy * h : at)
    if (used.has(`${index} ${x} ${y}`)) {
      if (run.length > 0) runs.push(run)
      run = []
      continue
    }
    run.push([x, y])
    if (run.length < 1 + Math.floor(rand() * 5)) continue
    runs.push(run)
    run = []
  }
  if (run.length > 0) runs.push(run)
  return runs.map(pins => ({ lanes: pins.length, at: [(pins[0][0] + pins.at(-1)[0]) / 2, (pins[0][1] + pins.at(-1)[1]) / 2] }))
}

// GROWS A BUNDLE OF TRACKS FROM A POINT, BENDING BY 45 DEGREES, EACH LANE ENDING A STEP PAST THE ONE BEFORE
function grow({ isFree, rand, from, dir, lanes, length, isLoose = false }) {
  const reach = (lanes - 1) / 2 * PITCH_SIZE
  const points = [from]
  let [x, y] = from
  let at = dir
  let run = 0
  let steps = 0
  if (isLoose && !isFree(x, y, reach + 10)) return undefined
  while (steps < length) {
    if (run >= 2 + lanes / 2 && rand() < 0.3) {
      const turned = (at + (rand() < 0.5 ? 1 : 7)) % 8
      points.push([x, y])
      at = turned
      run = 0
    }
    const nx = x + STEPS[at][0] * PITCH_SIZE
    const ny = y + STEPS[at][1] * PITCH_SIZE
    // A CHIP'S FIRST STEPS CROSS ITS OWN EDGE
    const isStub = !isLoose && steps < 2
    const isOpen = isStub
      ? Array.from({ length: lanes }, (_, n) => (n - (lanes - 1) / 2) * PITCH_SIZE).every(shift => isFree(nx - STEPS[at][1] * shift + STEPS[at][0] * 6, ny + STEPS[at][0] * shift + STEPS[at][1] * 6, 4))
      : isFree(nx, ny, reach + 10)
    if (!isOpen) break
    x = nx
    y = ny
    run++
    steps++
  }
  if (steps < 3 + lanes / 2 || run < 2) return undefined
  points.push([x, y])
  const [ux, uy] = [STEPS[at][0] / Math.hypot(...STEPS[at]), STEPS[at][1] / Math.hypot(...STEPS[at])]
  const isRising = rand() < 0.5
  return Array.from({ length: lanes }, (_, n) => {
    const lane = offset(points, (n - (lanes - 1) / 2) * PITCH_SIZE)
    const back = Math.min((isRising ? n : lanes - 1 - n) * PITCH_SIZE, Math.hypot(x - points.at(-2)[0], y - points.at(-2)[1]) - 8)
    const end = lane.at(-1)
    lane[lane.length - 1] = [end[0] - ux * back, end[1] - uy * back]
    return lane
  })
}

const round = n => Number(n.toFixed(1))
const draw = points => `M${points.map(point => `${round(point[0])} ${round(point[1])}`).join('L')}`
const measure = points => Math.round(points.slice(1).reduce((sum, point, n) => sum + Math.hypot(point[0] - points[n][0], point[1] - points[n][1]), 0))
