# Agent 与人工试玩指南（CyberClash 2.5D Arena）

**目标**：在不修改任何内部状态的前提下，通过键盘/鼠标完成一场完整 BO3 霓虹机甲决斗，核验机甲造型、帧表打击感、高低段克制、连招取消、必杀超载、Hitbox 调试与音频/界面反馈。

## 1. 启动与取证

~~~sh
npm --prefix reference ci
npm --prefix reference run build
npm --prefix reference run preview
~~~

1. 建议视口 `1600×900`（缩放 100%），另在 `1024×768` 检查响应式布局。
2. 菜单页应呈现双机甲动态待机、高对比黄昏赛博天际线与全息广告牌。可点击切换 `P1/P2` 的 **Vanguard** / **Striker** 确认造型变化。
3. 观测只允许读取冻结快照 `window.__FIGHTER_DEBUG__.getState()` 与 DOM 文本/像素截图，禁止注入状态或篡改血量。

## 2. 推荐试玩流程与观察要点

| 阶段 | 推荐操作 | 客观观察标准 |
|---|---|---|
| 选人与静音 | 点击切换 `Striker` / `Vanguard`，按 `M` 再恢复，按 `Q` 切流畅/高清 | 模型即时切换；右上/底部状态徽标同步变化；`pixelRatio ≤ 2` |
| 开局与移动 | 点击「开始决斗」或按 `Enter`，尝试在 `ROUND 1` 期间按 `D/J` | `round_intro` 90 帧内角色锁定；进入 `FIGHT!` 后倒计时开始递减 |
| 攻防立回 | `D` 贴近、`Shift+D` 冲刺、`W` 跳跃空袭、`S` 下蹲 | 脚步/冲刺喷射推进顺滑，受击框随下蹲明显压缩 |
| 命中与连击 | 靠近后按 `J` 接 `K`（或 `L` 接 `K`） | 可见挥击刀光弧线、受击白闪、火花爆散、顿帧震屏及 `2 HIT COMBO` 提示 |
| 高低段防御 | 背向 AI 按住 `A`（站防）或 `A+S`（蹲防） | 触发青色能量护盾波纹、`blockstun` 硬直与 18% 削血 |
| 判定框调试 | 按 `H` 开启实时 3D Hurtbox/Hitbox | 绿色半透明受击框与红色攻击判定框随动作精确贴合 |
| 必杀超载 | 能量满 `100%`（提示 `MAX [U]`）时按 `U` 或 `Space` | `OVERDRIVE!` 闪屏特写、垂直能量光柱、冲击波、高额伤害与击飞 |
| 暂停与 BO3 结算 | 按 `Esc` 等待 1–2 秒再继续；打满 2 局胜利后按 `Enter` | 暂停完全冻结倒计时与坐标；结算页显示分回合记录；重开清零比分 |

## 3. CC0 真实录播音效听检清单（有声环境）

全部 26 个 `.ogg` 采样来自 Kenney.nl（CC0 1.0），随 `dist/sfx/` 本地离线加载并经立体声声像、±6% 随机变调、连击升调与动态压缩器混音：
- `swing`：`laserSmall_000/002`（轻/下段破风）、`laserLarge_000/002`（重/必杀斩风）。
- `hit`：轻击 `impactPunch_medium` + `impactMetal_light`；重击叠 `impactPunch_heavy` + `impactMetal_heavy` + `lowFrequency_explosion`；必杀叠 `explosionCrunch` + `glitch_001`。
- `block`：`impactPlate_medium/heavy` + `forceField_000` 能量盾震荡。
- `dash` / `jump`：`thrusterFire_000`（精确裁切 `0.24 s` 快速淡出）；落地播放 `footstep_concrete_000`。
- `super_activate`：`forceField_003` + `lowFrequency_explosion_000` + `glitch_001`。
- `round_start` / `fight` / `ko` / `match_over` / 选人：`bong_001`、`confirmation_001/002`、`select_002`。
- 按 `M` 后平滑静音无爆音。

## 4. 负向基线对比

在 `starter/` 运行同样构建与 `verify/run_e2e.mjs --target ../starter --out reports/starter_report.json`，仅显示静态网格与双占位线框，E2E 在 `E00` 正常渲染后精确于 `E01` 失败、退出码 `1`。
