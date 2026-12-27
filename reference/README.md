# 参考成品 · CyberClash 2.5D Arena（Reference）

**《霓虹机甲决斗场》** 完整可玩的 Three.js 2.5D 横版格斗参考成品，包含 2 名差异化程序化多关节 3D 机甲（**Vanguard 重甲壁垒** / **Striker 疾风刃影**）、固定 60Hz 确定性战斗核心、精确帧表与 AABB 判定、高低段防御克制、连招取消与递减、必杀超载、BO3 赛制、反应式 AI、打击火花/护盾 VFX、分层合成 Web Audio 音效与实时 Hitbox 调试视图。

~~~sh
npm ci
npm run build
npm run preview
~~~

开发模式可用 `npm run dev`。打开终端打印的 `http://127.0.0.1:端口/` 地址后，可点击 **开始决斗** 或按 **Enter** 开战。

## 操作说明

| 按键 | 功能 |
|---|---|
| `A` / `D` 或 `←` / `→` | 左右移动（按住背向敌方方向自动进入防御） |
| `S` / `↓` | 下蹲（配合后拉进入蹲防，可挡下段攻击） |
| `W` / `↑` | 跳跃（空中按攻击可释放中上段空袭压制蹲防） |
| `Shift` | 冲刺（配合方向前冲或后撤步，含冷却） |
| `J` / `Z` | 轻攻击（快起手，可取消接重击/下段/必杀） |
| `K` / `X` | 重攻击（高伤害高击退，可取消接必杀） |
| `L` / `C` | 下段攻击（破站防，可取消接重击/必杀） |
| `U` / `Space` | 必杀技（能量满 100 释放超载爆裂技，附带闪屏特写） |
| `H` | 开关实时 3D Hurtbox/Hitbox 调试框 |
| `Esc` | 暂停 / 继续（完全冻结战斗时间、状态与输入） |
| `M` | 静音 / 恢复 Web Audio 合成音效 |
| `Q` | 切换自适应 / 高清画质（渲染像素比始终 ≤ 2） |
| `Enter` | 主菜单开始决斗 / 结算页再来一局 |

## 架构分层

- `assets/`：共享 `arena-config.json` 与 `frame-data.json`（与根目录 `assets/`、`starter/assets/` 字节一致）。
- `src/sim/`：纯 TypeScript、零 DOM、零 Three.js、零 `Math.random()` 的 60Hz 确定性战斗核心，构建时由 `tsconfig.sim.json` 编译为 Node 可直接导入的 `dist-sim/`。
  - `types.ts`：状态、帧表、AABB、事件与只读快照类型。
  - `aabb.ts`：基于朝向投影的世界空间 Hurtbox/Hitbox 与重叠中心计算。
  - `fighter.ts`：精确 Startup/Active/Recovery 帧推进、取消链、高低段防御与物理边界约束。
  - `ai.ts`：基于确定性 PRNG 的反应式 AI（距离判断、防御应对、连段追击与必杀释放）。
  - `match.ts`：BO3 回合状态机、Hitstop/SuperFlash 冻结、削血/递减/角押反弹与确定性事件流。
- `src/game/`：Three.js 渲染、程序化材质、多关节机甲、粒子 VFX、动态镜头、Web Audio 合成与街机 HUD。
- `src/main.ts`：输入绑定、固定 60Hz 累加循环、只读冻结 `window.__FIGHTER_DEBUG__` 接口与本地存储降级容错。

## R12 观测契约

浏览器控制台可只读访问 `window.__FIGHTER_DEBUG__.getState()`（接口对象与顶层快照均 `Object.freeze`，数组/矩形为独立副本，禁止任何写入、瞬移或改血入口）。

主要字段：`phase`、`round`、`roundsToWin`、`timerFrames`、`timerSeconds`、`hitstopFrames`、`superFlashFrames`、`p1Wins`、`p2Wins`、`winnerSlot`、`paused`、`hitboxesVisible`、`muted`、`audio`、`highQuality`、`pixelRatio`、`frames`、`drawCalls`、`triangles`、`maxCombo`、`p1MaxCombo`、`p2MaxCombo`、`hitsLanded`、`blocksLanded`、`supersUsed`、`p1`、`p2`、`camera`、`roundHistory`。

主要 DOM ID：`arena`（WebGL2 画布）、`ui`（HTML 覆盖层）、`menu-overlay`、`start`、`select-p1-vanguard`、`select-p1-striker`、`select-p2-vanguard`、`select-p2-striker`、`p1-hp`、`p2-hp`、`p1-name`、`p2-name`、`p1-pips`、`p2-pips`、`p1-super`、`p2-super`、`p1-combo`、`p2-combo`、`timer`、`round-label`、`banner`、`hitbox-badge`、`sound-btn`、`quality-btn`、`pause-overlay`、`resume`、`restart-pause`、`settlement-overlay`、`winner-title`、`final-score`、`round-list`、`max-combo-stat`、`again`、`back-menu`。
