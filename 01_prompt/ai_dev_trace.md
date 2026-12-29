# AI 开发轨迹与工程演进记录（加分材料 2）

本文件如实记录《Orbital Vanguard 轨道先锋》从需求拆解、初版实现（Rev 1.0）、双轮独立审校整改（Rev 1.1）到 100 分精修定版（Rev 1.2）及干净副本全量复现的完整工程轨迹。

---

## 阶段 1：架构解耦与数据单一事实源设计
- **关键决策**：PlayCanvas 强依赖 WebGL 上下文，若将战斗逻辑写进 `pc.ScriptType`，会导致单元测试必须拉起浏览器且难以保证确定性复现。
- **落地方案**：
  - 将游戏核心拆分为纯 TypeScript 无 DOM 内核 `src/sim/world.ts`（固定步长 `dt = 1/60` + `Mulberry32` 确定性伪随机）与纯视图同步层 `src/pc/Arena3D.ts`；
  - 建立 `02_starter_and_assets/weapons_waves.json` 作为数值契约唯一事实源，并在 `src/sim/__tests__/world.test.ts` 中通过 `#26` 与 `src/config/gameData.ts` 强绑定校验。

## 阶段 2：起始模板与初版参考成品（Rev 1.0）
- 独立构建 `02_starter_and_assets/starter_template/` 与 `03_reference_solution/`，完成 3 武器、冲刺无敌帧、3 波 22 敌、血包掉落、连击与纯 Web Audio 合成音效。
- 编写初版 20 条 Vitest 确定性单测全部通过。

## 阶段 3：首次 Playwright 无头试玩与排错闭环
- **初跑发现**：首次执行 `e2e_playtest.mjs` 时捕获 2 条 `/favicon.ico` `404 (Not Found)` 控制台报错（初跑 65 色、位移 9.21u）。
- **修复验证**：在双工程 `index.html` 中注入内联 SVG `data:image/svg+xml` 图标，复跑确认 7/7 通过且 `consoleErrors=[]`、`pageErrors=[]`（Rev 1.0 终跑 64 色、位移 8.81u、单测 20/20 耗时 36ms）。

## 阶段 4：双轮独立严审与 Rev 1.1 全面返工
对 Rev 1.0 开展严格代码审计、对抗实测与二次自查，集中修复以下核心问题：
1. 修复贴脸射击 0 伤害（非冲刺刚体分离 + 扫掠碰撞 + 激光中心起算）、窗口级每帧鼠标投影消除移动反转、补齐 `Q/E` 微调与 `P/Esc`/失焦暂停、按钮自动 `blur()` 防 `Enter` 误触、重开彻底清空 3D 与敌方血条 DOM 池防跨局 ID 复用；
2. 升级 AI（柱体切向绕障防卡死、远程 `<=26u`/无柱 LOS/`0.28s` 发光前摇）与满血保留血包；升级 PlayCanvas 3D 阴影、双环护盾精英、敌方血盾条与 `deepFreeze` 契约；
3. 移除单测 `#16` 锁血辅助，扩至 26 条单测并通过 10 种子无辅助测试（90% 通关、均时 28.4s）；补齐 `.gitattributes` 统一 LF 无 BOM，脱敏重跑日志与 SHA-256 清单。

## 阶段 5：Rev 1.2（100 分标准）八大维度深度精修与干净副本复验
针对 Rev 1.1 继续发起最高标准复核，在不推倒架构、零作弊的前提下完成 8 大类实质精修：
1. **E2E 双结局真实闭环 + 官方托管浏览器 + 截图像素/矩形硬校验**：在 `04_verification/` 安装与 `playwright@1.66.1` 精确匹配的官方 **`chromium-1260`（Chrome for Testing `161.0.8219.4`）**，取消旧缓存静默兜底；重写 `e2e_playtest.mjs` 为 **12 项全闭环断言 × 连续 2 遍**：纯合法键鼠策略真实通关 3 波 22 敌进入 `victory` 并重开清零，再单独合法交火拿到真实击杀/得分（`3 杀 / 325 分 / 2 连杀`）后战败进入 `gameover` 并按 `R` 重开清零；并对 `03_rail_dash.png` 执行纯 Node PNG 像素硬断言（验证激光束与双环冲刺护盾同框且 4 边溢出 `0px`）、对 `04_wave2_elite.png` 执行 DOM 矩形净空硬断言（验证精英居中且距武器栏净空 `>= 125px`）。
2. **45–70s 节奏调优 + 20 种子可复现平衡脚本**：保留 3 波 22 敌结构，引入分批增援（`delaySec`）与 `1.0s` 地面脉冲出生预警环；新增可复跑的 `04_verification/balance_sim.mjs`（20 种子 `202601–202620`），实测 5 项平衡目标全绿（熟练通关率 **75%**、胜局均时/中位 **47.0s**、0 局 Wave 1 暴毙；3 组弱策略基线全为 **0%**）。
3. **3D 视觉与镜头细节精调**：取消抢眼实心圆盘改为低调镂空中心双环；统一能量柱 1:1 视觉/碰撞（`r=1.25, h=2.6`）；主光改为 `74°` 陡角软阴影消除长条拖影；激光在模拟层严格裁剪至 `44×32` 墙内（`ttl=0.38s`、单测 `#27` 锁定、7 张终版图边沿溢出严格 `0px`），玩家冲刺升级为亮青双环能量护盾球；将 Wave 2 精英部署于北半中区 `(0, -8.0)`，结合高净空钳制相机与安全区钳制血/盾条，彻底消除底部武器栏遮挡。
4. **性能、加载与无障碍落地**：增加 `maxPixelRatio <= 2` 与按需 `preserveDrawingBuffer`（默认 `false`，仅 `?capture=1`/`?e2e=1` 开启）；补齐加载/WebGL 异常提示、按钮 `aria-label`/`:focus-visible`、低血 `[危急]` 文字提示、全部 12 类 Web Audio 事件音效；在 `vite.config.ts` 与文档中如实披露应用包体与 PlayCanvas 引擎分包体积及 SwiftShader 帧率采样。
5. **真一键复现、防空壳起始模板与全仓自洽**：升级 `verify.mjs` 实现真一键环境检查与官方 Chromium 按需安装；在 `starter_template` 补齐最小可扩展循环骨架、零依赖防空壳测试 `test/anti_shell.test.mjs` 与完整发题 `README.md`；扩充单测至 **28 / 28 PASS**；完成干净副本从零 `node verify.mjs` 复现及终版截图精修全绿复跑，最终全仓统一 LF、重算 `UNIQUENESS.md`（57/57 0 mismatch）并完成敏感信息零命中扫描。
