import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const bytes = path => readFileSync(join(root, path))
const read = path => bytes(path).toString('utf8')
const json = path => JSON.parse(read(path))

const needed = [
  '.gitignore', '.gitattributes', 'README.md', 'ENV.md', 'LICENSE', 'LICENSES.md',
  'RIGHTS_AND_PROVENANCE.md', 'prompt/REQUIREMENTS.md',
  'assets/arena-config.json', 'assets/frame-data.json',
  'rubric/AGENT_PLAYTEST.md', 'rubric/RUBRIC.json', 'rubric/TRACEABILITY_MATRIX.md',
  'devlog/DESIGN_REVISIONS.md', 'devlog/AI_TRAJECTORY.md', 'devlog/PLAYTEST_FEEDBACK.md',
  'verify/package.json', 'verify/package-lock.json', 'verify/reproduce.mjs',
  'verify/combat_sim.test.mjs', 'verify/run_e2e.mjs', 'verify/browser.mjs',
  'verify/pixels.mjs', 'verify/VERIFICATION_REPORT.md',
  'reference/tsconfig.sim.json',
  'reference/src/sim/types.ts', 'reference/src/sim/aabb.ts',
  'reference/src/sim/fighter.ts', 'reference/src/sim/ai.ts', 'reference/src/sim/match.ts',
  ...['starter', 'reference'].flatMap(dir => [
    'package.json', 'package-lock.json', 'index.html', 'tsconfig.json', 'vite.config.ts',
    'README.md', 'assets/arena-config.json', 'assets/frame-data.json', 'src/main.ts', 'src/sim/fighter.ts',
  ].map(file => `${dir}/${file}`)),
]

for (const path of needed) assert.ok(bytes(path).length > 0, `Missing or empty: ${path}`)
for (const name of ['arena-config.json', 'frame-data.json']) {
  const rootAsset = bytes(`assets/${name}`)
  assert.deepEqual(bytes(`starter/assets/${name}`), rootAsset, `starter/assets/${name} mismatch`)
  assert.deepEqual(bytes(`reference/assets/${name}`), rootAsset, `reference/assets/${name} mismatch`)
}
for (const dir of ['starter', 'reference']) {
  assert.equal(json(`${dir}/package.json`).dependencies.three, '0.188.0')
}
assert.ok(readdirSync(join(root, 'reference/src/game')).length >= 6)
const sfxDir = join(root, 'reference/public/sfx')
const sfxFiles = readdirSync(sfxDir).filter(f => f.endsWith('.ogg'))
assert.equal(sfxFiles.length, 26, `Expected 26 CC0 .ogg SFX files in reference/public/sfx, got ${sfxFiles.length}`)
for (const f of sfxFiles) assert.ok(bytes(`reference/public/sfx/${f}`).length > 0, `Empty SFX file: ${f}`)
console.log('[PASS] A01 required files, both projects, 26 CC0 SFX and byte-identical shared assets')

const licenses = read('LICENSES.md')
assert.ok(licenses.includes(read('LICENSE').trim()), 'LICENSES.md must include full LICENSE text')
const sources = read('RIGHTS_AND_PROVENANCE.md')
for (const word of ['AI', '训练', '评测', '改写', '加工', 'MIT', 'CC0', 'kenney.nl']) assert.ok(sources.includes(word), `Missing keyword in RIGHTS_AND_PROVENANCE.md: ${word}`)
for (const word of ['CC0', 'kenney.nl']) assert.ok(licenses.includes(word), `Missing keyword in LICENSES.md: ${word}`)
const expected = new Map()
for (const dir of ['starter', 'reference', 'verify']) {
  const lock = json(`${dir}/package-lock.json`)
  assert.equal(lock.lockfileVersion, 3, `${dir}/package-lock.json must be lockfileVersion 3`)
  for (const [path, p] of Object.entries(lock.packages)) {
    if (!path) continue
    const name = path.split('node_modules/').at(-1)
    const key = `${name}@${p.version}`
    assert.ok(p.integrity && p.resolved?.startsWith('https://registry.npmjs.org/'), `Invalid lock entry: ${key}`)
    assert.ok(['MIT', 'Apache-2.0', 'ISC', 'BSD-3-Clause'].includes(p.license), `Disallowed license for ${key}: ${p.license}`)
    if (!expected.has(key)) expected.set(key, { name, ...p, dirs: [] })
    const item = expected.get(key)
    for (const k of ['integrity', 'resolved', 'license']) assert.equal(item[k], p[k], `${key} mismatch on ${k}`)
    item.dirs.push(dir)
  }
}
for (const [key, p] of expected) {
  const row = '| ' + [p.name, p.version, p.license, p.dirs.join(' / '), `[npm](${p.resolved})`].join(' | ') + ' |'
  assert.ok(licenses.includes(row), `Missing license row for ${key}: ${row}`)
}
assert.equal(licenses.split('\n').filter(line => line.includes('[npm](')).length, expected.size)
console.log(`[PASS] A02 MIT and ${expected.size} locked package versions with SPDX, source and integrity`)

const rubric = json('rubric/RUBRIC.json')
const matrix = read('rubric/TRACEABILITY_MATRIX.md')
const prompt = read('prompt/REQUIREMENTS.md')
const tests = read('verify/combat_sim.test.mjs') + read('verify/run_e2e.mjs')
const definitions = new Set([...tests.matchAll(/(?:test|check|log)\('([EP]\d\d)/g)].map(m => m[1]))
assert.equal(definitions.size, 36, `Expected 36 test IDs (P01-P18, E00-E17), got ${definitions.size}`)
assert.equal(rubric.items.length, 24, 'RUBRIC.json must have 24 binary items')
assert.equal(new Set(rubric.items.map(b => b.id)).size, 24)
assert.equal(rubric.items.reduce((sum, b) => sum + b.points, 0), 100, 'RUBRIC points must sum to 100')
for (let n = 1; n <= 12; n++) {
  const id = 'R' + n
  const row = matrix.split('\n').find(line => line.startsWith(`| ${id} |`))
  assert.ok(row && prompt.includes(`## ${id}　`), `Missing ${id}`)
  const items = rubric.items.filter(b => b.requirement === id)
  assert.ok(items.length >= 1, `No rubric items for ${id}`)
  for (const b of items) {
    assert.ok(row.includes(b.id) && b.criterion && b.method && b.checks.length > 0, `Incomplete rubric ${b.id}`)
    for (const c of b.checks) {
      assert.ok(definitions.has(c) || /^A0[1-5]$/.test(c), `Unknown check ID ${c} in ${b.id}`)
      assert.ok(row.includes(c), `${c} missing from ${id} row in TRACEABILITY_MATRIX.md`)
    }
  }
}
for (const c of definitions) assert.ok(rubric.items.some(b => b.checks.includes(c)), `Unmapped test ID ${c}`)
console.log('[PASS] A03 12 requirements, 24 binary items, 100 points and 36 executable IDs')

const ref = json('verify/reports/ref_report.json')
const base = json('verify/reports/starter_report.json')
for (const r of [ref, base]) {
  assert.deepEqual(r.consoleErrors, [])
  assert.deepEqual(r.pageErrors, [])
  assert.deepEqual(r.externalRequests, [])
}
assert.equal(ref.status, 'PASS')
assert.equal(ref.target, 'reference')
assert.equal(ref.assertions.length, 18)
assert.ok(ref.assertions.every(a => a.status === 'PASS'))
for (let i = 0; i < 18; i++) assert.equal(ref.assertions[i].id, 'E' + String(i).padStart(2, '0'))
assert.equal(base.target, 'starter')
assert.equal(base.status, 'FAIL')
assert.deepEqual(base.assertions.map(a => `${a.id}/${a.status}`), ['E00/PASS', 'E01/FAIL', 'E17/PASS'])
assert.equal(base.screenshots.length, 0)
assert.deepEqual(
  ref.screenshots.map(s => s.file),
  ['01_menu_select', '02_combat_clash', '03_super_hitbox', '04_match_settlement'].map(n => `screenshots/${n}.png`),
)
for (const image of ref.screenshots) {
  const png = bytes(`verify/reports/${image.file}`)
  assert.equal(createHash('sha256').update(png).digest('hex'), image.sha256)
  assert.equal(png.readUInt32BE(0), 0x89504e47)
  assert.equal(png.readUInt32BE(16), 1600)
  assert.equal(png.readUInt32BE(20), 900)
  assert.equal(png.length, image.bytes)
}
console.log('[PASS] A04 reference PASS (18/18), starter fails only E01, four 1600x900 PNG hashes match')

const ignored = new Set(['.git', 'node_modules', 'dist', 'dist-sim', '.scratch', '.vite', '.cache'])
function walk(dir = '') {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap(entry => {
    if (ignored.has(entry.name)) return []
    const name = dir ? `${dir}/${entry.name}` : entry.name
    return entry.isDirectory() ? walk(name) : [name]
  })
}
const files = existsSync(join(root, '.git'))
  ? execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, windowsHide: true })
      .toString().split('\0').filter(Boolean)
  : walk()
for (const name of files) {
  assert.ok(!name.split('/').some(part => ignored.has(part) || /^\.env/.test(part)), `Forbidden file tracked: ${name}`)
  if (/\.(png|ogg)$/i.test(name)) continue
  const src = read(name)
  assert.doesNotMatch(
    src,
    /-----BEGIN (?:OPENSSH |RSA )?PRIVATE KEY-----|gh[pousr]_[\w]{28,}|github_pat_[\w]{60,}|sk-[a-zA-Z0-9_-]{40,}|[A-Z]:[\\/]Users[\\/][^\s/\\]+/i,
    `Secret or local user path leaked in ${name}`,
  )
  if (name.endsWith('.md')) {
    for (const [, link] of src.matchAll(/\]\(([^)]+)\)/g)) {
      if (link.startsWith('https://') || link.startsWith('http://') || link.startsWith('#')) continue
      const file = join(root, name, '..', link.split('#')[0])
      assert.ok(existsSync(file), `Broken link in ${name} -> ${link}`)
    }
  }
}
console.log('[PASS] A05 local document links, zero tracked output trees, zero secrets or local user paths')
