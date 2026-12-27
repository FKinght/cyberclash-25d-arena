# 需求、测试与评分追溯矩阵

本矩阵建立 [原始需求 R1–R12](../prompt/REQUIREMENTS.md)、[Node 确定性单测 P01–P18](../verify/combat_sim.test.mjs)、[Playwright E2E 断言 E00–E17](../verify/run_e2e.mjs)、[交付审计 A01–A05](../verify/check_package.mjs) 与 [24 条二元评分项 B01–B24](RUBRIC.json) 之间的一一追溯关系。

| 需求 | 可执行断言 | 评分项 | 定量门槛与复核要点 |
|---|---|---|---|
| R1 | A01、P01、E02、E16 | B01、B02 | 3 份共享 JSON 字节全等，擂台边界 `±7.2 m`；菜单 3D 画面均值 `>18`、方差 `>350`、熵 `>4.0`、非黑 `>70%`。 |
| R2 | P01、E03、E16 | B03、B04 | Vanguard `1080 HP / 4.2 m/s` vs Striker `960 HP / 5.6 m/s`；选人切换生效、双机甲剪影清晰区分。 |
| R3 | A01、P01、P18 | B05、B06 | `dist-sim/` 纯 Node 导入零 DOM 依赖；2400 帧同输入两次独立重放 `deepStrictEqual` 全等。 |
| R4 | P02、P03、E05 | B07、B08 | 所有招式 `startup/active/recovery` 精确匹配帧表；下蹲压缩受击框、跳跃落地、冲刺冷却、键盘位移与像素变化 `>4%`。 |
| R5 | P05、E06、E09、E10 | B09、B10 | 远距挥空零伤害、有效帧相交单次命中；`H` 键实时切换 3D Hurtbox/Hitbox 叠加框。 |
| R6 | P06、P07、P08、E07 | B11、B12 | 站防挡 `high/mid/overhead` 削血 `18%` 并破于 `low`；蹲防挡 `low/mid/high` 并破于 `overhead`；实战格挡 AI 进攻。 |
| R7 | P09、P10、E08 | B13、B14 | 重击触发 `hitstopFrames` 冻结；`light -> heavy` 取消达成 `2+` 连击并严格执行 `[1.0, 0.85, 0.72, 0.60, 0.50]` 递减。 |
| R8 | P12、P13、E10 | B15、B16 | 必杀能量钳位 `[0, 100]`、`99` 禁放；满 `100` 消耗全部触发 `14` 帧闪屏特写且防御下削血可 K.O.。 |
| R9 | P04、P11 | B17、B18 | 角色限制于 `[-7.2, 7.2]`；越头跳自动翻转朝向；墙角受击将多余击退反弹给攻击方。 |
| R10 | P14、P15、P16、E04、E11、E12、E13 | B19、B20 | `round_intro` 锁定 90 帧、超时按血量比判胜；BO3 先赢 2 局结算、重开归零；`Esc` 冻结全状态。 |
| R11 | P17、E14、E15 | B21、B22 | AI 推进/出招/防御/满气必杀全通；`1024×768` HUD 无重叠；禁用音频/存储且 DPR=3 时钳位 `≤2` 正常运行。 |
| R12 | A02、A03、A04、A05、E00、E01、E17 | B23、B24 | 只读冻结接口、零 `console/page/external` 错误；参考 `18/18 PASS`、起点仅 `E01` 失败退出 `1`；MIT + SPDX + 零泄漏全绿。 |

## 平台 5 条官方验收标准对照

| 官方验收标准 | 对应证据 | 达标条件 |
|---|---|---|
| 1. 完整横版格斗·Three.js 题包 | `prompt/REQUIREMENTS.md`、`starter/`、`reference/`、`ENV.md`、`A01` | 需求、起点、环境、参考成品齐全且共享 JSON 一致 |
| 2. 参考工程可运行、可玩、可验收 | `verify/VERIFICATION_REPORT.md`、`P01–P18`、`E00–E17` | 干净克隆构建 0 错，BO3 完整可玩，4 张 1600×900 实机截图通过目检 |
| 3. 双轨验收材料齐全 | `verify/`（自动化）+ `rubric/`（Agent 试玩与 24 条二元 Rubric） | 两种验收路线均齐备且正/负例精准区分 |
| 4. 每项验收对应原始需求 | 本矩阵 + `RUBRIC.json` | R1–R12 无遗漏，36 个测试 ID 与 A01–A05 完整映射 |
| 5. 工程与素材来源及授权 | `LICENSE`、`LICENSES.md`、`RIGHTS_AND_PROVENANCE.md`、`A02`、`A05` | 100% 程序化原创、依赖 SPDX 全检、明确覆盖 AI 训练/评测/改写 |
