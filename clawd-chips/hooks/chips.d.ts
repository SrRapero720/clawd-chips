import type { Board, Fx, Loop } from '../types'

/** A track that may dive under others: the whole of it, the copper left on top, the stretches underneath, the vias between them, and how many layers down it lies. */
export type Lane = { d: string; length: number; top: string; under: string; vias: number[][]; depth: number }

/** What tools/board.mjs compiles a layout into: chips, buses, tracks with their endings, small parts, Opus 3, the tools with the lanes wired to them, and the divers and delay lines of the edges. */
export type Layout = {
  sites: { x: number; y: number }[]
  buses: { a: number; b: number; lanes: Lane[] }[]
  tracks: { site: number; d: string; length: number }[]
  divers: Lane[]
  delays: { d: string; length: number }[]
  ends: { kind: string; x: number; y: number }[]
  parts: { kind: string; x: number; y: number; isTurned: boolean }[]
  title: number[]
  silk: string[]
  opus3?: { x: number; y: number; d: string }
  devices: { kind: string; x: number; y: number; side: number[] }[]
  links: Lane[][]
}

/** The chips by site: 0 is the core socket, sized for the king, then every model from the biggest to the smallest. */
export const SITES: readonly { readonly name: string; readonly family?: RegExp; readonly w: number; readonly h: number; readonly pixel: number; readonly ink: number }[]

/** The tiny retired chip under the core, always asleep, drawn at its scale. */
export const OPUS_3: { readonly name: string; readonly w: number; readonly h: number; readonly pixel: number; readonly ink: number; readonly scale: number }

/** The small parts wired to the core or to each other, by kind: tools with a name, and a nameless transistor. */
export const DEVICES: Readonly<Record<string, { readonly name: string; readonly w: number; readonly h: number }>>

/** How far the core socket's frame stands out around the king size. */
export const SOCKET_PAD_SIZE: number

/** The distance from one pin to the next. */
export const PITCH_SIZE: number

/** No pin of a chip sits closer than this to a corner. */
export const CORNER_SIZE: number

/** No pin of a device sits closer than this to a corner. */
export const DEVICE_CORNER_SIZE: number

/** The one-shot effects by kind: how long each plays, the least gap between two on one site, and whether it takes the whole board. */
export const EFFECTS: Readonly<Record<string, { readonly ms: number; readonly gapMs: number; readonly isWide?: true }>>

/** How long the core's chip takes to change. */
export const SWAP: { readonly ms: number }

/** How long a chip takes to light and to heat up, and bits to change speed or turn around. */
export const RAMPS: { readonly litMs: number; readonly heatMs: number; readonly turnMs: number }

/** The board before anything is known: every chip off and the socket empty. */
export const EMPTY: Board

/** Returns the site whose family a model id names, or 0 when it names none. */
export function siteOf(model: string): number

/** Returns what a model id reads as on a chip, such as OPUS 5.6. */
export function labelOf(model: string): string

/**
 * Returns the bit speed of every clock: the core's by its own loop, each chip's by its hardest agent, and the edges', which follow the core or, while it rests, the hardest agent.
 * Then, chip by chip, that of the lanes the core sends to it on: at rest while the chip sleeps, else the core's own while it works and the chip's own backward while it rests.
 */
export function speedsOf(loops: Readonly<Record<string, Loop>>): number[]

/** Returns whether any running loop is at ultra. */
export function isUltra(loops: Readonly<Record<string, Loop>>): boolean

/** Moves the board to nowMs and aims it at the loops running, dropping what has finished playing. */
export function retarget(board: Board, nowMs: number, loops: Readonly<Record<string, Loop>>): Board

/** Returns whether something finished playing since the board was last drawn, so that drawing would play it again if restarted. */
export function isSpent(board: Board, nowMs: number): boolean

/** Seats a model in the core: its chip slides in, after the one it replaces slides out. */
export function seat(board: Board, model: string, nowMs: number): Board

/** Slides the seated chip in once more, for a surface that was not there to see it, unless one is still sliding. */
export function insert(board: Board, nowMs: number): Board

/** Adds a one-shot effect, unless it names no site it needs or one of its kind there is still within its gap. */
export function spark(board: Board, effect: Fx): Board

/** Removes the effects of a kind on a site before they end, returning the same board when there were none. */
export function quench(board: Board, kind: string, site: number): Board

/** Creates the function that draws a compiled board in any state. */
export function createScene(layout: Layout): (board: Board) => string
