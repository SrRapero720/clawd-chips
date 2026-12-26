import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import type { Board, Crew, Loop } from '../types'
import { BOARD } from './board.js'
import { EFFECTS, EMPTY, RAMPS, SITES, SWAP, createScene, insert, isSpent, isUltra, quench, retarget, seat, siteOf, spark } from './chips.js'
import { makeColors } from './make-colors.js'

const NAME = 'clawd-chips'
const SCENE = 'chips'
const PANE = 'chips'
const CORE = 0

// WARM COPPER GRAYS AROUND ONE ORANGE ACCENT, DARK AS THE BOARD AND LIGHT AS THE BLUEPRINT
// FILLS ARE A SHADE DEEPER THAN THE DEFAULT, SO WHITE STAYS READABLE ON THEM
// LINKS (STOP 600 IN LIGHT, 300 IN DARK) ARE A BRIGHTER ORANGE, SO THEY STAND OUT FROM THE TEXT
const { theme, problems } = makeColors({
  label: 'Clawd Chips',
  roles: {
    accent: { seed: '#d97757', fillShade: 500, stops: { 300: '#f5844f', 600: '#a63c00' } },
    danger: { seed: '#d1423f', fillShade: 500 },
    success: { seed: '#4f9d69', fillShade: 550 },
    warning: { seed: '#d9a02b', fillShade: 250 },
    pro: { seed: '#7c6fd6', fillShade: 500 },
  },
  light: {
    gray: {
      anchors: {
        'surface-0': '#fbf0e8',
        'surface-1': '#fdf4ee',
        'surface-2': '#fff8f3',
        'text-primary': '#170904',
        'text-secondary': '#544439',
        'text-muted': '#6c5d52',
      },
    },
    git: { added: '#119836', removed: '#c91b51', modified: '#927a15', merged: '#8865d3', closed: '#f73128', conflicting: '#bf5c10', draft: '#6d6d6d' },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#171310',
        'surface-1': '#1b1612',
        'surface-2': '#1f1914',
        'surface-3': '#211b16',
        'text-primary': '#fbf2e9',
        'text-secondary': '#d3c5b8',
        'text-muted': '#a99a8c',
      },
    },
  },
})
const LOOK: ThemeSetArgs = { colors: theme, backdrop: { scene: SCENE, glass: { blur: 2, opacity: 0.68 } } }

// WORDS THAT PUT A TURN AT ULTRA WHEN THE USER TYPES THEM
const ULTRA_WORDS = /\bultra(?:think|code)\b/i
// WHERE THE USER'S OWN MESSAGES COME FROM: THE TERMINAL, REMOTE CONTROL, AN APP HOSTING THE SESSION
const OWN_ORIGINS: readonly string[] = ['composer', 'bridge', 'sdk']
// WHERE A MESSAGE FROM OUTSIDE THE CONVERSATION COMES FROM: A BACKGROUND TASK OR ANOTHER SESSION
const OUTSIDE_ORIGINS: readonly string[] = ['task-notification', 'peer', 'peer-send-message']
// THE EFFECT A TURN'S END PLAYS, BY WHY IT ENDED
const ENDS: Record<string, string> = { answer: 'done', aborted: 'cut', refusal: 'fuse', error: 'fault' }
// API ERRORS WHERE THE SERVICE, NOT THE REQUEST, FAILED
const BROWNOUTS: readonly string[] = ['rate_limit', 'overloaded', 'server_error']
const CONTEXT_PERCENTS = [50, 70, 85] // WHERE EACH CONTEXT BAND PAST THE FIRST STARTS
const LOW_PERCENT = 85 // A RATE-LIMIT WINDOW USED THIS FAR LIGHTS THE LOW-POWER LED
const ENDED_SIZE = 64 // ENDED TURNS REMEMBERED, SO A STEP HEARD AFTER ITS TURN'S END IS TURNED AWAY
const SPENT_MARGIN_MS = 100 // HOW LONG AFTER SOMETHING STOPS PLAYING THE BOARD IS DRAWN AGAIN WITHOUT IT
// RATE-LIMIT WINDOWS AS THE GAUGE NAMES THEM, ANY OTHER KEEPING ITS OWN NAME
const WINDOWS: Record<string, string> = { five_hour: '5h', seven_day: '7d' }
// THE WORKING INDICATOR'S WORD FOR WHAT THE TURN IS DOING
const WORDS: Record<string, string> = { requesting: 'Handshaking', thinking: 'Routing', responding: 'Transmitting', 'tool-input': 'Switching', 'tool-use': 'Switching' }

const scene = createScene(BOARD)

// THE BACKDROP IS DRAWN FROM THE BOARD ALONE, SO IT ONLY RELOADS WHEN THE BOARD MOVES
// THE CREW IS DRAWN BY THE PANE
// THE ENGINE'S SCAN ONLY READS LITERALS HERE, SO THE NAMES ARE SPELLED OUT
const board = atom({ plugin: 'clawd-chips', key: 'board' } as const, EMPTY, { shape: 'board-3' })
const crew = atom({ plugin: 'clawd-chips', key: 'crew' } as const, { loops: {} }, { shape: 'crew-1' })

type Change = (old: Crew) => Crew
type Mark = (old: Board, nowMs: number) => Board
// A CHANGE OR A MARK STILL BEING LOOKED UP IS AWAITED AT ITS TURN, SO ITS PLACE IN THE QUEUE HOLDS
type Plan = { change?: Change | Promise<Change | undefined>; mark?: Mark | Promise<Mark | undefined>; isAnchor?: boolean }
// THE QUEUE, AND WHAT THIS MODULE, THEIR ONLY WRITER, LAST WROTE OF THE CREW AND THE BOARD, SO NEITHER IS EVER READ BACK
type Ledger = { kept?: Crew; shown?: Board; queue: Promise<boolean> }

// QUEUES A CHANGE TO THE CREW AND A MARK ON THE BOARD, THEN AIMS THE BOARD AT THE LOOPS RUNNING
// THE BOARD IS WRITTEN ONLY WHEN ITS DRAWING WOULD CHANGE, OR AS AN ANCHOR
// NO HOOK AWAITS IT, AND IT RESOLVES WHETHER IT ALL LANDED
const settle = ($: EngineInterface, ledger: Ledger, plan: Plan) => {
  ledger.queue = ledger.queue.then(async () => {
    const change = await plan.change
    if (change !== undefined) {
      let changed: Crew | undefined
      await update($, crew, old => changed = change(old))
      ledger.kept = changed
    }
    const mark = await plan.mark
    const now = await $.clock.now()
    const aim = (old: Board): Board => {
      const marked = mark === undefined ? old : mark(old, now)
      const next = retarget(marked, now, ledger.kept?.loops ?? {})
      const isSame = marked === old && plan.isAnchor !== true && !isSpent(old, now) && next.clock.paces.every((pace, n) => pace === old.clock.paces[n]) && next.heat.every((ramp, site) => ramp === old.heat[site]) && next.lit.every((ramp, site) => ramp === old.lit[site])
      return isSame ? old : next
    }
    // THE FIRST WRITE AFTER A LOAD GOES AHEAD UNCOMPARED, SINCE THE BOARD IS NEVER READ
    if (ledger.shown !== undefined && aim(ledger.shown) === ledger.shown) return true
    const shown = await update($, board, aim)
    ledger.shown = shown
    // WHAT STARTED PLAYING NOW GETS A LATER DRAWING WITHOUT IT, SO A FRAME THE HOST RECREATES CANNOT REPLAY IT
    const fresh = new Set(shown.fx.filter(effect => effect.atMs === now).map(effect => EFFECTS[effect.kind]?.ms ?? 0))
    if (shown.swap?.atMs === now) fresh.add(SWAP.ms)
    if (shown.lit.some(ramp => ramp.atMs === now)) fresh.add(RAMPS.litMs)
    if (shown.heat.some(ramp => ramp.atMs === now)) fresh.add(RAMPS.heatMs)
    if (shown.clock.paces.some(pace => pace.atMs === now)) fresh.add(RAMPS.turnMs)
    for (const ms of fresh) $.clock.after(ms + SPENT_MARGIN_MS, () => void settle($, ledger, {}))
    return true
  }).catch(() => false)
  return ledger.queue
}

// MARKS A SITE: PUTS OUT ITS HOLD BADGE WHEN ITS LOOP RAISED ONE, THEN SPARKS AN EFFECT THERE
const touch = (site: number, isHeld: boolean, kind?: string): Mark => (old, nowMs) => {
  const calm = isHeld ? quench(old, 'hold', site) : old
  return kind === undefined ? calm : spark(calm, { kind, site, atMs: nowMs })
}

export const register: Register = on => {
  const ledger: Ledger = { queue: Promise.resolve(true) }
  // WHETHER EACH MAIN TURN STARTED AT ULTRA, KEPT UNTIL ITS FIRST REQUEST BRINGS THE LOOP IN
  const ultras = new Map<string, Promise<boolean>>()
  // THE REQUEST EACH LOOP LAST WROTE, SO ONE THAT CHANGES NOTHING WRITES NOTHING, AND THE SITE EACH LOOP SITS ON
  const steps = new Map<string, string>()
  const seats = new Map<string, number>()
  // THE LOOPS THAT RAISED A HOLD BADGE STILL PLAYING, AND THE LAST FEW TURNS THAT ENDED, OLDEST FIRST
  const raised = new Set<string>()
  const ended = new Set<string>()
  // THE GAUGE TEXT LAST PUT IN THE STATUS LINE
  let gauge = ''

  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
    if (unpainted !== undefined) $.ui.toast(unpainted)
    // THE LOOK AND THE COMMAND COME FIRST, SO NO FAILURE OF THE BOOKKEEPING BELOW CAN LEAVE THE SESSION WITHOUT THEM
    const set = await $.theme.set(LOOK)
    if (!set.isDrawn) $.ui.status(set.reason)
    // IMMEDIATE, SO THE PANE OPENS WHILE THE LOOPS IT SHOWS ARE STILL RUNNING
    await $.command.register({ name: 'chips', description: 'Toggle the loops list', immediate: true })
    // A RELOAD CAN MISS THE END OF A LOOP, SO ALL ARE DROPPED AND THE ONES STILL RUNNING JOIN AGAIN AT THEIR NEXT STEP
    steps.clear()
    seats.clear()
    raised.clear()
    const mark = $.session.model().then((model): Mark => (old, nowMs) => seat(old, model, nowMs)).catch(() => undefined)
    void settle($, ledger, { change: () => ({ loops: {} }), mark, isAnchor: true })
    return next(e)
  })

  // OPENING THE SESSION ON A SCREEN PLUGS THE CORE'S CHIP IN BEFORE THE PERSON'S EYES
  on('session.attach', ($, e, next) => {
    void settle($, ledger, { mark: insert, isAnchor: true })
    return next(e)
  })

  // ULTRACODE IS A SETTING WHEN LEFT ON FOR THE SESSION AND A WORD WHEN TYPED INTO THE PROMPT
  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined) {
      ultras.clear()
      ultras.set(e.turnId, $.settings.read({ key: 'ultracode' }).then(ultracode => ULTRA_WORDS.test(e.text) || ultracode === true).catch(() => ULTRA_WORDS.test(e.text)))
    }
    return next(e)
  })

  // AN ULTRA WORD THE USER SENDS INTO A RUNNING TURN LIFTS THE LOOPS RUNNING, UNLESS THE MESSAGE WAITS
  // ANY MESSAGE DELIVERED INTO A RUNNING TURN (SLASH COMMANDS ASIDE) OR FROM OUTSIDE FIRES AN INTERRUPT INTO THE CORE
  on('prompt.submit', ($, e, next) => {
    const isLift = e.turnId !== undefined && !e.wait && OWN_ORIGINS.includes(e.origin.kind) && ULTRA_WORDS.test(e.text)
    const isIrq = (e.turnId !== undefined && e.command === undefined) || OUTSIDE_ORIGINS.includes(e.origin.kind)
    if (isLift || isIrq)
      void settle($, ledger, {
        change: isLift ? old => ({ loops: Object.fromEntries(Object.entries(old.loops).map(([key, loop]) => [key, { ...loop, isUltra: true }])) }) : undefined,
        mark: isIrq ? touch(CORE, false, 'irq') : undefined,
      })
    return next(e)
  })

  // EVERY LOOP JOINS AT ITS FIRST REQUEST, THE FIRST EVENT THAT NAMES ITS MODEL AND THINKING LEVEL
  // THE BOOKKEEPING IS QUEUED AND THE STREAM PASSES AT ONCE
  on('turn.step', async function* ($, e, next) {
    const key = e.agentId ?? 'main'
    const effort = String(e.effort ?? '')
    const request = `${e.turnId} ${e.model} ${effort}`
    // A NEW REQUEST MEANS THE LOOP NO LONGER WAITS ON A PERSON
    // ONE HEARD AFTER ITS TURN ENDED CANNOT BRING THE LOOP BACK
    const isHeld = raised.delete(key)
    const isNew = steps.get(key) !== request
    if (!ended.has(e.turnId) && (isNew || isHeld)) {
      const site = key === 'main' ? CORE : siteOf(e.model)
      seats.set(key, site)
      // AN AGENT RUNS AS HOT AS THE LOOPS IT JOINS, AND A LOOP KEEPS THE HEAT IT REACHED IN ITS TURN
      const change = isNew ? (ultras.get(e.turnId) ?? Promise.resolve(false)).then((isTurnUltra): Change => old => {
        const prior = old.loops[key]
        const loop: Loop = { turnId: e.turnId, site: siteOf(e.model), model: e.model, effort, isUltra: isTurnUltra || (prior?.turnId === e.turnId && prior.isUltra) || (key !== 'main' && isUltra(old.loops)) }
        return { loops: { ...old.loops, [key]: loop } }
      }) : undefined
      void settle($, ledger, {
        change,
        mark: (old, nowMs) => touch(site, isHeld)(key === 'main' ? seat(old, e.model, nowMs) : old, nowMs),
      }).then(isSettled => {
        if (isSettled && isNew) steps.set(key, request)
      })
    }
    return yield* next(e)
  })

  // EVERY LOOP ENDS HERE, BUT AN OLDER TURN'S END LEAVES AN AGENT'S NEWER ONE RUNNING
  // THE MAIN LOOP SIGNS ITS END ON THE CORE, AND A TURN OF ANY LOOP THAT DIED ON AN ERROR FAULTS ITS OWN SITE
  on('turn.complete', ($, e, next) => {
    const key = e.agentId ?? 'main'
    steps.delete(key)
    ended.add(e.turnId)
    const oldest = ended.values().next()
    if (ended.size > ENDED_SIZE && oldest.done !== true) ended.delete(oldest.value)
    void settle($, ledger, {
      change: old => key === 'main' || old.loops[key]?.turnId === e.turnId ? { loops: Object.fromEntries(Object.entries(old.loops).filter(([id]) => id !== key)) } : old,
      mark: touch(seats.get(key) ?? CORE, raised.delete(key), key === 'main' || e.reason === 'error' ? ENDS[e.reason] : undefined),
    })
    return next(e)
  })

  // A PERMISSION DIALOG LEFT FOR A PERSON BADGES ITS LOOP'S SITE WITH HOLD FOR AT MOST 30 S: THE TYPES GIVE NO EVENT FOR THE APPROVAL,
  // AND WRAPPING tool.call WOULD HIDE SUBAGENTS SPAWNED INSIDE IT FROM THESE TURN HOOKS, SO THE BADGE IS BOUNDED IN TIME INSTEAD
  on('classic.PermissionRequest', async ($, e, next) => {
    const answer = await next(e)
    const key = e.agent_id ?? 'main'
    // A SETTINGS HOOK THAT DECIDED IT LEFT NO ONE TO WAIT FOR
    if (answer.decision === undefined && answer.block === undefined) {
      raised.add(key)
      void settle($, ledger, { mark: touch(seats.get(key) ?? CORE, false, 'hold') })
    }
    return answer
  })

  // A TOOL CALL'S END, OR ITS REFUSAL, SETTLES ITS LOOP'S ASK
  on('classic.PostToolUse', ($, e, next) => {
    const key = e.agent_id ?? 'main'
    if (raised.delete(key)) void settle($, ledger, { mark: touch(seats.get(key) ?? CORE, true) })
    return next(e)
  })

  on('classic.PermissionDenied', ($, e, next) => {
    const key = e.agent_id ?? 'main'
    if (raised.delete(key)) void settle($, ledger, { mark: touch(seats.get(key) ?? CORE, true) })
    return next(e)
  })

  // A FAILURE, BUT FOR THE USER'S INTERRUPT, FAULTS THE SITE OF ITS LOOP
  on('classic.PostToolUseFailure', ($, e, next) => {
    const key = e.agent_id ?? 'main'
    const isHeld = raised.delete(key)
    const isFault = e.is_interrupt !== true
    if (isHeld || isFault) void settle($, ledger, { mark: touch(seats.get(key) ?? CORE, isHeld, isFault ? 'fault' : undefined) })
    return next(e)
  })

  // A REQUEST THE SERVICE ITSELF FAILED BROWNS THE WHOLE BOARD OUT
  on('classic.StopFailure', ($, e, next) => {
    if (BROWNOUTS.includes(e.error)) void settle($, ledger, { mark: touch(-1, false, 'brownout') })
    return next(e)
  })

  // COMPACTING THE MAIN CONVERSATION PURGES THE BOARD AND COOLS ITS GLOWS
  on('classic.PostCompact', ($, e, next) => {
    if (e.agent_id === undefined) void settle($, ledger, { mark: (old, nowMs) => ({ ...touch(-1, false, 'purge')(old, nowMs), context: 0 }) })
    return next(e)
  })

  // SWITCHING THE SESSION'S MODEL CHANGES THE CORE'S CHIP AT ONCE, EVEN MID-TURN
  on('classic.PostModelSwitch', ($, e, next) => {
    void settle($, ledger, { mark: (old, nowMs) => seat(old, e.to_model, nowMs) })
    return next(e)
  })

  // THE POWER GAUGE: EACH RATE-LIMIT WINDOW'S USE IN THE STATUS LINE, THE LOW-POWER LED PAST LOW_PERCENT, THE CONTEXT BAND ON THE GLOWS
  on('session.measure', ($, e, next) => {
    const text = e.rateLimits.map(limit => `${WINDOWS[limit.kind] ?? limit.kind} ${Math.round(limit.percentUsed)}%`).join(' · ')
    if (text !== gauge) $.ui.status(text === '' ? undefined : text)
    gauge = text
    const percent = e.context.percent
    const isLow = e.rateLimits.some(limit => limit.percentUsed >= LOW_PERCENT)
    void settle($, ledger, {
      mark: old => {
        const context = percent === undefined ? old.context : CONTEXT_PERCENTS.filter(edge => percent >= edge).length
        return context === old.context && isLow === old.isLow ? old : { ...old, context, isLow }
      },
    })
    return next(e)
  })

  on('command.run', { command: 'chips' }, async $ => {
    const isOpen = (await $.ui.panes()).some(pane => pane.id === PANE)
    if (isOpen) await $.ui.close({ id: PANE })
    else await $.ui.open({ id: PANE, title: 'Chips', placement: 'widget' })
    return { text: isOpen ? 'Closed.' : 'Opened.' }
  })

  // ONE ROW PER RUNNING LOOP, THE MAIN ONE FIRST
  // AN AGENT'S ROW OPENS ITS TRANSCRIPT, BUT NOT ON A WIDGET, WHICH CLICKS MAY NOT REACH
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const { loops } = await read($, crew)
    const rows = Object.entries(loops).sort(([a], [b]) => Number(b === 'main') - Number(a === 'main'))
    if (rows.length === 0) return <Text dimColor>At rest.</Text>
    const agents = new Map((await $.agent.list()).map(agent => [agent.id, agent.description]))
    return (
      <Box flexDirection="column">
        {rows.map(([key, loop]) => {
          const pace = loop.isUltra ? 'ULTRA' : loop.effort.toUpperCase()
          const text = [key === 'main' ? 'CORE' : loop.site === CORE ? 'BOARD' : SITES[loop.site]?.name, loop.model, pace, key === 'main' ? '' : agents.get(key)].filter(Boolean).join('  ')
          return key === 'main' || e.props.placement === 'widget'
            ? <Text>{text}</Text>
            : <Button key={key} plain onPress={() => void $.ui.view({ agentId: key })}>{text}</Button>
        })}
      </Box>
    )
  })

  // THE WORKING INDICATOR SPEAKS BOARD TERMS
  // ON THE DESKTOP ITS WORD NAMES THE STEP ITSELF, SO ONLY THE PLACEHOLDER IS SWAPPED
  on('ui.render', { component: 'Spinner' }, ($, e, next) => {
    const word = WORDS[e.props.mode]
    if (word === undefined || (e.surface === 'desktop' && e.props.word !== 'Working')) return next(e)
    return next({ ...e, props: { ...e.props, word } })
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.props.plugin !== NAME || e.props.scene !== SCENE) return next(e)
    if (e.surface !== 'desktop' && e.surface !== 'mobile') return next(e)
    const { Svg } = $.ui.resolve(e)
    return <Svg source={scene(await read($, board))} alt="A circuit board where Clawd works inside a chip for each model" isInteractive />
  })
}
