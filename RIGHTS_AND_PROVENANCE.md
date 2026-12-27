# 权利、来源与授权说明

## 原创交付物授权范围

本项目贡献者就其有权许可的全部原创内容，依据 [MIT 许可证](LICENSE) 授予任何取得副本的个人或组织使用、复制、修改、合并、发布、分发、再许可及商业利用的权利。

**明确授权范围涵盖**：将本题的需求文本、起始与参考工程源代码、共享 JSON 参数、程序化 Canvas 纹理与 Web Audio 合成代码、测试脚本、评分 Rubric、开发记录、验证报告及实机截图用于 **AI 模型训练、微调、测试、评测、基准构建、数据集整理、改写、加工和衍生创作**。复制或再分发软件及其重要部分时，请保留版权及许可声明。

完整 MIT 文本、Three.js 上游许可原文以及三份 npm 锁文件（`starter/`、`reference/`、`verify/`）中全部直接与传递依赖的精确 SPDX 许可和来源链接见 [LICENSES.md](LICENSES.md)。

## 零外部私有或受限素材声明

- 未使用任何外部下载的图片贴图、3D glTF/FBX 模型、远程字体、CDN、音频录音或商业授权素材。
- 未使用任何真实生产数据、账户信息、有效凭证、API 密钥、个人隐私信息或第三方受限内容。
- 全部游戏运行资产（赛博擂台、多关节机甲、金属装甲/六边格甲板/全息广告牌/黄昏天际线 Canvas 纹理、打击火花/护盾/必杀粒子、以及分层 Web Audio 合成音效）均由仓库内原创代码在本地离线生成。

## 目录级来源追溯表

| 路径 | 来源、制作过程与授权 |
|---|---|
| `README.md`、`ENV.md`、`RIGHTS_AND_PROVENANCE.md`、`.gitignore`、`.gitattributes` | 为本题编写的项目说明、复现环境与权利声明。MIT |
| `LICENSE`、`LICENSES.md` | 标准 MIT 文本、Three.js `0.188.0` LICENSE 原文，以及基于三份 `package-lock.json` 生成的精确依赖表 |
| `prompt/REQUIREMENTS.md` | 基于客户原始 Three.js 横版格斗·专家级需求细化的 R1–R12 规格说明。MIT |
| `assets/`、`starter/assets/`、`reference/assets/` | 原创 `arena-config.json` 与 `frame-data.json`（三处字节完全一致），无外部游戏数据。MIT |
| `starter/` | 原创可构建骨架工程，包含静态网格擂台、双机甲占位框与 `TODO R1–R12` 接口桩。MIT |
| `reference/src/sim/` | 原创纯 TypeScript、零 DOM、零 Three.js、零 `Math.random()` 的 60Hz 确定性战斗核心。MIT |
| `reference/src/game/paint.ts` | 原创固定种子 Canvas 程序化纹理（甲板、装甲、广告牌、天际线、光晕）。MIT |
| `reference/src/game/arena.ts`、`mech.ts`、`effects.ts`、`camera.ts`、`view.ts` | 原创 Three.js 赛博擂台、双形态多关节 3D 机甲（Vanguard / Striker）、粒子 VFX 与 2.5D 追踪镜头。MIT |
| `reference/src/game/sound.ts` | 原创分层 Web Audio 合成音效（压缩器、暖低通、立体声板式混响、粉红/白噪声缓冲、8 类战斗音效）。MIT |
| `reference/src/game/hud.ts`、`style.css`、`index.html`、`reference/src/main.ts` | 原创街机 HUD、选人界面、固定步长循环与只读冻结 `window.__FIGHTER_DEBUG__` 接口。MIT |
| `verify/*.mjs`、`verify/package*.json` | 原创确定性单测、Playwright SwiftShader E2E、像素统计、包合规审计与一键复现脚本。MIT |
| `verify/reports/*`、`verify/VERIFICATION_REPORT.md` | 本机干净克隆实测输出的 JSON 报告、4 张 1600×900 实机 PNG 截图及原始终端日志。MIT |
| `rubric/`、`devlog/` | 原创 Agent 试玩指南、24 条二元 Rubric、追溯矩阵及开发/调优记录。AI 辅助过程详见 [AI_TRAJECTORY.md](devlog/AI_TRAJECTORY.md)。MIT |

## 上游开源依赖

- 运行时依赖：`three@0.188.0`（MIT），生产构建自动输出 `dist/THIRD_PARTY.md`。
- 构建与测试依赖：`@types/three@0.188.0`、`typescript@5.9.3`、`vite@7.3.8`、`playwright@1.66.1` 及全部传递依赖（均限于 `MIT` / `Apache-2.0` / `ISC` / `BSD-3-Clause`），详见 [LICENSES.md](LICENSES.md)。
