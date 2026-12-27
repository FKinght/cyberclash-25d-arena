# 起始工程 · CyberClash 2.5D Arena（Starter）

本目录是 **《霓虹机甲决斗场》** 的可构建起始骨架，提供基础 Three.js WebGL2 舞台与占位机甲轮廓，以及与 `reference/` 字节一致的 `assets/arena-config.json` 与 `assets/frame-data.json`。

## 已包含内容
- 锁定依赖 `three@0.188.0`、`typescript@5.9.3`、`vite@7.3.8`，支持零错 `npm ci && npm run build`。
- 静态赛博网格擂台、`x = ±7.2m` 边界线与双机甲占位低多边形轮廓。
- `src/sim/fighter.ts` 中的基础类型与占位函数桩（`TODO R1–R12`）。

## 尚未实现（需完成）
- 60Hz 确定性战斗仿真状态机、精确前摇/判定/收招帧推进、AABB 受击/攻击框与连招取消系统。
- 站防/蹲防高低段克制、防御削血、命中顿帧、连招递减、必杀能量与 BO3 回合结算。
- 多关节 3D 机甲动作驱动、打击火花/护盾/必杀特效、分层 Web Audio 音效与反应式 AI 对手。
- 只读观测接口 `window.__FIGHTER_DEBUG__.getState()` 与完整可交互 HUD/选人菜单。

## 构建与预览

~~~sh
npm ci
npm run build
npm run preview
~~~

在相同 E2E 测试脚本（`verify/run_e2e.mjs`）下，起始工程可正常挂载 WebGL2 画布且零报错，并预期在 `E01`（缺少只读调试接口与交互菜单）精确失败、退出码 `1`。
