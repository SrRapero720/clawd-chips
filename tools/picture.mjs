// DRAWS docs/board.svg, THE MOVING PICTURE THE README OPENS WITH
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { BOARD } from '../clawd-chips/hooks/board.js'
import { EMPTY, createScene, retarget, seat } from '../clawd-chips/hooks/chips.js'

const DOCS = fileURLToPath(new URL('../docs/', import.meta.url))
// OPUS AT WORK WITH A SONNET AND A HAIKU AGENT, AS SETTLED
const loop = { turnId: 't', site: 2, model: 'claude-opus-5-5', effort: 'high', isUltra: false }
const loops = { main: loop, a: { ...loop, site: 3 }, b: { ...loop, site: 4 } }
const board = retarget(retarget({ ...seat(EMPTY, loop.model, 1), swap: null }, 1_000, loops), 9_000, loops)
// THE PICTURE BRINGS ITS OWN DARK BACKGROUND, SO IT STAYS DARK ON A LIGHT PAGE TOO
const svg = createScene(BOARD)(board)
  .replace('(prefers-color-scheme:light)', 'not all')
  .replace(/^<svg[^>]*>/, '$&<rect width="1600" height="1000" fill="#171310"/>')

mkdirSync(DOCS, { recursive: true })
writeFileSync(`${DOCS}board.svg`, svg)
console.log(`docs/board.svg: ${Math.round(svg.length / 1_024)} KB`)
