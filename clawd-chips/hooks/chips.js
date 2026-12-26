/** The chips by site: 0 is the core socket, sized for the king, then every model from the biggest to the smallest. */
export const SITES = [
  { name: 'CORE', w: 264, h: 192, pixel: 11, ink: 2.6 },
  { name: 'MYTHOS / FABLE', family: /mythos|fable/i, w: 264, h: 192, pixel: 11, ink: 2.6 },
  { name: 'OPUS', family: /opus/i, w: 216, h: 144, pixel: 9, ink: 2.4 },
  { name: 'SONNET', family: /sonnet/i, w: 168, h: 120, pixel: 6.5, ink: 2 },
  { name: 'HAIKU', family: /haiku/i, w: 120, h: 96, pixel: 4.5, ink: 1.7 },
]
/** The tiny retired chip under the core, always asleep, drawn at its scale. */
export const OPUS_3 = { name: 'OPUS 3', w: 96, h: 72, pixel: 3.5, ink: 2, scale: 0.4 }
/** The small parts wired to the core or to each other, by kind: tools with a name, and a nameless transistor. */
export const DEVICES = {
  mcp: { name: 'MCP', w: 96, h: 48 },
  gpu: { name: 'GPU', w: 72, h: 72 },
  api: { name: 'API', w: 72, h: 48 },
  sdk: { name: 'SDK', w: 72, h: 48 },
  cli: { name: 'CLI', w: 72, h: 48 },
  rag: { name: 'RAG', w: 72, h: 48 },
  lsp: { name: 'LSP', w: 72, h: 48 },
  hook: { name: 'HOOK', w: 72, h: 48 },
  skill: { name: 'SKILL', w: 72, h: 48 },
  transistor: { name: '', w: 24, h: 24 },
}
/** How far the core socket's frame stands out around the king size. */
export const SOCKET_PAD_SIZE = 24

const CORE = 0
const KING = 1
// THE CLOCKS: ONE PER SITE, THEN THE EDGES', THEN ONE PER CHIP FOR THE LANES THE CORE SENDS TO IT ON
const EDGE_CLOCK = SITES.length
const outClock = site => EDGE_CLOCK + site
const OPUS = 2

// PINS
const PIN_SIZE = 10
/** The distance from one pin to the next. */
export const PITCH_SIZE = 12
/** No pin of a chip sits closer than this to a corner. */
export const CORNER_SIZE = 18
/** No pin of a device sits closer than this to a corner. */
export const DEVICE_CORNER_SIZE = PITCH_SIZE / 2

// BITS: EACH LANE CARRIES AN ENDLESS ROW OF LIGHTS OF ITS OWN SIZES AND PACE
// THE FIRST HALF OF A BUNDLE RUNS OUT AND THE REST BACK, BUT A CORE AT REST TAKES IT ALL IN
const ROW_SHARE = 0.8 // A ROW REPEATS WITHIN THIS SHARE OF A LANE THAT NEVER DIVES, SO IT IS NEVER EMPTY
const LONG_ROW_SIZE = 840 // AND WITHIN THE SAME SHARE OF THIS LENGTH ON A LONGER ONE
const PAIR_SIZE = 200 // A ROW THIS LONG HAS ROOM FOR A SECOND LIGHT, AND TWICE AS LONG FOR A THIRD
const DIVING_PAIR_SIZE = 500 // THE SAME FOR A LANE THAT DIVES
const LIGHT_SIZE = 12
const DOT_SIZE = 5
const BLINK_EVERY = 3 // ONE ROUND ENDING IN THIS MANY BLINKS
const COVER_SIZE = 11 // HOW WIDE A LANE IS HIDDEN WHERE IT RUNS UNDERNEATH
const LIGHT_SHARE = 0.05 // LONGER LANES CARRY LONGER LIGHTS
const LONG_SIZE = 420 // PAST THIS LENGTH A LANE'S LIGHTS GROW AND SPEED UP NO MORE
const BEAT_SIZE = 40 // PIXELS A LIGHT RUNS PER BEAT, PLUS THIS SHARE OF ITS LANE
const BEAT_SHARE = 0.15
const GOLDEN = 0.618_034
const OWN_LANES = 4 // TRACKS OF EACH CHIP THAT CARRY BITS
const LOOSE_LANES = 4 // LOOSE TRACKS THAT CARRY THEM

// SPEED IN BEATS PER SECOND BY THINKING LEVEL
const LEVEL_BEATS_PER_S = { low: 0.5, medium: 0.65, high: 0.8, xhigh: 1, max: 1.25 }
const REST_BEATS_PER_S = 0.3
const ULTRA_FACTOR = 3
const ARM_BEATS = 0.65
const MAX_ARM_HZ = 2.4 // THE APP HOLDS A FLASHING SCENE STILL, SO CLAWD NEVER HAMMERS FASTER
const LOOK_BEATS = 5
const MIN_LOOK_S = 3
const BLINK_S = 5
const WINK_S = 6

// THE LETTERING, FIVE ROWS OF FIVE CELLS PER LETTER, EACH ROW ONE BASE-32 DIGIT
const FONT = {
  A: 'ehvhh', B: 'uhuhu', C: 'fgggf', D: 'uhhhu', E: 'vgugv', F: 'vgugg', G: 'fgjhf', H: 'hhvhh', I: 'e444e', J: '722ic', K: 'hisih', L: 'ggggv', M: 'hrlhh',
  N: 'hpljh', O: 'ehhhe', P: 'uhugg', Q: 'ehlid', R: 'uhuih', S: 'fge1u', T: 'v4444', U: 'hhhhe', V: 'hhha4', W: 'hhlrh', X: 'ha4ah', Y: 'ha444', Z: 'v248v',
  0: 'ejlpe', 1: '4c44e', 2: 'u1egv', 3: 'u1e1u', 4: 'hhv11', 5: 'vgu1u', 6: 'fguhe', 7: 'v1244', 8: 'ehehe', 9: 'ehf1u', '.': '0000g', '/': '1248g', '-': '00e00', ',': '000gg', ' ': '00000',
}
const NARROW = '., '
// EACH LETTER AS STROKES [COLUMN, ROW, CELLS ACROSS, CELLS DOWN], ROW BY ROW OR WITH STEMS, WHICHEVER TAKES FEWER
// A STROKE COSTS THE SAME TO DRAW HOWEVER LONG
const STROKES = Object.fromEntries(Object.entries(FONT).map(([char, digits]) => {
  const rows = [...digits].map(digit => parseInt(digit, 32).toString(2).padStart(5, '0'))
  const across = rows.flatMap((cells, row) => [...cells.matchAll(/1+/g)].map(run => [run.index, row, run[0].length, 0]))
  const stems = [0, 1, 2, 3, 4].flatMap(col => [...rows.map(cells => cells[col]).join('').matchAll(/11+/g)].map(run => [col, run.index, 0, run[0].length]))
  const isInStem = (col, row) => stems.some(([at, top, , cells]) => at === col && row >= top && row < top + cells)
  const mixed = [...stems, ...across.filter(([col, row, cells]) => Array.from({ length: cells }, (_, n) => col + n).some(at => !isInStem(at, row)))]
  return [char, mixed.length < across.length ? mixed : across]
}))
const LABEL_GAP_SIZE = 11

// TRANSITIONS
const DIM_OPACITY = 0.42 // OPACITY LEFT TO A CHIP WITH NO AGENT ON IT
const LIT_MS = 900
const TURN_MS = 1_600 // HOW LONG BITS TAKE TO CHANGE SPEED, AND TO TURN AROUND
const HEAT_MS = 9_000
const MS_PER_S = 1_000
// THE NEXT CHIP COMES A SECOND AFTER THE LAST ONE LEFT, SINCE THE APP TAKES TWO PASSING OVER ONE SPOT FOR FLASHING
const SWAP_MS = 4_600
const SLIDE_SIZE = 1_150
const FX_SIZE = 8

// GLOW COLOR PER CONTEXT BAND PAST THE FIRST, WITH RED KEPT FOR ULTRA HEAT
const CONTEXT_COLORS = ['#e39a3c', '#e8862e', '#e2612b']

/** The one-shot effects by kind: how long each plays, the least gap between two on one site, and whether it takes the whole board. */
export const EFFECTS = {
  done: { ms: 1_200, gapMs: 0 },
  cut: { ms: 500, gapMs: 0 },
  fuse: { ms: 1_500, gapMs: 0 },
  fault: { ms: 1_500, gapMs: 5_000 },
  brownout: { ms: 3_000, gapMs: 3_000, isWide: true },
  purge: { ms: 1_500, gapMs: 0, isWide: true },
  irq: { ms: 800, gapMs: 1_000 },
  hold: { ms: 30_000, gapMs: 30_000 },
}

/** How long the core's chip takes to change. */
export const SWAP = { ms: SWAP_MS }

/** How long a chip takes to light and to heat up, and bits to change speed or turn around. */
export const RAMPS = { litMs: LIT_MS, heatMs: HEAT_MS, turnMs: TURN_MS }

/** The board before anything is known: every chip off and the socket empty. */
export const EMPTY = {
  clock: { sinceMs: 0, paces: speedsOf({}).map(speed => ({ beats: 0, from: speed, to: speed, atMs: 0 })) },
  core: null,
  swap: null,
  lit: SITES.map(() => ({ from: 0, to: 0, atMs: 0 })),
  heat: SITES.map(() => ({ from: 0, to: 0, atMs: 0 })),
  fx: [],
  context: 0,
  isLow: false,
}

/** Returns the site whose family a model id names, or 0 when it names none. */
export function siteOf(model) {
  return Math.max(0, SITES.findIndex(site => site.family?.test(model) === true))
}

/** Returns what a model id reads as on a chip, such as OPUS 5.6. */
export function labelOf(model) {
  const [, family, major, minor] = /(mythos|fable|opus|sonnet|haiku)(?:-(\d{1,2})(?!\d))?(?:-(\d{1,2})(?!\d))?/i.exec(model) ?? []
  if (family === undefined) return ''
  return `${family.toUpperCase()}${major === undefined ? '' : ` ${major}`}${minor === undefined ? '' : `.${minor}`}`
}

/**
 * Returns the bit speed of every clock: the core's by its own loop, each chip's by its hardest agent, and the edges', which follow the core or, while it rests, the hardest agent.
 * Then, chip by chip, that of the lanes the core sends to it on: at rest while the chip sleeps, else the core's own while it works and the chip's own backward while it rests.
 */
export function speedsOf(loops) {
  const hardest = running => running.length === 0 ? REST_BEATS_PER_S : Math.max(...running.map(loop => (LEVEL_BEATS_PER_S[loop.effort] ?? LEVEL_BEATS_PER_S.medium) * (loop.isUltra ? ULTRA_FACTOR : 1)))
  const crews = SITES.map((_, site) => loopsOn(loops, site))
  const speeds = crews.map(hardest)
  const isWorking = crews[CORE].length > 0
  const edges = isWorking ? speeds[CORE] : hardest(Object.values(loops))
  return [...speeds, edges, ...speeds.slice(1).map((speed, n) => crews[n + 1].length === 0 ? REST_BEATS_PER_S : isWorking ? speeds[CORE] : -speed)]
}

/** Returns whether any running loop is at ultra. */
export function isUltra(loops) {
  return Object.values(loops).some(loop => loop.isUltra)
}

/** Moves the board to nowMs and aims it at the loops running, dropping what has finished playing. */
export function retarget(board, nowMs, loops) {
  const speeds = speedsOf(loops)
  return {
    ...board,
    clock: { sinceMs: nowMs, paces: board.clock.paces.map((pace, n) => veer(pace, speeds[n], nowMs)) },
    lit: board.lit.map((ramp, site) => aim(ramp, loopsOn(loops, site).length > 0, nowMs, LIT_MS)),
    heat: board.heat.map((ramp, site) => aim(ramp, loopsOn(loops, site).some(loop => loop.isUltra), nowMs, HEAT_MS)),
    swap: board.swap !== null && nowMs - board.swap.atMs < SWAP_MS ? board.swap : null,
    // AN EFFECT IS KEPT THROUGH ITS GAP TOO, SO THE NEXT ONE OF ITS KIND CAN TELL IT IS TOO SOON
    fx: board.fx.filter(effect => nowMs - effect.atMs < Math.max(EFFECTS[effect.kind].ms, EFFECTS[effect.kind].gapMs)).slice(0, FX_SIZE),
  }
}

/** Returns whether something finished playing since the board was last drawn, so that drawing would play it again if restarted. */
export function isSpent(board, nowMs) {
  const ends = [...board.fx.map(effect => effect.atMs + EFFECTS[effect.kind].ms), ...board.lit.map(ramp => ramp.atMs + LIT_MS), ...board.heat.map(ramp => ramp.atMs + HEAT_MS), ...board.clock.paces.map(pace => pace.atMs + TURN_MS)]
  if (board.swap !== null) ends.push(board.swap.atMs + SWAP_MS)
  return ends.some(end => end > board.clock.sinceMs && end <= nowMs)
}

/** Seats a model in the core: its chip slides in, after the one it replaces slides out. */
export function seat(board, model, nowMs) {
  const core = { site: siteOf(model), name: labelOf(model) }
  const isSameChip = board.core?.site === core.site
  // AN ALIAS SUCH AS OPUS NAMES THE CHIP WITHOUT ITS VERSION, WHICH IS NO CHANGE OF MODEL
  if (core.site === 0 || (isSameChip && (board.core.name === core.name || !/\d/.test(core.name)))) return board
  if (isSameChip && !/\d/.test(board.core.name)) return { ...board, core }
  return { ...board, core, swap: { old: board.core, atMs: nowMs } }
}

/** Slides the seated chip in once more, for a surface that was not there to see it, unless one is still sliding. */
export function insert(board, nowMs) {
  return board.core === null || (board.swap !== null && nowMs - board.swap.atMs < SWAP_MS) ? board : { ...board, swap: { old: null, atMs: nowMs } }
}

/** Adds a one-shot effect, unless it names no site it needs or one of its kind there is still within its gap. */
export function spark(board, effect) {
  const spec = EFFECTS[effect.kind]
  if (spec === undefined || (spec.isWide !== true && SITES[effect.site] === undefined)) return board
  if (board.fx.some(other => other.kind === effect.kind && other.site === effect.site && effect.atMs - other.atMs < spec.gapMs)) return board
  return { ...board, fx: [effect, ...board.fx] }
}

/** Removes the effects of a kind on a site before they end, returning the same board when there were none. */
export function quench(board, kind, site) {
  const fx = board.fx.filter(effect => effect.kind !== kind || effect.site !== site)
  return fx.length === board.fx.length ? board : { ...board, fx }
}

// THE LOOPS THAT LIGHT A SITE: THE MAIN ONE THE CORE, THE AGENTS THE CHIP OF THEIR MODEL
function loopsOn(loops, site) {
  return Object.entries(loops).filter(([key, loop]) => site === CORE ? key === 'main' : key !== 'main' && loop.site === site).map(([, loop]) => loop)
}

// WHERE A CLOCK STANDS: THE BEATS IT COUNTED, ITS SPEED AND THE SECONDS LEFT UNTIL IT RUNS AT ITS NEW ONE
// IT CHANGES SPEED EVENLY, SO BITS THAT TURN AROUND SLOW DOWN, STOP AND SPEED UP AGAIN
function stand({ beats, from, to, atMs }, nowMs) {
  const elapsed = Math.max(0, nowMs - atMs) / MS_PER_S
  const eased = Math.min(elapsed, TURN_MS / MS_PER_S)
  const speed = from + (to - from) * eased * MS_PER_S / TURN_MS
  return { beats: beats + (from + speed) / 2 * eased + to * (elapsed - eased), speed, to, left: from === to ? 0 : TURN_MS / MS_PER_S - eased }
}

// SENDS A CLOCK TOWARD A NEW SPEED FROM WHERE IT STANDS
function veer(pace, to, nowMs) {
  if (pace.to === to) return pace
  const { beats, speed } = stand(pace, nowMs)
  return { beats, from: speed, to, atMs: nowMs }
}

function aim(ramp, isOn, nowMs, ms) {
  const to = isOn ? 1 : 0
  return ramp.to === to ? ramp : { from: level(ramp, nowMs, ms), to, atMs: nowMs }
}

// A RAMP CLIMBS AND FALLS AT ONE RATE, SO ONE TURNED HALFWAY TAKES HALF AS LONG
function level(ramp, nowMs, ms) {
  const step = Math.max(0, nowMs - ramp.atMs) / ms
  return ramp.to === 1 ? Math.min(1, ramp.from + step) : Math.max(0, ramp.from - step)
}

// COLORS PER MODE: PAGE, TRACK, BUS, BIT, FAINT BIT, PACKAGE, DIE, EDGE, SILKSCREEN, RECESS, CONTACT, ADAPTER, CLAWD FROM THE STRONGEST MODEL TO THE FAINTEST, THEN AMBER, RED, VIOLET AND SHADOW
const DARK = { bg: '#171310', tr: '#a85a38', bu: '#cf6f45', bi: '#ffc39c', lo: '#d98e68', pk: '#1f1611', di: '#2b1e16', ed: '#c96b43', sk: '#a08a7a', re: '#0b0806', ct: '#d9a05f', ad: '#33211a', c1: '#ff6a24', c2: '#ee7f4c', c3: '#d99472', c4: '#bf9c88', am: '#e0a52e', rd: '#e5484d', vi: '#8577dc', sh: '#000000' }
const LIGHT = { bg: '#fbf0e8', tr: '#d3a184', bu: '#c0673f', bi: '#d9400a', lo: '#d58a66', pk: '#f7e9dc', di: '#fdf5ec', ed: '#b9623b', sk: '#a28672', re: '#d9c3b1', ct: '#b07a35', ad: '#f6e6d8', c1: '#c43c00', c2: '#cf5b28', c3: '#cd7d57', c4: '#c89b83', am: '#9a6200', rd: '#c0262b', vi: '#6a5acd', sh: '#e3cbb9' }
// BLENDS A COLOR OVER THE PAGE, AS OPACITY WOULD, BUT WITHOUT A LAYER OF ITS OWN TO DRAW
const fade = (color, page, opacity) => `#${[1, 3, 5].map(at => Math.round(parseInt(color.slice(at, at + 2), 16) * opacity + parseInt(page.slice(at, at + 2), 16) * (1 - opacity)).toString(16).padStart(2, '0')).join('')}`
// WRITES EACH $name AS ITS COLOR AND EACH $name- AS THE SAME DIMMED, THEN REPEATS THE COLORED DECLARATIONS FOR LIGHT MODE
// NO CSS VARIABLES, SINCE EVERY MOVING BIT WOULD LOOK ONE UP ON EVERY FRAME
const paint = rules => {
  const fill = (css, colors) => css.replace(/\$(\w+)(-?)/g, (_, name, dim) => dim === '' ? colors[name] : fade(colors[name], colors.bg, DIM_OPACITY))
  const light = [...rules.matchAll(/([^{}]+)\{([^{}]*\$[^{}]*)\}/g)].map(([, selector, body]) => `${selector}{${body.split(';').filter(line => line.includes('$')).join(';')}}`).join('')
  return `${fill(rules, DARK)}@media (prefers-color-scheme:light){${fill(light, LIGHT)}}`
}

// THE APP FREEZES A SCENE THAT IS SLOW TO DRAW, SO DOTS ARE ROUND LINE CAPS (AN ARC COSTS TEN TIMES MORE), SHAPES OF ONE COLOR SHARE A PATH
// AND TRACKS END FLAT, SINCE A DOT, A VIA OR A PIN HIDES THEIR ENDS
// BITS AND EFFECTS REST OUT OF SIGHT, SO A HOST THAT STRIPS ANIMATIONS SHOWS A FINISHED, QUIET BOARD
const STYLE = `:root{color-scheme:light dark}${paint(`
path{fill:none}
.o,.y{stroke-linecap:round}.y,.t,.u{stroke-linejoin:round}
.t{stroke:$tr;stroke-width:1.6;stroke-opacity:.5}
.tl{stroke-opacity:.32}
.tw{stroke:$bu;stroke-width:1.9;stroke-opacity:.6}
.u{stroke:$bu;stroke-width:2.2;stroke-opacity:.62}
.un{stroke-opacity:.28;stroke-dasharray:4.8 4.2;stroke-dashoffset:.9}
.y{stroke:$bi;visibility:hidden;animation-timing-function:linear;animation-iteration-count:infinite}
.yq{stroke:$lo}
.o{stroke:$tr;stroke-width:8;stroke-opacity:.55}
.oh{stroke:$bg;stroke-width:4.6;stroke-opacity:1}
.ov{stroke:$bu;stroke-width:10;stroke-opacity:.8}
.oi{stroke:$re;stroke-width:5.6;stroke-opacity:1}
.sq{stroke:$tr;stroke-width:8;stroke-opacity:.55}
.sm{stroke:$tr;stroke-width:1.4;stroke-opacity:.55}
.dv{fill:$pk;stroke:$bu;stroke-width:1.6;stroke-opacity:.8}
.dp{stroke:$ct;stroke-width:4;stroke-opacity:.6}
.dl{stroke:$sk;stroke-width:1.6;stroke-opacity:.9}
.sk{stroke:$sk;stroke-width:1.3;stroke-opacity:.6}
.pn{stroke:$ct;stroke-width:5}
.pk{fill:$di;stroke:$ed;stroke-width:2}
.di{stroke:$ed;stroke-width:1;stroke-opacity:.5}
.ad{fill:$ad;stroke:$ct;stroke-width:1.6}
.fn{stroke:$ct;stroke-width:1.8;stroke-opacity:.75}
.so{fill:$pk;stroke:$ed;stroke-width:2.4}
.re{fill:$re;stroke:$ed;stroke-width:1;stroke-opacity:.6}
.ct{stroke:$ct;stroke-width:6}
.cf{stroke:$bi;stroke-opacity:0}
.la{stroke:$ct;stroke-width:6;stroke-opacity:.35}
.c1{stroke:$c1}.c2{stroke:$c2}.c3{stroke:$c3}.c4{stroke:$c4}
.ey{stroke:$di}
.z .pk{fill:$di-;stroke:$ed-}.z .pn{stroke:$ct-}.z .di{stroke:$ed-}.z .ey{stroke:$di-}.z .c1{stroke:$c1-}.z .c2{stroke:$c2-}.z .c3{stroke:$c3-}.z .c4{stroke:$c4-}
.ld{stroke:$ed;stroke-width:8;stroke-opacity:.35}.li{stroke:$bi;stroke-width:6;stroke-opacity:1}
.lo{stroke:$am;stroke-width:7;stroke-opacity:1;animation:pulse 1s step-end infinite}
.b{animation:blink ${BLINK_S}s ease-in-out infinite}
.ar,.kf,.el,.eb{transform-box:fill-box;animation-iteration-count:infinite;animation-timing-function:step-end}
.kf{animation-name:key;stroke:$bi;stroke-width:7;stroke-opacity:0}.el{animation-name:look}
.eb{animation:wink ${WINK_S}s step-end infinite;transform-origin:center bottom}
.lt{transform-box:fill-box;transform-origin:center;fill:$ct}
.sh{fill:$sh;fill-opacity:0}
.hd rect{fill:$re;fill-opacity:.9;stroke:$am;stroke-width:1.5}
.hd path{stroke:$am;stroke-width:2}
.x{fill:none;stroke-width:2.5;stroke-opacity:0;transform-box:fill-box;transform-origin:center}
.xd{stroke:$bi}.xr{stroke:$rd}.xf{stroke:$vi;fill:$vi;fill-opacity:0}
.xl{stroke:$rd;stroke-width:10;stroke-opacity:0}.xs{stroke:$bi;stroke-width:4;stroke-dasharray:14 9999;stroke-dashoffset:20}
`.replaceAll('\n', ''))}
@keyframes blink{50%{stroke-opacity:.12}}
@keyframes pulse{50%{opacity:.25}}
${SITES.map((site, n) => n === CORE ? '' : `@keyframes arm${n}{0%{transform:translateY(${-2 * site.pixel}px)}50%{transform:none}}.a${n}{animation-name:arm${n}}`).join('')}
@keyframes key{50%{stroke-opacity:1}75%{stroke-opacity:0}}
@keyframes look{0%{transform:translateX(-5.5%)}40%{transform:none}55%{transform:translateX(5.5%)}90%{transform:none}}
@keyframes wink{94%{transform:scaleY(.2)}97%{transform:none}}
@keyframes lit{0%,99%{opacity:1}to{opacity:0}}
@keyframes ring{from{transform:scale(1);stroke-opacity:.9}to{transform:scale(1.32);stroke-opacity:0}}
@keyframes led{0%,40%{stroke-opacity:1}20%,60%{stroke-opacity:.3}to{stroke-opacity:0}}
@keyframes fuse{15%{stroke-opacity:1;fill-opacity:.3}to{stroke-opacity:0;fill-opacity:0}}
@keyframes cut{0%{opacity:.2}25%{opacity:1}50%{opacity:.2}75%{opacity:1}}
@keyframes irq{from{stroke-dashoffset:14;stroke-opacity:1}90%{stroke-opacity:1}to{stroke-dashoffset:-420;stroke-opacity:0}}
@keyframes brown{0%,20%,40%,70%{opacity:1}10%,30%{opacity:.35}55%{opacity:.5}85%{opacity:.65}}
@keyframes purge{50%{opacity:.3}}
@keyframes out{0%{opacity:1;transform:none;animation-timing-function:ease-out}8%{opacity:1;transform:translateY(-7px) scale(1.05);animation-timing-function:ease-in}25%{opacity:1;transform:translate(${SLIDE_SIZE}px,-7px) scale(1.05)}26%,to{opacity:0;transform:translate(${SLIDE_SIZE}px,-7px) scale(1.05)}}
@keyframes in{0%,48%{transform:translate(${SLIDE_SIZE}px,-7px) scale(1.05);animation-timing-function:cubic-bezier(.2,.7,.25,1)}72%,76%{transform:translateY(-7px) scale(1.05);animation-timing-function:ease-in}80%,to{transform:none}}
@keyframes outline{0%{opacity:1}7%,72%{opacity:.14}80%,to{opacity:1}}
@keyframes shadow{0%{fill-opacity:0}8%,76%{fill-opacity:.38}80%,to{fill-opacity:0}}
@keyframes latch{0%{transform:none}4%,80%{transform:scale(1.045)}83%,to{transform:none}}
@keyframes seated{0%,80%{stroke-opacity:0}83%{stroke-opacity:1}92%,to{stroke-opacity:0}}
@keyframes boot{0%{opacity:1}4%,84%{opacity:0}92%,to{opacity:1}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
`.replaceAll('\n', '')

/** Creates the function that draws a compiled board in any state. */
export function createScene({ sites, buses, tracks, ends, parts, title, silk, opus3, devices, links, divers, delays }) {
  const frames = sites.map(({ x, y }, site) => {
    const pad = site === CORE ? SOCKET_PAD_SIZE : PIN_SIZE
    return { x, y, w: SITES[site].w + 2 * pad, h: SITES[site].h + 2 * pad }
  })
  let keyframes = ''
  const rows = []
  const diving = [...buses.flatMap(bus => bus.lanes), ...links.flat(), ...divers]
  const deepest = Math.max(0, ...diving.map(lane => lane.depth))
  // GIVES EACH LANE ITS OWN ROW OF LIGHTS ON THE CLOCK OF WHOEVER SENDS THEM, AND RETURNS ONE PATH OF BITS PER LANE
  const stream = (lanes, sender) => lanes.map(({ d, length, depth = 0 }, n) => {
    const lane = rows.length
    // THE GOLDEN RATIO SPREADS THE LANES EVENLY OVER EVERY RANGE WITH NO TWO ALIKE
    const vary = (step, low, high) => low + (high - low) * ((lane * (step + 1) + step) * GOLDEN % 1)
    const long = Math.min(length, LONG_SIZE)
    const light = step => Math.round((LIGHT_SIZE + long * LIGHT_SHARE) * vary(step, 0.5, 1.4))
    // TWO LIGHTS AROUND A CROSSING WOULD LOOK LIKE ONE SHOWING ON BOTH SIDES OF IT
    // SO ON A LANE THAT DIVES THEY KEEP WELL APART, AND A LONE ONE IS OUT BEFORE IT COMES BACK
    const row = Math.round(depth > 0 ? length + light(1) : Math.min(length, LONG_ROW_SIZE) * ROW_SHARE)
    const count = 1 + Math.min(2, Math.floor(row / (depth > 0 ? DIVING_PAIR_SIZE : PAIR_SIZE)))
    // THE FIRST LIGHT OF A BUSY ROW IS THE ONE LIGHT OF A QUIET ONE, SO A CHIP WAKING UP MOVES NONE
    const sizes = Array.from({ length: count }, (_, k) => light(k + 1))
    const places = [...sizes.map((_, k) => k === 0 ? 0 : Math.round(row / count * (k + vary(k + 7, -0.2, 0.2)))), row]
    const dashes = sizes.flatMap((size, k) => [size, places[k + 1] - places[k] - size])
    rows.push({ row, beat: (BEAT_SIZE + long * BEAT_SHARE) * vary(4, 0.8, 1.2), start: vary(5, 0, row), clock: sender(n), way: n >= lanes.length / 2 ? 1 : -1 })
    keyframes += `@keyframes k${lane}{from{stroke-dashoffset:0;visibility:visible}to{stroke-dashoffset:${rows[lane].way * row};visibility:visible}}`
      + `.k${lane}{animation-name:k${lane};stroke-width:${vary(6, 2.4, 4).toFixed(1)};stroke-dasharray:${sizes[0]} ${row - sizes[0]}}`
      + (count === 1 ? '' : `.yb.k${lane}{stroke-dasharray:${dashes.join(' ')}}`)
    return { depth, count, art: `<path class="y k${lane}" d="${d}"/>` }
  })
  const depths = Array.from({ length: deepest + 1 }, (_, depth) => depth)
  const bitsAt = (depth, bits) => bits.filter(bit => bit.depth === depth).map(bit => bit.art).join('')
  // PICKS A FEW LANES SPREAD EVENLY OVER ALL THE TRACKS OF A SITE
  const spread = (site, count) => {
    const all = tracks.filter(track => track.site === site)
    return all.filter((_, n) => Math.floor(n * count / all.length) !== Math.floor((n - 1) * count / all.length))
  }
  // THE CORE'S BUSES COME FIRST, SO THE ONE LIGHT LEFT TO A SLEEPING CHIP, A DOT, IS ON THE FIRST LANE OF EACH
  const busBits = buses.map(bus => {
    const first = rows.length
    const lanes = stream(bus.lanes, n => n >= bus.lanes.length / 2 ? bus.b : bus.a === CORE ? outClock(bus.b) : bus.a)
    if (bus.a === CORE) keyframes += `.yq.k${first}{stroke-dasharray:${DOT_SIZE} ${rows[first].row - DOT_SIZE}}`
    return lanes
  })
  const own = sites.map((_, site) => stream(spread(site, OWN_LANES), () => site))
  const wired = links.flatMap(lanes => stream(lanes, () => CORE))
  // THE EDGES STAY ALIVE WHATEVER THE CHIPS DO
  const loose = [spread(-1, LOOSE_LANES), divers, delays].flatMap(lanes => stream(lanes, () => EDGE_CLOCK))
  const edges = depths.map(depth => bitsAt(depth, loose))

  // COPPER, ITS ENDINGS AND THE SMALL PARTS, ONE PATH PER COLOR
  const caps = points => points.map(([x, y]) => `M${x} ${y}h0`).join('')
  const kind = name => ends.filter(end => end.kind === name).map(end => [end.x, end.y])
  const dots = kind('dot')
  const holes = kind('via')
  const lines = isLoose => tracks.filter(track => (track.site === -1) === isLoose).map(track => track.d).join('')
  const vias = diving.flatMap(lane => lane.vias)
  const under = diving.map(lane => lane.under).join('')
  const ground = `<path class="t tl" d="${lines(true)}"/><path class="t" d="${lines(false)}${opus3?.d ?? ''}${divers.map(track => track.top).join('')}${delays.map(track => track.d).join('')}"/>${links.length === 0 ? '' : `<path class="t tw" d="${links.flat().map(lane => lane.top).join('')}"/>`}`
    + `<path class="o" d="${caps(holes)}${caps(dots.filter((_, n) => n % BLINK_EVERY !== 0))}"/><path class="o oh" d="${caps(holes)}"/><path class="o b" d="${caps(dots.filter((_, n) => n % BLINK_EVERY === 0))}"/>`
    + `<path class="sq" d="${kind('pad').map(([x, y]) => `M${x - 4} ${y}h8`).join('')}${kind('part').map(([x, y]) => `M${x - 4} ${y - 5}h8M${x - 4} ${y + 5}h8`).join('')}"/>`
    + `<path class="sm" d="${parts.map(part).join('')}"/>`
    // A DIVING BUS LIES UNDER THE ONES IT CROSSES
    + (under === '' ? '' : `<path class="u un" d="${under}"/>`)
    + `<path class="u" d="${buses.flatMap(bus => bus.lanes.map(lane => lane.top)).join('')}"/><path class="o ov" d="${caps(vias)}"/><path class="o oi" d="${caps(vias)}"/>`
    + `<path class="sk" d="${silk.map((line, n) => letters(line, title[0], title[1] + 12 * n, 1.3, true)).join('')}"/>`
    + (devices.length === 0 ? '' : `<path class="dp" d="${devices.map(devicePins).join('')}"/><path class="dv" d="${devices.map(deviceOutline).join('')}"/><path class="dl" d="${devices.map(({ kind: name, x, y }) => letters(DEVICES[name].name, x, y - 4, 1.6)).join('')}"/>`)
    // OPUS 3 IS RETIRED: A TINY CHIP, ALWAYS UNLIT, ON A TRACK NO BIT EVER RUNS
    + (opus3 === undefined ? '' : `<g class="z" transform="translate(${opus3.x} ${opus3.y}) scale(${OPUS_3.scale})">${chip(OPUS, OPUS_3.name, 'sleep', false, OPUS_3)}</g>`)

  const at = (site, art) => `<g transform="translate(${sites[site].x} ${sites[site].y})">${art}</g>`
  const asleep = sites.map((_, site) => site === CORE ? '' : at(site, chip(site, SITES[site].name, 'sleep')))
  const awake = sites.map((_, site) => site === CORE ? '' : at(site, chip(site, SITES[site].name, 'work')))
  // THE KING'S AURA FITS THE SOCKET, WHATEVER CHIP SITS IN IT
  const aura = site => `<ellipse class="h${site}" rx="${SITES[site || KING].w * 0.95}" ry="${SITES[site || KING].h}" fill="url(#aura)"/>`
  const burn = (site, chip = site) => `<rect class="h${site}" x="${-SITES[chip].w / 2}" y="${-SITES[chip].h / 2}" width="${SITES[chip].w}" height="${SITES[chip].h}" rx="9" fill="url(#hot)"/>`

  const head = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">'
    + `<style>${STYLE}${keyframes}</style><defs>`
    + '<radialGradient id="glow"><stop class="gl" offset="0" stop-color="#d97757" stop-opacity=".17"/><stop class="gl" offset="1" stop-color="#d97757" stop-opacity="0"/></radialGradient>'
    + '<radialGradient id="hot"><stop offset="0" stop-color="#ff2d14" stop-opacity=".3"/><stop offset="1" stop-color="#ff2d14" stop-opacity=".12"/></radialGradient>'
    + '<radialGradient id="aura"><stop offset=".35" stop-color="#ff2d14" stop-opacity=".22"/><stop offset="1" stop-color="#ff2d14" stop-opacity="0"/></radialGradient>'
    + Array.from({ length: deepest }, (_, n) => `<clipPath id="c${n + 1}"><path clip-rule="evenodd" d="M0 0H1600V1000H0z${diving.filter(lane => lane.depth === n + 1).map(cover).join('')}"/></clipPath>`).join('')
    + '</defs>'
  // THE GLOW IS GONE BEFORE ITS RIM, SO A SQUARE SHOWS THE SAME DISC WITHOUT A ROUND EDGE TO DRAW
  const halo = (site, reach) => `<rect x="${sites[site].x - reach}" y="${sites[site].y - reach}" width="${2 * reach}" height="${2 * reach}" fill="url(#glow)"/>`
  const glow = halo(CORE, 620) + halo(KING, 460)

  return board => {
    const { sinceMs, paces } = board.clock
    const isUp = board.lit.map(ramp => ramp.to === 1)
    const stands = paces.map(pace => stand(pace, sinceMs))
    let css = rows.map((lane, n) => laneRule(lane, stands[lane.clock], n)).join('')
    // CLAWD AND THE BLINKING LIGHTS TAKE THEIR PLACE FROM THE TIME OF DAY, SO A REDRAW DOES NOT START THEM OVER
    const since = (length, shift = 0) => `${(-((sinceMs / MS_PER_S + shift) % length)).toFixed(3)}s`
    for (const [site, isWorking] of isUp.entries()) {
      if (!isWorking) continue
      const pace = Math.max(ARM_BEATS / paces[site].to, 1 / MAX_ARM_HZ)
      const look = Math.max(LOOK_BEATS / paces[site].to, MIN_LOOK_S)
      css += `.g${site} :is(.ar,.kf){animation-duration:${pace.toFixed(3)}s;animation-delay:${since(pace)}}.g${site} .r2{animation-delay:${since(pace, pace / 2)}}.g${site} .el{animation-duration:${look.toFixed(3)}s;animation-delay:${since(look)}}`
    }
    css += `.b{animation-delay:${since(BLINK_S)}}.eb{animation-delay:${since(WINK_S)}}.lo{animation-delay:${since(1)}}`
    // A RAMP IS DRAWN AS FAR IN AS IT HAD GOT, BETWEEN ITS OWN LOW AND 1
    // ON A SINGLE SHAPE THE OPACITY OF ITS FILL SPARES IT A LAYER
    const read = (ramp, ms) => {
      const now = level(ramp, sinceMs, ms)
      return { now, to: ramp.to, left: ms * Math.abs(ramp.to - now) / MS_PER_S }
    }
    const ease = (name, { now, to, left }, low, property) => {
      const shade = n => Number((low + (1 - low) * n).toFixed(3))
      css += left === 0 ? `.${name}{${property}:${shade(to)}}` : `@keyframes ${name}{from{${property}:${shade(now)}}to{${property}:${shade(to)}}}.${name}{${property}:${shade(to)};animation:${name} ${left.toFixed(3)}s linear both}`
      return now > 0 || to === 1
    }
    const isHot = board.heat.map((ramp, site) => ease(`h${site}`, read(ramp, HEAT_MS), 0, 'fill-opacity'))
    if (board.context > 0) css += `.gl{stop-color:${CONTEXT_COLORS[board.context - 1]}}`

    // BITS THAT COME OR GO FADE IN A GROUP OF THEIR OWN, WHICH NEEDS NO LAYER SINCE EACH PATH TAKES ITS STROKE'S OPACITY FROM IT
    const styled = (look, lanes) => lanes.map(bit => ({ ...bit, art: bit.art.replace('class="y ', `class="y ${look} `) }))
    const steady = []
    const fading = []
    const show = (name, light, lanes) => {
      if (light.left === 0) steady.push(...(light.to === 1 ? lanes : []))
      else if (ease(name, light, 0, 'stroke-opacity')) fading.push({ name, lanes })
    }
    const lights = board.lit.map(ramp => read(ramp, LIT_MS))
    // THE CORE ALWAYS TRADES BITS WITH ITS TOOLS, AND MORE OF THEM ON THE LONG LANES WHILE IT WORKS
    const isFullyLit = lights[CORE].left === 0 && isUp[CORE]
    steady.push(...(isFullyLit ? styled('yb', wired) : wired))
    show('v0', lights[CORE], [...(isFullyLit ? [] : styled('yb', wired.filter(bit => bit.count > 1))), ...own[CORE]])
    // IT TRADES THEM WITH A CHIP, AND TWO CHIPS WITH EACH OTHER, ONLY WHILE THEY ARE UP
    // A BUS TO A SLEEPING CHIP KEEPS ONE FAINT LIGHT ON ITS FIRST LANE
    for (const [n, { a, b }] of buses.entries()) {
      const busy = styled('yb', busBits[n])
      if (a === CORE) {
        if (lights[b].left > 0 || !isUp[b]) steady.push(...styled('yq', busBits[n].slice(0, 1)))
        show(`v${b}`, lights[b], [...busy, ...own[b]])
      } else {
        const pair = [lights[a], lights[b]]
        const falling = pair.filter(light => light.to === 0)
        show(`p${n}`, { now: Math.min(...pair.map(light => light.now)), to: falling.length === 0 ? 1 : 0, left: falling.length === 0 ? Math.max(...pair.map(light => light.left)) : Math.min(...falling.map(light => light.left)) }, busy)
      }
    }
    // BITS ARE DRAWN DEPTH BY DEPTH, EACH CUT OUT WHERE ITS OWN LANES RUN UNDERNEATH
    // SO A LIGHT GOES IN AT ONE VIA AND TAKES ITS TIME TO COME OUT AT THE NEXT
    // A CLIP IS THE DEAREST THING TO DRAW, SO ALL THE BITS OF A DEPTH SHARE ONE
    const group = (name, art) => art === '' ? '' : `<g class="${name}">${art}</g>`
    const bits = depths.map(depth => {
      const others = bitsAt(depth, steady) + fading.map(({ name, lanes }) => group(name, bitsAt(depth, lanes))).join('')
      const art = edges[depth] + (board.swap === null ? others : group('bt', others))
      return depth === 0 || art === '' ? art : `<g clip-path="url(#c${depth})">${art}</g>`
    }).join('')

    // A FIXED CHIP LIGHTS OVER A MOMENT, AND ITS CLAWD WAKES OR FALLS ASLEEP AS IT STARTS TO
    // ONE LONG OUT IS DRAWN IN DIMMED COLORS INSTEAD, WITHOUT A LAYER
    let chips = ''
    for (let site = 1; site < sites.length; site++) {
      const isOut = lights[site].now === 0 && !isUp[site]
      if (!isOut) ease(`l${site}`, lights[site], DIM_OPACITY, 'opacity')
      chips += `<g class="g${site}"><g class="${isOut ? 'z' : `l${site}`}">${isUp[site] && isHot[site] ? at(site, aura(site)) + awake[site] + at(site, burn(site)) : isUp[site] ? awake[site] : asleep[site]}</g></g>`
    }

    // THE CORE: THE CHIP SEATED NOW, AND WHILE IT CHANGES THE ONE LEAVING
    const seated = ({ site, name }, motion, mood) => `<g${motion === '' ? '' : ` class="${motion}"`}>${motion === '' ? '' : '<rect class="sh" x="-122" y="-80" width="264" height="192" rx="12"/>'}`
      + `${site === KING ? '' : adapter(site)}${chip(site, name, mood, motion !== '')}${isHot[CORE] ? burn(CORE, site) : ''}</g>`
    let core = isHot[CORE] && board.core !== null ? aura(CORE) : ''
    core += frame(board.core === null || board.swap !== null)
    if (board.swap !== null) {
      const timing = `${SWAP_MS / MS_PER_S}s ${((board.swap.atMs - sinceMs) / MS_PER_S).toFixed(3)}s both`
      css += `.so1{opacity:0;animation:out ${timing}}.si1{animation:in ${timing}}.sh{animation:shadow ${timing}}.lt{animation:latch ${timing}}:is(.so1,.si1) :is(.pn,.fn,.oi,.di,.fine,.ey){animation:outline ${timing}}.cf{animation:seated ${timing}}.bt{animation:boot ${timing}}`
      core += `<path class="ct cf" d="${contacts()}"/>`
      if (board.swap.old !== null) core += seated(board.swap.old, 'so1', 'rest')
    }
    core += `<path class="o ld" d="M-144 -108h0M144 -108h0"/>${isUp[CORE] ? '<path class="o li" d="M-144 -108h0"/>' : ''}${board.isLow ? '<path class="o lo" d="M144 -108h0"/>' : ''}`
    if (board.core !== null) core += seated(board.core, board.swap === null ? '' : 'si1', isUp[CORE] ? 'work' : 'rest')

    // EFFECTS, OLDEST FIRST, SO A NEWER ONE IS DRAWN OVER AN OLDER ONE
    let fx = ''
    const wide = []
    for (const effect of [...board.fx].reverse()) {
      const spec = EFFECTS[effect.kind]
      const box = frames[effect.site]
      const age = Math.max(0, sinceMs - effect.atMs)
      if (age >= spec.ms) continue
      const timing = `${spec.ms / MS_PER_S}s ${(-age / MS_PER_S).toFixed(3)}s`
      if (effect.kind === 'brownout' || effect.kind === 'purge') wide.push(`${effect.kind === 'purge' ? 'purge' : 'brown'} ${timing} linear forwards`)
      else if (effect.kind === 'cut') css += `.g${effect.site}{animation:cut ${timing} step-end forwards}`
      else if (effect.kind === 'hold') fx += `<g class="hd" transform="translate(${box.x} ${box.y})" style="animation:lit ${timing} linear forwards"><rect x="-34" y="-11" width="68" height="22" rx="11"/><path d="${letters('HOLD', 0, -5, 2)}"/></g>`
      else if (effect.kind === 'irq') fx += `<path class="x xs" d="M${box.x} 0L${box.x} ${box.y - box.h / 2}" style="animation:irq ${timing} ease-in forwards"/>`
      else {
        const [name, look] = { done: ['ring', 'xd'], fault: ['ring', 'xr'], fuse: ['fuse', 'xf'] }[effect.kind]
        fx += `<rect class="x ${look}" x="${box.x - box.w / 2}" y="${box.y - box.h / 2}" width="${box.w}" height="${box.h}" rx="10" style="animation:${name} ${timing} ease-out forwards"/>`
        if (effect.kind === 'fault') fx += `<path class="o xl" d="M${box.x + box.w / 2 - 14} ${box.y - box.h / 2 + 14}h0" style="animation:led ${timing} linear forwards"/>`
      }
    }
    if (wide.length > 0) css += `.w{animation:${wide.join(',')}}`
    return `${head}<style>${css}</style><g class="w">${glow}${ground}${bits}${chips}<g class="g0">${at(CORE, core)}</g>${fx}</g></svg>`
  }
}

// THE RULE THAT RUNS A LANE'S LIGHTS ON ITS CLOCK FOREVER, BACKWARD AT A SPEED UNDER 0
// WHILE THE CLOCK CHANGES SPEED A SECOND ANIMATION COVERS IT AND HANDS OVER JUST WHERE IT ENDS
function laneRule({ row, beat, start, way }, { beats, speed, to, left }, n) {
  const wrap = at => ((at % row) + row) % row
  const duration = row / beat / Math.abs(to)
  const at = wrap((beats + (speed - to) / 2 * left) * beat + start) / row
  const rest = `animation-duration:${duration.toFixed(5)}s${left === 0 ? '' : `,${left.toFixed(5)}s`};animation-delay:${(-(to < 0 ? 1 - at : at) * duration).toFixed(5)}s${left === 0 ? '' : ',0s'}${to < 0 ? `;animation-direction:reverse${left === 0 ? '' : ',normal'}` : ''}`
  if (left === 0) return `.k${n}{${rest}}`

  // AN EVEN CHANGE OF SPEED IS A PARABOLA, WHICH A CUBIC BEZIER DRAWS EXACTLY
  // ONE THAT CROSSES 0 IS CUT WHERE IT STOPS, SINCE A CURVE CANNOT END WHERE IT BEGAN
  const from = wrap(beats * beat + start)
  const offset = place => `stroke-dashoffset:${(way * place).toFixed(2)}`
  const bend = (a, b) => `animation-timing-function:cubic-bezier(.3333,${(2 * a / (a + b) / 3).toFixed(4)},.6667,${(1 - 2 * b / (a + b) / 3).toFixed(4)})`
  const halt = speed * to < 0 ? left * speed / (speed - to) : 0
  const stop = from + speed * beat * halt / 2
  const end = halt === 0 ? from + (speed + to) / 2 * beat * left : stop + to * beat * (left - halt) / 2
  const middle = halt === 0 ? `from{${offset(from)};${bend(speed, to)}}` : `from{${offset(from)};${bend(speed, 0)}}${(100 * halt / left).toFixed(3)}%{${offset(stop)};${bend(0, to)}}`
  return `@keyframes t${n}{${middle}to{${offset(end)}}}.k${n}{animation-name:k${n},t${n};animation-iteration-count:infinite,1;${rest}}`
}

// THE PIN CENTERS OF A SIDE OF THIS LENGTH, MEASURED FROM ITS MIDDLE
function pins(size) {
  const room = size / 2 - CORNER_SIZE
  return Array.from({ length: Math.floor(2 * room / PITCH_SIZE) + 1 }, (_, n) => n * PITCH_SIZE - room)
}

// SHORT STROKES ACROSS ALL FOUR SIDES OF A BOX, FROM ITS EDGE OUTWARD
function teeth(w, h, size) {
  return pins(w).map(x => `M${x} ${-h / 2}v${-size}M${x} ${h / 2}v${size}`).join('') + pins(h).map(y => `M${-w / 2} ${y}h${-size}M${w / 2} ${y}h${size}`).join('')
}

function contacts() {
  return teeth(SITES[CORE].w, SITES[CORE].h, SOCKET_PAD_SIZE - 3)
}

// A LINE OF LETTERING OF STROKES AS WIDE AS THE INK, CENTERED ON X UNLESS IT STARTS THERE, ITS TOP AT Y
function letters(line, x, y, ink, isLeft = false) {
  const advance = char => (NARROW.includes(char) ? 3 : 6) * ink
  let left = isLeft ? x : x - ([...line].reduce((sum, char) => sum + advance(char), 0) - ink) / 2
  let d = ''
  for (const char of line) {
    for (const [col, row, across, down] of STROKES[char] ?? [])
      d += down === 0 ? `M${round(left + col * ink)} ${round(y + (row + 0.5) * ink)}h${round(across * ink)}` : `M${round(left + (col + 0.5) * ink)} ${round(y + row * ink)}v${round(down * ink)}`
    left += advance(char)
  }
  return d
}

const round = n => Number(n.toFixed(2))

// A PACKAGE CENTERED ON 0 0 WITH ITS PINS, CLAWD ASLEEP, AT REST OR AT WORK, AND ITS NAME BELOW HIM
// TWO LEADS REACH IN FROM THE SIDES TO UNDER HIS ARMS, AND WORK IS CLOSING THEM
// THE FINE PARTS OF A MOVING ONE ARE DRAWN APART, SO THEY CAN FADE WHILE IT SLIDES
function chip(site, name, mood, isMoving = false, { w, h, pixel, ink } = SITES[site]) {
  const top = -(10 * pixel + LABEL_GAP_SIZE + 5 * ink) / 2
  const tall = 2 * pixel
  const cells = (...boxes) => boxes.map(([col, row, cols]) => `M${round((col - 8.5) * pixel)} ${round(top + (row + 0.5) * tall)}h${round(cols * pixel)}`).join('')
  // CLAWD ROW BY ROW, EACH A STROKE ONE ROW TALL, OVERLAPPING A LITTLE SO NO SEAM SHOWS
  const body = cells([2, 0, 13], [2, 0.9, 13], [2, 1.8, 13], [2, 2.7, 13], [2, 3, 13])
  const feet = cells([2, 4, 1], [4, 4, 1], [12, 4, 1], [14, 4, 1])
  const arms = [[0, 2, 2.1], [14.9, 2, 2.1]]
  const contactY = round(top + 3 * tall + 4)
  const leads = [-1, 1].map(side => `M${side * (w / 2 - 1)} ${contactY}H${round(side * 6.7 * pixel)}`)
  const tips = [-1, 1].map(side => `M${round(side * 8.5 * pixel)} ${contactY}H${round(side * 6.7 * pixel)}`)
  // THE ARMS LIFT BY A ROW OF THEIR OWN HEIGHT, ONE AT A TIME, AND THE CONTACT UNDER EACH LIGHTS AS IT LANDS
  const art = mood === 'work'
    ? `<path class="c${site}" d="${body}${isMoving ? '' : feet}" stroke-width="${tall}"/>${arms.map((arm, n) => `<path class="kf r${n + 1}" d="${tips[n]}"/><path class="c${site} ar a${site} r${n + 1}" d="${cells(arm)}" stroke-width="${tall}"/>`).join('')}<path class="ey el" d="${cells([4, 1, 1], [12, 1, 1])}" stroke-width="${tall}"/>`
    : `<path class="c${site}" d="${body}${isMoving ? '' : feet}${cells(...arms)}" stroke-width="${tall}"/>${mood === 'rest' ? `<path class="ey eb" d="${cells([4, 1, 1], [12, 1, 1])}" stroke-width="${tall}"/>` : `<path class="ey" d="${cells([3.7, 1.2, 1.6], [11.7, 1.2, 1.6])}" stroke-width="${pixel / 2}"/>`}`
  const [iw, ih] = [w - 16, h - 16]
  return `<rect class="pk" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="9"/><path class="pn" d="${teeth(w, h, PIN_SIZE)}${leads.join('')}"/>`
    + `<path class="di" d="M${-iw / 2 + 10} ${-ih / 2}H${iw / 2}V${ih / 2}H${-iw / 2}V${-ih / 2 + 10}z"/>${art}${isMoving ? `<path class="c${site} fine" d="${feet}" stroke-width="${tall}"/>` : ''}<path class="c${site}${isMoving ? ' fine' : ''}" d="${letters(name, 0, top + 10 * pixel + LABEL_GAP_SIZE, ink)}" stroke-width="${ink}"/>`
}

// THE KING-SIZE CARRIER A SMALLER CHIP SITS ON: THE KING'S PINS OUTSIDE, FANNING IN TO THE CHIP'S OWN
function adapter(site) {
  const { w, h } = SITES[site]
  const { w: kw, h: kh } = SITES[KING]
  const fan = (from, to, near, far, isFlat) => from.map((at, n) => {
    const out = to[Math.round(n * (to.length - 1) / (from.length - 1))]
    const bend = (far - near) / 3
    const points = [[at, near], [at, near + bend / 2], [out, far - bend / 2], [out, far]]
    return [1, -1].map(sign => `M${points.map(([a, b]) => (isFlat ? [b * sign, a] : [a, b * sign]).map(value => Number(value.toFixed(1))).join(' ')).join('L')}`).join('')
  }).join('')
  const holes = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => `M${sx * (kw / 2 - 11)} ${sy * (kh / 2 - 11)}h0`).join('')
  return `<path class="pn" d="${teeth(kw, kh, PIN_SIZE)}"/><rect class="ad" x="${-kw / 2}" y="${-kh / 2}" width="${kw}" height="${kh}" rx="7"/>`
    + `<path class="fn" d="${fan(pins(w), pins(kw), h / 2 + PIN_SIZE, kh / 2, false)}${fan(pins(h), pins(kh), w / 2 + PIN_SIZE, kw / 2, true)}"/><path class="o oi" d="${holes}"/>`
}

// THE SOCKET: ITS FRAME, CONTACTS AND FOUR CORNER LATCHES, AND WHILE IT SHOWS THE RECESS WITH A FIELD OF LANDS
function frame(isOpen) {
  const { w, h } = SITES[CORE]
  const [ow, oh] = [w + 2 * SOCKET_PAD_SIZE, h + 2 * SOCKET_PAD_SIZE]
  let lands = ''
  for (let x = -108; x <= 108; x += 24) for (let y = -72; y <= 72; y += 24) lands += `M${x - 3} ${y}h6`
  const latches = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => `M${sx * (w / 2 + 3)} ${sy * (h / 2 - 9)}v${sy * 12}h${-sx * 12}v${sy * 6}h${sx * 18}v${-sy * 18}z`).join('')
  return `<rect class="so" x="${-ow / 2}" y="${-oh / 2}" width="${ow}" height="${oh}" rx="12"/><path class="ct" d="${contacts()}"/>`
    + `${isOpen ? `<rect class="re" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="7"/><path class="la" d="${lands}"/>` : ''}<path class="lt" d="${latches}"/>`
}

// THE STRIPS OVER THE STRETCHES A LANE RUNS UNDERNEATH, AS WIDE AS FITS BETWEEN ITS NEIGHBORS
function cover({ vias }) {
  let d = ''
  for (let n = 0; n < vias.length; n += 2) {
    const [[ax, ay], [bx, by]] = [vias[n], vias[n + 1]]
    const length = Math.hypot(bx - ax, by - ay)
    const [sx, sy] = [(ay - by) / length * COVER_SIZE / 2, (bx - ax) / length * COVER_SIZE / 2]
    d += `M${[[ax + sx, ay + sy], [bx + sx, by + sy], [bx - sx, by - sy], [ax - sx, ay - sy]].map(point => point.map(round).join(' ')).join('L')}z`
  }
  return d
}

// THE BODY OF A DEVICE, ITS FIRST CORNER CUT
function deviceOutline({ kind, x, y }) {
  const { w, h } = DEVICES[kind]
  return `M${x - w / 2 + 6} ${y - h / 2}H${x + w / 2}V${y + h / 2}H${x - w / 2}V${y - h / 2 + 6}z`
}

// ITS LEGS: ONE TO A PITCH ON EVERY SIDE, OR A TRANSISTOR'S THREE, TWO TO ITS LANES AND ONE AWAY
function devicePins({ kind, x, y, side: [sx, sy] }) {
  const { w, h } = DEVICES[kind]
  if (kind === 'transistor') return [[1, -6], [1, 6], [-1, 0]].map(([way, at]) => sx === 0 ? `M${x + at} ${y + way * sy * h / 2}v${way * sy * 8}` : `M${x + way * sx * w / 2} ${y + at}h${way * sx * 8}`).join('')
  const along = size => Array.from({ length: Math.floor((size - 2 * DEVICE_CORNER_SIZE) / PITCH_SIZE) + 1 }, (_, n) => n * PITCH_SIZE - size / 2 + DEVICE_CORNER_SIZE)
  return along(w).map(at => `M${x + at} ${y - h / 2}v-6M${x + at} ${y + h / 2}v6`).join('') + along(h).map(at => `M${x - w / 2} ${y + at}h-6M${x + w / 2} ${y + at}h6`).join('')
}

// THE OUTLINE OF A SMALL PART: AN IC WITH LEGS, A COIL OR A RESISTOR, UPRIGHT OR LYING
function part({ kind, x, y, isTurned }) {
  const [w, h] = { chip: [28, 20], coil: [20, 20], res: [18, 9] }[kind]
  const [a, b] = isTurned ? [h, w] : [w, h]
  const box = `M${x - a / 2} ${y - b / 2}h${a}v${b}h${-a}z`
  switch (kind) {
    case 'chip': return box + [-9, -3, 3, 9].map(at => isTurned ? `M${x - a / 2} ${y + at}h-5M${x + a / 2} ${y + at}h5` : `M${x + at} ${y - b / 2}v-5M${x + at} ${y + b / 2}v5`).join('')
    case 'coil': return `${box}M${x - 5} ${y - 5}h10v10h-10z`
    default: return box + (isTurned ? `M${x - a / 2} ${y - 5}h${a}M${x - a / 2} ${y + 5}h${a}` : `M${x - 5} ${y - b / 2}v${b}M${x + 5} ${y - b / 2}v${b}`)
  }
}
