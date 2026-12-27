# 运行与复现环境说明（ENV）

## 1. 基线工具链

| 组成 | 本机实测 / 推荐版本 |
|---|---|
| Node.js / npm | `v24.22.1` / `11.19.1`（`engines`: `^20.19.0 \|\| >=22.12.0`，三份 `package-lock.json` 均为 `lockfileVersion: 3`） |
| 核心依赖 | `three@0.188.0`、`@types/three@0.188.0`、`typescript@5.9.3`、`vite@7.3.8` |
| 浏览器自动化 | `playwright@1.66.1`（自动检测本机 Chrome / Edge / Playwright Chromium） |
| 显示要求 | WebGL2，推荐 `1600×900` 或 `1280×720`（另已测 `1024×768` 响应式窗口与 `DPR=3` 降级） |
| 网络要求 | 运行期与 E2E 全程 **零外网请求**，无需 API 密钥或远程资源；仅首次 `npm ci` 需 npm registry 或预热缓存 |

## 2. 干净克隆 5 步复现命令

在全新的空目录克隆仓库后，可按以下 5 步独立验证（或直接运行根目录 `node verify/reproduce.mjs` 一键串行执行）：

~~~sh
# 1. 参考工程安装与全量构建（含 tsc + dist-sim + Vite）
cd reference && npm ci && npm run build && cd ..

# 2. 起始基线安装与构建
cd starter && npm ci && npm run build && cd ..

# 3. 确定性战斗核心单测（18/18 PASS，退出 0）
cd verify && npm ci && node --test combat_sim.test.mjs

# 4. 参考成品 E2E（18/18 PASS + 4 张 1600x900 PNG，退出 0）
node run_e2e.mjs --target ../reference --out reports/ref_report.json

# 5. 起始工程负向基线 E2E（仅 E01 失败，预期退出 1）& 合规审计
node run_e2e.mjs --target ../starter --out reports/starter_report.json
node check_package.mjs
~~~

## 3. 无头 SwiftShader WebGL2 启动参数

`verify/browser.mjs` 自动为无独显环境附加以下安全参数，并拦截所有外域 HTTP 请求：

~~~text
--use-gl=angle --use-angle=swiftshader --enable-webgl --enable-unsafe-swiftshader --ignore-gpu-blocklist --disable-background-timer-throttling
~~~

若需显式指定浏览器可执行文件，可设置环境变量 `BROWSER_PATH`。离线环境下可使用 `node verify/reproduce.mjs --offline`（采用 `npm ci --offline --no-audit`）。
