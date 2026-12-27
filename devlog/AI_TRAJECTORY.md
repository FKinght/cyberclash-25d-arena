# AI 开发轨迹（AI_TRAJECTORY）

本项目在人类监督与验收边界确认下，由 AI 编程助手协助完成架构搭建、代码生成、自动化测试编写与文档整理。关键阶段如下：

1. **契约与环境盘点**：核对 ClawHunt `#15212` 官方要求、标书承诺契约与事件 `60813` 签收状态；复用本地已验证无漏洞的 `three@0.188.0` / `vite@7.3.8` / `typescript@5.9.3` / `playwright@1.66.1` 版本基线。
2. **共享规格与确定性核心**：首先固化三处字节一致的 `arena-config.json` 与 `frame-data.json`，随后完成 `types.ts`、`aabb.ts`、`fighter.ts`、`ai.ts`、`match.ts` 固定 60Hz 状态机与 cancel-chain 连招/角押反弹逻辑。
3. **3D 视觉与分层音效**：构建程序化 Canvas 纹理、赛博霓虹擂台、双形态多关节 3D 机甲、池化粒子特效、动态缩放震屏镜头、分层 Web Audio 合成器与街机 HUD。
4. **双轨验证与肉眼审图**：编写 18 项 Node 确定性单测、18 项 Playwright SwiftShader E2E（含正例与 `starter/` 负例）及 5 项合规审计，并通过真实截图肉眼检查画面亮度、构图、角色剪影与 HUD 间距。
5. **干净克隆复验**：在独立目录 `D:\tmp-verify-15212` 执行完整克隆复测，确保零本机用户路径泄漏与零残留构建产物。
