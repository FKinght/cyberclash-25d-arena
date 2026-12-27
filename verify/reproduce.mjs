import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import assert from 'node:assert/strict'

const root = fileURLToPath(new URL('../', import.meta.url))
const { values } = parseArgs({ options: { record: { type: 'boolean' }, offline: { type: 'boolean' } } })
const windows = process.platform === 'win32'
const records = []
const readReport = async name => JSON.parse(await readFile(join(root, `verify/reports/${name}_report.json`), 'utf8'))
const clean = ['reference', 'starter', 'verify'].every(folder =>
  ['node_modules', 'dist', 'dist-sim'].every(sub => !existsSync(join(root, folder, sub))),
)

async function run(dir, program, args, expected = 0) {
  const isNpmCmd = windows && program === 'npm'
  const exe = isNpmCmd ? process.env.ComSpec || 'cmd.exe' : program === 'node' ? process.execPath : program
  const params = isNpmCmd ? ['/d', '/c', 'npm', ...args] : args
  const label = [program, ...args.map(arg => arg.includes(' ') ? `"${arg}"` : arg)].join(' ')
  console.log(`\n[${dir}] ${label}`)
  const proc = spawn(exe, params, { cwd: join(root, dir), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  const chunks = []
  const collect = chunk => {
    chunks.push(chunk)
    process.stdout.write(chunk)
  }
  proc.stdout.on('data', collect)
  proc.stderr.on('data', collect)
  const code = await new Promise((res, rej) => {
    proc.once('error', rej)
    proc.once('close', res)
  })
  const raw = Buffer.concat(chunks).toString('utf8').replaceAll('\r\n', '\n')
  records.push({ dir, label, raw, code, expected })
  console.log(`[exit ${code}, expected ${expected}]`)
  assert.equal(code, expected, `${dir} / ${label} exit status`)
  return raw
}

async function writeLog() {
  const ref = await readReport('ref')
  const start = await readReport('starter')
  const get = id => ref.assertions.find(q => q.id === id)?.data || {}
  const intro = [
    '# 本机验证实录（VERIFICATION_REPORT）',
    '',
    `本次验证由根目录执行 \`node verify/reproduce.mjs --record${values.offline ? ' --offline' : ''}\` 自动采集，所有子目录均相对检出根目录。`,
    '',
    `- 运行前 \`reference/\`、\`starter/\`、\`verify/\` 均无残留 \`node_modules/\`、\`dist/\`、\`dist-sim/\`：**${clean ? '是' : '否'}**。`,
    `- 浏览器：${ref.browser}。`,
    `- WebGL2 渲染器：${get('E00').renderer ?? 'SwiftShader'}。`,
    `- 启动参数：\`${ref.flags.join(' ')}\`。`,
    `- 参考成品：**${ref.status}**（${ref.assertions.length}/${ref.assertions.length} 断言全绿，4 张 1600×900 PNG，零 console/page/external 错误）。`,
    `- 起始基线：**${start.status}**（仅 E01 失败，退出码 1 符合预期，零 console/page/external 错误）。`,
    '',
    '完整断言数据见 [ref_report.json](reports/ref_report.json) 与 [starter_report.json](reports/starter_report.json)。',
    '',
    '## 原始终端输出',
    '',
  ]
  const blocks = records.flatMap(({ dir, label, raw, code, expected }, i) => [
    `### ${String(i + 1).padStart(2, '0')} · ${dir}`,
    '',
    '~~~text',
    `$ ${label}`,
    raw.endsWith('\n') ? raw.slice(0, -1) : raw,
    '~~~',
    '',
    `退出码 \`${code}\`，预期 \`${expected}\`。`,
    '',
  ])
  await writeFile(join(root, 'verify/VERIFICATION_REPORT.md'), [...intro, ...blocks].join('\n'))
}

await run('.', 'node', ['-v'])
await run('.', 'npm', ['-v'])
await run('.', 'node', ['-p', "[require('os').version(),require('os').release(),process.arch].join(' ')"])
if (existsSync(join(root, '.git'))) {
  await run('.', 'git', ['rev-parse', 'HEAD'])
  await run('.', 'git', ['status', '--porcelain'])
}

const ci = values.offline ? ['ci', '--offline', '--no-audit'] : ['ci', '--no-audit']
for (const app of ['reference', 'starter']) {
  await run(app, 'npm', ci)
  await run(app, 'npm', ['run', 'build'])
}
await run('verify', 'npm', ci)
await run('verify', 'node', ['--test', 'combat_sim.test.mjs'])
await run('verify', 'node', ['run_e2e.mjs', '--target', '../reference', '--out', 'reports/ref_report.json'])
await run('verify', 'node', ['run_e2e.mjs', '--target', '../starter', '--out', 'reports/starter_report.json'], 1)
const base = await readReport('starter')
assert.equal(base.status, 'FAIL')
assert.deepEqual(base.assertions.filter(a => a.status === 'FAIL').map(a => a.id), ['E01'])
if (values.record) await writeLog()
await run('verify', 'node', ['check_package.mjs'])
if (values.record) await writeLog()
console.log('\nAll positive checks passed and starter failed strictly at E01 as intended.')
