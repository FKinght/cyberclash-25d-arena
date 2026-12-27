# 权利、来源与授权说明

## 原创交付物与 CC0 音效授权范围

1. **原创代码、3D 模型、程序化纹理与文档（MIT）**：本项目贡献者就其有权许可的全部原创内容，依据 [MIT 许可证](LICENSE) 授予任何取得副本的个人或组织使用、复制、修改、合并、发布、分发、再许可及商业利用的权利。
2. **离线开源音效采样（CC0 1.0 Public Domain）**：`reference/public/sfx/` 下的 **26 个 `.ogg` 真实录播音效** 采自 **Kenney.nl** (`https://kenney.nl`) 官方免费开源音效包（`Impact Sounds 1.0`、`Sci-Fi Sounds`、`Interface Sounds`），依据 **Creative Commons Zero (CC0 1.0 Universal)** 公有领域协议分发，无署名限制，允许自由修改、混音、商用及再分发。

**明确授权范围涵盖**：将本题的需求文本、起始与参考工程源代码、共享 JSON 参数、程序化 Canvas 纹理、3D 机甲几何、26 个 CC0 音效文件、测试脚本、评分 Rubric、开发记录、验证报告及实机截图用于 **AI 模型训练、微调、测试、评测、基准构建、数据集整理、改写、加工和衍生创作**。

完整 MIT 文本、Three.js 上游许可原文、Kenney CC0 1.0 音效来源明细以及三份 npm 锁文件中全部 75 项依赖的精确 SPDX 许可与链接见 [LICENSES.md](LICENSES.md)。

## 零外部私有或受限素材声明

- 未使用任何外部 CDN、远程字体、外部下载图片贴图、商业模型或需要运行时联网的音频流。
- 未使用任何真实生产数据、账户信息、有效凭证、API 密钥、个人隐私信息或第三方受限内容。
- 全部 3D 赛博擂台、倒角多关节机甲、PMREM 程序化光室反射、甲板/装甲/摩天楼/软阴影 Canvas 纹理与火花/冲击波 VFX 均由仓库内原创代码在本地离线生成；26 个 CC0 音效已随仓库离线存放于 `reference/public/sfx/`，构建自动打包至 `dist/sfx/`，运行期零外网请求。

## 目录级来源追溯表

| 路径 | 来源、制作过程与授权 |
|---|---|
| `README.md`、`ENV.md`、`RIGHTS_AND_PROVENANCE.md`、`.gitignore`、`.gitattributes` | 为本题编写的项目说明、复现环境与权利声明。MIT |
| `LICENSE`、`LICENSES.md` | 标准 MIT 文本、Three.js `0.188.0` LICENSE 原文、Kenney.nl CC0 1.0 清单，以及三份 `package-lock.json` 生成的精确依赖表 |
| `prompt/REQUIREMENTS.md` | 基于客户原始 Three.js 横版格斗·专家级需求细化的 R1–R12 规格说明。MIT |
| `assets/`、`starter/assets/`、`reference/assets/` | 原创 `arena-config.json` 与 `frame-data.json`（三处字节完全一致），无外部游戏数据。MIT |
| `starter/` | 原创可构建骨架工程，包含静态网格擂台、双机甲占位框与 `TODO R1–R12` 接口桩。MIT |
| `reference/src/sim/` | 原创纯 TypeScript、零 DOM、零 Three.js、零 `Math.random()` 的 60Hz 确定性战斗核心。MIT |
| `reference/src/game/paint.ts` | 原创固定种子 Canvas 程序化纹理（甲板、装甲、摩天楼立面、裙边横幅、径向软阴影、天际线、光晕）。MIT |
| `reference/src/game/arena.ts`、`mech.ts`、`effects.ts`、`camera.ts`、`view.ts` | 原创 3D 视差赛博擂台、倒角多关节 3D 机甲（Vanguard / Striker）、离线 PMREM 反射环境、方向性火星与十字星芒 VFX、方向性冲撞镜头。MIT |
| `reference/public/sfx/*.ogg` | **26 个真实录播 `.ogg` 音效**，来自 Kenney.nl (`Impact Sounds 1.0` / `Sci-Fi Sounds` / `Interface Sounds`)。**CC0 1.0 Universal (Public Domain)** |
| `reference/src/game/sound.ts` | 原创多层混音 Web Audio 播放器（`StereoPannerNode` 声道定位、±6% 随机微变调、连击升调、动态压缩器、喷射裁切淡出与静音降级）。MIT |
| `reference/src/game/hud.ts`、`style.css`、`index.html`、`reference/src/main.ts` | 原创街机 HUD、浮动伤害/格挡跳字、选人界面、**6 帧输入缓冲**循环与只读冻结 `window.__FIGHTER_DEBUG__` 接口。MIT |
| `verify/*.mjs`、`verify/package*.json` | 原创确定性单测、Playwright SwiftShader E2E、像素统计、包合规审计与一键复现脚本。MIT |
| `verify/reports/*`、`verify/VERIFICATION_REPORT.md` | 本机干净克隆实测输出的 JSON 报告、4 张 1600×900 实机 PNG 截图及原始终端日志。MIT |
| `rubric/`、`devlog/` | 原创 Agent 试玩指南、24 条二元 Rubric、追溯矩阵及开发/调优记录。AI 辅助过程详见 [AI_TRAJECTORY.md](devlog/AI_TRAJECTORY.md)。MIT |

## 上游开源依赖

- 运行时依赖：`three@0.188.0`（MIT），生产构建自动输出 `dist/THIRD_PARTY.md`。
- 构建与测试依赖：`@types/three@0.188.0`、`typescript@5.9.3`、`vite@7.3.8`、`playwright@1.66.1` 及全部传递依赖（均限于 `MIT` / `Apache-2.0` / `ISC` / `BSD-3-Clause`），详见 [LICENSES.md](LICENSES.md)。
