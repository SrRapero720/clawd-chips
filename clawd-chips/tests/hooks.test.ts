import type { On, TurnStepChunk } from 'claude-code'
import { describe, expect, mock, test } from 'claude-code/testing'

import { BOARD } from '../hooks/board.js'
import { EFFECTS, RAMPS, SITES, SWAP, createScene, speedsOf } from '../hooks/chips.js'
import type { Board, Crew, Ramp } from '../types'

const PLUGIN = 'clawd-chips'
const BACKDROP = { plugin: PLUGIN, component: 'Backdrop', props: { scene: 'chips', plugin: PLUGIN, glass: { blur: 2, opacity: 0.68 } } } as const
const PANE = {
  plugin: PLUGIN,
  component: 'Pane',
  requestId: 'chips',
  props: { title: 'Chips', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const
const START_MS = 1_000_000
const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const
const STEP = { index: 0, messageCount: 1 }
const DONE = { answer: 'done', durationMs: 1, isAborted: false, reason: 'answer' } as const
const ENDS = {
  answer: DONE,
  aborted: { ...DONE, isAborted: true, reason: 'aborted' },
  refusal: { ...DONE, reason: 'refusal', refusal: { category: null, explanation: null } },
  error: { ...DONE, reason: 'error' },
} as const
const SWITCH = { requested_model: null, source: 'command', context_tokens: 0, prompt_cache_warm: false, cache_ttl: '5m', estimated_cache_write_usd: 0, pricing: 'catalog' } as const
const FAILED = { tool_name: 'Bash', tool_input: {}, error: 'exit 1' }
const ASKED = { tool_name: 'Bash', tool_input: { command: 'rm -rf build' } }
const RUN = { command: 'chips', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } } as const
const FABLE = 'claude-fable-5-2'
const OPUS = 'claude-opus-5-6'
const SONNET = 'claude-sonnet-5-5'
const HAIKU = 'claude-haiku-5-5'
const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const

const scene = createScene(BOARD)
const last = <T>(list: readonly T[]) => list[list.length - 1]
const tos = (board?: Board) => board?.lit.map(ramp => ramp.to)
const hots = (board?: Board) => board?.heat.map(ramp => ramp.to)
const COLD = [0, 0, 0, 0, 0]
// THE SPEED EACH CLOCK IS AIMED AT
const aimed = (board?: Board) => board?.clock.paces.map(pace => pace.to)
const kinds = (board?: Board, kind?: string) => board?.fx.filter(effect => kind === undefined || effect.kind === kind).map(effect => effect.site)

// THE ENGINE BENEATH THE MOD, ANSWERING AS A SESSION WOULD AND KEEPING WHAT THE MOD HANDS IT
const engine = (on: On) => {
  const clock = mock.clock(on, { now: START_MS })
  const session = {
    model: OPUS,
    settings: {} as Record<string, unknown>,
    // WHAT EACH CLASSIC HOOK BENEATH ANSWERS, BY EVENT
    answers: {} as Record<string, unknown>,
    // EVERY STATE WRITE WAITS ON THIS, THEN IS REFUSED WHILE isRefusing
    held: Promise.resolve(),
    isRefusing: false,
  }
  const writes = {
    boards: [] as Board[],
    crews: [] as Crew[],
    themes: [] as Record<string, unknown>[],
    statuses: [] as (string | undefined)[],
    commands: [] as string[],
    opened: [] as string[],
    closed: [] as string[],
    steps: [] as unknown[],
    heard: [] as [string, unknown][],
  }
  const panes: string[] = []
  const hear = (event: string, e: unknown) => writes.heard.push([event, e])
  const answer = (event: string, e: unknown) => {
    hear(event, e)
    return (session.answers[event] ?? {}) as never
  }
  on('settings.read', () => ({ value: session.settings }) as never)
  on('session.model', () => ({ value: session.model }))
  on('session.start', (_, e) => {
    hear('session.start', e)
    return { cwd: e.cwd }
  })
  on('session.attach', (_, e) => {
    hear('session.attach', e)
    return { clientId: e.clientId }
  })
  on('theme.set', (_, e) => {
    writes.themes.push(e as Record<string, unknown>)
    return { value: { isDrawn: true, requestId: 'backdrop' } }
  })
  on('command.register', (_, e) => {
    writes.commands.push(`${e.name}${e.immediate === true ? ' (immediate)' : ''}`)
    return { value: { command: e.name } } as never
  })
  on('ui.status', (_, e) => {
    writes.statuses.push(e.text)
    return { value: undefined }
  })
  on('ui.panes', () => ({ value: panes.map(id => ({ id, title: 'Chips', isShown: true, isFocused: false, isPlaced: true })) }) as never)
  on('ui.open', (_, e) => {
    writes.opened.push(e.id)
    if (!panes.includes(e.id)) panes.push(e.id)
    return { value: { isPlaced: true } } as never
  })
  on('ui.close', (_, e) => {
    writes.closed.push(e.id)
    if (panes.includes(e.id)) panes.splice(panes.indexOf(e.id), 1)
    return { value: undefined }
  })
  on('ui.view', () => ({ value: {} }) as never)
  on('agent.list', () => ({ value: [] }))
  on('turn.start', (_, e) => {
    hear('turn.start', e)
    return { turnId: e.turnId }
  })
  on('turn.complete', (_, e) => {
    hear('turn.complete', e)
    return { text: e.answer }
  })
  on('prompt.submit', (_, e) => {
    hear('prompt.submit', e)
    return { text: e.text }
  })
  on('session.measure', (_, e) => {
    hear('session.measure', e)
    return { changed: e.changed }
  })
  // THE ENGINE'S END OF A STEP: A THOUGHT, A PIECE OF TEXT AND A TOOL CALL, THEN THE WHOLE RESPONSE
  on('turn.step', async function* (_, e) {
    writes.steps.push(e)
    yield { kind: 'thinking', index: 0, text: 'hm' }
    yield { kind: 'text', index: 1, text: 'ok' }
    yield { kind: 'tool', index: 2, id: 'toolu_1', name: 'Read' }
    yield { kind: 'input', index: 2, json: '{}' }
    return { turnId: e.turnId, index: e.index, answer: 'ok', toolUses: [{ name: 'Read', input: {} }], stopReason: 'tool_use', usage: null } as never
  })
  on('classic.PostModelSwitch', (_, e) => answer('classic.PostModelSwitch', e))
  on('classic.PostToolUse', (_, e) => answer('classic.PostToolUse', e))
  on('classic.PostToolUseFailure', (_, e) => answer('classic.PostToolUseFailure', e))
  on('classic.PermissionRequest', (_, e) => answer('classic.PermissionRequest', e))
  on('classic.PermissionDenied', (_, e) => answer('classic.PermissionDenied', e))
  on('classic.StopFailure', (_, e) => answer('classic.StopFailure', e))
  on('classic.PostCompact', (_, e) => answer('classic.PostCompact', e))
  on('state.set', { plugin: PLUGIN, key: 'board' }, async (_, e, next) => {
    await session.held
    if (session.isRefusing) return { deny: 'the store is down' }
    writes.boards.push((e.value as { value: Board }).value)
    return next(e)
  })
  on('state.set', { plugin: PLUGIN, key: 'crew' }, async (_, e, next) => {
    await session.held
    if (session.isRefusing) return { deny: 'the store is down' }
    writes.crews.push((e.value as { value: Crew }).value)
    return next(e)
  })
  return { clock, session, writes }
}

// READS A STEP'S STREAM TO ITS END, RETURNING THE TEXT IT CARRIED
const drain = async (stream: AsyncIterable<TurnStepChunk>) => {
  let text = ''
  for await (const chunk of stream) if (chunk.kind === 'text') text += chunk.text
  return text
}

type Node = string | { type: string; props?: Record<string, unknown>; children?: Node[] }
// THE TEXT A NODE SHOWS: ITS CHILDREN'S IN ORDER, OR THE LABEL OR TEXT IT DRAWS AS A PROP
const textOf = (node: Node): string => {
  if (typeof node === 'string') return node
  const children = node.children ?? []
  if (children.length > 0) return children.map(textOf).join('')
  for (const prop of ['label', 'text', 'source', 'alt']) if (typeof node.props?.[prop] === 'string') return node.props[prop] as string
  return ''
}
// THE LINES A TREE READS AS: A COLUMN STACKS ITS CHILDREN, ANY OTHER BOX SETS THEM SIDE BY SIDE
const linesOf = (node: Node): string[] => {
  if (typeof node === 'string') return [node]
  if (node.type !== 'Box') return textOf(node).split('\n')
  const parts = (node.children ?? []).map(linesOf)
  if (String(node.props?.flexDirection ?? 'row').startsWith('column')) return parts.flat()
  return parts.every(part => part.length <= 1) ? [parts.flat().join(' ')] : parts.flat()
}

describe('the session', () => {
  test('session.start sets the theme, registers /chips and seats the session model', async ($, on) => {
    const { clock, writes } = engine(on)
    expect(await $.session.start(START)).toEqual({ cwd: '/' })
    await clock.settle()
    expect(writes.themes.length).toBe(1)
    expect(writes.themes[0]?.backdrop).toMatchObject({ scene: 'chips', glass: { blur: 2, opacity: 0.68 } })
    expect(typeof writes.themes[0]?.colors).toBe('object')
    expect(writes.themes[0]?.colors).not.toBeNull()
    expect(writes.commands).toEqual(['chips (immediate)'])
    expect(last(writes.boards)?.core).toEqual({ site: 2, name: 'OPUS 5.6' })
    expect(last(writes.boards)?.swap).toEqual({ old: null, atMs: START_MS })
  })

  test('session.start still sets the theme and registers /chips when a state write is refused', async ($, on) => {
    const { clock, session, writes } = engine(on)
    session.isRefusing = true
    expect(await $.session.start(START)).toEqual({ cwd: '/' })
    await clock.settle()
    expect(writes.themes.length).toBe(1)
    expect(writes.themes[0]?.backdrop).toMatchObject({ scene: 'chips' })
    expect(writes.commands).toEqual(['chips (immediate)'])
  })

  test('session.attach slides the seated chip in again', async ($, on) => {
    const { clock, session, writes } = engine(on)
    session.model = SONNET
    await $.session.start(START)
    await clock.settle()
    await clock.advance(SWAP.ms + 1_000)
    expect(last(writes.boards)?.swap).toBeNull()
    expect(await $.session.attach({ surface: 'mobile', clientId: 'mobile:default' })).toEqual({ clientId: 'mobile:default' })
    await clock.settle()
    expect(last(writes.boards)?.core).toEqual({ site: 3, name: 'SONNET 5.5' })
    expect(last(writes.boards)?.swap).toEqual({ old: null, atMs: clock.now() })
  })

  test('the backdrop draws the board the mod wrote', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.session.start(START)
    await clock.settle()
    await drain($.turn.step({ ...STEP, model: SONNET, turnId: 'h1', agentId: 'a1' }))
    await clock.settle()
    expect(writes.boards.length > 0).toBe(true)
    for (const surface of ['desktop', 'mobile'] as const) {
      const ui = await $.ui.mount({ ...BACKDROP, surface })
      await ui.redraw()
      expect((await ui.find({ type: 'Svg' }))?.props.source).toBe(scene(last(writes.boards)!))
      await ui.unmount()
    }
  })
})

describe('the loops', () => {
  test('the main loop joins at its first step, taking its model and effort, and leaves at its end', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.turn.start({ text: 'hi', turnId: 't1' })
    await clock.settle()
    expect(last(writes.crews)?.loops.main).toBeUndefined()
    expect(last(writes.boards)?.lit[0]?.to ?? 0).toBe(0)
    expect(await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1', effort: 'high' }))).toBe('ok')
    await clock.settle()
    expect(last(writes.crews)?.loops).toEqual({ main: { turnId: 't1', site: 2, model: OPUS, effort: 'high', isUltra: false } })
    // THE CORE LIGHTS, NOT THE OUTER OPUS CHIP
    expect(tos(last(writes.boards))).toEqual([1, 0, 0, 0, 0])
    await clock.advance(5_000)
    await $.turn.complete({ ...DONE, turnId: 't1' })
    await clock.settle()
    expect(last(writes.crews)?.loops).toEqual({})
    expect(tos(last(writes.boards))).toEqual([0, 0, 0, 0, 0])
  })

  test('agents join by their agentId and light the site of their model', async ($, on) => {
    const { clock, writes } = engine(on)
    await drain($.turn.step({ ...STEP, model: SONNET, turnId: 'h1', agentId: 'a1', effort: 'low' }))
    await drain($.turn.step({ ...STEP, model: HAIKU, turnId: 'h2', agentId: 'a2', effort: 'medium' }))
    await drain($.turn.step({ ...STEP, model: FABLE, turnId: 'h3', agentId: 'a3' }))
    await drain($.turn.step({ ...STEP, model: 'house-model', turnId: 'h4', agentId: 'a4', effort: 'high' }))
    await clock.settle()
    expect(last(writes.crews)?.loops).toEqual({
      a1: { turnId: 'h1', site: 3, model: SONNET, effort: 'low', isUltra: false },
      a2: { turnId: 'h2', site: 4, model: HAIKU, effort: 'medium', isUltra: false },
      a3: { turnId: 'h3', site: 1, model: FABLE, effort: '', isUltra: false },
      a4: { turnId: 'h4', site: 0, model: 'house-model', effort: 'high', isUltra: false },
    })
    expect(tos(last(writes.boards))).toEqual([0, 1, 0, 1, 1])
  })

  test('a step heard after its turn completed brings nothing back', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.turn.start({ text: 'hi', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1' }))
    await drain($.turn.step({ ...STEP, model: HAIKU, turnId: 'h1', agentId: 'a1' }))
    await $.turn.complete({ ...DONE, turnId: 'h1', agentId: 'a1' })
    await $.turn.complete({ ...DONE, turnId: 't1' })
    await clock.settle()
    const boards = writes.boards.length
    const crews = writes.crews.length
    expect(await drain($.turn.step({ ...STEP, index: 1, model: OPUS, turnId: 't1' }))).toBe('ok')
    expect(await drain($.turn.step({ ...STEP, index: 1, model: HAIKU, turnId: 'h1', agentId: 'a1' }))).toBe('ok')
    await clock.settle()
    expect(writes.crews.length).toBe(crews)
    expect(writes.boards.length).toBe(boards)
    expect(last(writes.crews)?.loops).toEqual({})
  })

  test("an older turn's end leaves an agent's newer turn running", async ($, on) => {
    const { clock, writes } = engine(on)
    await drain($.turn.step({ ...STEP, model: HAIKU, turnId: 'h1', agentId: 'a1' }))
    await drain($.turn.step({ ...STEP, model: HAIKU, turnId: 'h2', agentId: 'a1' }))
    await $.turn.complete({ ...DONE, turnId: 'h1', agentId: 'a1' })
    await clock.settle()
    expect(last(writes.crews)?.loops.a1?.turnId).toBe('h2')
    expect(tos(last(writes.boards))).toEqual([0, 0, 0, 0, 1])
    await $.turn.complete({ ...DONE, turnId: 'h2', agentId: 'a1' })
    await clock.settle()
    expect(last(writes.crews)?.loops).toEqual({})
    expect(tos(last(writes.boards))).toEqual([0, 0, 0, 0, 0])
  })

  test('a request that changes nothing writes no state, and one that changes the level does', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.turn.start({ text: 'hi', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1', effort: 'high' }))
    await drain($.turn.step({ ...STEP, model: SONNET, turnId: 'h1', agentId: 'a1', effort: 'low' }))
    await clock.settle()
    const lighting = writes.boards.length
    // THE TWO CHIPS LIGHT AND TURN TOGETHER, SO ONE DRAWING SETTLES BOTH RAMPS AND ONE BOTH TURNS
    await clock.advance(RAMPS.litMs + 500)
    expect(writes.boards.length).toBe(lighting + 1)
    await clock.advance(RAMPS.turnMs)
    expect(writes.boards.length).toBe(lighting + 2)
    const boards = writes.boards.length
    const crews = writes.crews.length
    for (const index of [1, 2]) {
      await drain($.turn.step({ ...STEP, index, model: OPUS, turnId: 't1', effort: 'high' }))
      await drain($.turn.step({ ...STEP, index, model: SONNET, turnId: 'h1', agentId: 'a1', effort: 'low' }))
    }
    await clock.advance(1_000)
    expect(writes.boards.length).toBe(boards)
    expect(writes.crews.length).toBe(crews)

    // THE MAIN LOOP'S HIGHER LEVEL RUNS THE BYTES FASTER
    await drain($.turn.step({ ...STEP, index: 3, model: OPUS, turnId: 't1', effort: 'max' }))
    await clock.settle()
    expect(writes.crews.length > crews).toBe(true)
    expect(last(writes.crews)?.loops.main?.effort).toBe('max')
    expect(aimed(last(writes.boards))).toEqual(speedsOf(last(writes.crews)?.loops ?? {}))
    for (const n of [0, 5]) expect((aimed(last(writes.boards))?.[n] ?? 0) > (aimed(writes.boards[boards - 1])?.[n] ?? 0), `speed ${n}`).toBe(true)
  })
})

describe('ultra', () => {
  test("ultrathink or ultracode in the main turn's text, in any case, makes the main loop ultra", async ($, on) => {
    const { clock, writes } = engine(on)
    for (const [n, text] of ['think about it, ULTRATHINK', 'UltraCode: split this up', 'ultrathink'].entries()) {
      await $.turn.start({ text, turnId: `w${n}` })
      await drain($.turn.step({ ...STEP, model: OPUS, turnId: `w${n}`, effort: 'high' }))
      await clock.settle()
      expect(last(writes.crews)?.loops.main?.isUltra, text).toBe(true)
      expect(hots(last(writes.boards)), text).toEqual([1, 0, 0, 0, 0])
      await $.turn.complete({ ...DONE, turnId: `w${n}` })
      await clock.settle()
      expect(hots(last(writes.boards)), text).toEqual(COLD)
      await clock.advance(10_000)
    }
  })

  test('the ultracode setting makes the main loop ultra', async ($, on) => {
    const { clock, session, writes } = engine(on)
    session.settings = { ultracode: true }
    await $.turn.start({ text: 'plain words', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1', effort: 'high' }))
    await clock.settle()
    expect(last(writes.crews)?.loops.main?.isUltra).toBe(true)
    expect(hots(last(writes.boards))).toEqual([1, 0, 0, 0, 0])
  })

  test('effort max alone is not ultra', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.turn.start({ text: 'plain words', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1', effort: 'max' }))
    await drain($.turn.step({ ...STEP, model: HAIKU, turnId: 'h1', agentId: 'a1', effort: 'max' }))
    await clock.settle()
    expect(last(writes.crews)?.loops.main?.isUltra).toBe(false)
    expect(last(writes.crews)?.loops.a1?.isUltra).toBe(false)
    expect(hots(last(writes.boards))).toEqual(COLD)
  })

  test('agents joining while a loop is ultra are ultra', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.turn.start({ text: 'ultrathink the plan', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1', effort: 'high' }))
    await drain($.turn.step({ ...STEP, model: SONNET, turnId: 'h1', agentId: 'a1', effort: 'low' }))
    await clock.settle()
    expect(last(writes.crews)?.loops.a1?.isUltra).toBe(true)
    const loops = last(writes.crews)?.loops ?? {}
    expect(aimed(last(writes.boards))).toEqual(speedsOf(loops))
    expect(hots(last(writes.boards))).toEqual([1, 0, 0, 1, 0])
  })

  test('the word typed into a running turn lifts every running loop', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.turn.start({ text: 'plain words', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1', effort: 'high' }))
    await drain($.turn.step({ ...STEP, model: HAIKU, turnId: 'h1', agentId: 'a1', effort: 'low' }))
    await clock.settle()
    expect(last(writes.crews)?.loops.main?.isUltra).toBe(false)
    await $.prompt.submit({ text: 'and ULTRATHINK the rest', turnId: 't1', wait: false, origin: { kind: 'composer' } })
    await clock.settle()
    expect(last(writes.crews)?.loops.main?.isUltra).toBe(true)
    expect(last(writes.crews)?.loops.a1?.isUltra).toBe(true)
    expect(hots(last(writes.boards))).toEqual([1, 0, 0, 0, 1])
    // THE LIFT STAYS FOR THE REST OF THE TURN
    await drain($.turn.step({ ...STEP, index: 1, model: OPUS, turnId: 't1', effort: 'high' }))
    await clock.settle()
    expect(last(writes.crews)?.loops.main?.isUltra).toBe(true)
  })

  test('the word lifts nothing when it waits for a turn of its own or comes in a notification', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.turn.start({ text: 'plain words', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1', effort: 'high' }))
    await clock.settle()
    for (const prompt of [
      { text: 'ultrathink this next', wait: true, origin: { kind: 'composer' } },
      { text: 'log says ultrathink', wait: false, isMeta: true, origin: { kind: 'task-notification' } },
    ] as const) {
      await $.prompt.submit({ ...prompt, turnId: 't1' })
      await clock.settle()
      expect(last(writes.crews)?.loops.main?.isUltra, prompt.origin.kind).toBe(false)
      await clock.advance(2_000)
    }
  })
})

describe('the model switch', () => {
  test('a switch swaps the core at once, also mid-turn', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.session.start(START)
    await clock.settle()
    await clock.advance(SWAP.ms + 1_000)
    await $.classic.PostModelSwitch({ ...SWITCH, from_model: OPUS, to_model: SONNET })
    await clock.settle()
    expect(last(writes.boards)?.core).toEqual({ site: 3, name: 'SONNET 5.5' })
    expect(last(writes.boards)?.swap).toEqual({ old: { site: 2, name: 'OPUS 5.6' }, atMs: clock.now() })

    // MID-TURN THE CORE CHANGES BEFORE THE TURN ENDS
    await clock.advance(SWAP.ms + 1_000)
    await $.turn.start({ text: 'hi', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: SONNET, turnId: 't1', effort: 'high' }))
    await clock.settle()
    await $.classic.PostModelSwitch({ ...SWITCH, from_model: SONNET, to_model: HAIKU })
    await clock.settle()
    expect(last(writes.boards)?.core).toEqual({ site: 4, name: 'HAIKU 5.5' })
    expect(last(writes.boards)?.swap).toEqual({ old: { site: 3, name: 'SONNET 5.5' }, atMs: clock.now() })
    expect(last(writes.boards)?.lit[0]?.to).toBe(1)
  })

  test('switching to the seated model writes nothing', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.session.start(START)
    await clock.settle()
    await clock.advance(SWAP.ms + 1_000)
    const boards = writes.boards.length
    const crews = writes.crews.length
    await $.classic.PostModelSwitch({ ...SWITCH, from_model: OPUS, to_model: OPUS })
    await clock.settle()
    expect(writes.boards.length).toBe(boards)
    expect(writes.crews.length).toBe(crews)
  })
})

describe('the effects', () => {
  test("a main turn's end plays on the core: done, cut, fuse or fault", async ($, on) => {
    const { clock, writes } = engine(on)
    const cases = [[ENDS.answer, 'done'], [ENDS.aborted, 'cut'], [ENDS.refusal, 'fuse'], [ENDS.error, 'fault']] as const
    for (const [n, [end, kind]] of cases.entries()) {
      await $.turn.start({ text: 'hi', turnId: `t${n}` })
      await drain($.turn.step({ ...STEP, model: OPUS, turnId: `t${n}` }))
      await clock.advance(10_000)
      expect(await $.turn.complete({ ...end, turnId: `t${n}` })).toEqual({ text: 'done' })
      await clock.settle()
      expect(last(writes.boards)?.fx[0], kind).toEqual({ kind, site: 0, atMs: clock.now() })
      await clock.advance(10_000)
    }
  })

  test("an agent's error faults its own site, and its other ends show nothing", async ($, on) => {
    const { clock, writes } = engine(on)
    for (const [n, end] of [ENDS.answer, ENDS.aborted, ENDS.refusal].entries()) {
      await drain($.turn.step({ ...STEP, model: HAIKU, turnId: `h${n}`, agentId: 'a1' }))
      await clock.settle()
      await $.turn.complete({ ...end, turnId: `h${n}`, agentId: 'a1' })
      await clock.settle()
      expect(last(writes.boards)?.fx, end.reason).toEqual([])
      await clock.advance(10_000)
    }
    await drain($.turn.step({ ...STEP, model: HAIKU, turnId: 'h9', agentId: 'a1' }))
    await clock.settle()
    await $.turn.complete({ ...ENDS.error, turnId: 'h9', agentId: 'a1' })
    await clock.settle()
    expect(last(writes.boards)?.fx).toEqual([{ kind: 'fault', site: 4, atMs: clock.now() }])
  })

  test("a tool failure faults its loop's site unless it was an interrupt", async ($, on) => {
    const { clock, writes } = engine(on)
    await $.turn.start({ text: 'hi', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1' }))
    await drain($.turn.step({ ...STEP, model: HAIKU, turnId: 'h1', agentId: 'a1' }))
    await drain($.turn.step({ ...STEP, model: SONNET, turnId: 'h2', agentId: 'a2' }))
    await clock.settle()
    await $.classic.PostToolUseFailure({ ...FAILED, tool_use_id: 'u1' })
    await clock.settle()
    expect(last(writes.boards)?.fx[0]).toEqual({ kind: 'fault', site: 0, atMs: clock.now() })
    await clock.advance(500)
    await $.classic.PostToolUseFailure({ ...FAILED, tool_use_id: 'u2', agent_id: 'a1' })
    await clock.settle()
    expect(last(writes.boards)?.fx[0]).toEqual({ kind: 'fault', site: 4, atMs: clock.now() })
    const boards = writes.boards.length
    await $.classic.PostToolUseFailure({ ...FAILED, tool_use_id: 'u3', agent_id: 'a2', is_interrupt: true })
    await clock.settle()
    expect(writes.boards.length).toBe(boards)
  })

  test("a permission left to a person holds its loop's site until one of five things clears it", async ($, on) => {
    const { clock, writes } = engine(on)
    const holds = () => kinds(last(writes.boards), 'hold')
    const ask = async (agent_id?: string) => {
      await $.classic.PermissionRequest({ ...ASKED, ...(agent_id === undefined ? {} : { agent_id }) })
      await clock.settle()
    }
    await $.turn.start({ text: 'hi', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1' }))
    await drain($.turn.step({ ...STEP, model: HAIKU, turnId: 'h1', agentId: 'a1' }))
    await clock.settle()

    await ask()
    expect(holds()).toEqual([0])
    await $.classic.PostToolUse({ ...ASKED, tool_response: {}, tool_use_id: 'u1' })
    await clock.settle()
    expect(holds()).toEqual([])
    await ask()
    expect(holds()).toEqual([0])
    await $.classic.PostToolUseFailure({ ...FAILED, tool_use_id: 'u2', is_interrupt: true })
    await clock.settle()
    expect(holds()).toEqual([])
    await ask()
    await $.classic.PermissionDenied({ ...ASKED, tool_use_id: 'u3', reason: 'denied' })
    await clock.settle()
    expect(holds()).toEqual([])
    await ask()
    await drain($.turn.step({ ...STEP, index: 1, model: OPUS, turnId: 't1' }))
    await clock.settle()
    expect(holds()).toEqual([])

    // AN AGENT'S ASK HOLDS ITS OWN SITE; A FAILED CALL CLEARS IT AND FAULTS THERE, AND ITS END CLEARS ANOTHER
    await ask('a1')
    expect(holds()).toEqual([4])
    await $.classic.PostToolUseFailure({ ...FAILED, tool_use_id: 'u4', agent_id: 'a1' })
    await clock.settle()
    expect(holds()).toEqual([])
    expect(kinds(last(writes.boards), 'fault')).toEqual([4])
    await ask('a1')
    expect(holds()).toEqual([4])
    await $.turn.complete({ ...DONE, turnId: 'h1', agentId: 'a1' })
    await clock.settle()
    expect(holds()).toEqual([])

    // THE MAIN LOOP'S END CLEARS ITS OWN
    await ask()
    expect(holds()).toEqual([0])
    await $.turn.complete({ ...DONE, turnId: 't1' })
    await clock.settle()
    expect(holds()).toEqual([])
  })

  test('a permission a hook beneath decided raises no hold', async ($, on) => {
    const { clock, session, writes } = engine(on)
    session.answers['classic.PermissionRequest'] = { decision: { behavior: 'allow' } }
    await $.turn.start({ text: 'hi', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1' }))
    await clock.settle()
    const boards = writes.boards.length
    expect(await $.classic.PermissionRequest(ASKED)).toEqual({ decision: { behavior: 'allow' } })
    await clock.settle()
    expect(writes.boards.length).toBe(boards)
  })

  test('a request the service failed browns the whole board out', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.classic.StopFailure({ error: 'invalid_request' })
    await clock.settle()
    expect(writes.boards.length).toBe(0)
    const gapMs = Math.max(EFFECTS.brownout?.gapMs ?? 0, EFFECTS.brownout?.ms ?? 0)
    for (const error of ['rate_limit', 'overloaded', 'server_error'] as const) {
      await $.classic.StopFailure({ error })
      await clock.settle()
      expect(last(writes.boards)?.fx, error).toEqual([{ kind: 'brownout', site: -1, atMs: clock.now() }])
      await clock.advance(gapMs + 1_000)
    }
  })

  test('each service failure browns the board out in a started session', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.session.start(START)
    await clock.settle()
    await clock.advance(SWAP.ms + 1_000)
    const gapMs = Math.max(EFFECTS.brownout?.gapMs ?? 0, EFFECTS.brownout?.ms ?? 0)
    for (const error of ['rate_limit', 'overloaded', 'server_error', 'invalid_request'] as const) {
      const boards = writes.boards.length
      await $.classic.StopFailure({ error })
      await clock.settle()
      if (error === 'invalid_request') expect(writes.boards.length, error).toBe(boards)
      else expect(kinds(last(writes.boards), 'brownout'), error).toEqual([-1])
      await clock.advance(gapMs + 1_000)
    }
  })

  test("a compaction of the main conversation purges and resets the context band; a subagent's does nothing", async ($, on) => {
    const { clock, writes } = engine(on)
    await $.session.measure({ context: { window: 200_000, percent: 90 }, rateLimits: [], changed: ['context'] })
    await clock.settle()
    expect(last(writes.boards)?.context).toBe(3)
    const boards = writes.boards.length
    await $.classic.PostCompact({ trigger: 'auto', compact_summary: '', agent_id: 'a1' })
    await clock.settle()
    expect(writes.boards.length).toBe(boards)
    await $.classic.PostCompact({ trigger: 'manual', compact_summary: 'short' })
    await clock.settle()
    expect(last(writes.boards)?.context).toBe(0)
    expect(last(writes.boards)?.fx.map(effect => [effect.kind, effect.atMs])).toEqual([['purge', clock.now()]])
  })

  test('a prompt into a running turn or from outside fires irq on the core', async ($, on) => {
    const { clock, writes } = engine(on)
    const irqs = () => writes.boards.flatMap(board => board.fx).filter(effect => effect.kind === 'irq')
    await $.turn.start({ text: 'hi', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1' }))
    await clock.settle()
    await $.prompt.submit({ text: 'next', wait: false, origin: { kind: 'composer' } })
    await $.prompt.submit({ text: '/compact', turnId: 't1', wait: false, origin: { kind: 'composer' }, command: { name: 'compact', args: '' } })
    await clock.settle()
    expect(irqs()).toEqual([])
    const times: number[] = []
    for (const prompt of [
      { text: 'also this', turnId: 't1', wait: false, origin: { kind: 'composer' } },
      { text: 'task done', wait: false, isMeta: true, origin: { kind: 'task-notification' } },
      { text: 'hello from next door', wait: false, origin: { kind: 'peer' } },
    ] as const) {
      await $.prompt.submit(prompt)
      await clock.settle()
      times.push(clock.now())
      expect(last(writes.boards)?.fx[0], prompt.origin.kind).toEqual({ kind: 'irq', site: 0, atMs: clock.now() })
      await clock.advance((EFFECTS.irq?.gapMs ?? 0) + (EFFECTS.irq?.ms ?? 0) + 500)
    }
    expect([...new Set(irqs().map(effect => effect.atMs))]).toEqual(times)
  })

  test('a played effect or swap is written away once', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.session.start(START)
    await clock.settle()
    let boards = writes.boards.length
    await clock.advance(SWAP.ms + 1_000)
    expect(writes.boards.length).toBe(boards + 1)
    expect(last(writes.boards)?.swap).toBeNull()

    await $.classic.StopFailure({ error: 'overloaded' })
    await clock.settle()
    boards = writes.boards.length
    expect(last(writes.boards)?.fx.map(effect => effect.kind)).toEqual(['brownout'])
    await clock.advance(Math.max(EFFECTS.brownout?.ms ?? 0, EFFECTS.brownout?.gapMs ?? 0) + 1_000)
    expect(writes.boards.length).toBe(boards + 1)
    expect(last(writes.boards)?.fx).toEqual([])

    await $.turn.start({ text: 'hi', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1' }))
    await clock.advance(10_000)
    await $.turn.complete({ ...DONE, turnId: 't1' })
    await clock.settle()
    expect(kinds(last(writes.boards), 'done')).toEqual([0])
    await clock.advance(Math.max(EFFECTS.done?.ms ?? 0, EFFECTS.done?.gapMs ?? 0) + 1_000)
    expect(last(writes.boards)?.fx).toEqual([])
  })

  // THE TURNING DRAWING WOULD PLAY ITS TURN AGAIN, SO THE SETTLED ONE REPLACES IT
  test('bits that changed speed are drawn once more when the turn has ended', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.turn.start({ text: 'hi', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1', effort: 'high' }))
    await clock.advance(30_000)
    await drain($.turn.step({ ...STEP, index: 1, model: OPUS, turnId: 't1', effort: 'max' }))
    await clock.settle()
    const boards = writes.boards.length
    const turning = last(writes.boards)!
    expect(turning.clock.paces[0]?.atMs).toBe(clock.now())
    expect(/@keyframes t\d/.test(scene(turning))).toBe(true)
    await clock.advance(RAMPS.turnMs - 100)
    expect(writes.boards.length).toBe(boards)
    await clock.advance(600)
    expect(writes.boards.length).toBe(boards + 1)
    expect(last(writes.boards)!.clock.sinceMs - turning.clock.sinceMs >= RAMPS.turnMs).toBe(true)
    expect(last(writes.boards)!.clock.paces).toEqual(turning.clock.paces)
    expect(/@keyframes t\d/.test(scene(last(writes.boards)!))).toBe(false)
    await clock.advance(30_000)
    expect(writes.boards.length).toBe(boards + 1)
  })

  // THE APP PLAYS THE SAME DRAWING AGAIN WHEN ITS WINDOW CHANGES SIZE, SO NO DRAWING MAY KEEP A LIGHT STILL FADING
  test('a chip that finished lighting, heating or going out is drawn once more, settled', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.session.start(START)
    await clock.advance(SWAP.ms + 1_000)
    const isSettled = (ms: number, ramp?: Ramp) => ramp !== undefined && (last(writes.boards)?.clock.sinceMs ?? 0) - ramp.atMs >= ms
    await $.turn.start({ text: 'ultrathink', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1' }))
    await clock.settle()
    expect(isSettled(RAMPS.litMs, last(writes.boards)?.lit[0])).toBe(false)
    await clock.advance(RAMPS.litMs + 500)
    expect(isSettled(RAMPS.litMs, last(writes.boards)?.lit[0])).toBe(true)
    await clock.advance(RAMPS.heatMs)
    expect(isSettled(RAMPS.heatMs, last(writes.boards)?.heat[0])).toBe(true)
    await $.turn.complete({ ...DONE, turnId: 't1' })
    await clock.advance(RAMPS.heatMs + 1_000)
    expect(last(writes.boards)?.lit[0]?.to).toBe(0)
    expect(isSettled(RAMPS.litMs, last(writes.boards)?.lit[0])).toBe(true)
  })
})

describe('the measures', () => {
  test('the context band moves at exactly 50, 70 and 85 percent, writing only then', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.session.start(START)
    await clock.settle()
    await clock.advance(SWAP.ms + 1_000)
    const boards = writes.boards.length
    const cases = [[49, 0, 0], [50, 1, 1], [69, 1, 1], [70, 2, 2], [84, 2, 2], [85, 3, 3], [100, 3, 3], [30, 0, 4]] as const
    for (const [percent, band, written] of cases) {
      expect(await $.session.measure({ context: { window: 200_000, percent }, rateLimits: [], changed: ['context'] })).toEqual({ changed: ['context'] })
      await clock.settle()
      expect(last(writes.boards)?.context ?? 0, `${percent}%`).toBe(band)
      expect(writes.boards.length, `${percent}%`).toBe(boards + written)
    }
  })

  test('rate limits read into the status text and light the low light from 85 percent', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.session.start(START)
    await clock.settle()
    await clock.advance(SWAP.ms + 1_000)
    const boards = writes.boards.length
    const statuses = writes.statuses.length
    const measure = async (rateLimits: { kind: string; percentUsed: number }[]) => {
      await $.session.measure({ context: { window: 200_000 }, rateLimits, changed: ['rateLimits'] })
      await clock.settle()
    }
    await measure([{ kind: 'five_hour', percentUsed: 12 }, { kind: 'seven_day', percentUsed: 40 }])
    expect(last(writes.statuses)).toBe('5h 12% · 7d 40%')
    expect(writes.boards.length).toBe(boards)
    // THE SAME TEXT IS NOT WRITTEN AGAIN
    await measure([{ kind: 'five_hour', percentUsed: 12 }, { kind: 'seven_day', percentUsed: 40 }])
    expect(writes.statuses.length).toBe(statuses + 1)
    await measure([{ kind: 'five_hour', percentUsed: 84 }, { kind: 'seven_day', percentUsed: 40 }])
    expect(last(writes.statuses)).toBe('5h 84% · 7d 40%')
    expect(writes.boards.length).toBe(boards)
    await measure([{ kind: 'five_hour', percentUsed: 84 }, { kind: 'seven_day', percentUsed: 85 }])
    expect(last(writes.statuses)).toBe('5h 84% · 7d 85%')
    expect(last(writes.boards)?.isLow).toBe(true)
    expect(writes.boards.length).toBe(boards + 1)
    await measure([{ kind: 'five_hour', percentUsed: 90 }, { kind: 'seven_day', percentUsed: 85 }])
    expect(writes.boards.length).toBe(boards + 1)
    await measure([{ kind: 'five_hour', percentUsed: 10 }, { kind: 'seven_day', percentUsed: 40 }])
    expect(last(writes.boards)?.isLow).toBe(false)
    expect(writes.boards.length).toBe(boards + 2)
  })
})

describe('/chips', () => {
  test('toggles the pane', async ($, on) => {
    const { clock, writes } = engine(on)
    await $.session.start(START)
    await clock.settle()
    expect(writes.commands).toEqual(['chips (immediate)'])
    await $.command.run(RUN)
    expect(writes.opened).toEqual(['chips'])
    expect(writes.closed).toEqual([])
    await $.command.run(RUN)
    expect(writes.closed).toEqual(['chips'])
    await $.command.run(RUN)
    expect(writes.opened).toEqual(['chips', 'chips'])
  })

  test('reads At rest. with no loops on every surface', async ($, on) => {
    const { clock } = engine(on)
    await $.session.start(START)
    await clock.settle()
    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ ...PANE, surface })
      expect((await ui.findAll({ type: 'Text' })).some(row => row.text === 'At rest.'), surface).toBe(true)
      await ui.unmount()
    }
  })

  test('shows one row per loop, the main one first and marked CORE', async ($, on) => {
    const { clock } = engine(on)
    await $.session.start(START)
    await $.turn.start({ text: 'hi', turnId: 't1' })
    await drain($.turn.step({ ...STEP, model: HAIKU, turnId: 'h1', agentId: 'a1', effort: 'low' }))
    await drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1', effort: 'high' }))
    await clock.settle()
    const named = (line: string, model: string, site: number) => line.includes(model) || line.toUpperCase().includes(SITES[site]?.name ?? model)
    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ ...PANE, surface })
      const rows = linesOf((await ui.drawn()) as Node).filter(line => named(line, OPUS, 2) || named(line, HAIKU, 4))
      expect(rows.length, `${surface}: ${JSON.stringify(rows)}`).toBe(2)
      expect(named(rows[0] ?? '', OPUS, 2) && (rows[0] ?? '').includes('CORE'), `${surface}: ${rows[0]}`).toBe(true)
      expect(named(rows[1] ?? '', HAIKU, 4) && !(rows[1] ?? '').includes('CORE'), `${surface}: ${rows[1]}`).toBe(true)
      expect((await ui.findAll({ type: 'Text' })).some(row => row.text === 'At rest.'), surface).toBe(false)
      await ui.unmount()
    }
  })
})

describe('the bookkeeping', () => {
  test('no hook waits on a state write that hangs', async ($, on) => {
    const { clock, session, writes } = engine(on)
    await $.turn.start({ text: 'hi', turnId: 't1' })
    await clock.settle()
    let release = () => {}
    session.held = new Promise<void>(resolve => {
      release = resolve
    })
    const boards = writes.boards.length
    // EACH CALL RESOLVES WHILE THE WRITE HANGS, AND THE NEXT IS MADE ONLY ONCE THE MOD HAS HEARD IT
    const resolves = async (name: string, call: Promise<unknown>) => {
      let isDone = false
      const done = call.then(() => {
        isDone = true
      })
      await clock.settle()
      expect(isDone, `${name} waits on the held write`).toBe(true)
      await done
    }
    await resolves('main step', drain($.turn.step({ ...STEP, model: OPUS, turnId: 't1', effort: 'high' })))
    await resolves('agent step', drain($.turn.step({ ...STEP, model: HAIKU, turnId: 'h1', agentId: 'a1' })))
    await resolves('prompt', $.prompt.submit({ text: 'now ultrathink it', turnId: 't1', wait: false, origin: { kind: 'composer' } }))
    await resolves('failure', $.classic.PostToolUseFailure({ ...FAILED, tool_use_id: 'u1' }))
    await resolves('measure', $.session.measure({ context: { window: 200_000, percent: 90 }, rateLimits: [], changed: ['context'] }))
    await resolves('switch', $.classic.PostModelSwitch({ ...SWITCH, from_model: OPUS, to_model: SONNET }))
    await resolves('end', $.turn.complete({ ...DONE, turnId: 'h1', agentId: 'a1' }))
    expect(writes.boards.length).toBe(boards)
    release()
    await clock.settle()
    expect(writes.boards.length > boards, 'the held writes land once let go').toBe(true)
    expect(last(writes.crews)?.loops.main?.isUltra, `the lift lands on the main loop: ${JSON.stringify(last(writes.crews))}`).toBe(true)
  })

  test('every hook hands its event on and its result back unchanged', async ($, on) => {
    const { clock, session, writes } = engine(on)
    session.answers = {
      'classic.PostModelSwitch': { additionalContext: ['switched'] },
      'classic.PostToolUse': { additionalContext: ['used'] },
      'classic.PostToolUseFailure': { additionalContext: ['seen'] },
      'classic.PermissionRequest': { decision: { behavior: 'deny', message: 'no' } },
      'classic.PermissionDenied': { retry: true },
      'classic.StopFailure': {},
      'classic.PostCompact': {},
    }
    const heard = (event: string) => writes.heard.filter(([name]) => name === event).map(([, e]) => e)
    const attach = { surface: 'mobile', clientId: 'mobile:default' } as const
    const turn = { text: 'ultrathink', turnId: 't1' }
    const prompt = { text: 'and this', turnId: 't1', wait: false, origin: { kind: 'composer' } } as const
    const measure: Parameters<typeof $.session.measure>[0] = { context: { window: 200_000, percent: 60 }, rateLimits: [{ kind: 'five_hour', percentUsed: 12 }], changed: ['context', 'rateLimits'] }
    const switched = { ...SWITCH, from_model: OPUS, to_model: SONNET }
    const used = { ...ASKED, tool_response: {}, tool_use_id: 'u1' }
    const failed = { ...FAILED, tool_use_id: 'u2' }
    const denied = { ...ASKED, tool_use_id: 'u3', reason: 'no' }
    const stopped = { error: 'overloaded' } as const
    const compacted = { trigger: 'manual', compact_summary: 'short' } as const

    expect(await $.session.start(START)).toEqual({ cwd: '/' })
    expect(await $.session.attach(attach)).toEqual({ clientId: 'mobile:default' })
    expect(await $.turn.start(turn)).toEqual({ turnId: 't1' })
    // A STEP PASSES EVERY CHUNK AND THE ENGINE'S OWN RESULT, AND THE ENGINE HEARS THE REQUEST AS IT WAS MADE
    const request = { ...STEP, model: HAIKU, turnId: 'h1', effort: 'max', agentId: 'a1' } as const
    const stream = $.turn.step(request)
    const chunks: TurnStepChunk[] = []
    let read = await stream.next()
    for (; read.done !== true; read = await stream.next()) chunks.push(read.value)
    expect(chunks).toEqual([
      { kind: 'thinking', index: 0, text: 'hm' },
      { kind: 'text', index: 1, text: 'ok' },
      { kind: 'tool', index: 2, id: 'toolu_1', name: 'Read' },
      { kind: 'input', index: 2, json: '{}' },
    ])
    expect(read.value).toEqual({ turnId: 'h1', index: 0, answer: 'ok', toolUses: [{ name: 'Read', input: {} }], stopReason: 'tool_use', usage: null })
    expect(writes.steps).toEqual([request])
    expect(await $.prompt.submit(prompt)).toEqual({ text: 'and this' })
    expect(await $.session.measure(measure)).toEqual({ changed: ['context', 'rateLimits'] })
    expect(await $.classic.PostModelSwitch(switched)).toEqual({ additionalContext: ['switched'] })
    expect(await $.classic.PermissionRequest(ASKED)).toEqual({ decision: { behavior: 'deny', message: 'no' } })
    expect(await $.classic.PostToolUse(used)).toEqual({ additionalContext: ['used'] })
    expect(await $.classic.PostToolUseFailure(failed)).toEqual({ additionalContext: ['seen'] })
    expect(await $.classic.PermissionDenied(denied)).toEqual({ retry: true })
    expect(await $.classic.StopFailure(stopped)).toEqual({})
    expect(await $.classic.PostCompact(compacted)).toEqual({})
    expect(await $.turn.complete({ ...ENDS.error, turnId: 'h1', agentId: 'a1' })).toEqual({ text: 'done' })
    expect(await $.turn.complete({ ...DONE, turnId: 't1' })).toEqual({ text: 'done' })
    await clock.settle()

    expect(heard('session.start')).toEqual([START])
    expect(heard('session.attach')).toEqual([attach])
    expect(heard('turn.start')).toEqual([turn])
    expect(heard('prompt.submit')).toEqual([prompt])
    expect(heard('session.measure')).toEqual([measure])
    expect(heard('turn.complete')).toEqual([{ ...ENDS.error, turnId: 'h1', agentId: 'a1' }, { ...DONE, turnId: 't1' }])
    const classic: [string, object][] = [
      ['classic.PostModelSwitch', switched], ['classic.PermissionRequest', ASKED], ['classic.PostToolUse', used], ['classic.PostToolUseFailure', failed],
      ['classic.PermissionDenied', denied], ['classic.StopFailure', stopped], ['classic.PostCompact', compacted],
    ]
    for (const [event, input] of classic) {
      expect(heard(event).length, event).toBe(1)
      expect(heard(event)[0], event).toMatchObject(input)
    }
  })
})
