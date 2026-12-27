import { mkdir, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { parseArgs, isDeepStrictEqual } from 'node:util'
import { createHash } from 'node:crypto'
import { launch, serve, flags } from './browser.mjs'
import { pixels, stats, changed } from './pixels.mjs'

const { values } = parseArgs({
  options: {
    target: { type: 'string', default: '../reference' },
    out: { type: 'string', default: 'reports/ref_report.json' },
  },
})

const target = resolve(values.target)
const output = resolve(values.out)
const report = {
  target: basename(target),
  status: 'FAIL',
  started: new Date().toISOString(),
  node: process.version,
  flags,
  viewport: { width: 1600, height: 900 },
  clock: 'Playwright fixed clock + real-time fallback',
  assertions: [],
  screenshots: [],
  consoleErrors: [],
  pageErrors: [],
  externalRequests: [],
}

function log(id, name, pass, data = {}) {
  const status = pass ? 'PASS' : 'FAIL'
  report.assertions.push({ id, name, status, data })
  console.log(`[${status}] ${id} ${name}`)
}

function check(id, name, pass, data = {}) {
  log(id, name, pass, data)
  if (!pass) throw new Error(`${id} ${name}`)
}

const read = page => page.evaluate(() => window.__FIGHTER_DEBUG__?.getState())
const visible = (page, id) => page.locator('#' + id).isVisible()

let browser
let server

async function watch(page) {
  page.setDefaultTimeout(20000)
  page.on('console', msg => { if (msg.type() === 'error') report.consoleErrors.push(msg.text()) })
  page.on('pageerror', err => report.pageErrors.push(err.message))
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.protocol.startsWith('http') && url.origin !== server.url) {
      report.externalRequests.push(url.origin)
      return route.abort()
    }
    return route.continue()
  })
}

async function shot(page, name) {
  const path = join(dirname(output), 'screenshots', name + '.png')
  await mkdir(dirname(path), { recursive: true })
  const image = await page.screenshot({ path, type: 'png', timeout: 30000 })
  report.screenshots.push({
    file: `screenshots/${name}.png`,
    width: image.readUInt32BE(16),
    height: image.readUInt32BE(20),
    bytes: image.length,
    sha256: createHash('sha256').update(image).digest('hex'),
  })
}

async function drive(page) {
  await watch(page)
  const date = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: date })
  await page.clock.pauseAt(new Date(+date + 10000))
  const advance = async ms => {
    while (ms > 100) {
      await page.clock.fastForward(100)
      ms -= 100
    }
    if (ms > 0) await page.clock.fastForward(ms)
  }

  await page.goto(server.url, { waitUntil: 'load', timeout: 60000 })
  await advance(250)

  const probe = await page.evaluate(() => {
    const api = window.__FIGHTER_DEBUG__
    const desc = Object.getOwnPropertyDescriptor(window, '__FIGHTER_DEBUG__')
    const canvas = document.querySelector('canvas')
    const gl = canvas?.getContext('webgl2')
    const debug = gl?.getExtension('WEBGL_debug_renderer_info')
    return {
      webgl: !!gl,
      renderer: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
      width: canvas?.width || 0,
      height: canvas?.height || 0,
      readOnly: !!api && !!desc && !desc.writable && !desc.configurable &&
        Object.isFrozen(api) && Object.keys(api).join() === 'getState' &&
        typeof api.getState === 'function' && Object.isFrozen(api.getState()),
      menuPhase: api?.getState()?.phase === 'menu',
    }
  })

  check('E00', 'WebGL2 canvas is mounted', probe.webgl && probe.width > 0 && probe.height > 0, probe)
  check('E01', 'read-only getState() and interactive menu', probe.readOnly && probe.menuPhase && await visible(page, 'start'), probe)

  const idsUnique = await page.evaluate(() => {
    const ids = Array.from(document.querySelectorAll('[id]'), el => el.id)
    return new Set(ids).size === ids.length
  })
  const menuStats = stats(await pixels(page))
  check('E02', 'nonblack high-entropy 3D menu frame and unique DOM ids',
    idsUnique && menuStats.mean > 18 && menuStats.variance > 350 && menuStats.entropy > 4.0 && menuStats.nonblack > 0.70,
    menuStats)
  await shot(page, '01_menu_select')

  // E03: Character selection toggle, M mute, Q quality.
  await page.click('#select-p1-striker')
  await advance(150)
  const switched = await read(page)
  await page.click('#select-p1-vanguard')
  await page.keyboard.press('m')
  const muted = await read(page)
  await page.keyboard.press('m')
  await page.keyboard.press('q')
  const lowQ = await read(page)
  await page.keyboard.press('q')
  const highQ = await read(page)
  check('E03', 'character select toggle, M mute/unmute, Q quality clamp',
    switched.p1.id === 'striker' && highQ.p1.id === 'vanguard' &&
    muted.muted && !highQ.muted && !lowQ.highQuality && highQ.highQuality && highQ.pixelRatio <= 2,
    { pixelRatio: highQ.pixelRatio, lowQRatio: lowQ.pixelRatio })

  // E04: Start duel -> round_intro -> fighting.
  await page.click('#start')
  await advance(200)
  const intro = await read(page)
  await advance(1500)
  const fight = await read(page)
  check('E04', 'start enters round_intro (locked) then fighting',
    intro.phase === 'round_intro' && fight.phase === 'fighting' && fight.timerFrames < 3600,
    { introPhase: intro.phase, fightPhase: fight.phase, timer: fight.timerSeconds })

  // E05: Keyboard movement updates pose/coords and 3D pixels.
  const frameA = await pixels(page)
  const beforeMove = await read(page)
  await page.keyboard.down('d')
  await advance(550)
  await page.keyboard.up('d')
  await page.keyboard.press('Shift')
  await advance(120)
  const afterMove = await read(page)
  const frameB = await pixels(page)
  const motion = changed(frameA, frameB)
  check('E05', 'keyboard movement and dash move fighter with 3D motion',
    afterMove.p1.x > beforeMove.p1.x + 0.5 && motion > 0.04,
    { dx: Number((afterMove.p1.x - beforeMove.p1.x).toFixed(3)), motion: Number(motion.toFixed(4)) })

  // Helper to close distance and land attacks until target condition.
  const stepToward = async (s, dist = 1.65) => {
    const dx = s.p2.x - s.p1.x
    const moveKey = dx > 0 ? 'd' : 'a'
    const backKey = dx > 0 ? 'a' : 'd'
    if (Math.abs(dx) > dist) {
      await page.keyboard.down(moveKey)
      await advance(180)
      await page.keyboard.up(moveKey)
    } else if (Math.abs(dx) < 0.85) {
      await page.keyboard.down(backKey)
      await advance(100)
      await page.keyboard.up(backKey)
    }
  }

  // E06: Land clean hits on AI opponent -> capture dramatic mid-impact 02_combat_clash.png.
  let clashCaptured = false
  let s = await read(page)
  const initialP2Hp = s.p2.hp
  for (let i = 0; i < 90 && !clashCaptured; i++) {
    if (s.phase !== 'fighting') {
      await advance(250)
      s = await read(page)
      continue
    }
    await stepToward(s, 1.50)
    const key = i % 3 === 0 ? 'j' : i % 3 === 1 ? 'l' : 'k'
    await page.keyboard.down(key)
    for (let step = 0; step < 5; step++) {
      await advance(45)
      s = await read(page)
      if (!clashCaptured && s.p2.hp < initialP2Hp && (s.hitstopFrames > 0 || s.p2.hitFlashFrames > 0)) {
        await shot(page, '02_combat_clash')
        clashCaptured = true
        break
      }
    }
    await page.keyboard.up(key)
    if (clashCaptured) break
    if (s.p2.hp < initialP2Hp && s.phase === 'fighting') {
      await shot(page, '02_combat_clash')
      clashCaptured = true
      break
    }
    await advance(80)
    s = await read(page)
  }
  if (!clashCaptured) await shot(page, '02_combat_clash')
  check('E06', 'keyboard attacks land on AI opponent and reduce HP',
    s.hitsLanded >= 1 && s.p2.hp < s.p2.maxHp,
    { hits: s.hitsLanded, p2Hp: s.p2.hp, p2MaxHp: s.p2.maxHp })

  // E07: Hold Back to defend incoming AI strike.
  s = await read(page)
  for (let i = 0; i < 90 && s.blocksLanded === 0 && s.phase === 'fighting'; i++) {
    const backKey = s.p1.facing === 1 ? 'a' : 'd'
    const downGuard = i % 3 === 0
    await page.keyboard.down(backKey)
    if (downGuard) await page.keyboard.down('s')
    await advance(160)
    if (downGuard) await page.keyboard.up('s')
    await page.keyboard.up(backKey)
    s = await read(page)
  }
  check('E07', 'holding back defends against incoming AI strikes',
    s.blocksLanded >= 1,
    { blocksLanded: s.blocksLanded, p1Hp: s.p1.hp })

  // E08: Cancel-chain combo (J -> K) lands >= 2 hits.
  s = await read(page)
  for (let i = 0; i < 50 && s.maxCombo < 2 && s.phase === 'fighting'; i++) {
    await stepToward(s, 1.45)
    await page.keyboard.down('j')
    await advance(130)
    await page.keyboard.up('j')
    await page.keyboard.down('k')
    await advance(180)
    await page.keyboard.up('k')
    await advance(220)
    s = await read(page)
  }
  check('E08', 'cancel-chain J->K achieves multi-hit combo',
    s.maxCombo >= 2,
    { maxCombo: s.maxCombo, p1MaxCombo: s.p1MaxCombo, p2MaxCombo: s.p2MaxCombo })

  // E09: Toggle live 3D Hitbox/Hurtbox debug overlay.
  await page.keyboard.press('h')
  await advance(100)
  const hbOn = await read(page)
  await page.keyboard.press('h')
  await advance(100)
  const hbOff = await read(page)
  check('E09', 'H key toggles live 3D Hurtbox/Hitbox overlay',
    hbOn.hitboxesVisible && !hbOff.hitboxesVisible && hbOn.p1.hurtbox.maxX > hbOn.p1.hurtbox.minX,
    { hurtbox: hbOn.p1.hurtbox })

  // E10: Build Super Meter to 100 and unleash Super Overdrive with Hitbox overlay ON -> 03_super_hitbox.png.
  await page.keyboard.press('h')
  await advance(80)
  let superShotTaken = false
  let fallbackHitboxShot = false
  s = await read(page)
  const supersBefore = s.supersUsed
  for (let i = 0; i < 160 && !superShotTaken; i++) {
    if (s.phase !== 'fighting') {
      await advance(260)
      s = await read(page)
      continue
    }
    if (s.p1.superMeter >= 100) {
      await stepToward(s, 2.2)
      await page.keyboard.down('u')
      // Step in small increments to capture active Super Hitbox + Hurtboxes + Overdrive pillar.
      for (let st = 0; st < 14; st++) {
        await advance(40)
        s = await read(page)
        if (!superShotTaken && s.hitboxesVisible && (s.p1.hitbox || s.p2.hitbox || s.superFlashFrames > 0)) {
          await shot(page, '03_super_hitbox')
          superShotTaken = true
          break
        }
      }
      await page.keyboard.up('u')
      if (superShotTaken) {
        await advance(160)
        s = await read(page)
        break
      }
      await advance(160)
      s = await read(page)
      continue
    }
    // Trade/strike aggressively to build meter while capturing any live hitbox frame as backup.
    await stepToward(s, 1.45)
    await page.keyboard.down(i % 2 === 0 ? 'j' : 'l')
    for (let st = 0; st < 5; st++) {
      await advance(40)
      s = await read(page)
      if (!superShotTaken && s.hitboxesVisible && s.supersUsed > supersBefore && (s.p1.hitbox || s.p2.hitbox || s.superFlashFrames > 0)) {
        await shot(page, '03_super_hitbox')
        superShotTaken = true
        break
      }
      if (!fallbackHitboxShot && s.hitboxesVisible && (s.p1.hitbox || s.p2.hitbox)) {
        fallbackHitboxShot = true
      }
    }
    await page.keyboard.up(i % 2 === 0 ? 'j' : 'l')
    if (superShotTaken) break
    await advance(100)
    s = await read(page)
  }
  if (!superShotTaken) await shot(page, '03_super_hitbox')
  check('E10', 'Super Overdrive activates at 100 meter with Hitbox overlay visible',
    s.supersUsed > supersBefore && s.hitboxesVisible,
    { supersBefore, supersUsed: s.supersUsed, p1Meter: s.p1.superMeter, p2Meter: s.p2.superMeter, fallbackHitboxShot })
  await page.keyboard.press('h')

  // E11: Pause freezes entire snapshot cleanly across 1.2s of held inputs.
  while ((await read(page)).phase !== 'fighting') await advance(200)
  await page.keyboard.press('Escape')
  await advance(100)
  const paused = await read(page)
  await page.keyboard.down('d')
  await page.keyboard.down('k')
  await advance(1200)
  const frozen = await read(page)
  await page.keyboard.up('d')
  await page.keyboard.up('k')
  await page.keyboard.press('Escape')
  await advance(200)
  const resumed = await read(page)
  check('E11', 'Esc pause freezes full match snapshot and resumes cleanly',
    paused.paused && isDeepStrictEqual({ ...paused, frames: 0 }, { ...frozen, frames: 0 }) && !resumed.paused,
    { timerPaused: paused.timerSeconds, timerFrozen: frozen.timerSeconds })

  // E12: Play through full BO3 until match_over settlement -> 04_match_settlement.png.
  s = await read(page)
  for (let i = 0; i < 360 && s.phase !== 'match_over'; i++) {
    if (s.phase === 'round_intro' || s.phase === 'round_over') {
      await advance(350)
      s = await read(page)
      continue
    }
    await stepToward(s, 1.45)
    if (s.p1.superMeter >= 100) {
      await page.keyboard.down('u')
      await advance(180)
      await page.keyboard.up('u')
    } else {
      const atk = i % 3 === 0 ? 'j' : i % 3 === 1 ? 'k' : 'l'
      await page.keyboard.down(atk)
      await advance(150)
      await page.keyboard.up(atk)
    }
    await advance(110)
    s = await read(page)
  }
  await advance(200)
  await shot(page, '04_match_settlement')
  check('E12', 'BO3 match completes to match_over settlement overlay',
    s.phase === 'match_over' && (s.p1Wins === 2 || s.p2Wins === 2) && await visible(page, 'again'),
    { p1Wins: s.p1Wins, p2Wins: s.p2Wins, winner: s.winnerSlot, rounds: s.roundHistory.length })

  // E13: Rematch via Enter resets BO3 cleanly.
  await page.keyboard.press('Enter')
  await advance(200)
  const rematch = await read(page)
  check('E13', 'Enter restarts clean BO3 rematch',
    rematch.phase === 'round_intro' && rematch.p1Wins === 0 && rematch.p2Wins === 0 && rematch.round === 1,
    { phase: rematch.phase, round: rematch.round })

  // E14: Responsive 1024x768 layout sanity check (HUD elements inside bounds, no overlap).
  await page.setViewportSize({ width: 1024, height: 768 })
  await advance(1700)
  const layout = await page.evaluate(() => {
    const ids = ['p1-hp', 'timer', 'p2-hp', 'p1-super', 'p2-super', 'hitbox-badge']
    const boxes = ids.map(id => {
      const r = document.getElementById(id).getBoundingClientRect()
      return { id, left: r.left, right: r.right, top: r.top, bottom: r.bottom }
    })
    const inBounds = boxes.every(b => b.left >= -2 && b.top >= -2 && b.right <= 1026 && b.bottom <= 770)
    const p1 = boxes.find(b => b.id === 'p1-hp')
    const tm = boxes.find(b => b.id === 'timer')
    const p2 = boxes.find(b => b.id === 'p2-hp')
    const noOverlap = p1.right < tm.left && tm.right < p2.left
    return { inBounds, noOverlap, boxes }
  })
  check('E14', '1024x768 responsive HUD fits viewport without HP/timer overlap',
    layout.inBounds && layout.noOverlap,
    layout)
}

async function fallback(page) {
  await watch(page)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', { value: undefined })
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Storage disabled for test', 'SecurityError') },
    })
  })
  await page.goto(server.url, { waitUntil: 'load', timeout: 60000 })
  await page.waitForFunction(() => window.__FIGHTER_DEBUG__?.getState().frames >= 2)
  const start = await read(page)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.__FIGHTER_DEBUG__.getState().phase === 'fighting', null, { timeout: 15000 })
  const x0 = (await read(page)).p1.x
  await page.keyboard.down('d')
  await page.waitForTimeout(450)
  await page.keyboard.up('d')
  const end = await read(page)
  check('E15', 'wall-clock fallback with Audio/Storage denied and DPR 3 clamped <= 2',
    end.phase === 'fighting' && end.p1.x > x0 && end.audio === 'silent' && start.pixelRatio <= 2 && end.pixelRatio <= 2,
    { dpr: [start.pixelRatio, end.pixelRatio], dx: Number((end.p1.x - x0).toFixed(3)), audio: end.audio })
}

try {
  await mkdir(dirname(output), { recursive: true })
  server = await serve(target)
  const launchRes = await launch()
  browser = launchRes.browser
  report.browser = `${launchRes.name} ${browser.version()}`
  console.log(`Testing ${report.target} with ${report.browser}`)

  const primary = await browser.newPage({ viewport: report.viewport, deviceScaleFactor: 1 })
  await drive(primary)
  await primary.close()

  const compat = await browser.newPage({ viewport: { width: 640, height: 400 }, deviceScaleFactor: 3 })
  await fallback(compat)
  await compat.close()

  check('E16', 'four 1600x900 high-resolution PNG screenshots verified',
    report.screenshots.length === 4 &&
    report.screenshots.every(s => s.width === 1600 && s.height === 900 && s.bytes > 80000),
    { count: report.screenshots.length, files: report.screenshots.map(s => s.file) })
} catch (e) {
  report.error = e.message
  console.error('Stopped: ' + e.message)
} finally {
  for (const r of [browser, server]) {
    try { await r?.close() }
    catch (e) { report.error = 'Cleanup: ' + e.message }
  }
  log('E17', 'zero console.error, pageerror and external requests',
    report.consoleErrors.length === 0 && report.pageErrors.length === 0 && report.externalRequests.length === 0,
    { consoleErrors: report.consoleErrors.length, pageErrors: report.pageErrors.length, external: report.externalRequests.length })
  const passed = report.assertions.filter(a => a.status === 'PASS').length
  if (!report.error && passed === 18 && passed === report.assertions.length) report.status = 'PASS'
  report.finished = new Date().toISOString()
  await writeFile(output, JSON.stringify(report, null, 2) + '\n')
  console.log(`${report.status} ${passed}/${report.assertions.length} checks passed, ${report.screenshots.length} screenshots, ${values.out}`)
  if (report.status !== 'PASS') process.exitCode = 1
}
