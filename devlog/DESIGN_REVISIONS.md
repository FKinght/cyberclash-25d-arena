# 设计改版记录（DESIGN_REVISIONS）

## v1.0 基础架构与确定性核心
- 抽离纯 TS 60Hz 确定性核心 `src/sim/`，构建产出 Node 可导入的 `dist-sim/`。
- 实现双机甲状态机、AABB 判定、高低段防御、取消连招、角押反弹、BO3 赛制与只读调试接口 `window.__FIGHTER_DEBUG__`。

## v2.0 手感、视听与 3D 质感全面精修（基于用户实玩与审图反馈）
- **修复连招吞键**：在 `reference/src/main.ts` 实现 **6 帧（~100 ms）输入缓冲**，并在 `hitstopFrames` / `superFlashFrames` 冻结期间暂停衰减，使 `J → K → U` 取消连招响应干脆跟手。
- **真实 26 采样 CC0 分层音效**：全面替换早期程序化合成音，接入 Kenney.nl（`Impact Sounds 1.0`、`Sci-Fi Sounds`、`Interface Sounds`）共 26 个离线 CC0 1.0 `.ogg` 真实录播采样；按打击等级 2–4 层叠播、±6% 随机微变调、连击升调、`StereoPannerNode` 左右声道定位、动态压缩防削波，并将长音 `thrusterFire_000.ogg` 精确裁切为 `0.24 s` 喷射爆发。
- **两级多关节骨架与帧进度缓动动画**：新增肘/膝二级关节、腰部 Y 轴扭转（`torso.rotation.y`）、前倾突刺位移与 Vanguard 液压打桩伸出动作；按 `moveFrame` 配合 `easeOutCubic` 蓄力 / `easeOutExpo` 爆发射出 / 回弹曲线驱动动作，加入起跳与落地蹲压回弹。
- **去过曝与锋利打击特效**：取消糊脸纯白闪光与实心白必杀柱，受击闪光收束到前 2 帧轻暖边缘高光（`emissiveIntensity ≤ 0.28`）；改为沿打击方向喷溅并**撞地反弹**的金属火星条、锐利十字星芒、纤细扩散冲击环与透明旋转 `OVERDRIVE` 能量法阵；镜头升级为带方向冲撞回退与微缩放弹回的阻尼震屏，HUD 新增浮动伤害/格挡跳字与血条受击抖动。
- **倒角机甲剪影、PMREM 金属反射与 3D 视差城景**：采用 `ExtrudeGeometry` 倒角装甲板与钻石等离子光刃重塑双机甲；用 `THREE.PMREMGenerator` 离线生成程序化霓虹光室环境反射贴图；**彻底移除遮挡顶部血条的两块大广告牌**，下移为低矮舞台裙边灯带，并新增 24 座真实 3D 错落摩天楼与双层高架光桥形成真 2.5D 视差纵深。
