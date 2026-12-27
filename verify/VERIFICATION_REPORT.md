# 本机验证实录（VERIFICATION_REPORT）

本次验证由根目录执行 `node verify/reproduce.mjs --record` 自动采集，所有子目录均相对检出根目录。

- 运行前 `reference/`、`starter/`、`verify/` 均无残留 `node_modules/`、`dist/`、`dist-sim/`：**是**。
- 浏览器：Chrome 159.0.8154.113。
- WebGL2 渲染器：ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)。
- 启动参数：`--use-gl=angle --use-angle=swiftshader --enable-webgl --enable-unsafe-swiftshader --ignore-gpu-blocklist --disable-background-timer-throttling`。
- 参考成品：**PASS**（18/18 断言全绿，4 张 1600×900 PNG，零 console/page/external 错误）。
- 起始基线：**FAIL**（仅 E01 失败，退出码 1 符合预期，零 console/page/external 错误）。

完整断言数据见 [ref_report.json](reports/ref_report.json) 与 [starter_report.json](reports/starter_report.json)。

## 原始终端输出

### 01 · .

~~~text
$ node -v
v24.22.1
~~~

退出码 `0`，预期 `0`。

### 02 · .

~~~text
$ npm -v
11.19.1
~~~

退出码 `0`，预期 `0`。

### 03 · .

~~~text
$ node -p "[require('os').version(),require('os').release(),process.arch].join(' ')"
Windows 10 Pro 10.0.19045 x64
~~~

退出码 `0`，预期 `0`。

### 04 · .

~~~text
$ git rev-parse HEAD
b88d43868ca2d37ad7864b1c41272647e0ba9dfb
~~~

退出码 `0`，预期 `0`。

### 05 · .

~~~text
$ git status --porcelain

~~~

退出码 `0`，预期 `0`。

### 06 · reference

~~~text
$ npm ci --no-audit

added 23 packages in 3s

5 packages are looking for funding
  run `npm fund` for details
npm warn install-scripts 1 package has install scripts not yet covered by allowScripts:
npm warn install-scripts   esbuild@0.28.2 (postinstall: node install.js)
npm warn install-scripts
npm warn install-scripts Run `npm install-scripts ls` to review, or `npm install-scripts approve <pkg>` to allow.
~~~

退出码 `0`，预期 `0`。

### 07 · reference

~~~text
$ npm run build

> cyberclash-25d-reference@1.0.0 build
> tsc --noEmit && tsc -p tsconfig.sim.json && vite build

[36mvite v7.3.8 [32mbuilding client environment for production...[36m[39m
transforming...
[32m✓[39m 19 modules transformed.
rendering chunks...
computing gzip size...
[2mdist/[22m[32mTHIRD_PARTY.md               [39m[1m[2m  1.19 kB[22m[1m[22m
[2mdist/[22m[32mindex.html                   [39m[1m[2m  7.08 kB[22m[1m[22m[2m │ gzip:  2.02 kB[22m
[2mdist/[22m[35massets/index-CoCKUfFm.css    [39m[1m[2m  9.61 kB[22m[1m[22m[2m │ gzip:  2.84 kB[22m
[2mdist/[22m[36massets/index-VypCvWmw.js     [39m[1m[2m 87.26 kB[22m[1m[22m[2m │ gzip: 26.07 kB[22m
[2mdist/[22m[36massets/geometry-IvsH33wW.js  [39m[1m[2m205.36 kB[22m[1m[22m[2m │ gzip: 56.25 kB[22m
[2mdist/[22m[36massets/renderer-BhgfYUzz.js  [39m[1m[2m366.57 kB[22m[1m[22m[2m │ gzip: 89.13 kB[22m
[32m✓ built in 1.25s[39m
~~~

退出码 `0`，预期 `0`。

### 08 · starter

~~~text
$ npm ci --no-audit

added 23 packages in 2s

5 packages are looking for funding
  run `npm fund` for details
npm warn install-scripts 1 package has install scripts not yet covered by allowScripts:
npm warn install-scripts   esbuild@0.28.2 (postinstall: node install.js)
npm warn install-scripts
npm warn install-scripts Run `npm install-scripts ls` to review, or `npm install-scripts approve <pkg>` to allow.
~~~

退出码 `0`，预期 `0`。

### 09 · starter

~~~text
$ npm run build

> cyberclash-25d-starter@1.0.0 build
> tsc --noEmit && vite build

[36mvite v7.3.8 [32mbuilding client environment for production...[36m[39m
transforming...
[32m✓[39m 8 modules transformed.
rendering chunks...
computing gzip size...
[2mdist/[22m[32mindex.html                [39m[1m[2m  1.02 kB[22m[1m[22m[2m │ gzip:   0.63 kB[22m
[2mdist/[22m[32mTHIRD_PARTY.md            [39m[1m[2m  1.19 kB[22m[1m[22m
[2mdist/[22m[36massets/index-jKGUs00O.js  [39m[1m[33m529.81 kB[39m[22m[2m │ gzip: 131.59 kB[22m
[33m
(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.[39m
[32m✓ built in 804ms[39m
~~~

退出码 `0`，预期 `0`。

### 10 · verify

~~~text
$ npm ci --no-audit

added 2 packages in 547ms
~~~

退出码 `0`，预期 `0`。

### 11 · verify

~~~text
$ node --test combat_sim.test.mjs
✔ P01 shared arena-config and frame-data schema integrity (1.6315ms)
✔ P02 exact startup/active/recovery frame counts for all moves (2.3206ms)
✔ P03 walk, crouch hurtbox compression, jump arc, dash burst and cooldown (0.6892ms)
✔ P04 arena wall clamping, pushbox separation, and jump-over auto-facing swap (0.8945ms)
✔ P05 AABB hitbox/hurtbox collision hits on active frame and whiffs out of range (1.3056ms)
✔ P06 standing guard blocks high/mid attacks with chip damage and blockstun (0.3948ms)
✔ P07 low attack breaks standing guard and crouch guard blocks low attack (0.7919ms)
✔ P08 aerial overhead breaks crouch guard and standing guard blocks overhead (1.3177ms)
✔ P09 hitstop freezes round timer and fighter positions cleanly (0.2369ms)
✔ P10 cancel-chain combo increments count and applies exact damage scaling (0.4851ms)
✔ P11 corner pushback transfers recoil to attacker without wall clipping (0.6242ms)
✔ P12 super meter clamps to [0, 100] and blocks special below 100 (0.2631ms)
✔ P13 super overdrive spends 100 meter, triggers superFlash, and can chip-KO (0.5424ms)
✔ P14 round intro locks inputs and round timeout picks higher HP ratio winner (2.8552ms)
✔ P15 BO3 match completes at 2 wins and restarts cleanly (0.2998ms)
✔ P16 pause freezes all match and fighter state while ignoring inputs (0.2188ms)
✔ P17 reactive AI approaches, attacks, guards, and fires super at 100 meter (1.0446ms)
✔ P18 bit-exact determinism across two independent full match replays (2.7918ms)
ℹ tests 18
ℹ suites 0
ℹ pass 18
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 117.5213
~~~

退出码 `0`，预期 `0`。

### 12 · verify

~~~text
$ node run_e2e.mjs --target ../reference --out reports/ref_report.json
Testing reference with Chrome 159.0.8154.113
[PASS] E00 WebGL2 canvas is mounted
[PASS] E01 read-only getState() and interactive menu
[PASS] E02 nonblack high-entropy 3D menu frame and unique DOM ids
[PASS] E03 character select toggle, M mute/unmute, Q quality clamp
[PASS] E04 start enters round_intro (locked) then fighting
[PASS] E05 keyboard movement and dash move fighter with 3D motion
[PASS] E06 keyboard attacks land on AI opponent and reduce HP
[PASS] E07 holding back defends against incoming AI strikes
[PASS] E08 cancel-chain J->K achieves multi-hit combo
[PASS] E09 H key toggles live 3D Hurtbox/Hitbox overlay
[PASS] E10 Super Overdrive activates at 100 meter with Hitbox overlay visible
[PASS] E11 Esc pause freezes full match snapshot and resumes cleanly
[PASS] E12 BO3 match completes to match_over settlement overlay
[PASS] E13 Enter restarts clean BO3 rematch
[PASS] E14 1024x768 responsive HUD fits viewport without HP/timer overlap
[PASS] E15 wall-clock fallback with Audio/Storage denied and DPR 3 clamped <= 2
[PASS] E16 four 1600x900 high-resolution PNG screenshots verified
[PASS] E17 zero console.error, pageerror and external requests
PASS 18/18 checks passed, 4 screenshots, reports/ref_report.json
~~~

退出码 `0`，预期 `0`。

### 13 · verify

~~~text
$ node run_e2e.mjs --target ../starter --out reports/starter_report.json
Testing starter with Chrome 159.0.8154.113
[PASS] E00 WebGL2 canvas is mounted
Stopped: E01 read-only getState() and interactive menu
[FAIL] E01 read-only getState() and interactive menu
[PASS] E17 zero console.error, pageerror and external requests
FAIL 2/3 checks passed, 0 screenshots, reports/starter_report.json
~~~

退出码 `1`，预期 `1`。

### 14 · verify

~~~text
$ node check_package.mjs
[PASS] A01 required files, both projects, 26 CC0 SFX and byte-identical shared assets
[PASS] A02 MIT and 75 locked package versions with SPDX, source and integrity
[PASS] A03 12 requirements, 24 binary items, 100 points and 36 executable IDs
[PASS] A04 reference PASS (18/18), starter fails only E01, four 1600x900 PNG hashes match
[PASS] A05 local document links, zero tracked output trees, zero secrets or local user paths
~~~

退出码 `0`，预期 `0`。
