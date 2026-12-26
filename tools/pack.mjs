// BUILDS dist/clawd-chips-<version>.zip: THE MOD, ITS MARKETPLACE FILE, THE DOCS AND THE WINDOWS INSTALLER
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const { version } = JSON.parse(readFileSync(join(ROOT, 'clawd-chips/.claude-plugin/plugin.json'), 'utf8'))
const STAGE = join(ROOT, 'dist/clawd-chips')
const PACKAGE = join(ROOT, `dist/clawd-chips-${version}.zip`)
const FILES = ['.claude-plugin/marketplace.json', 'clawd-chips', 'docs', 'README.md', 'CHANGELOG.md', 'LICENSE.md', 'install.cmd']
// TESTS STAY HOME, AND THE ENGINE WRITES ITS OWN TYPES WHEREVER THE MOD LANDS
const LEFT_OUT = ['clawd-chips/tests', 'clawd-chips/.claude-plugin/types']

rmSync(STAGE, { recursive: true, force: true })
rmSync(PACKAGE, { force: true })
for (const file of FILES) {
  mkdirSync(join(STAGE, file, '..'), { recursive: true })
  cpSync(join(ROOT, file), join(STAGE, file), { recursive: true, filter: from => !LEFT_OUT.includes(relative(ROOT, from).split(sep).join('/')) })
}
execFileSync('C:/Windows/System32/tar.exe', ['-a', '-c', '-f', PACKAGE, '-C', join(ROOT, 'dist'), 'clawd-chips'])
rmSync(STAGE, { recursive: true, force: true })
console.log(`${PACKAGE} (${Math.round(statSync(PACKAGE).size / 1_024)} KB)`)
