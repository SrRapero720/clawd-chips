/** A bit clock easing from the speed it had toward another, in beats per second, backward under 0. */
export type Pace = {
  /** Beats it had counted when it turned. */
  beats: number
  from: number
  to: number
  /** When it turned, in epoch milliseconds. */
  atMs: number
}

/** The bit clocks: one per site, the core's first, then the edges', then one per chip for the lanes the core sends to it on. */
export type Clock = {
  /** When the board was last drawn, in epoch milliseconds, or 0 before it ever was. */
  sinceMs: number
  paces: Pace[]
}

/** A level easing from where it stood toward 0 or 1. */
export type Ramp = {
  from: number
  to: 0 | 1
  /** When it turned, in epoch milliseconds. */
  atMs: number
}

/** The model seated in the core socket. */
export type Core = {
  /** The site whose chip it is, 1 (biggest) to 4 (smallest). */
  site: number
  /** What its label reads, such as OPUS 5.6. */
  name: string
}

/** The core's chip sliding out to the right and the next one sliding in. */
export type Swap = {
  /** The chip leaving, or null when the socket was empty. */
  old: Core | null
  atMs: number
}

/** A one-shot effect: it plays once from atMs and ends invisible. */
export type Fx = {
  /** What plays: done, cut, fuse, fault, brownout, purge, irq or hold. */
  kind: string
  /** The site it plays on, 0 for the core and -1 for one that takes the whole board. */
  site: number
  atMs: number
}

/** What the backdrop is drawn from. */
export type Board = {
  clock: Clock
  /** The orchestrator's chip, or null while its model is unknown. */
  core: Core | null
  swap: Swap | null
  /** How lit each site is: the core while its loop works, a fixed chip while agents run on its model. */
  lit: Ramp[]
  /** How hot each site runs: only its own loops at ultrathink or ultracode heat it. */
  heat: Ramp[]
  /** The effects still playing or within their gap, newest first. */
  fx: Fx[]
  /** The context band: 0 under 50%, 1 under 70%, 2 under 85%, 3 from there. */
  context: number
  /** Whether a rate-limit window is used to 85% or more. */
  isLow: boolean
}

/** One running loop of the session. */
export type Loop = {
  turnId: string
  /** The site its model lights, or 0 when its model names none. */
  site: number
  /** The model id its requests go out with. */
  model: string
  /** The thinking level of its last request, empty for a model that takes none. */
  effort: string
  isUltra: boolean
}

/** The loops running now, by agent id, the main loop under 'main'. */
export type Crew = {
  loops: Record<string, Loop>
}

declare module 'claude-code' {
  interface PluginState {
    'clawd-chips': { board: Shaped<Board>; crew: Shaped<Crew> }
  }
}
