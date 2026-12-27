# 霓虹机甲决斗场 · CyberClash 2.5D Arena

**Three.js 横版格斗开发题 · 专家难度 · ClawHunt #15212**

两名程序化多关节 3D 机甲——**Vanguard（重甲壁垒）** 与 **Striker（疾风刃影）**——在赛博黄昏霓虹擂台上展开 **60Hz 确定性 BO3 对决**。题包完整包含原始需求、三处字节一致共享 JSON 参数、可构建起始骨架、完整参考成品、确定性单测、Playwright 无头 WebGL2 E2E、24 条二元 Rubric、追溯矩阵、开发记录与 MIT 开源/AI 训练授权说明。

![霓虹机甲决斗场主菜单与双机甲选人画面](verify/reports/screenshots/01_menu_select.png)

## 立即开玩

~~~sh
npm --prefix reference ci && npm --prefix reference run dev
~~~

打开终端输出的本机回环地址，选择机甲或直接点击 **开始决斗（Enter）**。使用 **A/D** 移动与背向防御、**S** 下蹲/蹲防、**W** 跳跃、**Shift** 冲刺、**J/K/L** 轻/重/下段攻击、**U/Space** 必杀技、**H** 实时 3D 判定框调试、**Esc** 暂停、**M** 静音、**Q** 画质切换。

| 激战交锋与火花特效 | 必杀超载与实时判定框 | BO3 整场结算 |
|---|---|---|
| [![战斗交锋](verify/reports/screenshots/02_combat_clash.png)](verify/reports/screenshots/02_combat_clash.png) | [![必杀与判定框](verify/reports/screenshots/03_super_hitbox.png)](verify/reports/screenshots/03_super_hitbox.png) | [![比赛结算](verify/reports/screenshots/04_match_settlement.png)](verify/reports/screenshots/04_match_settlement.png) |

## 一键复现验收

~~~sh
node verify/reproduce.mjs
~~~

| 验收项 | 命令 | 期望结果 |
|---|---|---|
| 双工程构建 | `reference/`、`starter/` 各自 `npm ci && npm run build` | 零错误，退出 `0` |
| 战斗核心单测 | `verify/` 执行 `node --test combat_sim.test.mjs` | `18/18 PASS`，退出 `0` |
| 参考成品 E2E | `verify/` 执行 `node run_e2e.mjs --target ../reference --out reports/ref_report.json` | `18/18 PASS`，4 张 `1600×900` PNG，退出 `0` |
| 起始基线 E2E | `verify/` 执行 `node run_e2e.mjs --target ../starter --out reports/starter_report.json` | 仅 `E01` 失败，退出 `1` |
| 题包合规审计 | `verify/` 执行 `node check_package.mjs` | `A01–A05` 全绿，退出 `0` |

[环境说明](ENV.md) · [验证实录](verify/VERIFICATION_REPORT.md) · [需求 R1–R12](prompt/REQUIREMENTS.md) · [评分表 Rubric](rubric/RUBRIC.json) · [追溯矩阵](rubric/TRACEABILITY_MATRIX.md) · [Agent 试玩](rubric/AGENT_PLAYTEST.md) · [权利与来源](RIGHTS_AND_PROVENANCE.md) · [依赖许可](LICENSES.md)

## 仓库目录

~~~text
.
├── assets/                   共享 arena-config.json 与 frame-data.json
├── prompt/REQUIREMENTS.md    R1–R12 专家级完整需求规格
├── starter/                  可构建起始骨架（仅含网格擂台与占位轮廓）
├── reference/                完整 2.5D 机甲格斗成品（dist-sim 纯仿真 + Three.js 渲染）
├── verify/                   18 项单测、18 项 E2E、5 项合规审计与一键复现脚本
├── rubric/                   24 条二元评分表、追溯矩阵与试玩指南
└── devlog/                   设计改版、AI 开发轨迹与试玩反馈
~~~
