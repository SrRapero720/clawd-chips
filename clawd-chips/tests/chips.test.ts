import { describe, expect, test } from 'claude-code/testing'

import { BOARD } from '../hooks/board.js'
import { DEVICES, EFFECTS, EMPTY, OPUS_3, PITCH_SIZE, RAMPS, SITES, SOCKET_PAD_SIZE, SWAP, createScene, insert, isSpent, isUltra, labelOf, quench, retarget, seat, siteOf, spark, speedsOf } from '../hooks/chips.js'
import type { Lane as Wire } from '../hooks/chips.js'
import type { Board, Fx, Loop, Pace } from '../types'

const T0 = 1_000_000
// LONG PAST ANY RAMP, SO EVERY LEVEL HAS SETTLED
const SETTLE_MS = 600_000
const KINDS = ['done', 'cut', 'fuse', 'fault', 'brownout', 'purge', 'irq', 'hold']
const LEVELS = ['low', 'medium', 'high', 'xhigh', 'max']
const MYTHOS = 'claude-mythos-5-2'
const FABLE = 'claude-fable-5-2'
const OPUS = 'claude-opus-5-6'
const SONNET = 'claude-sonnet-5-5'
const HAIKU = 'claude-haiku-5-5'
const ELEMENTS = ['svg', 'style', 'defs', 'clipPath', 'radialGradient', 'stop', 'g', 'path', 'rect', 'circle', 'ellipse']
const SMIL = ['animate', 'animateTransform', 'animateMotion', 'animateColor', 'set', 'mpath', 'discard']
const KEYWORDS = new Set(['none', 'linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'step-start', 'step-end', 'infinite', 'normal', 'reverse', 'alternate',
  'alternate-reverse', 'forwards', 'backwards', 'both', 'running', 'paused', 'initial', 'inherit', 'unset'])

type Loops = Record<string, Loop>

const scene = createScene(BOARD)
const loop = (site: number, model: string, more: Partial<Loop> = {}): Loop => ({ turnId: `t${site}`, site, model, effort: 'high', isUltra: false, ...more })
const main = (effort = 'high', isUltra = false): Loops => ({ main: loop(2, OPUS, { effort, isUltra }) })
const hot = (loops: Loops): Loops => Object.fromEntries(Object.entries(loops).map(([key, running]) => [key, { ...running, isUltra: true }]))
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b))
const CALM: Loops = { main: loop(2, OPUS), a3: loop(3, SONNET) }
const DUO: Loops = { a3: loop(3, SONNET), a4: loop(4, HAIKU) }
const OUTER: Loops = { a1: loop(1, FABLE), a2: loop(2, OPUS), a3: loop(3, SONNET), a4: loop(4, HAIKU) }
const ALL: Loops = { main: loop(2, OPUS, { turnId: 'm1' }), ...OUTER }

// AIMS THE BOARD AT THE LOOPS AND LETS EVERY RAMP SETTLE
const settled = (board: Board, atMs: number, loops: Loops) => retarget(retarget(board, atMs, loops), atMs + SETTLE_MS, loops)
// THE SOCKET HOLDS OPUS, ITS SLIDE PLAYED, NOTHING RUNNING
const rest = () => retarget(seat(EMPTY, OPUS, T0), T0 + SWAP.ms + 1, {})
// EVERY CHIP UP AT ULTRA, A SWAP PLAYING, ONE EFFECT OF EACH KIND, THE LOW LIGHT AND THE TOP CONTEXT BAND
const busiest = (rampMs: number) => {
  const atMs = T0 + 10_000 + rampMs
  let board = retarget(retarget(rest(), T0 + 10_000, hot(ALL)), atMs, hot(ALL))
  board = seat(board, SONNET, atMs)
  for (const [n, kind] of KINDS.entries()) board = spark(board, { kind, site: EFFECTS[kind]?.isWide === true ? -1 : n % 5, atMs })
  return retarget({ ...board, isLow: true, context: 3 }, atMs + 300, hot(ALL))
}
// EVERY STATE THE DRAWING TESTS WALK THROUGH
const states = (): [string, Board][] => [
  ['empty', EMPTY],
  ['sliding in', retarget(seat(EMPTY, OPUS, T0), T0 + 400, {})],
  ['at rest', rest()],
  ['calm', settled(rest(), T0 + 10_000, CALM)],
  ['two agents', settled(rest(), T0 + 10_000, DUO)],
  ['ramping up', retarget(rest(), T0 + 10_000, hot(ALL))],
  ['every chip up', settled(rest(), T0 + 10_000, hot(ALL))],
  ['mythos seated', settled(retarget(seat(EMPTY, MYTHOS, T0), T0 + SWAP.ms + 1, {}), T0 + 10_000, CALM)],
  ['busiest', busiest(500)],
  ['busiest settled', busiest(SETTLE_MS)],
]

// THE PROBLEMS THAT KEEP THE DRAWING FROM BEING ONE WELL-FORMED XML ELEMENT
const malformed = (svg: string) => {
  const problems: string[] = []
  const open: string[] = []
  const TAG = /<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[A-Za-z_:][\w.:-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y
  const ATTRIBUTE = /([A-Za-z_:][\w.:-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/g
  const entities = (text: string, where: string) => {
    for (const amp of text.matchAll(/&/g)) if (!/^&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/.test(text.slice(amp.index))) problems.push(`a bare & in ${where}`)
  }
  let roots = 0
  let at = 0
  while (at < svg.length) {
    const lt = svg.indexOf('<', at)
    const text = svg.slice(at, lt === -1 ? svg.length : lt)
    if (open.length === 0 && text.trim() !== '') problems.push('text outside the root')
    entities(text, 'text')
    if (lt === -1) break
    if (svg.startsWith('<!--', lt)) {
      const end = svg.indexOf('-->', lt)
      if (end === -1) return [...problems, 'an unclosed comment']
      at = end + 3
      continue
    }
    TAG.lastIndex = lt
    const tag = TAG.exec(svg)
    if (tag === null) return [...problems, `no tag parses at ${lt}: ${svg.slice(lt, lt + 60)}`]
    const [whole, closing, name = '', attributes = '', selfClosing] = tag
    const names = [...attributes.matchAll(ATTRIBUTE)].map(attribute => {
      entities(attribute[2] ?? attribute[3] ?? '', `${name}'s ${attribute[1]}`)
      return attribute[1]
    })
    if (new Set(names).size !== names.length) problems.push(`a repeated attribute on ${name}`)
    if (closing === '/') {
      if (attributes.trim() !== '' || selfClosing === '/') problems.push(`a bad closing tag ${whole}`)
      const opened = open.pop()
      if (opened !== name) problems.push(`</${name}> closes <${opened}>`)
    } else {
      if (open.length === 0) roots++
      if (selfClosing !== '/') open.push(name)
    }
    at = lt + whole.length
  }
  if (open.length > 0) problems.push(`left open: ${open.join(' ')}`)
  if (roots !== 1) problems.push(`${roots} roots`)
  return problems
}

// SPLITS A CSS VALUE AT A SEPARATOR OUTSIDE PARENTHESES
const splitTop = (value: string, separator: RegExp) => {
  const parts: string[] = []
  let depth = 0
  let part = ''
  for (const char of value) {
    if (char === '(') depth++
    if (char === ')') depth--
    if (depth === 0 && separator.test(char)) {
      parts.push(part)
      part = ''
    } else part += char
  }
  return [...parts, part].map(piece => piece.trim()).filter(piece => piece !== '')
}

// EVERY ANIMATION NAME THE STYLE SHEET AND THE STYLE ATTRIBUTES USE
const animationNames = (svg: string) => {
  const names = new Set<string>()
  for (const match of svg.matchAll(/(?<![\w-])animation(-name)?\s*:\s*([^;}"]*)/g)) {
    for (const animation of splitTop((match[2] ?? '').replace(/!important/g, ''), /,/)) {
      for (const token of splitTop(animation, /\s/)) {
        if (KEYWORDS.has(token) || /^[-+]?[\d.]+(m?s)?$/.test(token) || /^[\w-]+\(/.test(token)) continue
        names.add(token)
      }
    }
  }
  return names
}

// EVERY ELEMENT OF THE DRAWING: ITS TAG AND ITS ATTRIBUTES
const elements = (svg: string) => [...svg.matchAll(/<([A-Za-z][\w:-]*)((?:\s+[\w:-]+="[^"]*")*)\s*\/?>/g)].map(match => ({
  tag: match[1] ?? '',
  attrs: Object.fromEntries([...(match[2] ?? '').matchAll(/([\w:-]+)="([^"]*)"/g)].map(attribute => [attribute[1], attribute[2]])) as Record<string, string | undefined>,
}))
const classesOf = (attrs: Record<string, string | undefined>) => (attrs.class ?? '').split(/\s+/)
// HOW MANY ELEMENTS CARRY THE CLASS
const classed = (svg: string, name: string) => elements(svg).filter(element => classesOf(element.attrs).includes(name)).length
// THE PATHS BITS RUN ON: EVERY MOVING LANE, A PATH OF CLASS y WITH ITS OWN kN
const laneNameOf = (attrs: Record<string, string | undefined>) => classesOf(attrs).find(name => /^k\d+$/.test(name))
const laneElements = (svg: string) => elements(svg).filter(element => element.tag === 'path' && classesOf(element.attrs).includes('y') && laneNameOf(element.attrs) !== undefined)
const carried = (svg: string) => new Set(laneElements(svg).map(element => element.attrs.d))
const pathsOf = (lanes: readonly Wire[]) => new Set(lanes.map(lane => lane.d))
const busOf = (a: number, b: number) => BOARD.buses.find(bus => (bus.a === a && bus.b === b) || (bus.a === b && bus.b === a))
const carries = (svg: string) => {
  const paths = carried(svg)
  return (a: number, b: number) => busOf(a, b)?.lanes.map(lane => paths.has(lane.d)) ?? []
}

const seconds = (text: string) => {
  const match = /^\s*(-?[\d.]+)(ms|s)\s*$/.exec(text)
  return match === null ? Number.NaN : Number(match[1]) / (match[2] === 'ms' ? 1_000 : 1)
}
// THE BODIES OF EVERY RULE WITH THIS EXACT SELECTOR
const rule = (svg: string, selector: string) => [...svg.matchAll(new RegExp(`(?:^|[}>])${selector.replace(/[.()]/g, '\\$&')}\\{([^}]*)\\}`, 'g'))].map(match => match[1] ?? '')
const declared = (body: string, property: string) => new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`).exec(body)?.[1]?.trim()
// THE LAST DECLARATION OF A PROPERTY, AS THE CASCADE PICKS IT, SPLIT INTO ITS ANIMATION LIST
const listed = (body: string, property: string) => splitTop([...body.matchAll(new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, 'g'))].at(-1)?.[1] ?? '', /,/)
const dashesOf = (value: string | undefined) => (value === undefined ? [] : value.split(/[\s,]+/).map(Number))
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.NaN

type Lane = {
  d: string
  n: number
  isBusy: boolean
  width: number
  name: string | undefined
  isDot: boolean
  quiet: number[]
  dot: number[]
  busy: number[]
  duration: number
  delay: number
  keyframes: { from: string; to: string } | null
  // -1 RUNS ALONG d AND 1 AGAINST IT
  way: number
  isReverse: boolean
  // THE SECOND ANIMATION OF A LANE WHOSE CLOCK IS TURNING
  turn: { name: string; duration: number; delay: number; iterations: string; direction: string } | null
}
// EVERY MOVING LANE OF THE DRAWING, READ BACK FROM ITS CLASSES, ITS RULES AND ITS KEYFRAMES
const lanesOf = (svg: string): Lane[] => laneElements(svg).map(element => {
  const n = Number(laneNameOf(element.attrs)?.slice(1))
  const own = rule(svg, `.k${n}`).join(';')
  const frames = new RegExp(`@keyframes k${n}\\{from\\{([^}]*)\\}to\\{([^}]*)\\}\\}`).exec(svg)
  const isReverse = listed(own, 'animation-direction')[0] === 'reverse'
  const [name, second] = listed(own, 'animation-name')
  const [duration = '', turning = ''] = listed(own, 'animation-duration')
  const [delay = '', turnDelay = ''] = listed(own, 'animation-delay')
  return {
    d: element.attrs.d ?? '',
    n,
    isBusy: classesOf(element.attrs).includes('yb'),
    width: Number(declared(own, 'stroke-width')),
    name,
    isDot: classesOf(element.attrs).includes('yq'),
    quiet: dashesOf(declared(own, 'stroke-dasharray')),
    dot: dashesOf(declared(rule(svg, `.yq.k${n}`).join(';'), 'stroke-dasharray')),
    busy: dashesOf(declared(rule(svg, `.yb.k${n}`).join(';'), 'stroke-dasharray')),
    duration: seconds(duration),
    delay: seconds(delay),
    keyframes: frames === null ? null : { from: frames[1] ?? '', to: frames[2] ?? '' },
    way: Math.sign(Number(declared(frames?.[2] ?? '', 'stroke-dashoffset'))) * (isReverse ? -1 : 1),
    isReverse,
    turn: second === undefined ? null : { name: second, duration: seconds(turning), delay: seconds(turnDelay), iterations: listed(own, 'animation-iteration-count')[1] ?? '', direction: listed(own, 'animation-direction')[1] ?? 'normal' },
  }
})
// THE LANES OF EACH BUS IN BOARD ORDER, EACH WITH THE LANE DRAWN ON IT
const placed = (svg: string) => {
  const drawn = lanesOf(svg)
  return BOARD.buses.map(bus => ({ bus, lanes: bus.lanes.map(lane => ({ lane, drawn: drawn.find(found => found.d === lane.d) })) }))
}
const rowOf = (lane: Lane) => sum(lane.quiet)
const speedOfLane = (lane: Lane | undefined) => (lane === undefined ? Number.NaN : rowOf(lane) / lane.duration)
// THE PIXELS PER SECOND OF EACH LANE OF THE CORE'S FOUR BUSES
const coreSpeeds = (svg: string) => placed(svg).filter(({ bus }) => bus.a === 0 || bus.b === 0).flatMap(({ lanes }) => lanes.map(({ drawn }) => speedOfLane(drawn)))
// THE LOOPS OF EVERY CHIP LIT, THE MAIN ONE AT A LEVEL, SO ALL 16 LANES OF THE CORE'S BUSES ARE DRAWN
const lit = (effort: string, isUltra = false): Loops => {
  const loops = Object.fromEntries(Object.entries(ALL).map(([key, running]) => [key, { ...running, effort }]))
  return isUltra ? hot(loops) : loops
}
// THE LANES WIRED TO EACH DEVICE, EACH WITH THE LANE DRAWN ON IT
const linked = (svg: string) => {
  const drawn = lanesOf(svg)
  return BOARD.links.map(lanes => lanes.map(lane => ({ lane, drawn: drawn.find(found => found.d === lane.d) })))
}
const linkPaths = () => pathsOf(BOARD.links.flat())
// THE LANES OF THE CORE'S BUS TO A SITE
const busLanes = (svg: string, site: number) => placed(svg).find(({ bus }) => bus.a === 0 && bus.b === site)?.lanes ?? []

type Body = { name: string; left: number; right: number; top: number; bottom: number }
const bodyAt = (name: string, x: number, y: number, w: number, h: number): Body => ({ name, left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2 })
const EDGE_TOLERANCE = 1e-6
// THE POINTS OF A PATH OF M AND L COMMANDS
const pointsOf = (d: string) => [...d.matchAll(/(-?[\d.]+)\s+(-?[\d.]+)/g)].map(match => ({ x: Number(match[1]), y: Number(match[2]) }))
const onEdge = (point: { x: number; y: number }, body: Body) => {
  const inside = point.x >= body.left - EDGE_TOLERANCE && point.x <= body.right + EDGE_TOLERANCE && point.y >= body.top - EDGE_TOLERANCE && point.y <= body.bottom + EDGE_TOLERANCE
  const edges = [Math.abs(point.x - body.left), Math.abs(point.x - body.right), Math.abs(point.y - body.top), Math.abs(point.y - body.bottom)]
  return inside && edges.some(gap => gap <= EDGE_TOLERANCE)
}
const overlaps = (a: Body, b: Body) => a.left < b.right - EDGE_TOLERANCE && b.left < a.right - EDGE_TOLERANCE && a.top < b.bottom - EDGE_TOLERANCE && b.top < a.bottom - EDGE_TOLERANCE
const isInside = (point: { x: number; y: number }, body: Body) => point.x > body.left + EDGE_TOLERANCE && point.x < body.right - EDGE_TOLERANCE && point.y > body.top + EDGE_TOLERANCE && point.y < body.bottom - EDGE_TOLERANCE
// THE POINTS OF EACH SUBPATH OF A PATH
const subpathsOf = (d: string) => d.split('M').filter(part => part.trim() !== '').map(part => pointsOf(`M${part}`))
// A POINT EVERY SAMPLE_PX ALONG EVERY SEGMENT OF A PATH, ENDS INCLUDED
const SAMPLE_PX = 6
const sampled = (d: string) => subpathsOf(d).flatMap(points => points.slice(1).flatMap((to, n) => {
  const from = points[n] ?? to
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / SAMPLE_PX))
  return Array.from({ length: steps + 1 }, (_, step) => ({ x: from.x + (to.x - from.x) * step / steps, y: from.y + (to.y - from.y) * step / steps }))
}))
const lengthOf = (points: { x: number; y: number }[]) => sum(points.slice(1).map((to, n) => Math.hypot(to.x - (points[n]?.x ?? 0), to.y - (points[n]?.y ?? 0))))
// HOW MANY QUARTER TURNS A PATH MAKES: A 90 DEGREE CORNER OR TWO CUTS OF 45 COUNT ONE
const turnsOf = (points: { x: number; y: number }[]) => {
  let total = 0
  let before = Number.NaN
  for (const [n, to] of points.slice(1).entries()) {
    const from = points[n]
    if (from === undefined || (from.x === to.x && from.y === to.y)) continue
    const heading = Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI
    if (!Number.isNaN(before)) total += Math.abs(((heading - before + 540) % 360) - 180)
    before = heading
  }
  return Math.round(total / 90)
}
const socketBody = (): Body => bodyAt('the core socket', BOARD.sites[0]?.x ?? 0, BOARD.sites[0]?.y ?? 0, (SITES[0]?.w ?? 0) + 2 * SOCKET_PAD_SIZE, (SITES[0]?.h ?? 0) + 2 * SOCKET_PAD_SIZE)
// THE BOX OF THE TWO SILK LINES, READ OFF THE DRAWING
const titleBody = (): Body => {
  const pixels = [...(/class="sk" d="([^"]*)"/.exec(scene(EMPTY))?.[1] ?? '').matchAll(/M(-?[\d.]+) (-?[\d.]+)([hv])(-?[\d.]+)/g)].map(match => ({ x: Number(match[1]), y: Number(match[2]), w: match[3] === 'h' ? Number(match[4]) : 0, h: match[3] === 'v' ? Number(match[4]) : 0 }))
  const box: Body = { name: 'the title', left: Math.min(...pixels.map(pixel => pixel.x)), right: Math.max(...pixels.map(pixel => pixel.x + pixel.w)), top: Math.min(...pixels.map(pixel => pixel.y)), bottom: Math.max(...pixels.map(pixel => pixel.y + pixel.h)) }
  expect(pixels.length > 0, 'the title is drawn').toBe(true)
  return box
}
const deviceBody = (index: number): Body => {
  const device = BOARD.devices[index]
  const size = DEVICES[device?.kind ?? '']
  return bodyAt(`device ${index} ${device?.kind}`, device?.x ?? 0, device?.y ?? 0, size?.w ?? 0, size?.h ?? 0)
}
// WHEN EVERY LANE OF EVERY BUS IS DRAWN
const crowd = () => settled(rest(), T0 + 10_000, ALL)
const phases = (svg: string) => new Map(lanesOf(svg).map(lane => [lane.d, (((-lane.delay / lane.duration) % 1) + 1) % 1]))

// ONE STOP OF A tN: WHERE IN THE TURN IT SITS, ITS OFFSET AND THE EASING TOWARD THE NEXT
type Stop = { at: number; offset: number; y1: number; y2: number }
const stopsOf = (svg: string, name: string): Stop[] => {
  const body = new RegExp(`@keyframes ${name}\\{((?:[^{}]*\\{[^{}]*\\})+)\\}`).exec(svg)?.[1] ?? ''
  return [...body.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, key = '', rules = '']) => {
    const curve = /cubic-bezier\(([^)]*)\)/.exec(rules)?.[1]?.split(',').map(Number)
    if (curve !== undefined) expect(Math.abs((curve[0] ?? 0) - 1 / 3) < 1e-3 && Math.abs((curve[2] ?? 0) - 2 / 3) < 1e-3, `${name} easing is linear in time: ${curve}`).toBe(true)
    return { at: key === 'from' ? 0 : key === 'to' ? 1 : Number.parseFloat(key) / 100, offset: Number(declared(rules, 'stroke-dashoffset')), y1: curve?.[1] ?? 1 / 3, y2: curve?.[3] ?? 2 / 3 }
  })
}
// WHERE A LANE STANDS tau SECONDS AFTER ITS DRAWING, BY kN ALONE AND BY tN ALONE
type Motion = { lane: Lane; row: number; turnS: number; stops: Stop[]; byK: (tau: number) => number; byT: (tau: number) => number; at: (tau: number) => number }
const motionsOf = (svg: string) => new Map(lanesOf(svg).map((lane): [string, Motion] => {
  const end = Number(declared(lane.keyframes?.to ?? '', 'stroke-dashoffset'))
  const stops = lane.turn === null ? [] : stopsOf(svg, lane.turn.name)
  const turnS = lane.turn?.duration ?? 0
  const byK = (tau: number) => {
    const run = ((((tau - lane.delay) / lane.duration) % 1) + 1) % 1
    return end * (lane.isReverse ? 1 - run : run)
  }
  const byT = (tau: number) => {
    const x = tau / turnS
    const next = stops.findIndex((stop, n) => n > 0 && x <= stop.at + 1e-9)
    const from = stops[next - 1]
    const to = stops[next]
    if (from === undefined || to === undefined) return Number.NaN
    const s = (x - from.at) / (to.at - from.at)
    return from.offset + (to.offset - from.offset) * (3 * (1 - s) ** 2 * s * from.y1 + 3 * (1 - s) * s ** 2 * from.y2 + s ** 3)
  }
  return [lane.d, { lane, row: rowOf(lane), turnS, stops, byK, byT, at: tau => (lane.turn !== null && tau <= turnS ? byT(tau) : byK(tau)) }]
}))
// THE SHORTEST WAY BETWEEN TWO OFFSETS OF A ROW OF LIGHTS
const wrapped = (gap: number, row: number) => gap - row * Math.round(gap / row)
const STEP_S = 0.04
// PIXELS PER SECOND AT tau, READ FORWARD (side 1) OR BACKWARD (side -1), EXACT FOR AN EVEN CHANGE OF SPEED
const velocity = (offset: (tau: number) => number, row: number, tau: number, side: 1 | -1) => {
  const near = wrapped(offset(tau + side * STEP_S) - offset(tau), row)
  const far = wrapped(offset(tau + 2 * side * STEP_S) - offset(tau), row)
  return side * (4 * near - far) / (2 * STEP_S)
}
const TURN_S = RAMPS.turnMs / 1_000

// WHAT A PACE HAS COUNTED AND HOW FAST IT RUNS AT A MOMENT
const paceAt = (pace: Pace, ms: number) => {
  const e = (ms - pace.atMs) / 1_000
  const eased = Math.min(e, TURN_S)
  return {
    beats: pace.beats + pace.from * eased + (pace.to - pace.from) * eased ** 2 / (2 * TURN_S) + pace.to * Math.max(0, e - TURN_S),
    speed: pace.from + (pace.to - pace.from) * eased / TURN_S,
  }
}

// THE DRAWN PATHS OF EACH FADING GROUP, BY ITS CLASS vN OR pN, AND UNDER '' THOSE IN NONE
const fadesOf = (svg: string) => {
  const open: string[] = []
  const found = new Map<string, { d: string; classes: string[] }[]>([['', []]])
  for (const [, closing, attributes, selfClosing, path] of svg.matchAll(/<(\/?)g\b([^>]*?)(\/?)>|<path([^>]*)>/g)) {
    if (path === undefined) {
      if (closing === '/') open.pop()
      else if (selfClosing !== '/') open.push(/class="([^"]*)"/.exec(attributes ?? '')?.[1] ?? '')
      continue
    }
    const [{ attrs } = { attrs: {} as Record<string, string | undefined> }] = elements(`<path${path}>`)
    if (!classesOf(attrs).includes('y')) continue
    const fade = [...open].reverse().find(name => /^[vp]\d+$/.test(name)) ?? ''
    found.set(fade, [...(found.get(fade) ?? []), { d: attrs.d ?? '', classes: classesOf(attrs) }])
  }
  return found
}
// THE LEVEL A GROUP FADES FROM AND TO, AND FOR HOW LONG
const fadeOf = (svg: string, name: string) => {
  const own = rule(svg, `.${name}`).join(';')
  const frames = new RegExp(`@keyframes ${name}\\{from\\{stroke-opacity:([\\d.]+)\\}to\\{stroke-opacity:([\\d.]+)\\}\\}`).exec(svg)
  return { from: Number(frames?.[1]), to: Number(frames?.[2]), held: Number(declared(own, 'stroke-opacity')), animation: declared(own, 'animation') ?? '' }
}

describe('siteOf', () => {
  test('names each family its site, in any case, under provider prefixes and with [1m]', () => {
    const cases: [string, number][] = [
      [MYTHOS, 1], [FABLE, 1], ['CLAUDE-FABLE-5-2', 1], ['us.anthropic.claude-mythos-5-2-v1:0', 1], ['fable[1m]', 1],
      [OPUS, 2], ['opus', 2], ['opus[1m]', 2], ['Opus[1m]', 2], ['CLAUDE-OPUS-5-6', 2], ['claude-opus-5-6[1m]', 2], ['global.anthropic.claude-opus-5-6-v1:0', 2], ['claude-opus-5-6@20261001', 2],
      [SONNET, 3], ['Sonnet[1m]', 3], ['eu.anthropic.claude-sonnet-5-5-20261001-v1:0', 3],
      ['claude-haiku-5-5-20261001', 4], ['HAIKU', 4], ['us.anthropic.claude-haiku-5-5', 4],
      ['house-model', 0], ['', 0], ['gpt-5', 0],
    ]
    for (const [model, site] of cases) expect(siteOf(model), model).toBe(site)
  })
})

describe('labelOf', () => {
  test('reads a family and its version off a model id', () => {
    const cases: [string, string][] = [
      [OPUS, 'OPUS 5.6'], [FABLE, 'FABLE 5.2'], ['claude-opus-5', 'OPUS 5'], ['claude-haiku-5-5-20261001', 'HAIKU 5.5'],
      ['claude-opus-5-20261001', 'OPUS 5'], ['opus[1m]', 'OPUS'], ['house-model', ''], [SONNET, 'SONNET 5.5'], [MYTHOS, 'MYTHOS 5.2'],
    ]
    for (const [model, label] of cases) expect(labelOf(model), model).toBe(label)
  })
})

describe('SITES', () => {
  test('chips shrink from site 1 to 4 and the core is as big as site 1', () => {
    expect(SITES.length).toBe(5)
    for (const n of [1, 2, 3]) {
      const bigger = SITES[n]
      const smaller = SITES[n + 1]
      expect(smaller !== undefined && bigger !== undefined, `site ${n + 1}`).toBe(true)
      if (smaller === undefined || bigger === undefined) continue
      expect(smaller.w <= bigger.w && smaller.h <= bigger.h, `site ${n + 1} grows past site ${n}`).toBe(true)
      expect(smaller.w * smaller.h < bigger.w * bigger.h, `site ${n + 1} is not smaller than site ${n}`).toBe(true)
    }
    expect([SITES[0]?.w, SITES[0]?.h]).toEqual([SITES[1]?.w, SITES[1]?.h])
  })
})

describe('speedsOf and isUltra', () => {
  const at = (site: number, effort: string, isUltra = false) => loop(site, OPUS, { effort, isUltra })
  const rest = speedsOf({})[0] ?? Number.NaN
  // THE SPEED OF EACH LEVEL, READ OFF THE CORE
  const level = (effort: string) => speedsOf(main(effort))[0] ?? Number.NaN

  test('ten speeds, all at one rest speed with no loop, below every level', () => {
    expect(speedsOf({})).toEqual(Array(10).fill(rest))
    expect(rest > 0).toBe(true)
    for (const effort of [...LEVELS, '']) expect(level(effort) > rest, effort).toBe(true)
  })

  test('each thinking level runs faster than the one below it, on the core, a chip and the edges', () => {
    for (const [index, loops] of [[0, (effort: string) => main(effort)], [5, (effort: string) => main(effort)], [3, (effort: string) => ({ a3: at(3, effort) })]] as const) {
      const speeds = LEVELS.map(effort => speedsOf(loops(effort))[index] ?? Number.NaN)
      for (let n = 1; n < speeds.length; n++) expect((speeds[n] ?? 0) > (speeds[n - 1] ?? 0), `${index}: ${LEVELS[n]} is not faster than ${LEVELS[n - 1]}`).toBe(true)
    }
  })

  test('an unknown effort counts as medium', () => {
    for (const effort of ['', 'turbo']) expect(speedsOf({ ...main(effort), a3: at(3, effort) }), effort).toEqual(speedsOf({ ...main('medium'), a3: at(3, 'medium') }))
  })

  test("the core follows the loop under 'main' alone, a chip its hardest agent and the edges the core", () => {
    const loops: Loops = { ...main('low'), a1: at(1, 'max'), a3: at(3, 'low'), b3: at(3, 'xhigh'), c3: at(3, 'medium') }
    expect(speedsOf(loops)).toEqual([level('low'), level('max'), rest, level('xhigh'), rest, level('low'), level('low'), rest, level('low'), rest])
    expect(speedsOf({ a2: at(2, 'high') })).toEqual([rest, rest, level('high'), rest, rest, level('high'), rest, -level('high'), rest, rest])
  })

  test("with no main loop the edges follow the hardest agent, also one whose model names no site", () => {
    const agents = speedsOf({ a1: at(1, 'low'), a3: at(3, 'xhigh'), a4: at(4, 'medium') })
    expect(agents[5]).toBe(level('xhigh'))
    expect(agents.slice(6)).toEqual([-level('low'), rest, -level('xhigh'), -level('medium')])
    expect(speedsOf({ a0: at(0, 'high') })).toEqual([rest, rest, rest, rest, rest, level('high'), rest, rest, rest, rest])
  })

  test("the lanes to a chip run at the core's speed while both work, backward at the chip's while the core rests, at rest while it sleeps", () => {
    const sonnet = { a3: at(3, 'max') }
    expect(speedsOf({ ...main('low'), ...sonnet }).slice(6)).toEqual([rest, rest, level('low'), rest])
    expect(speedsOf(sonnet).slice(6)).toEqual([rest, rest, -level('max'), rest])
    expect(speedsOf(main('max')).slice(6)).toEqual([rest, rest, rest, rest])
  })

  test("ultra multiplies the speed of that loop's site by exactly 3 and of no other", () => {
    for (const effort of LEVELS) {
      const loops: Loops = { ...main(effort), a1: at(1, effort), a3: at(3, effort) }
      const calm = speedsOf(loops)
      // THE LANES TO CHIPS 1 AND 3 (6 AND 8) FOLLOW THE CORE WHILE IT WORKS
      for (const [key, sites] of [['main', [0, 5, 6, 8]], ['a1', [1]], ['a3', [3]]] as const) {
        const lifted = speedsOf({ ...loops, [key]: { ...loops[key]!, isUltra: true } })
        for (const [n, speed] of lifted.entries()) expect(near(speed, ((sites as readonly number[]).includes(n) ? 3 : 1) * (calm[n] ?? Number.NaN)), `${key} ultra at ${effort}, speed ${n}`).toBe(true)
      }
    }
    // WITH THE CORE AT REST THE CHIP'S OWN ULTRA ALSO DRIVES ITS LANES AND THE EDGES
    for (const effort of LEVELS) {
      const calm = speedsOf({ a3: at(3, effort) })
      for (const [n, speed] of speedsOf({ a3: at(3, effort, true) }).entries()) expect(near(speed, ([3, 5, 8].includes(n) ? 3 : 1) * (calm[n] ?? Number.NaN)), `a3 alone ultra at ${effort}, speed ${n}`).toBe(true)
    }
    // THE HARDNESS COUNTS ULTRA PER LOOP
    expect(speedsOf({ a3: at(3, 'low', true), b3: at(3, 'max') })[3]).toBe(Math.max(3 * level('low'), level('max')))
  })

  test('isUltra is whether any running loop is at ultra', () => {
    expect(isUltra({})).toBe(false)
    expect(isUltra(CALM)).toBe(false)
    expect(isUltra({ ...CALM, a3: loop(3, SONNET, { isUltra: true }) })).toBe(true)
    expect(isUltra(main('max', true))).toBe(true)
  })
})

describe('retarget', () => {
  // A BOARD WHOSE CLOCKS ALL TURNED LONG AGO
  const running = (): Board => ({ ...EMPTY, clock: { sinceMs: T0, paces: Array.from({ length: 10 }, (_, n) => ({ beats: n + 1, from: (n + 1) / 2, to: (n + 1) / 2, atMs: T0 - SETTLE_MS })) } })

  test('a clock aimed at another speed starts a pace from the beats and speed it has at that moment', () => {
    const board = running()
    for (const loops of [main('max'), {}, OUTER]) {
      const { clock } = retarget(board, T0 + 2_000, loops)
      expect(clock.sinceMs).toBe(T0 + 2_000)
      expect(clock.paces.length).toBe(10)
      for (const [n, pace] of clock.paces.entries()) {
        const old = board.clock.paces[n]!
        const to = speedsOf(loops)[n]!
        if (to === old.to) {
          expect(pace, `pace ${n}`).toBe(old)
          continue
        }
        const then = paceAt(old, T0 + 2_000)
        expect([pace.atMs, pace.to], `pace ${n}`).toEqual([T0 + 2_000, to])
        expect(near(pace.beats, then.beats) && near(pace.from, then.speed), `pace ${n}: ${pace.beats} at ${pace.from}`).toBe(true)
      }
    }
  })

  test('a pace counts from its own atMs, also on a board never drawn', () => {
    const { clock } = retarget(EMPTY, T0, main())
    for (const [n, pace] of clock.paces.entries()) {
      const old = EMPTY.clock.paces[n]!
      if (old.to === speedsOf(main())[n]) expect(pace, `pace ${n}`).toBe(old)
      else expect(near(pace.beats, paceAt(old, T0).beats) && pace.from === old.to && pace.atMs === T0, `pace ${n}`).toBe(true)
    }
  })

  test('beats follow the closed form while a clock turns and after it, also when it is turned again', () => {
    const turnMs = RAMPS.turnMs
    const start = retarget(running(), T0, main('max'))
    const first = start.clock.paces[0]!
    expect(first.from).toBe(0.5)
    for (const ms of [0, turnMs / 4, turnMs / 2, turnMs, turnMs + 3_000]) {
      // AIMING CLOCK 0 ELSEWHERE READS BACK WHERE IT STOOD
      const read = retarget(start, T0 + ms, main('low')).clock.paces[0]!
      const then = paceAt(first, T0 + ms)
      expect(near(read.beats, then.beats), `beats after ${ms} ms: ${read.beats} against ${then.beats}`).toBe(true)
      expect(near(read.from, then.speed), `speed after ${ms} ms: ${read.from} against ${then.speed}`).toBe(true)
    }
    // AN INTERRUPTED TURN AND THEN ANOTHER
    let board = start
    for (const [ms, loops] of [[turnMs / 2, {}], [turnMs * 0.8, main('xhigh', true)], [turnMs * 0.9, {}]] as const) {
      const old = board.clock.paces[0]!
      board = retarget(board, T0 + ms, loops)
      const pace = board.clock.paces[0]!
      const then = paceAt(old, T0 + ms)
      expect(near(pace.beats, then.beats) && near(pace.from, then.speed), `turned again at ${ms} ms`).toBe(true)
      expect(pace.from !== old.to && pace.from !== old.from, `turned at ${ms} ms from ${pace.from}, between ${old.from} and ${old.to}`).toBe(true)
    }
  })

  test('a pace whose speed does not change is the same object, also while it turns', () => {
    const turning = retarget(rest(), T0 + 10_000, main())
    for (const ms of [RAMPS.turnMs / 2, SETTLE_MS]) {
      const later = retarget(turning, T0 + 10_000 + ms, main())
      for (const [n, pace] of later.clock.paces.entries()) expect(pace, `pace ${n} after ${ms} ms`).toBe(turning.clock.paces[n]!)
    }
    // ONLY THE CLOCKS OF THE CHIP THAT WOKE TURN, AND THE EDGES STAY WITH THE CORE
    const woken = retarget(turning, T0 + 20_000, { ...main(), a3: loop(3, SONNET, { effort: 'max' }) })
    expect([...woken.clock.paces.keys()].filter(n => woken.clock.paces[n] !== turning.clock.paces[n])).toEqual([3, 8])
  })

  test('isSpent reports a turn that ended, until the board is drawn again', () => {
    const atMs = T0 + SETTLE_MS * 2
    const turned = retarget(settled(rest(), T0 + 10_000, main()), atMs, main('max'))
    expect(isSpent(turned, atMs + RAMPS.turnMs - 100)).toBe(false)
    expect(isSpent(turned, atMs + RAMPS.turnMs + 100)).toBe(true)
    expect(isSpent(retarget(turned, atMs + RAMPS.turnMs + 100, main('max')), atMs + RAMPS.turnMs + 200)).toBe(false)
  })

  test("lit[0] follows the loop under 'main' alone and lit[n] the other loops on site n", () => {
    const atMs = T0 + 10_000
    const tos = (loops: Loops) => retarget(rest(), atMs, loops).lit.map(ramp => ramp.to)
    expect(tos({})).toEqual([0, 0, 0, 0, 0])
    expect(tos({ main: loop(2, OPUS), a3: loop(3, SONNET), a4: loop(4, HAIKU), ghost: loop(0, 'house-model') })).toEqual([1, 0, 0, 1, 1])
    // A MAIN LOOP NEVER LIGHTS ITS FAMILY'S OUTER CHIP, WHATEVER ITS SITE; AN AGENT ON OPUS DOES
    expect(tos({ main: loop(4, HAIKU) })).toEqual([1, 0, 0, 0, 0])
    expect(tos({ a2: loop(2, OPUS) })).toEqual([0, 0, 1, 0, 0])
    expect(tos(OUTER)).toEqual([0, 1, 1, 1, 1])
    expect(retarget(rest(), atMs, CALM).lit[3]).toEqual({ from: 0, to: 1, atMs })
  })

  test('a ramp reversed halfway continues from the level it had', () => {
    const atMs = T0 + 10_000
    const sonnet = { a3: loop(3, SONNET) }
    const rising = retarget(rest(), atMs, sonnet)
    const levelAt = (board: Board, ms: number, loops: Loops) => retarget(board, board.lit[3]!.atMs + ms, loops).lit[3]?.from ?? Number.NaN
    // HOW LONG A RAMP TAKES: THE FIRST MILLISECOND A REVERSAL FINDS IT AT ITS END
    const lengthOf = (board: Board, loops: Loops, end: number) => {
      expect(levelAt(board, SETTLE_MS, loops)).toBe(end)
      let low = 0
      let high = SETTLE_MS
      while (high - low > 1) {
        const mid = Math.floor((low + high) / 2)
        if (levelAt(board, mid, loops) === end) high = mid
        else low = mid
      }
      return high
    }
    const riseMs = lengthOf(rising, {}, 1)
    expect(riseMs > 1).toBe(true)
    const half = retarget(rising, atMs + Math.round(riseMs / 2), {})
    const level = half.lit[3]?.from ?? Number.NaN
    expect(level > 0 && level < 1, `reversed halfway at ${level}`).toBe(true)
    expect(half.lit[3]).toEqual({ from: level, to: 0, atMs: atMs + Math.round(riseMs / 2) })
    // TURNED BACK AT ONCE IT STARTS FROM THE SAME LEVEL; PART WAY DOWN IT STANDS BETWEEN THAT LEVEL AND 0
    expect(retarget(half, atMs + Math.round(riseMs / 2), sonnet).lit[3]?.from).toBe(level)
    const fallMs = lengthOf(half, sonnet, 0)
    const lower = levelAt(half, Math.max(1, Math.round(fallMs / 2)), sonnet)
    expect(lower > 0 && lower < level, `part way down at ${lower}`).toBe(true)
  })

  test('an unchanged ramp keeps its identity', () => {
    const before = retarget(rest(), T0 + 10_000, hot(CALM))
    const later = retarget(before, T0 + 10_500, hot(CALM))
    for (const n of [0, 1, 2, 3, 4]) expect(later.lit[n], `lit[${n}]`).toBe(before.lit[n])
    for (const n of [0, 1, 2, 3, 4]) expect(later.heat[n], `heat[${n}]`).toBe(before.heat[n])
    // ONLY THE RAMP WHOSE LOOP LEFT TURNS
    const left = retarget(later, T0 + 11_000, { main: hot(CALM).main! })
    expect(left.lit[3]).not.toBe(later.lit[3])
    for (const n of [0, 1, 2, 4]) expect(left.lit[n], `lit[${n}]`).toBe(later.lit[n])
    for (const n of [0, 1, 2, 4]) expect(left.heat[n], `heat[${n}]`).toBe(later.heat[n])
  })

  test("a site heats only while one of its own loops is ultra, the core only by 'main'", () => {
    const atMs = T0 + 10_000
    const tos = (loops: Loops) => retarget(rest(), atMs, loops).heat.map(ramp => ramp.to)
    for (const loops of [{}, CALM, main('max'), { a0: loop(0, 'house-model', { isUltra: true }) }]) expect(tos(loops), JSON.stringify(loops)).toEqual([0, 0, 0, 0, 0])
    expect(retarget(rest(), atMs, { ...CALM, a3: loop(3, SONNET, { isUltra: true }) }).heat[3]).toEqual({ from: 0, to: 1, atMs })
    expect(tos({ ...CALM, a3: loop(3, SONNET, { isUltra: true }) })).toEqual([0, 0, 0, 1, 0])
    expect(tos({ ...CALM, ...main('high', true) })).toEqual([1, 0, 0, 0, 0])
    expect(tos({ main: loop(4, HAIKU, { isUltra: true }) })).toEqual([1, 0, 0, 0, 0])
    expect(tos({ a2: loop(2, OPUS, { isUltra: true }) })).toEqual([0, 0, 1, 0, 0])
  })

  test('a swap older than SWAP.ms is dropped', () => {
    const sliding = seat(EMPTY, OPUS, T0)
    expect(sliding.swap).not.toBeNull()
    expect(retarget(sliding, T0 + SWAP.ms - 1, {}).swap).toEqual(sliding.swap)
    expect(retarget(sliding, T0 + SWAP.ms + 1, {}).swap).toBeNull()
  })

  test('an effect is kept until the longer of its ms and its gapMs', () => {
    const atMs = T0 + 10_000
    for (const kind of KINDS) {
      const effect: Fx = { kind, site: EFFECTS[kind]?.isWide === true ? -1 : 0, atMs }
      const sparked = spark(rest(), effect)
      expect(sparked.fx, kind).toContainEqual(effect)
      const keepMs = Math.max(EFFECTS[kind]?.ms ?? 0, EFFECTS[kind]?.gapMs ?? 0)
      expect(retarget(sparked, atMs + keepMs - 1, {}).fx, kind).toContainEqual(effect)
      expect(retarget(sparked, atMs + keepMs + 1, {}).fx, kind).not.toContainEqual(effect)
    }
  })
})

describe('seat and insert', () => {
  test("a new model takes the core and slides in after the old one; the first has nothing to push out", () => {
    const first = seat(EMPTY, OPUS, T0)
    expect(first.core).toEqual({ site: 2, name: 'OPUS 5.6' })
    expect(first.swap).toEqual({ old: null, atMs: T0 })
    const second = seat(first, SONNET, T0 + 9_000)
    expect(second.core).toEqual({ site: 3, name: 'SONNET 5.5' })
    expect(second.swap).toEqual({ old: { site: 2, name: 'OPUS 5.6' }, atMs: T0 + 9_000 })
    expect(seat(second, FABLE, T0 + 9_500).swap).toEqual({ old: { site: 3, name: 'SONNET 5.5' }, atMs: T0 + 9_500 })
  })

  test('the seated model, an alias of its family or an unknown one returns the same board', () => {
    const seated = rest()
    for (const model of [OPUS, 'opus', 'opus[1m]', 'OPUS', 'house-model', '']) expect(seat(seated, model, T0 + 20_000), model).toBe(seated)
    for (const model of ['house-model', '']) expect(seat(EMPTY, model, T0), model).toBe(EMPTY)
  })

  test('a version arriving for a seated alias renames the chip without a swap', () => {
    const alias = seat(EMPTY, 'opus[1m]', T0)
    expect(alias.core).toEqual({ site: 2, name: 'OPUS' })
    const played = retarget(alias, T0 + SWAP.ms + 1, {})
    const named = seat(played, OPUS, T0 + 9_000)
    expect(named.core).toEqual({ site: 2, name: 'OPUS 5.6' })
    expect(named.swap).toBeNull()
    // WHILE THE ALIAS STILL SLIDES IN, NO NEW SWAP STARTS EITHER
    const early = seat(alias, OPUS, T0 + 100)
    expect(early.core).toEqual({ site: 2, name: 'OPUS 5.6' })
    expect(early.swap?.atMs).not.toBe(T0 + 100)
  })

  test('insert replays the slide from an empty socket', () => {
    const played = rest()
    const again = insert(played, T0 + 9_000)
    expect(again.swap).toEqual({ old: null, atMs: T0 + 9_000 })
    expect(again.core).toEqual(played.core)
  })

  test('insert returns the same board with an empty socket or while a swap plays', () => {
    expect(insert(EMPTY, T0)).toBe(EMPTY)
    const sliding = seat(EMPTY, OPUS, T0)
    expect(insert(sliding, T0 + 100)).toBe(sliding)
    const swapping = seat(rest(), SONNET, T0 + 9_000)
    expect(insert(swapping, T0 + 9_500)).toBe(swapping)
  })

  test('insert replays a slide that has finished playing even before a retarget drops it', () => {
    const sliding = seat(EMPTY, OPUS, T0)
    expect(insert(sliding, T0 + SWAP.ms + 1).swap).toEqual({ old: null, atMs: T0 + SWAP.ms + 1 })
  })
})

describe('spark and quench', () => {
  test('the effects are the eight kinds, and a brownout takes the whole board', () => {
    expect(Object.keys(EFFECTS).sort()).toEqual([...KINDS].sort())
    expect(EFFECTS.brownout?.isWide).toBe(true)
  })

  test('an effect is added newest first, unless one of its kind on its site is within its gap', () => {
    const atMs = T0 + 10_000
    const gapMs = EFFECTS.fault?.gapMs ?? 0
    expect(gapMs > 1).toBe(true)
    const faulted = spark(rest(), { kind: 'fault', site: 1, atMs })
    expect(faulted.fx).toEqual([{ kind: 'fault', site: 1, atMs }])
    expect(spark(faulted, { kind: 'fault', site: 1, atMs: atMs + gapMs - 1 })).toBe(faulted)
    expect(spark(faulted, { kind: 'fault', site: 2, atMs: atMs + 10 }).fx).toEqual([{ kind: 'fault', site: 2, atMs: atMs + 10 }, { kind: 'fault', site: 1, atMs }])
    expect(spark(faulted, { kind: 'done', site: 1, atMs: atMs + 10 }).fx[0]).toEqual({ kind: 'done', site: 1, atMs: atMs + 10 })
    expect(spark(faulted, { kind: 'fault', site: 1, atMs: atMs + gapMs + 1 }).fx[0]).toEqual({ kind: 'fault', site: 1, atMs: atMs + gapMs + 1 })
  })

  test('an unknown kind or site is ignored; a wide effect needs no site', () => {
    const board = rest()
    expect(spark(board, { kind: 'boom', site: 0, atMs: T0 })).toBe(board)
    for (const site of [-1, 5, 9]) expect(spark(board, { kind: 'fault', site, atMs: T0 }), `site ${site}`).toBe(board)
    for (const kind of KINDS.filter(name => EFFECTS[name]?.isWide === true)) expect(spark(board, { kind, site: -1, atMs: T0 }).fx, kind).toEqual([{ kind, site: -1, atMs: T0 }])
    for (const kind of KINDS.filter(name => EFFECTS[name]?.isWide !== true)) for (const site of [0, 1, 2, 3, 4]) expect(spark(board, { kind, site, atMs: T0 }).fx.length, `${kind} on ${site}`).toBe(1)
  })

  test('quench takes out its kind on its site alone, and returns the same board when there is none', () => {
    let board = spark(rest(), { kind: 'hold', site: 3, atMs: T0 })
    board = spark(board, { kind: 'hold', site: 4, atMs: T0 })
    board = spark(board, { kind: 'fault', site: 3, atMs: T0 })
    expect(quench(board, 'hold', 3).fx).toEqual([{ kind: 'fault', site: 3, atMs: T0 }, { kind: 'hold', site: 4, atMs: T0 }])
    expect(quench(board, 'hold', 2)).toBe(board)
    expect(quench(board, 'irq', 3)).toBe(board)
    expect(quench(EMPTY, 'hold', 0)).toBe(EMPTY)
  })
})

describe('the drawing', () => {
  test('is one well-formed XML element in every state', () => {
    for (const [name, board] of states()) {
      const svg = scene(board)
      expect(svg.startsWith('<svg'), name).toBe(true)
      expect(svg.endsWith('</svg>'), name).toBe(true)
      expect(malformed(svg), name).toEqual([])
    }
  })

  test('fits the Svg limit at its busiest and stays light at rest', () => {
    for (const rampMs of [500, SETTLE_MS]) {
      const busy = busiest(rampMs)
      expect(busy.fx.length).toBe(8)
      expect(busy.swap?.old).not.toBeNull()
      expect(busy.lit.slice(1).map(ramp => ramp.to)).toEqual([1, 1, 1, 1])
      expect(scene(busy).length < 131_072, `busiest is ${scene(busy).length}`).toBe(true)
    }
    for (const board of [EMPTY, rest()]) expect(scene(board).length < 90_000, `at rest is ${scene(board).length}`).toBe(true)
  })

  test('holds no text, image, link, CSS variable, data, backslash, SMIL or outside url', () => {
    for (const [name, board] of states()) {
      const svg = scene(board)
      for (const banned of ['<text', '<image', 'href', 'var(', 'data:', '\\']) expect(svg.includes(banned), `${name}: ${banned}`).toBe(false)
      for (const tag of SMIL) expect(new RegExp(`<${tag}[\\s/>]`).test(svg), `${name}: <${tag}>`).toBe(false)
      for (const url of svg.matchAll(/url\(/g)) expect(/^url\(#[\w-]+\)/.test(svg.slice(url.index, url.index + 80)), `${name}: ${svg.slice(url.index, url.index + 40)}`).toBe(true)
      // EVERY REFERENCE, CLIPS INCLUDED, POINTS AT AN ID OF THE DRAWING
      for (const [, id] of svg.matchAll(/url\(#([\w-]+)\)/g)) expect(svg.includes(` id="${id}"`), `${name}: #${id}`).toBe(true)
    }
  })

  test('draws only svg, style, defs, clipPath, radialGradient, stop, g, path, rect, circle and ellipse', () => {
    for (const [name, board] of states()) {
      const tags = new Set(elements(scene(board)).map(element => element.tag))
      expect([...tags].filter(tag => !ELEMENTS.includes(tag)), name).toEqual([])
    }
  })

  test('defines every animation it names', () => {
    for (const [name, board] of states()) {
      const svg = scene(board)
      const defined = new Set([...svg.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)].map(match => match[1]))
      expect([...animationNames(svg)].filter(used => !defined.has(used)), name).toEqual([])
    }
  })

  test('draws the same board the same way every time', () => {
    for (const [name, board] of states()) {
      const svg = scene(board)
      expect(scene(board), name).toBe(svg)
      expect(createScene(BOARD)(JSON.parse(JSON.stringify(board)) as Board), name).toBe(svg)
    }
  })
})

describe('what keeps the drawing cheap', () => {
  test('lettering fills the cells of its letters and no others, in under half the strokes rows alone would take', () => {
    const NAME = [
      '#...#..###...###..#...#.#...#',
      '#...#.#...#...#...#..#..#...#',
      '#####.#####...#...###...#...#',
      '#...#.#...#...#...#..#..#...#',
      '#...#.#...#..###..#...#..###.',
    ]
    const ink = SITES[4]?.ink ?? 0
    const label = elements(scene(EMPTY)).find(element => element.attrs.class === 'c4' && Number(element.attrs['stroke-width']) === ink)?.attrs.d ?? ''
    const strokes = [...label.matchAll(/M(-?[\d.]+) (-?[\d.]+)([hv])(-?[\d.]+)/g)].map(([, x, y, way, size]) => {
      const [left, top] = way === 'h' ? [Number(x), Number(y) - ink / 2] : [Number(x) - ink / 2, Number(y)]
      return { left, top, across: way === 'h' ? Math.round(Number(size) / ink) : 1, down: way === 'v' ? Math.round(Number(size) / ink) : 1 }
    })
    const [left, top] = [Math.min(...strokes.map(stroke => stroke.left)), Math.min(...strokes.map(stroke => stroke.top))]
    const cells = NAME.map(row => [...row].map(() => '.'))
    for (const stroke of strokes) for (let n = 0; n < stroke.across; n++) for (let m = 0; m < stroke.down; m++) cells[Math.round((stroke.top - top) / ink) + m]![Math.round((stroke.left - left) / ink) + n] = '#'
    expect(cells.map(row => row.join(''))).toEqual(NAME)
    expect(strokes.length < sum(NAME.map(row => row.match(/#+/g)?.length ?? 0)) / 2, `${strokes.length} strokes`).toBe(true)
  })

  test('tracks end flat, and only under a dot, a via, a pad, a part or a pin', () => {
    const svg = scene(crowd())
    for (const selector of ['.t', '.u', '.un', '.y,.t,.u']) expect(rule(svg, selector).some(body => declared(body, 'stroke-linecap') !== undefined), `${selector} has a cap`).toBe(false)
    const covers = [...BOARD.ends.map(end => [end.x, end.y]), ...[...BOARD.buses.flatMap(bus => bus.lanes), ...BOARD.links.flat(), ...BOARD.divers].flatMap(lane => lane.vias)]
    const bodies = [socketBody(), ...[1, 2, 3, 4].map(n => bodyAt(`chip ${n}`, BOARD.sites[n]?.x ?? 0, BOARD.sites[n]?.y ?? 0, SITES[n]?.w ?? 0, SITES[n]?.h ?? 0)), ...BOARD.devices.map((_, n) => deviceBody(n))]
    const tracks = elements(svg).filter(element => element.tag === 'path' && ['t', 'u'].some(name => classesOf(element.attrs).includes(name))).flatMap(element => subpathsOf((element.attrs.d ?? '').replace(BOARD.opus3?.d ?? '', '')))
    expect(tracks.length > 100, `${tracks.length} tracks`).toBe(true)
    for (const points of tracks) {
      for (const end of [points[0], points.at(-1)]) {
        if (end === undefined) continue
        expect(covers.some(([x = Number.NaN, y = Number.NaN]) => Math.hypot(end.x - x, end.y - y) <= 1) || bodies.some(body => onEdge(end, body)), `a track ends bare at ${end.x} ${end.y}`).toBe(true)
      }
    }
  })
})

describe('the classes of the drawing', () => {
  test('z wraps each idle chip', () => {
    expect(classed(scene(EMPTY), 'z') - 1).toBe(4)
    expect(classed(scene(settled(EMPTY, T0, DUO)), 'z') - 1).toBe(2)
    expect(classed(scene(settled(rest(), T0 + 10_000, { ...CALM, a1: loop(1, FABLE) })), 'z') - 1).toBe(2)
    expect(classed(scene(settled(rest(), T0 + 10_000, ALL)), 'z') - 1).toBe(0)
  })

  test('ad is the adapter plate of a seated opus, sonnet or haiku, and mythos and fable need none', () => {
    const cases: [string, boolean][] = [[OPUS, true], [SONNET, true], [HAIKU, true], [MYTHOS, false], [FABLE, false]]
    for (const [model, isAdapted] of cases) {
      const board = retarget(seat(EMPTY, model, T0), T0 + SWAP.ms + 1, {})
      expect(classed(scene(board), 'ad') > 0, model).toBe(isAdapted)
    }
  })

  test('so1 leaves and si1 enters only while a swap plays, with no so1 out of an empty socket', () => {
    const count = (board: Board) => [classed(scene(board), 'so1') > 0, classed(scene(board), 'si1') > 0]
    expect(count(EMPTY)).toEqual([false, false])
    const first = seat(EMPTY, OPUS, T0)
    expect(count(first)).toEqual([false, true])
    expect(count(retarget(first, T0 + 400, {}))).toEqual([false, true])
    const played = retarget(first, T0 + SWAP.ms + 1, {})
    expect(count(played)).toEqual([false, false])
    const second = seat(played, HAIKU, T0 + 9_000)
    expect(count(second)).toEqual([true, true])
    expect(count(retarget(second, T0 + 9_400, {}))).toEqual([true, true])
    expect(count(retarget(second, T0 + 9_000 + SWAP.ms + 1, {}))).toEqual([false, false])
    expect(count(insert(played, T0 + 9_000))).toEqual([false, true])
  })

  test('hN is the ultra heat of site N: only on a chip that is up and has an ultra loop of its own', () => {
    const atMs = T0 + 10_000
    const heated = (board: Board) => [0, 1, 2, 3, 4].filter(n => classed(scene(board), `h${n}`) > 0)
    for (const board of [EMPTY, rest(), settled(rest(), atMs, CALM), settled(rest(), atMs, ALL)]) expect(heated(board)).toEqual([])
    const cases: [Loops, number[]][] = [
      [main('high', true), [0]],
      [{ ...CALM, ...main('high', true) }, [0]],
      [{ ...CALM, a3: loop(3, SONNET, { isUltra: true }) }, [3]],
      [{ a0: loop(0, 'house-model', { isUltra: true }), a4: loop(4, HAIKU) }, []],
      [hot(DUO), [3, 4]],
      [hot(ALL), [0, 1, 2, 3, 4]],
    ]
    for (const [loops, sites] of cases) expect(heated(settled(rest(), atMs, loops)), JSON.stringify(loops)).toEqual(sites)
  })

  test('yb marks dense bursts of bits and ar the working arms of Clawd', () => {
    for (const rampMs of [500, SETTLE_MS]) {
      const svg = scene(busiest(rampMs))
      expect(classed(svg, 'yb') > 0).toBe(true)
      expect(classed(svg, 'ar') > 0).toBe(true)
    }
  })
})

describe('the bits', () => {
  test('every moving lane is one y path with a number of its own and no light without animation', () => {
    const svg = scene(crowd())
    const lanes = lanesOf(svg)
    // THE TRACKS OF THE CHIPS MOVE LIGHTS TOO, SO THE BUS LANES ARE ONLY PART OF THEM
    expect(BOARD.buses.reduce((total, bus) => total + bus.lanes.length, 0)).toBe(28)
    expect(lanes.length >= 28).toBe(true)
    expect(new Set(lanes.map(lane => lane.n)).size).toBe(lanes.length)
    expect(new Set(lanes.map(lane => lane.d)).size).toBe(lanes.length)
    for (const { bus, lanes: each } of placed(svg)) for (const [index, { drawn }] of each.entries()) expect(drawn !== undefined, `bus ${bus.a}-${bus.b} lane ${index}`).toBe(true)
    for (const element of laneElements(svg)) expect(classesOf(element.attrs).every(name => name === 'y' || name === 'yb' || /^k\d+$/.test(name)), element.attrs.class).toBe(true)
    // NO LANE IS HIDDEN BY A RULE ANYMORE, SO ITS GROUP CAN FADE IT
    for (const body of rule(svg, '.y')) expect(body.includes('stroke-opacity'), body).toBe(false)
  })

  test('only its own animation shows a bit, so none shows under reduced motion', () => {
    for (const [name, board] of states()) {
      const svg = scene(board)
      const still = /@media \(prefers-reduced-motion:reduce\)\{((?:[^{}]*\{[^{}]*\})*)\}/.exec(svg)?.[1] ?? ''
      expect(still, name).toContain('*{animation:none!important}')
      expect(rule(svg, '.y').map(body => declared(body, 'visibility')).filter(value => value !== undefined), name).toEqual(['hidden'])
      for (const { n, keyframes } of lanesOf(svg)) expect([declared(keyframes?.from ?? '', 'visibility'), declared(keyframes?.to ?? '', 'visibility')], `${name} k${n}`).toEqual(['visible', 'visible'])
    }
  })

  test('the static rule names its keyframes, a width from 2.4 to 4 and a quiet row of one light and one gap', () => {
    for (const lane of lanesOf(scene(crowd()))) {
      const where = `k${lane.n}`
      expect(lane.name, where).toBe(where)
      expect(lane.keyframes !== null, `${where} keyframes`).toBe(true)
      expect(lane.width >= 2.4 && lane.width <= 4, `${where} width ${lane.width}`).toBe(true)
      expect(lane.quiet.length, `${where} quiet row`).toBe(2)
      expect(lane.quiet.every(part => part > 0), `${where} quiet parts`).toBe(true)
    }
  })

  test('a busy row is as long as the quiet one, with 2 or 3 lights, and on a diving lane one more every 500 px up to 3', () => {
    let busy = 0
    const links = linkPaths()
    const diving = new Set([...BOARD.buses.flatMap(bus => bus.lanes), ...BOARD.links.flat(), ...BOARD.divers].filter(lane => lane.depth > 0).map(lane => lane.d))
    for (const [name, board] of states()) {
      for (const lane of lanesOf(scene(board))) {
        if (!lane.isBusy) continue
        if (links.has(lane.d) && lane.busy.length === 0) continue
        busy++
        const counts = diving.has(lane.d) ? [1 + Math.min(2, Math.floor(rowOf(lane) / 500))] : [2, 3]
        expect(counts.includes(lane.busy.length / 2), `${name}: k${lane.n} busy row ${lane.busy}`).toBe(true)
        expect(lane.busy.every(part => part > 0), `${name}: k${lane.n} busy parts`).toBe(true)
        expect(Math.abs(sum(lane.busy) - rowOf(lane)) <= 0.01, `${name}: k${lane.n} rows differ`).toBe(true)
      }
    }
    expect(busy > 0).toBe(true)
    for (const lane of lanesOf(scene(crowd()))) if (lane.busy.length > 0) expect(Math.abs(sum(lane.busy) - rowOf(lane)) <= 0.01, `k${lane.n} rows differ`).toBe(true)
  })

  test('each lane of a bus goes one way for good, half from a to b and half back, fully lit at both ends', () => {
    const svg = scene(crowd())
    for (const { bus, lanes } of placed(svg)) {
      for (const [index, { drawn }] of lanes.entries()) {
        const where = `bus ${bus.a}-${bus.b} lane ${index}`
        expect(drawn?.keyframes !== null && drawn?.keyframes !== undefined, where).toBe(true)
        const { from = '', to = '' } = drawn?.keyframes ?? {}
        expect(Number(declared(from, 'stroke-dashoffset')), `${where} starts`).toBe(0)
        expect([declared(from, 'stroke-opacity'), declared(to, 'stroke-opacity'), ...rule(svg, `.k${drawn?.n}`).map(body => declared(body, 'stroke-opacity'))].filter(value => value !== undefined), `${where} is dimmed`).toEqual([])
        expect(fadesOf(svg).size, `${where} fades once settled`).toBe(1)
        const end = Number(declared(to, 'stroke-dashoffset'))
        const way = index < lanes.length / 2 ? -1 : 1
        expect(drawn?.way, `${where} runs ${way < 0 ? 'forward' : 'backward'}`).toBe(way)
        expect(Math.abs(Math.abs(end) - rowOf(drawn as Lane)) <= 0.01, `${where} ends at ${end} for a row of ${rowOf(drawn as Lane)}`).toBe(true)
        if (drawn !== undefined && drawn.busy.length > 0) expect(Math.abs(Math.abs(end) - sum(drawn.busy)) <= 0.01, `${where} busy row`).toBe(true)
      }
    }
  })

  test('no lane that never dives is ever empty: its row and every gap are shorter than the lane', () => {
    const flat = [...BOARD.buses.flatMap(bus => bus.lanes), ...BOARD.links.flat()].filter(lane => lane.depth === 0)
    expect(flat.length > 0).toBe(true)
    const drawn = lanesOf(scene(crowd()))
    for (const lane of flat) {
      const found = drawn.find(each => each.d === lane.d)
      expect(found !== undefined, lane.d).toBe(true)
      if (found === undefined) continue
      expect(rowOf(found) < lane.length + 1, `k${found.n} row ${rowOf(found)} on ${lane.length}`).toBe(true)
      for (const [row, parts] of [['quiet', found.quiet], ['busy', found.busy]] as const) {
        for (let gap = 1; gap < parts.length; gap += 2) expect((parts[gap] ?? Number.NaN) < lane.length + 1, `k${found.n} ${row} gap ${parts[gap]} on ${lane.length}`).toBe(true)
      }
    }
  })

  test('waking a chip moves no light: the first light of the busy row is the quiet one', () => {
    let rows = 0
    for (const [name, board] of states()) {
      for (const lane of lanesOf(scene(board))) {
        if (lane.busy.length === 0) continue
        rows++
        expect(lane.busy[0], `${name}: k${lane.n}`).toBe(lane.quiet[0])
      }
    }
    expect(rows > 0).toBe(true)
  })

  test('the lights vary in length and width, and no two lanes of a bus move alike', () => {
    const svg = scene(crowd())
    const lanes = lanesOf(svg)
    const lights = lanes.flatMap(lane => [...lane.quiet.filter((_, index) => index % 2 === 0), ...lane.busy.filter((_, index) => index % 2 === 0)])
    expect(new Set(lights).size >= 8, `${new Set(lights).size} light lengths`).toBe(true)
    expect(new Set(lanes.map(lane => lane.width)).size >= 5, `${new Set(lanes.map(lane => lane.width)).size} widths`).toBe(true)
    expect(Math.max(...lights) >= 2 * Math.min(...lights), `longest ${Math.max(...lights)} against shortest ${Math.min(...lights)}`).toBe(true)
    for (const { bus, lanes: each } of placed(svg)) {
      const drawn = each.map(({ drawn: found }) => found as Lane)
      for (const [x, one] of drawn.entries()) {
        for (const [y, other] of drawn.entries()) {
          if (y <= x) continue
          const sameRow = one.quiet.join() === other.quiet.join() && one.busy.join() === other.busy.join()
          const sameSpeed = Math.abs(rowOf(one) / one.duration - rowOf(other) / other.duration) < 0.5
          expect(sameRow && sameSpeed, `bus ${bus.a}-${bus.b} lanes ${x} and ${y} move alike`).toBe(false)
        }
      }
    }
  })

  test('the buses to lit chips run about 100 px/s at xhigh and 3 times faster at ultra, and the links stay under 45 at rest', () => {
    const level = coreSpeeds(scene(settled(rest(), T0 + 10_000, lit('xhigh'))))
    const ultra = coreSpeeds(scene(settled(rest(), T0 + 10_000, lit('xhigh', true))))
    const idle = settled(rest(), T0 + 10_000, {})
    expect(level.length).toBe(16)
    expect(median(level) >= 80 && median(level) <= 120, `median at xhigh ${median(level)}`).toBe(true)
    for (const [index, speed] of ultra.entries()) {
      expect(Math.abs(speed / (level[index] ?? Number.NaN) - 3) < 0.01, `lane ${index} ultra ${speed} against ${level[index]}`).toBe(true)
      expect(speed < 400, `lane ${index} at ultra runs ${speed}`).toBe(true)
    }
    const speeds = linked(scene(idle)).flat().map(({ drawn }) => speedOfLane(drawn))
    expect(speeds.length).toBe(BOARD.links.flat().length)
    for (const [index, speed] of speeds.entries()) expect(speed < 45, `link lane ${index} at rest runs ${speed}`).toBe(true)
  })

  test('a higher thinking level moves every lane of the buses to lit chips faster', () => {
    const speeds = LEVELS.map(effort => coreSpeeds(scene(settled(rest(), T0 + 10_000, lit(effort)))))
    for (const [n, found] of speeds.entries()) {
      expect(found.length, LEVELS[n]).toBe(16)
      expect(found.every(speed => Number.isFinite(speed) && speed > 0), `${LEVELS[n]} lanes are all drawn`).toBe(true)
    }
    for (let n = 1; n < speeds.length; n++) {
      for (const [index, speed] of (speeds[n] ?? []).entries()) expect(speed > (speeds[n - 1]?.[index] ?? Number.NaN), `${LEVELS[n]} against ${LEVELS[n - 1]}, lane ${index}`).toBe(true)
    }
  })

  test('every lane rule carries a duration and a delay at or below 0', () => {
    for (const [name, board] of states()) {
      const found = lanesOf(scene(board))
      expect(found.length > 0, name).toBe(true)
      for (const lane of found) {
        expect(lane.duration > 0, `${name}: k${lane.n} duration`).toBe(true)
        expect(lane.delay <= 0, `${name}: k${lane.n} delay ${lane.delay}`).toBe(true)
      }
    }
    // ONCE THE CLOCK HAS RUN THE DELAYS ARE NEGATIVE
    expect(lanesOf(scene(settled(rest(), T0 + 10_000, CALM))).some(lane => lane.delay < 0)).toBe(true)
  })

  test('redrawing the same loops later moves each phase by the time over the duration', () => {
    const cases: [string, Board, Loops][] = [
      ['at rest', settled(rest(), T0 + 10_000, {}), {}],
      ['calm', settled(rest(), T0 + 10_000, CALM), CALM],
      ['ramping', retarget(rest(), T0 + 10_000, CALM), CALM],
      ['hot', settled(rest(), T0 + 10_000, hot(ALL)), hot(ALL)],
      ['empty', EMPTY, {}],
    ]
    for (const [name, base, loops] of cases) {
      const before = retarget(base, base.clock.sinceMs === 0 ? T0 : base.clock.sinceMs, loops)
      const from = phases(scene(before))
      for (const ms of [1_234, 8_765]) {
        const after = scene(retarget(before, before.clock.sinceMs + ms, loops))
        const to = phases(after)
        const durations = new Map(lanesOf(after).map(lane => [lane.d, lane.duration]))
        expect(to.size, name).toBe(from.size)
        for (const [d, phase] of to) {
          const moved = ms / 1_000 / (durations.get(d) ?? Number.NaN)
          const off = ((((phase - (from.get(d) ?? Number.NaN) - moved) % 1) + 1.5) % 1) - 0.5
          expect(Math.abs(off) <= 0.002, `${name}: ${d} after ${ms} ms is off by ${off}`).toBe(true)
        }
      }
    }
  })

  test("the core's four buses carry at least their first lane in every state with a seated core", () => {
    expect(BOARD.buses.filter(bus => bus.a === 0 || bus.b === 0).map(bus => Math.max(bus.a, bus.b)).sort()).toEqual([1, 2, 3, 4])
    for (const [name, board] of states()) {
      if (board.core === null) continue
      const svg = scene(board)
      for (const site of [1, 2, 3, 4]) expect(busLanes(svg, site)[0]?.drawn !== undefined, `${name}: bus 0-${site}`).toBe(true)
    }
  })

  test('a core bus to a chip with no agent carries one slow dot on its first lane and one to a lit chip carries every lane busy', () => {
    const cases: [string, Board, number[]][] = [
      ['at rest', settled(rest(), T0 + 10_000, {}), []],
      ['core working', settled(rest(), T0 + 10_000, main()), []],
      ['core at max', settled(rest(), T0 + 10_000, main('max')), []],
      ['core at ultra', settled(rest(), T0 + 10_000, main('xhigh', true)), []],
      ['calm', settled(rest(), T0 + 10_000, CALM), [3]],
      ['two agents', settled(rest(), T0 + 10_000, DUO), [3, 4]],
      ['every chip', settled(rest(), T0 + 10_000, ALL), [1, 2, 3, 4]],
    ]
    for (const [name, board, on] of cases) {
      const svg = scene(board)
      for (const site of [1, 2, 3, 4]) {
        const lanes = busLanes(svg, site)
        const where = `${name}: bus 0-${site}`
        expect(lanes.length > 1, where).toBe(true)
        if (on.includes(site)) {
          for (const { drawn } of lanes) {
            expect(drawn !== undefined && drawn.isBusy && !drawn.isDot, `${where} is not all busy`).toBe(true)
          }
          continue
        }
        for (const [index, { drawn }] of lanes.entries()) {
          if (index > 0) {
            expect(drawn, `${where} draws lane ${index}`).toBeUndefined()
            continue
          }
          expect(drawn !== undefined && drawn.isDot && !drawn.isBusy, `${where} first lane is no quiet dot`).toBe(true)
          expect(drawn?.dot.length, `${where} dot row`).toBe(2)
          expect((drawn?.dot[0] ?? Number.NaN) > 0 && (drawn?.dot[0] ?? Number.NaN) <= 6, `${where} dot ${drawn?.dot[0]}`).toBe(true)
          expect(Math.abs(sum(drawn?.dot ?? []) - rowOf(drawn as Lane)) <= 0.01, `${where} dot row ${sum(drawn?.dot ?? [])} against ${rowOf(drawn as Lane)}`).toBe(true)
        }
      }
    }
  })

  test('the dot to a chip with no agent runs at the speed of a board at rest in every state', () => {
    const atRest = scene(settled(rest(), T0 + 10_000, {}))
    const cases: [string, Loops, number[]][] = [
      ['core at xhigh', main('xhigh'), [1, 2, 3, 4]],
      ['core at max', main('max'), [1, 2, 3, 4]],
      ['core at ultra', main('xhigh', true), [1, 2, 3, 4]],
      ['core at max and sonnet', { ...main('max'), a3: loop(3, SONNET) }, [1, 2, 4]],
      ['two agents at ultra', hot(DUO), [1, 2]],
    ]
    for (const [name, loops, quiet] of cases) {
      const svg = scene(settled(rest(), T0 + 10_000, loops))
      for (const site of quiet) {
        const speed = speedOfLane(busLanes(svg, site)[0]?.drawn)
        const base = speedOfLane(busLanes(atRest, site)[0]?.drawn)
        expect(Number.isFinite(base) && base > 0, `bus 0-${site} at rest`).toBe(true)
        expect(near(speed, base), `${name}: bus 0-${site} dot runs ${speed} against ${base} at rest`).toBe(true)
      }
    }
  })

  test('with the core working alone the only bits outside the links, the core tracks and the edges are the four dots', () => {
    const allowed = new Set([...linkPaths(), ...BOARD.tracks.filter(track => track.site <= 0).map(track => track.d), ...pathsOf(BOARD.divers), ...BOARD.delays.map(delay => delay.d)])
    for (const loops of [main(), main('max'), main('xhigh', true)]) {
      const drawn = lanesOf(scene(settled(rest(), T0 + 10_000, loops))).filter(lane => !allowed.has(lane.d))
      expect(drawn.length).toBe(4)
      for (const lane of drawn) expect(lane.isDot && !lane.isBusy, `k${lane.n} is no quiet dot`).toBe(true)
      const firsts = BOARD.buses.filter(bus => bus.a === 0 || bus.b === 0).map(bus => bus.lanes[0]?.d)
      expect(drawn.map(lane => lane.d).sort()).toEqual(firsts.sort())
    }
  })

  test('a bus between two outer chips carries bits only while both are lit', () => {
    const outer = BOARD.buses.filter(bus => bus.a !== 0 && bus.b !== 0)
    expect(outer.length > 0).toBe(true)
    const cases: [string, Board, number[]][] = [
      ['empty', EMPTY, []],
      ['at rest', rest(), []],
      ['calm', settled(rest(), T0 + 10_000, CALM), [3]],
      ['two agents', settled(rest(), T0 + 10_000, DUO), [3, 4]],
      ['two agents, no core', settled(EMPTY, T0, DUO), [3, 4]],
      ['three agents', settled(rest(), T0 + 10_000, { ...DUO, a1: loop(1, FABLE) }), [1, 3, 4]],
      ['every chip', settled(rest(), T0 + 10_000, hot(ALL)), [1, 2, 3, 4]],
    ]
    for (const [name, board, lit] of cases) {
      const on = carries(scene(board))
      for (const bus of outer) {
        const isLit = lit.includes(bus.a) && lit.includes(bus.b)
        const lanes = on(bus.a, bus.b)
        expect(isLit ? lanes.every(Boolean) : !lanes.some(Boolean), `${name}: bus ${bus.a}-${bus.b} ${isLit ? 'carries no' : 'carries'} bits`).toBe(true)
      }
    }
  })
})

describe('what the app would freeze or cut', () => {

  // TWO CHIPS CROSSING ONE SPOT WITHIN A SECOND COUNT AS FLASHING, AND THE APP HOLDS THE SCENE STILL
  test('the next chip starts sliding a second after the last one left', () => {
    const svg = scene(retarget(seat(rest(), SONNET, T0 + 60_000), T0 + 60_000, {}))
    const left = Number(/@keyframes out\{.*?(\d+)%\{opacity:1;transform:translate\(/.exec(svg)?.[1])
    const starts = Number(/@keyframes in\{0%,(\d+)%/.exec(svg)?.[1])
    expect((starts - left) / 100 * SWAP.ms).toBeGreaterThanOrEqual(1_000)
  })

  test('the fine parts of a sliding chip fade while it moves', () => {
    const svg = scene(retarget(seat(rest(), SONNET, T0 + 60_000), T0 + 60_000, {}))
    const [faded = ''] = /:is\(\.so1,\.si1\) :is\([^)]*\)\{[^}]*\}/.exec(svg) ?? []
    for (const name of ['pn', 'fn', 'fine', 'ey']) expect(faded.includes(`.${name}`), name).toBe(true)
    expect(faded.includes('animation:outline')).toBe(true)
    expect(classed(svg, 'fine')).toBe(4)
    expect(classed(scene(rest()), 'fine')).toBe(0)
  })

  test('clawd and the blinking lights go on where they were when the board is drawn again', () => {
    const loops: Loops = { main: loop(2, OPUS) }
    const board = retarget(seat(EMPTY, OPUS, T0), T0 + 20_000, loops)
    const phase = (svg: string, name: string, length: number) => (((-Number(/animation-delay:(-?[\d.]+)s/.exec(rule(svg, name).at(-1) ?? '')?.[1]) / length) % 1) + 1) % 1
    for (const [name, length] of [['.b', 5], ['.eb', 6], ['.lo', 1]] as const)
      for (const later of [700, 1_900]) {
        const moved = (phase(scene(retarget(board, T0 + 20_000 + later, loops)), name, length) - phase(scene(board), name, length) - later / 1_000 / length) % 1
        expect(Math.min(Math.abs(moved), 1 - Math.abs(moved)), `${name} after ${later} ms`).toBeLessThan(0.002)
      }
    for (const name of ['.g0 :is(.ar,.kf)', '.g0 .el']) {
      const [duration, delay] = ['duration', 'delay'].map(kind => Number(new RegExp(`animation-${kind}:(-?[\\d.]+)s`).exec(rule(scene(board), name).at(-1) ?? '')?.[1]))
      const next = Number(/animation-delay:(-?[\d.]+)s/.exec(rule(scene(retarget(board, T0 + 20_700, loops)), name).at(-1) ?? '')?.[1])
      const moved = ((delay ?? 0) - next - 0.7) / (duration ?? 1)
      expect(Math.abs(moved - Math.round(moved)), name).toBeLessThan(0.01)
    }
  })

  test('a permission waiting shows on a board held still', () => {
    const svg = scene(spark(rest(), { kind: 'hold', site: 0, atMs: T0 + SWAP.ms + 1 }))
    expect(classed(svg, 'hd')).toBe(1)
    expect(rule(svg, '.hd').some(body => /(?:^|;)opacity:0/.test(body))).toBe(false)
  })

  test('amber and red have a light mode of their own', () => {
    const light = /@media \(prefers-color-scheme:light\)\{(.*?\})\}/.exec(scene(rest()))?.[1] ?? ''
    for (const name of ['.lo', '.xr', '.xl', '.hd path']) expect(light.includes(`${name}{`), name).toBe(true)
  })
})

describe("clawd's arms", () => {
  const ARMS = [':is(.ar,.kf)', '.r2', '.el']
  const armsOf = (svg: string, site: number) => ARMS.map(part => rule(svg, `.g${site} ${part}`).join(';'))
  const durationOf = (body: string | undefined) => seconds(declared(body ?? '', 'animation-duration') ?? '')
  const drawnWith = (loops: Loops) => scene(settled(rest(), T0 + 10_000, loops))
  const agent = (effort: string, isUltra = false): Loops => ({ a3: loop(3, SONNET, { effort, isUltra }) })

  test('have rules of their own for each working site and for no other', () => {
    for (const [loops, sites] of [[{}, []], [main(), [0]], [CALM, [0, 3]], [DUO, [3, 4]], [ALL, [0, 1, 2, 3, 4]]] as [Loops, number[]][]) {
      const svg = drawnWith(loops)
      for (const site of [0, 1, 2, 3, 4]) {
        for (const [index, body] of armsOf(svg, site).entries()) expect(body !== '', `.g${site} ${ARMS[index]} with ${sites}`).toBe(sites.includes(site))
      }
    }
  })

  test('a harder site works faster, never above 2.4 cycles a second', () => {
    const cases = [...LEVELS.map(effort => agent(effort)), ...LEVELS.map(effort => agent(effort, true))]
    const durations = cases.map(loops => durationOf(armsOf(drawnWith(loops), 3)[0]))
    for (const [n, duration] of durations.entries()) expect(duration >= 1 / 2.4 - 0.001, `case ${n} runs ${1 / duration} a second`).toBe(true)
    for (let n = 1; n < LEVELS.length; n++) {
      const [before = Number.NaN, after = Number.NaN] = [durations[n - 1], durations[n]]
      expect(after < before || (after === before && after <= 1 / 2.4 + 0.001), `${LEVELS[n]} ${after} against ${before}`).toBe(true)
    }
    expect((durations.at(-1) ?? Number.NaN) < (durations[0] ?? Number.NaN)).toBe(true)
  })

  test('the pace of one site does not depend on that of another', () => {
    const sonnet = (loops: Loops) => armsOf(drawnWith({ ...loops, ...agent('low') }), 3)
    for (const loops of [main('low'), main('max', true), { a1: loop(1, FABLE, { effort: 'max', isUltra: true }) }]) expect(sonnet(loops), JSON.stringify(loops)).toEqual(sonnet({}))
    const core = (loops: Loops) => armsOf(drawnWith({ ...loops, ...main('low') }), 0)
    expect(core(agent('max', true))).toEqual(core({}))
  })
})

describe('the clocks of the lanes', () => {
  const at = (site: number, model: string, effort: string, isUltra = false) => loop(site, model, { effort, isUltra })
  const crew = (core: string, a1: string, a2: string, a3: string, a4: string): Loops => ({ main: at(2, OPUS, core), a1: at(1, FABLE, a1), a2: at(2, OPUS, a2), a3: at(3, SONNET, a3), a4: at(4, HAIKU, a4) })

  test("every lane's speed in px a second follows one clock: its chip's, the core's or the edges'", () => {
    const states: Loops[] = [
      crew('low', 'medium', 'high', 'xhigh', 'max'),
      { ...crew('max', 'low', 'xhigh', 'medium', 'high'), a1: at(1, FABLE, 'low', true) },
      { a1: at(1, FABLE, 'xhigh'), a2: at(2, OPUS, 'low'), a3: at(3, SONNET, 'max'), a4: at(4, HAIKU, 'medium') },
      hot(DUO),
      main('medium'),
      {},
    ]
    // THE INDEX OF THE CLOCK A LANE RUNS ON WITH THESE LOOPS
    const clocks = new Map<string, (loops: Loops) => number>()
    for (const bus of BOARD.buses) {
      for (const [index, lane] of bus.lanes.entries()) {
        const isFirst = index < bus.lanes.length / 2
        clocks.set(lane.d, () => (bus.a === 0 ? (isFirst ? 5 + bus.b : bus.b) : (isFirst ? bus.a : bus.b)))
      }
    }
    for (const lane of BOARD.links.flat()) clocks.set(lane.d, () => 0)
    for (const track of BOARD.tracks) clocks.set(track.d, () => (track.site < 0 ? 5 : track.site))
    for (const lane of [...BOARD.divers, ...BOARD.delays]) clocks.set(lane.d, () => 5)
    const factors = new Map<string, number>()
    for (const loops of states) {
      const board = settled(rest(), T0 + 10_000, loops)
      for (const lane of lanesOf(scene(board))) {
        const clock = clocks.get(lane.d)?.(loops) ?? Number.NaN
        const speed = board.clock.paces[clock]?.to ?? Number.NaN
        const factor = speedOfLane(lane) / Math.abs(speed)
        expect(lane.isReverse, `k${lane.n} on clock ${clock} at ${speed}`).toBe(speed < 0)
        expect(lane.turn, `k${lane.n} turns once settled`).toBeNull()
        const first = factors.get(lane.d) ?? factor
        factors.set(lane.d, first)
        expect(Math.abs(factor / first - 1) < 0.001, `k${lane.n} ${lane.d} is off clock ${clock} with ${JSON.stringify(loops)}: ${factor} against ${first}`).toBe(true)
      }
    }
    expect(factors.size >= BOARD.buses.flatMap(bus => bus.lanes).length + BOARD.links.flat().length + BOARD.divers.length + BOARD.delays.length).toBe(true)
  })

  test("a lit chip's core bus runs all inward while the core rests, and half outward while it works", () => {
    for (const [loops, isWorking] of [[OUTER, false], [hot(OUTER), false], [ALL, true]] as const) {
      const svg = scene(settled(rest(), T0 + 10_000, loops))
      for (const site of [1, 2, 3, 4]) {
        const lanes = busLanes(svg, site)
        for (const [index, { drawn }] of lanes.entries()) expect(drawn?.way, `bus 0-${site} lane ${index}, core ${isWorking ? 'up' : 'at rest'}`).toBe(isWorking && index < lanes.length / 2 ? -1 : 1)
      }
    }
  })

  // EVERY RULE OF ONE HALF OF THE CORE'S LANES, ITS OWN NUMBER TAKEN OUT
  const rulesOf = (loops: Loops, isFirst: boolean) => {
    const svg = scene(settled(rest(), T0 + 10_000, loops))
    return [1, 2, 3, 4].flatMap(site => {
      const lanes = busLanes(svg, site)
      return lanes.filter((_, index) => (index < lanes.length / 2) === isFirst).map(({ drawn }) => {
        const own = `k${drawn?.n}`
        return [`.${own}`, `.yb.${own}`, `.yq.${own}`].map(selector => rule(svg, selector).join(';')).concat(drawn?.keyframes?.from ?? '', drawn?.keyframes?.to ?? '').join('|').replace(new RegExp(`\\b${own}\\b`, 'g'), 'k')
      })
    })
  }

  test("the core's work never changes the inward lanes, and an agent's level never changes the outward ones", () => {
    const inward = rulesOf(OUTER, false)
    expect(inward.length).toBe(8)
    for (const loops of [main('low'), main('max'), main('xhigh', true)]) expect(rulesOf({ ...OUTER, ...loops }, false), JSON.stringify(loops)).toEqual(inward)
    const agents = (effort: string, isUltra = false): Loops => ({ ...Object.fromEntries(Object.entries(OUTER).map(([key, running]) => [key, { ...running, effort, isUltra }])), ...main() })
    const outward = rulesOf(agents('low'), true)
    for (const loops of [agents('max'), agents('medium', true)]) expect(rulesOf(loops, true), JSON.stringify(loops)).toEqual(outward)
  })
})

describe('a change of speed', () => {
  const AGENTS: Loops = DUO
  const BOTH: Loops = { main: loop(2, OPUS, { effort: 'max' }), ...DUO }
  // EACH DRAWING OF A SESSION WHERE THE CORE STARTS AND STOPS OVER TWO AGENTS, AT ITS MOMENT
  const session = () => {
    const T1 = T0 + 1_000_000
    const steps: [string, number, Loops][] = [
      ['core starts', 0, BOTH], ['stops mid-turn', 700, AGENTS], ['redrawn mid-turn', 1_200, AGENTS], ['settled', 10_000, AGENTS],
      ['starts from settled', 11_000, BOTH], ['settled working', 20_000, BOTH], ['stops from settled', 21_000, AGENTS], ['settled resting', 30_000, AGENTS],
    ]
    let board = settled(rest(), T1 - 1_000 - SETTLE_MS, AGENTS)
    const drawings = [{ name: 'agents alone', svg: scene(board), atMs: board.clock.sinceMs }]
    for (const [name, ms, loops] of steps) {
      board = retarget(board, T1 + ms, loops)
      drawings.push({ name, svg: scene(board), atMs: T1 + ms })
    }
    return drawings
  }
  const speedsDrawn = (motion: Motion) => motion.row / motion.lane.duration

  test('a turning lane plays kN and then tN once, and a settled one kN alone', () => {
    for (const { name, svg } of session()) {
      const turning = lanesOf(svg).filter(lane => lane.turn !== null)
      expect(turning.length > 0, name).toBe(!name.startsWith('settled') && name !== 'agents alone')
      for (const lane of turning) {
        expect(lane.turn, `${name}: k${lane.n}`).toEqual({ name: `t${lane.n}`, duration: lane.turn?.duration ?? 0, delay: 0, iterations: '1', direction: 'normal' })
        expect((lane.turn?.duration ?? 0) > 0 && (lane.turn?.duration ?? 0) <= TURN_S + 1e-3, `${name}: k${lane.n} turns for ${lane.turn?.duration}`).toBe(true)
      }
      if (turning.length === 0) expect(/@keyframes t\d/.test(svg), name).toBe(false)
    }
    // A REDRAW PART WAY THROUGH PLAYS ONLY WHAT IS LEFT
    const redrawn = lanesOf(session()[3]!.svg).flatMap(lane => (lane.turn === null ? [] : [lane.turn.duration]))
    expect(Math.abs(Math.min(...redrawn) - (TURN_S - 0.5)) < 0.005, `${Math.min(...redrawn)} s left`).toBe(true)
  })

  test('no lane jumps or changes speed at once when a drawing replaces another', () => {
    const drawings = session()
    for (const [n, next] of drawings.slice(1).entries()) {
      const prev = drawings[n]!
      const before = motionsOf(prev.svg)
      const dt = (next.atMs - prev.atMs) / 1_000
      let shared = 0
      for (const [d, after] of motionsOf(next.svg)) {
        const old = before.get(d)
        if (old === undefined) continue
        shared++
        const where = `${next.name}: k${after.lane.n}`
        const gap = Math.abs(wrapped(after.at(0) - old.at(dt), after.row))
        expect(gap <= 0.05, `${where} jumps ${gap} px`).toBe(true)
        const was = velocity(old.at, old.row, dt, -1)
        const is = velocity(after.at, after.row, 0, 1)
        const larger = Math.max(speedsDrawn(old), speedsDrawn(after))
        expect(Math.abs(is - was) <= 0.02 * larger, `${where} speed goes from ${was} to ${is} at once`).toBe(true)
      }
      expect(shared >= BOARD.links.flat().length + BOARD.divers.length, next.name).toBe(true)
    }
  })

  test('a turn changes speed evenly, through a stop when the sign changes, and ends where kN is', () => {
    for (const { name, svg } of session()) {
      for (const motion of motionsOf(svg).values()) {
        if (motion.lane.turn === null) continue
        const where = `${name}: k${motion.lane.n}`
        const { byT, byK, row, turnS, stops } = motion
        const first = velocity(byT, row, 0, 1)
        const final = velocity(byK, row, turnS, 1)
        const larger = Math.max(Math.abs(first), speedsDrawn(motion))
        const gap = Math.abs(wrapped(byT(turnS) - byK(turnS), row))
        expect(gap <= 0.05, `${where} hands over ${gap} px off`).toBe(true)
        expect(Math.abs(velocity(byT, row, turnS, -1) - final) <= 0.02 * larger, `${where} speed steps at the handover`).toBe(true)
        for (const share of [0.25, 0.5, 0.75]) {
          const speed = velocity(byT, row, turnS * share, 1)
          expect(Math.abs(speed - first - (final - first) * share) <= 0.02 * larger, `${where} at ${share} of the turn runs ${speed} from ${first} to ${final}`).toBe(true)
        }
        for (const stop of stops.slice(1, -1)) {
          const still = turnS * stop.at
          expect(Math.abs(velocity(byT, row, still, -1)) <= 0.02 * larger && Math.abs(velocity(byT, row, still, 1)) <= 0.02 * larger, `${where} does not stop at ${still} s`).toBe(true)
        }
        if (first * final < 0 && Math.min(Math.abs(first), Math.abs(final)) > 1) expect(stops.length, `${where} stops`).toBe(3)
      }
    }
  })

  test('the lanes the core sends to a working chip turn around when the core starts and when it stops', () => {
    const outward = [3, 4].flatMap(site => {
      const lanes = BOARD.buses.find(bus => bus.a === 0 && bus.b === site)?.lanes ?? []
      return lanes.slice(0, lanes.length / 2).map(lane => lane.d)
    }).sort()
    const drawings = session()
    for (const name of ['starts from settled', 'stops from settled']) {
      const motions = motionsOf(drawings.find(drawing => drawing.name === name)!.svg)
      const flipped = [...motions].filter(([, motion]) => motion.lane.turn !== null && velocity(motion.byT, motion.row, 0, 1) * velocity(motion.byK, motion.row, motion.turnS, 1) < 0)
      expect(flipped.map(([d]) => d).sort(), name).toEqual(outward)
      for (const [, motion] of flipped) expect(motion.stops.length, `${name}: k${motion.lane.n}`).toBe(3)
    }
  })
})

describe('the fades', () => {
  const at = T0 + 100_000
  const litS = RAMPS.litMs / 1_000
  const idle = () => settled(rest(), T0 + 10_000, {})
  const trackPaths = (site: number) => BOARD.tracks.filter(track => track.site === site).map(track => track.d)
  const busPaths = (a: number, b: number) => (busOf(a, b)?.lanes ?? []).map(lane => lane.d)
  // THE GROUP HOLDING A PATH
  const groupOf = (svg: string, d: string) => [...fadesOf(svg)].find(([name, paths]) => name !== '' && paths.some(path => path.d === d))?.[0]

  test('the bits of a waking chip fade in with its core bus, over its faint dot', () => {
    const svg = scene(retarget(idle(), at, { a3: loop(3, SONNET) }))
    expect([...fadesOf(svg).keys()].filter(name => name !== '')).toEqual(['v3'])
    const faded = (fadesOf(svg).get('v3') ?? []).map(path => path.d)
    // WHAT THE SETTLED CHIP DRAWS THAT THE RESTING ONE DOES NOT, AND THE LANE ITS DOT RIDES
    const asleep = carried(scene(idle()))
    const woken = [...carried(scene(settled(rest(), T0 + 10_000, { a3: loop(3, SONNET) })))].filter(d => !asleep.has(d))
    expect([...new Set(faded)].sort()).toEqual([...woken, busPaths(0, 3)[0]!].sort())
    expect(trackPaths(3).some(d => faded.includes(d))).toBe(true)
    expect(fadeOf(svg, 'v3')).toEqual({ from: 0, to: 1, held: 1, animation: `v3 ${litS.toFixed(3)}s linear both` })
    const dots = (fadesOf(svg).get('') ?? []).filter(path => path.classes.includes('yq')).map(path => path.d)
    expect(dots).toContain(busPaths(0, 3)[0]!)
  })

  test('the bits of a chip going to sleep fade out, from the level its ramp had', () => {
    const up = settled(rest(), T0 + 10_000, { a3: loop(3, SONNET) })
    const leaving = scene(retarget(up, at, {}))
    expect(fadeOf(leaving, 'v3')).toEqual({ from: 1, to: 0, held: 0, animation: `v3 ${litS.toFixed(3)}s linear both` })
    expect((fadesOf(leaving).get('') ?? []).some(path => path.d === busPaths(0, 3)[0] && path.classes.includes('yq'))).toBe(true)
    // REDRAWN PART WAY IT GOES ON FROM THERE FOR THE TIME LEFT
    const later = fadeOf(scene(retarget(retarget(up, at, {}), at + RAMPS.litMs * 2 / 3, {})), 'v3')
    expect([later.to, later.animation]).toEqual([0, `v3 ${(litS / 3).toFixed(3)}s linear both`])
    expect(Math.abs(later.from - 1 / 3) < 0.005, `from ${later.from}`).toBe(true)
  })

  test('a fade turned halfway and redrawn goes on from where the screen shows it', () => {
    const quick = retarget(retarget(idle(), at, { a3: loop(3, SONNET) }), at + RAMPS.litMs / 2, {})
    expect(fadeOf(scene(quick), 'v3')).toEqual({ from: 0.5, to: 0, held: 0, animation: `v3 ${(litS / 2).toFixed(3)}s linear both` })
    const redrawn = fadeOf(scene(retarget(quick, at + RAMPS.litMs * 3 / 4, {})), 'v3')
    expect([redrawn.from, redrawn.animation]).toEqual([0.25, `v3 ${(litS / 4).toFixed(3)}s linear both`])
    expect(fadesOf(scene(retarget(quick, at + RAMPS.litMs, {}))).has('v3')).toBe(false)
  })

  test("the core's tracks and the extra lights of its links fade in v0", () => {
    const svg = scene(retarget(idle(), at, main()))
    const faded = (fadesOf(svg).get('v0') ?? []).map(path => path.d)
    for (const d of trackPaths(0)) expect(faded).toContain(d)
    const links = linkPaths()
    const extra = faded.filter(d => links.has(d))
    expect(extra.length > 0).toBe(true)
    for (const d of extra) expect((fadesOf(svg).get('') ?? []).some(path => path.d === d), `no steady light under ${d}`).toBe(true)
    expect([fadeOf(svg, 'v0').from, fadeOf(svg, 'v0').to]).toEqual([0, 1])
  })

  test('a bus between two chips fades by the lower of its two ends', () => {
    const one = settled(rest(), T0 + 10_000, { a3: loop(3, SONNET) })
    const waking = retarget(one, at, DUO)
    const svg = scene(waking)
    const name = groupOf(svg, busPaths(3, 4)[0]!) ?? ''
    expect(name).toMatch(/^p\d+$/)
    for (const d of busPaths(3, 4)) expect(groupOf(svg, d)).toBe(name)
    expect([fadeOf(svg, name).from, fadeOf(svg, name).to]).toEqual([0, 1])
    // BOTH LEAVING, CHIP 4 FROM A THIRD OF THE WAY UP: THE BUS STARTS THERE
    const gone = scene(retarget(waking, at + RAMPS.litMs / 3, {}))
    const out = groupOf(gone, busPaths(3, 4)[0]!) ?? ''
    expect(Math.abs(fadeOf(gone, out).from - 1 / 3) < 0.005, `from ${fadeOf(gone, out).from}`).toBe(true)
    expect(fadeOf(gone, out).to).toBe(0)
  })

  test('a settled board has no fading group', () => {
    for (const board of [EMPTY, idle(), settled(rest(), T0 + 10_000, CALM), settled(rest(), T0 + 10_000, ALL), settled(retarget(idle(), at, ALL), at + SETTLE_MS, {})]) {
      const svg = scene(board)
      expect([...fadesOf(svg).keys()]).toEqual([''])
      expect(/(?<![\w-])[vp]\d+[ {]/.test(/<style>(.*?)<\/style>/s.exec(svg)?.[1] ?? '')).toBe(false)
    }
  })
})

describe('the dives', () => {
  const DIVING = [...BOARD.buses.flatMap(bus => bus.lanes), ...BOARD.links.flat(), ...BOARD.divers].filter(lane => lane.depth > 0)
  // WHERE A POINT OF A LANE SITS ALONG IT, IN PX FROM ITS START
  const alongOf = (d: string, point: { x: number; y: number }) => {
    let best = { gap: Number.POSITIVE_INFINITY, along: 0 }
    let before = 0
    const points = pointsOf(d)
    for (const [n, to] of points.slice(1).entries()) {
      const from = points[n] ?? to
      const size = Math.hypot(to.x - from.x, to.y - from.y)
      const share = size === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - from.x) * (to.x - from.x) + (point.y - from.y) * (to.y - from.y)) / size ** 2))
      const gap = Math.hypot(point.x - from.x - share * (to.x - from.x), point.y - from.y - share * (to.y - from.y))
      if (gap < best.gap) best = { gap, along: before + share * size }
      before += size
    }
    return best.along
  }
  // THE RINGS OF A PATH OF M, L, H, V AND Z
  const ringsOf = (d: string) => d.split(/[zZ]/).filter(part => part.trim() !== '').map(part => {
    const ring: { x: number; y: number }[] = []
    let at = { x: 0, y: 0 }
    for (const [, command, body = ''] of part.matchAll(/([MLHV])([^MLHV]*)/g)) {
      const numbers = (body.match(/-?[\d.]+/g) ?? []).map(Number)
      for (let n = 0; n < numbers.length; n += command === 'H' || command === 'V' ? 1 : 2) {
        at = command === 'H' ? { x: numbers[n]!, y: at.y } : command === 'V' ? { x: at.x, y: numbers[n]! } : { x: numbers[n]!, y: numbers[n + 1]! }
        ring.push(at)
      }
    }
    return ring
  })
  const isShown = (rings: { x: number; y: number }[][], point: { x: number; y: number }) => {
    let crossings = 0
    for (const ring of rings) {
      for (const [n, a] of ring.entries()) {
        const b = ring[(n + 1) % ring.length]!
        if ((a.y > point.y) !== (b.y > point.y) && point.x < a.x + (b.x - a.x) * (point.y - a.y) / (b.y - a.y)) crossings++
      }
    }
    return crossings % 2 === 1
  }
  const segmentsOf = (d: string) => subpathsOf(d).flatMap(points => points.slice(1).map((to, n) => [points[n]!, to] as const))
  const side = (a: { x: number; y: number }, b: { x: number; y: number }, p: { x: number; y: number }) => Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x))

  test('a lane has a depth only when it dives, and lies deeper than every lane it runs under', () => {
    const lanes = [...BOARD.buses.flatMap(bus => bus.lanes), ...BOARD.links.flat(), ...BOARD.divers]
    for (const lane of lanes) expect(lane.depth > 0, lane.d).toBe(lane.under !== '')
    const others = [...lanes.map(lane => ({ d: lane.top, depth: lane.depth })), ...[...BOARD.delays, ...BOARD.tracks].map(track => ({ d: track.d, depth: 0 }))]
    for (const lane of DIVING) {
      for (const [a, b] of segmentsOf(lane.under)) {
        for (const other of others) {
          for (const [c, d] of segmentsOf(other.d)) {
            if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) expect(lane.depth > other.depth, `${lane.d} of depth ${lane.depth} runs under ${other.d} of depth ${other.depth}`).toBe(true)
          }
        }
      }
    }
  })

  test('bits run on the whole track, those of each depth inside the clip of that depth', () => {
    const svg = scene(crowd())
    const groups = [...svg.matchAll(/<g clip-path="url\(#c(\d+)\)">(.*?)<\/g>/g)]
    const clippedAt = new Map(groups.flatMap(([, depth, body = '']) => laneElements(body).map(element => [element.attrs.d, Number(depth)] as const)))
    for (const lane of DIVING) {
      expect(carried(svg).has(lane.d), `no bits on ${lane.d}`).toBe(true)
      expect(clippedAt.get(lane.d), lane.d).toBe(lane.depth)
    }
    expect(clippedAt.size).toBe(DIVING.length)
  })

  test('all the bits of a depth share one clip, coming, going or at a swap', () => {
    const depthOf = new Map(DIVING.map(lane => [lane.d, lane.depth]))
    const turning = (ms: number) => retarget(retarget(settled(rest(), T0 + 10_000, DUO), T0 + SETTLE_MS * 2, hot(OUTER)), T0 + SETTLE_MS * 2 + ms, hot(OUTER))
    const boards: [string, Board][] = [...states(), ['turning', turning(200)], ['swapping', retarget(seat(crowd(), SONNET, T0 + SETTLE_MS * 2), T0 + SETTLE_MS * 2 + 500, ALL)]]
    for (const [name, board] of boards) {
      const svg = scene(board)
      const open: number[] = []
      const clips: number[] = []
      for (const [tag, isEnd, attributes = ''] of svg.slice(svg.indexOf('</defs>')).matchAll(/<(\/?)g\b([^>]*)>|<path class="y [^>]*>/g)) {
        if (isEnd === '/') open.pop()
        else if (isEnd === '') {
          const clip = Number(/clip-path="url\(#c(\d+)\)"/.exec(attributes)?.[1] ?? 0)
          if (clip > 0) clips.push(clip)
          open.push(clip)
        } else expect(sum(open), `${name}: ${tag}`).toBe(depthOf.get(/ d="([^"]*)"/.exec(tag)?.[1] ?? '') ?? 0)
      }
      expect(clips.length, `${name} clips ${clips}`).toBe(new Set(clips).size)
      expect(clips.length > 0, name).toBe(true)
    }
  })

  test('each clip hides every stretch underneath and nothing else of its lanes', () => {
    for (const board of [rest(), crowd()]) {
      const svg = scene(board)
      for (const depth of new Set(DIVING.map(lane => lane.depth))) {
        const clip = new RegExp(`<clipPath id="c${depth}">(.*?)</clipPath>`).exec(svg)?.[1] ?? ''
        const paths = elements(clip)
        expect(paths.map(path => [path.tag, path.attrs['clip-rule']]), `c${depth}`).toEqual([['path', 'evenodd']])
        const rings = ringsOf(paths[0]?.attrs.d ?? '')
        const [whole = [], ...strips] = rings
        expect([Math.min(...whole.map(point => point.x)), Math.min(...whole.map(point => point.y)), Math.max(...whole.map(point => point.x)), Math.max(...whole.map(point => point.y))]).toEqual([0, 0, 1600, 1000])
        const lanes = DIVING.filter(lane => lane.depth === depth)
        expect(strips.length, `c${depth} strips`).toBe(sum(lanes.map(lane => subpathsOf(lane.under).length)))
        for (const strip of strips) expect(Math.min(...strip.map((to, n) => Math.hypot(to.x - strip[(n + 1) % strip.length]!.x, to.y - strip[(n + 1) % strip.length]!.y))) <= PITCH_SIZE, `c${depth} strip is wide`).toBe(true)
        for (const lane of lanes) {
          const isNearVia = (point: { x: number; y: number }) => lane.vias.some(([x = 0, y = 0]) => Math.hypot(point.x - x, point.y - y) < 3)
          for (const point of sampled(lane.under)) if (!isNearVia(point)) expect(isShown(rings, point), `c${depth}: ${lane.d} shows underneath at ${point.x} ${point.y}`).toBe(false)
          for (const point of sampled(lane.top)) if (!isNearVia(point)) expect(isShown(rings, point), `c${depth}: ${lane.d} is hidden on top at ${point.x} ${point.y}`).toBe(true)
        }
      }
    }
  })

  // THE CROSSING BUG: ONE LIGHT GOING UNDER WHILE ANOTHER ALREADY SHOWS PAST IT
  test('on every diving lane the row of lights is longer than the lane and one light', () => {
    for (const [name, board] of [['at rest', settled(rest(), T0 + 10_000, {})], ['every chip up', crowd()]] as const) {
      const drawn = lanesOf(scene(board))
      let found = 0
      for (const lane of DIVING) {
        const each = drawn.find(one => one.d === lane.d)
        if (each === undefined) continue
        found++
        expect(Math.abs(lengthOf(pointsOf(lane.d)) - lane.length) <= 1, `${lane.d} is not ${lane.length} long`).toBe(true)
        expect(rowOf(each) >= lane.length + (each.quiet[0] ?? Number.NaN) - 1, `${name}: k${each.n} row ${rowOf(each)} on ${lane.length} with a light of ${each.quiet[0]}`).toBe(true)
      }
      expect(found >= BOARD.divers.length + BOARD.links.flat().filter(lane => lane.depth > 0).length).toBe(true)
    }
  })

  // QUIET OR BUSY, A LIGHT ON EACH SIDE OF A CROSSING READS AS ONE LIGHT IN BOTH PLACES
  test('no two lights ever flank one crossing: within 40 px before one via and 40 px after the other', () => {
    const drawn = lanesOf(scene(crowd()))
    for (const lane of DIVING) {
      const each = drawn.find(one => one.d === lane.d)
      expect(each !== undefined, lane.d).toBe(true)
      if (each === undefined) continue
      const dash = each.isBusy && each.busy.length > 0 ? each.busy : each.quiet
      const row = sum(dash)
      const vias = lane.vias.map(([x = 0, y = 0]) => alongOf(lane.d, { x, y })).sort((a, b) => a - b)
      let flanked = 0
      for (let shift = 0; shift < row; shift++) {
        const lights = [-1, 0, 1].flatMap(turn => dash.flatMap((size, n) => {
          const from = turn * row + shift + sum(dash.slice(0, n))
          return n % 2 === 0 ? [[from, from + size] as const] : []
        }))
        // THE LIGHTS SHOWING OVER 4 PX OR MORE OF A WINDOW
        const within = (start: number, end: number) => lights.flatMap(([from, to], n) => (Math.min(end, to) - Math.max(start, from) > 4 ? [n] : []))
        const isFlanked = vias.some((via, n) => {
          if (n % 2 === 1) return false
          const after = vias[n + 1] ?? Number.NaN
          const behind = within(Math.max(0, via - 40), via)
          return within(after, Math.min(lane.length, after + 40)).some(light => behind.some(other => other !== light))
        })
        if (isFlanked) flanked++
      }
      expect(flanked, `k${each.n} ${lane.d} has ${flanked} of ${row} shifts with a light on both sides`).toBe(0)
    }
  })

  test('a quiet light never shows on both sides of a crossing, except as it passes straight through', () => {
    const drawn = lanesOf(scene(settled(rest(), T0 + 10_000, {})))
    for (const lane of [...BOARD.links.flat().filter(one => one.depth > 0), ...BOARD.divers]) {
      const each = drawn.find(one => one.d === lane.d)
      expect(each !== undefined, lane.d).toBe(true)
      if (each === undefined) continue
      const stretches = subpathsOf(lane.top).map(points => [alongOf(lane.d, points[0]!), alongOf(lane.d, points.at(-1)!)].sort((a, b) => a - b) as [number, number])
      const end = Number(declared(each.keyframes?.to ?? '', 'stroke-dashoffset'))
      const [light = Number.NaN] = each.quiet
      const row = rowOf(each)
      const wrong: number[] = []
      for (let step = 0; step < 200; step++) {
        const time = each.duration * step / 200
        const run = ((((time - each.delay) / each.duration) % 1) + 1) % 1
        const offset = end * (each.isReverse ? 1 - run : run)
        const isLit = (along: number) => (((along + offset) % row) + row) % row < light
        const lit = stretches.map(([from, to]) => Array.from({ length: Math.floor(to - from) + 1 }, (_, n) => from + n).filter(isLit)).filter(found => found.length > 0)
        for (let along = lit[0]?.[0] ?? 0; along < (lit.length > 1 ? lit.at(-1)![0]! : 0); along++) {
          if (!isLit(along)) {
            wrong.push(step)
            break
          }
        }
      }
      expect(wrong, `k${each.n} ${lane.d} shows two lights at these 200ths of its run`).toEqual([])
    }
  })
})

describe('the devices', () => {
  const OTHERS = ['claude', 'opus', 'sonnet', 'haiku', 'mythos', 'fable']
  const MIN_CORE_DISTANCE = 260
  const tools = () => BOARD.devices.filter(device => device.kind !== 'transistor')

  test('are tools of the keys of DEVICES, none a Claude model, at least 8 and at least 2 transistors', () => {
    expect(tools().length >= 8, `${tools().length} tools`).toBe(true)
    for (const kind of ['mcp', 'api', 'sdk', 'cli']) expect(BOARD.devices.some(device => device.kind === kind), kind).toBe(true)
    for (const device of BOARD.devices) {
      expect(Object.hasOwn(DEVICES, device.kind), `${device.kind} is no key of DEVICES`).toBe(true)
      const size = DEVICES[device.kind]
      expect(size !== undefined && size.w > 0 && size.h > 0, `${device.kind} has no size`).toBe(true)
      for (const word of OTHERS) expect(device.kind.toLowerCase().includes(word) || (size?.name ?? '').toLowerCase().includes(word), `${device.kind} names a model`).toBe(false)
      if (device.kind !== 'transistor') expect(/^[A-Z]{1,5}$/.test(size?.name ?? ''), `${device.kind} is named "${size?.name}"`).toBe(true)
    }
    expect(BOARD.devices.filter(device => device.kind === 'transistor').length >= 2).toBe(true)
  })

  test('stand near the edges: no tool has its middle within 260 px of the core', () => {
    const core = BOARD.sites[0]
    for (const device of tools()) expect(Math.hypot(device.x - (core?.x ?? 0), device.y - (core?.y ?? 0)) >= MIN_CORE_DISTANCE, `${device.kind} at ${device.x} ${device.y}`).toBe(true)
  })

  test('each has 2 or 4 link lanes, and the links come both short and long', () => {
    expect(BOARD.links.length).toBe(BOARD.devices.length)
    for (const [index, lanes] of BOARD.links.entries()) expect([2, 4].includes(lanes.length), `device ${index} has ${lanes.length} lanes`).toBe(true)
    const lengths = BOARD.links.flat().map(lane => lane.length)
    expect(lengths.some(length => length < 60), 'a short link').toBe(true)
    expect(lengths.some(length => length > 150), 'a long link').toBe(true)
  })

  test('at least 6 links dive under something', () => {
    expect(BOARD.links.filter(lanes => lanes.some(lane => lane.vias.length > 0)).length >= 6).toBe(true)
  })

  test('both ends of every link lane touch a body: the first the core socket or another device, the last its own device', () => {
    const socket = socketBody()
    for (const [index, lanes] of BOARD.links.entries()) {
      const own = deviceBody(index)
      const starts = [socket, ...BOARD.devices.map((_, other) => deviceBody(other)).filter(body => body.name !== own.name)]
      for (const [n, lane] of lanes.entries()) {
        const points = pointsOf(lane.top)
        const first = points[0]
        const last = points.at(-1)
        const where = `${own.name} lane ${n}`
        expect(first !== undefined && last !== undefined && points.length >= 2, where).toBe(true)
        if (first === undefined || last === undefined) continue
        expect(starts.some(body => onEdge(first, body)), `${where} starts at ${first.x} ${first.y} on no body`).toBe(true)
        expect(onEdge(last, own), `${where} ends at ${last.x} ${last.y} off its device`).toBe(true)
      }
    }
  })

  test('overlap no other device, no chip, Opus 3, the core socket or the title', () => {
    const bodies: Body[] = [socketBody(), titleBody(), ...[1, 2, 3, 4].map(n => bodyAt(`chip ${n}`, BOARD.sites[n]?.x ?? 0, BOARD.sites[n]?.y ?? 0, SITES[n]?.w ?? 0, SITES[n]?.h ?? 0))]
    if (BOARD.opus3 !== undefined) bodies.push(bodyAt('opus 3', BOARD.opus3.x, BOARD.opus3.y, OPUS_3.w * OPUS_3.scale, OPUS_3.h * OPUS_3.scale))
    for (const index of BOARD.devices.keys()) {
      const body = deviceBody(index)
      for (const other of bodies) expect(overlaps(body, other), `${body.name} overlaps ${other.name}`).toBe(false)
      for (const other of BOARD.devices.keys()) if (other > index) expect(overlaps(body, deviceBody(other)), `${body.name} overlaps ${deviceBody(other).name}`).toBe(false)
    }
  })
})

describe('the edges', () => {
  const EDGES: [string, (x: number, y: number) => boolean][] = [['left', x => x < 540], ['right', x => x > 1260], ['top', (_, y) => y < 420], ['bottom', (_, y) => y > 700]]
  const middleOf = (d: string) => {
    const points = pointsOf(d)
    return { x: (Math.min(...points.map(point => point.x)) + Math.max(...points.map(point => point.x))) / 2, y: (Math.min(...points.map(point => point.y)) + Math.max(...points.map(point => point.y))) / 2 }
  }
  // EVERY STATE THE EDGES MUST STAY LIT IN, AGENTS OR NOT
  const boards = (): [string, Board][] => [...states(), ['agents, no core', settled(EMPTY, T0, DUO)], ['every chip hot', settled(rest(), T0 + 10_000, hot(ALL))], ['outer chips', settled(rest(), T0 + 10_000, OUTER)]]

  test('lanes: every lane tells whether it dives, and a dive has two vias on the lane itself', () => {
    const lanes = [...BOARD.buses.flatMap(bus => bus.lanes), ...BOARD.links.flat(), ...BOARD.divers]
    for (const [index, lane] of lanes.entries()) {
      const where = `lane ${index} ${lane.top}`
      const top = subpathsOf(lane.top)
      const under = subpathsOf(lane.under)
      expect(lane.vias.length, `${where} vias`).toBe(2 * under.length)
      if (under.length === 0) {
        expect(top.length, `${where} never dives`).toBe(1)
        continue
      }
      expect(top.length >= 2, `${where} top subpaths`).toBe(true)
      for (const [n, via] of lane.vias.entries()) {
        const [x = Number.NaN, y = Number.NaN] = via
        const isEnd = (parts: { x: number; y: number }[][]) => parts.some(points => [points[0], points.at(-1)].some(end => end !== undefined && Math.hypot(end.x - x, end.y - y) <= 1))
        expect(isEnd(top), `${where} via ${n} is no end of the top`).toBe(true)
        expect(isEnd(under), `${where} via ${n} is no end of the under`).toBe(true)
      }
    }
  })

  test('divers: at least 14 single tracks, each diving at least once', () => {
    expect(BOARD.divers.length >= 14, `${BOARD.divers.length} divers`).toBe(true)
    for (const [index, diver] of BOARD.divers.entries()) {
      expect(diver.under !== '' && diver.vias.length >= 2, `diver ${index} never dives`).toBe(true)
      expect(diver.length > 0, `diver ${index} has no length`).toBe(true)
    }
  })

  test('delay lines: at least 4, each one track folding at least 6 times', () => {
    expect(BOARD.delays.length >= 4, `${BOARD.delays.length} delays`).toBe(true)
    for (const [index, delay] of BOARD.delays.entries()) {
      expect(subpathsOf(delay.d).length, `delay ${index} is one track`).toBe(1)
      expect(turnsOf(pointsOf(delay.d)) >= 12, `delay ${index} turns ${turnsOf(pointsOf(delay.d))} times`).toBe(true)
    }
  })

  test('delay lines are at least twice as long as the way between their ends', () => {
    for (const [index, delay] of BOARD.delays.entries()) {
      const points = pointsOf(delay.d)
      const first = points[0]
      const last = points.at(-1)
      if (first === undefined || last === undefined) throw new Error(`delay ${index} has no points`)
      expect(lengthOf(points) >= 2 * Math.hypot(last.x - first.x, last.y - first.y), `delay ${index} is ${lengthOf(points)} long between ends ${Math.hypot(last.x - first.x, last.y - first.y)} apart`).toBe(true)
    }
  })

  test('divers and delay lines lie between y 60 and y 936', () => {
    for (const [name, d] of [...BOARD.divers.flatMap((diver, index) => [[`diver ${index} top`, diver.top], [`diver ${index} under`, diver.under]]), ...BOARD.delays.map((delay, index) => [`delay ${index}`, delay.d])] as [string, string][])
      for (const point of pointsOf(d)) expect(point.y >= 60 && point.y <= 936, `${name} at y ${point.y}`).toBe(true)
  })

  test('every one of the four edges has at least 3 divers and delay lines together', () => {
    const middles = [...BOARD.divers.map(diver => middleOf(diver.top)), ...BOARD.delays.map(delay => middleOf(delay.d))]
    for (const [name, isOn] of EDGES) expect(middles.filter(middle => isOn(middle.x, middle.y)).length >= 3, `the ${name} edge`).toBe(true)
  })

  test('carry bits in every state, also at rest, with an empty socket and whatever the agents do', () => {
    for (const [name, board] of boards()) {
      const paths = carried(scene(board))
      for (const [index, diver] of BOARD.divers.entries()) expect(paths.has(diver.d), `${name}: diver ${index}`).toBe(true)
      for (const [index, delay] of BOARD.delays.entries()) expect(paths.has(delay.d), `${name}: delay ${index}`).toBe(true)
    }
  })

  test('divers, delay lines, links and loose tracks run under or over no chip, the socket or Opus 3', () => {
    const bodies: Body[] = [socketBody(), ...[1, 2, 3, 4].map(n => bodyAt(`chip ${n}`, BOARD.sites[n]?.x ?? 0, BOARD.sites[n]?.y ?? 0, SITES[n]?.w ?? 0, SITES[n]?.h ?? 0))]
    if (BOARD.opus3 !== undefined) bodies.push(bodyAt('opus 3', BOARD.opus3.x, BOARD.opus3.y, OPUS_3.w * OPUS_3.scale, OPUS_3.h * OPUS_3.scale))
    const runs: [string, string][] = [
      ...BOARD.divers.flatMap((diver, index) => [[`diver ${index} top`, diver.top], [`diver ${index} under`, diver.under]] as [string, string][]),
      ...BOARD.delays.map((delay, index): [string, string] => [`delay ${index}`, delay.d]),
      ...BOARD.links.flatMap((lanes, index) => lanes.flatMap((lane, n) => [[`link ${index} lane ${n} top`, lane.top], [`link ${index} lane ${n} under`, lane.under]] as [string, string][])),
      ...BOARD.tracks.filter(track => track.site === -1).map((track, index): [string, string] => [`loose track ${index}`, track.d]),
    ]
    for (const [name, d] of runs) {
      for (const point of sampled(d)) for (const body of bodies) expect(isInside(point, body), `${name} runs through ${body.name} at ${point.x} ${point.y}`).toBe(false)
    }
  })
})

describe('the links', () => {
  test('carry bits in every state: quiet while the core rests and busy while its loop works, whatever the agents do', () => {
    const cases: [string, Board, boolean][] = [
      ['empty', EMPTY, false],
      ['sliding in', retarget(seat(EMPTY, OPUS, T0), T0 + 400, {}), false],
      ['at rest', settled(rest(), T0 + 10_000, {}), false],
      ['two agents', settled(rest(), T0 + 10_000, DUO), false],
      ['every outer chip', settled(rest(), T0 + 10_000, OUTER), false],
      ['core working', settled(rest(), T0 + 10_000, main()), true],
      ['core at max', settled(rest(), T0 + 10_000, main('max')), true],
      ['core at ultra', settled(rest(), T0 + 10_000, main('xhigh', true)), true],
      ['calm', settled(rest(), T0 + 10_000, CALM), true],
      ['every chip', settled(rest(), T0 + 10_000, ALL), true],
      ['no core, loop working', settled(EMPTY, T0, main()), true],
      ['no core, agents only', settled(EMPTY, T0, DUO), false],
    ]
    for (const [name, board, isBusy] of cases) {
      for (const [index, lanes] of linked(scene(board)).entries()) {
        for (const [n, { drawn }] of lanes.entries()) {
          expect(drawn !== undefined, `${name}: device ${index} lane ${n} is not drawn`).toBe(true)
          expect(drawn?.isBusy, `${name}: device ${index} lane ${n} ${isBusy ? 'is not busy' : 'is busy'}`).toBe(isBusy)
          expect(drawn?.isDot, `${name}: device ${index} lane ${n} is a dot`).toBe(false)
        }
      }
    }
  })

  test('send half of their lanes out and half back, each way for good', () => {
    for (const [index, lanes] of linked(scene(settled(rest(), T0 + 10_000, main()))).entries()) {
      const ends = lanes.map(({ drawn }) => Number(declared(drawn?.keyframes?.to ?? '', 'stroke-dashoffset')))
      const ways = lanes.map(({ drawn }) => drawn?.way)
      expect(ways.filter(way => way === -1).length, `device ${index} lanes out`).toBe(lanes.length / 2)
      expect(ways.filter(way => way === 1).length, `device ${index} lanes back`).toBe(lanes.length / 2)
      for (const [n, { drawn }] of lanes.entries()) {
        expect(Number(declared(drawn?.keyframes?.from ?? '', 'stroke-dashoffset')), `device ${index} lane ${n} starts`).toBe(0)
        expect(Math.abs(Math.abs(ends[n] ?? Number.NaN) - rowOf(drawn as Lane)) <= 0.01, `device ${index} lane ${n} ends at ${ends[n]}`).toBe(true)
      }
    }
  })
})

describe('opus 3', () => {
  test('is a tiny retired chip in Opus color under the core, on one track that never carries a bit', () => {
    const { opus3, sites } = BOARD
    if (opus3 === undefined) throw new Error('the board has no Opus 3')
    const small = SITES[4]
    if (small === undefined) throw new Error('the board has no smallest chip')
    expect(OPUS_3.scale > 0 && OPUS_3.scale < 1).toBe(true)
    expect(OPUS_3.w * OPUS_3.scale < small.w / 2, 'its width').toBe(true)
    expect(OPUS_3.w * OPUS_3.scale * OPUS_3.h * OPUS_3.scale < small.w * small.h / 3, 'its area').toBe(true)
    expect(opus3.y > (sites[0]?.y ?? 0)).toBe(true)
    expect(opus3.d.match(/M/g)?.length).toBe(1)
    for (const [name, board] of states()) {
      const svg = scene(board)
      expect(svg.split(` scale(${OPUS_3.scale})">`).length - 1, name).toBe(1)
      expect(carried(svg).has(opus3.d), name).toBe(false)
      const group = elements(svg).find(element => element.attrs.transform?.endsWith(` scale(${OPUS_3.scale})`))
      expect(classesOf(group?.attrs ?? {}).includes('z'), `${name}: its group is z`).toBe(true)
      const art = /<g class="z" transform="[^"]* scale\([^>]*>(.*?)<\/g>/.exec(svg)?.[1] ?? ''
      expect(classed(art, 'c2') > 0 && classed(art, 'ar') === 0 && classed(art, 'eb') === 0, name).toBe(true)
    }
  })
})
