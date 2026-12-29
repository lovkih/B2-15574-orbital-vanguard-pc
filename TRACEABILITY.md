# 需求—交付—验收双向追溯矩阵（TRACEABILITY）

> **评测分发边界**：候选人/待评测模型仅分发 `01_prompt/` + `02_starter_and_assets/`；`03_reference_solution/`、`04_verification/` 与根目录 `verify.mjs` 仅保留在验收侧用于黑盒判分，严禁候选人复制参考解。

| 平台验收标准 | 对应原始需求章节 | 落地文件 / 模块 | 对应四维度 Rubric（19 条 · 100 分） | 自动化与截图验证入口 |
| :--- | :--- | :--- | :--- | :--- |
| **1. 完整四部分齐全**（原始需求、起始工程/素材、运行环境、参考成品） | `01_prompt/game_design_spec.md` 全文 | `01_prompt/`、`02_starter_and_assets/`（含最小骨架与防空壳测试的 `starter_template/`）、`03_reference_solution/`、`04_verification/`、`verify.mjs`、`.gitattributes` | `QNT-01`, `QNT-04`, `CMP-02` | 干净副本 `node verify.mjs` + `build.log` + `starter_template/test/anti_shell.test.mjs` |
| **2. 参考工程可在所述环境运行、游戏可玩、任务可验收** | `1.1–1.3` 阴影/镂空中心环/1:1 柱体/操控/三武器、`2.1–2.2` 3 波分批增援与血包、`3.1–3.2` 5 状态闭环与 12 类音效 | `src/sim/world.ts`、`src/pc/Arena3D.ts`、`src/ui/Hud.ts`、`src/audio/AudioSynth.ts`、`src/main.ts` | `VIS-01..05`, `FUN-01..06`, `FUN-07a`, `FUN-07b`, `QNT-03` | `verify.mjs` + `e2e_playtest.mjs`（官方托管 Chromium 连跑 2 遍 12/12 PASS, 0 error）+ 7 张截图 |
| **3. 双验收材料齐全**（可执行测试程序 + Agent 试玩方案含 Rubric） | `3.3` 深度冻结观测契约、DOM 钩子、防空壳与确定性测试 | `src/sim/__tests__/world.test.ts`（28 条）、`04_verification/balance_sim.mjs`（20 种子）、`04_verification/e2e_playtest.mjs`（12 项 × 2 遍）、`agent_playtest_guide.md`、`rubric.json`、`RUBRIC.md` | `QNT-02`, `QNT-03`, `QNT-04`, `CMP-02` | `unit_test.log`（28/28 PASS）+ `balance_report.json`（20 种子）+ `e2e_report.json`（2 遍 × 12/12） |
| **4. 每项验收对应原始需求，有明确达标条件** | `1.1–3.3` 逐条量化数值（`44×32`、`r=1.25` 柱体、`100 HP`、`3` 武器、`3` 波 `22` 敌分批增援、触发起计 `1.8s` 冲刺冷却、`4.5s` `3.00x` 连击、`deepFreeze`） | `02_starter_and_assets/weapons_waves.json`、`03_reference_solution/src/config/gameData.ts`、`04_verification/rubric.json` | `VIS-01..05`, `FUN-01..07b`, `QNT-01..04` | `world.test.ts` #1–#28（含 #26 JSON 一致性、#27 激光裁剪、#28 增援预警）& `e2e_playtest.mjs` E2E-01..12 |
| **5. 工程与素材来源及授权说明** | `【权利与合规】` 覆盖 AI 模型训练、评测及改写加工 | `LICENSE`（MIT + CC0 1.0 官方法律链接）、`02_starter_and_assets/ASSETS_LICENSE.md`（精确版本 + 67/150/2 传递依赖汇总）、`UNIQUENESS.md` | `CMP-01`, `CMP-02` | 静态合规核查 + 全仓 LF 稳定 SHA-256 清单（0 mismatch） |
| **加分项：设计改版记录、AI 开发轨迹、试玩反馈** | `【加分】` 三项全齐 | `01_prompt/design_revisions.md`（Rev 0.1→1.2）、`01_prompt/ai_dev_trace.md`（5 阶段）、`04_verification/playtest_feedback.md`（含 20 种子平衡表、FPS/包体数据与 7 张截图核验） | `CMP-02` | 审阅三份实测驱动工程记录（数据与 JSON/日志 100% 一致） |
