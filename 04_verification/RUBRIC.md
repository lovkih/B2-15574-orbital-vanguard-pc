# 验收 Rubric（四维度 19 条客观判定表 · 总权重 100 分）

每条采用客观二元判定（**是 / 否**），附精确权重、判定方式（`automated` 自动断言 / `screenshot` 截图目检 / `manual` 人工核验）及对应证据入口，机器可读版同步位于 `04_verification/rubric.json`。

> **防空壳与反伪造隐藏核验指引**：
> 1. 候选人提交须通过 `starter_template/test/anti_shell.test.mjs` 静态结构核查（具备无 DOM 解耦模拟模块与 3 武器/护盾精英实现，杜绝空壳仅写死 `window.__GAME_STATE__`）；
> 2. 黑盒试玩同步校验 WebGL 画布量化色彩 `>= 8` 与操作前后动态帧差 `> 1%`（`E2E-04`），防止静态假图或状态与画面脱节；
> 3. 20 种子平衡脚本对比熟练策略与 3 组弱策略基线胜率差，杜绝无敌/锁血/零伤害敌人作弊。

## 一、视觉与渲染（Visual · 26 分）
- **[VIS-01 | 5分 | automated]** `1280×720`、`1024×768`、`800×600` 桌面视口零滚动条溢出且 4 大 HUD 面板包围盒零重叠（`E2E-01, E2E-02`；仅 `1280×720` 通过可酌情给 50% 部分分）。（是/否）
- **[VIS-02 | 6分 | automated+screenshot]** PlayCanvas WebGL 渲染自然陡角软阴影、低调镂空中心双环标记、1:1 比例能量柱（量化色彩 `>= 8` 且帧差 `> 1%`），无长条假影与大实心圆盘抢画面（`E2E-04` + `02_combat_pulse.png`）。（是/否）
- **[VIS-03 | 5分 | automated+screenshot]** `1280×720` 截图一眼区分玩家机甲（青蓝双管）、追击无人机（橙红双翼）、远程炮台（紫红双管）、护盾精英（金甲+双环+护盾球）；Wave 2 精英居中无裁切、距底部武器栏净空 `>= 125px`，血/盾条不被 HUD 遮挡（`E2E-07` + `02_combat_pulse.png` + `04_wave2_elite.png`）。（是/否）
- **[VIS-04 | 5分 | screenshot]** 标题页、战斗 HUD、暂停弹窗、胜利结算与失败结算 5 类界面逐张目检无重叠、无出屏、无文字截断（`01_title.png`, `02_combat_pulse.png`, `05_victory_result.png`, `06_gameover_result.png`, `07_pause_overlay.png`）。（是/否）
- **[VIS-05 | 5分 | screenshot+automated]** `03_rail_dash.png` 经 PNG 像素硬校验确认亮青双环冲刺护盾球与白芯紫晕激光同框清晰；激光严格裁剪在 `44×32` 场地内（边沿溢出 0 像素）；命中闪白、火花与出生预警清晰（单测 `#27, #28` + `E2E-06` + `03_rail_dash.png`）。（是/否）

## 二、功能与可玩性（Functional & Playability · 42 分）
- **[FUN-01 | 4分 | automated]** 点击「开始任务」或按 `Enter`/`Space` 进入 `playing`（Wave 1 首批 3 敌 + 2 增援 = 5 敌）；`P`/`Esc` 与失焦可暂停/恢复并冻结 `tick`（单测 `#1, #25, #28` + `E2E-03`）。（是/否）
- **[FUN-02 | 6分 | automated]** `WASD` 8 方向归一化移动，严禁穿出 `44×32` 边界或 `r=1.25` 能量柱；非冲刺刚体分离；鼠标静止侧移不漂移、`Q/E` 微调后动鼠标自动恢复锁定（单测 `#2, #3, #4, #21, #25` + `E2E-05`）。（是/否）
- **[FUN-03 | 6分 | automated]** `1/2/3` 与 HUD 点击即时切换三武器（脉冲 / 5 发散弹击退 / 穿透激光 `+22` 破盾且贴脸必中）；按钮具备 `aria-label`/`:focus-visible` 且点击自动 `blur()` 防 `Enter`/`Space` 串扰（单测 `#5..#9, #21` + `E2E-06`）。（是/否）
- **[FUN-04 | 5分 | automated]** `Space`/`Shift` 触发推进冲刺，`0.22s` 无敌帧免疫一切伤害，总冷却 `1.80s` 自触发起计（结束后剩余约 `1.58s`）且恢复正常受击（单测 `#11, #12` + `E2E-06`）。（是/否）
- **[FUN-05 | 5分 | automated]** 三类敌人 AI 行为区分明确（`chaser` 切向绕柱不卡死、`turret` 3 发扇形弹、`shield_elite` 护盾+5 发 `60°` 扇形弹），远程不隔柱盲射，分批增援带地面预警环且普通子弹被掩体柱阻挡（单测 `#10, #13, #22, #23, #28`）。（是/否）
- **[FUN-06 | 5分 | automated]** 护盾精英 100% 掉血包，拾取恢复 `+25 HP` 不超上限，满血路过不误吞；`4.5s` 内连杀叠加连击倍率（最高 `3.00x`）并放大得分（单测 `#14, #15, #24` + `E2E-07`）。（是/否）
- **[FUN-07a | 6分 | automated+screenshot]** **真实胜利闭环**：纯合法键鼠策略清空全部 3 波 22 敌进入 `phase === 'victory'`（`wave === 3, kills === 22`），弹出胜利结算面板且点击重开干净清零（单测 `#16` + `E2E-08` + `05_victory_result.png`）。（是/否）
- **[FUN-07b | 5分 | automated+screenshot]** **真实失败闭环**：真实交火取得击杀与得分（`kills >= 2, score >= 200, elapsedSec >= 6s`）后承受敌方伤害至 `HP === 0` 进入 `phase === 'gameover'`，弹出失败结算面板且按 `R`/重开干净清零（单测 `#17, #18` + `E2E-09` + `06_gameover_result.png`）。（是/否）

## 三、定量与自动化验收（Quantitative · 24 分）
- **[QNT-01 | 5分 | automated]** `03_reference_solution` 的 `typecheck` 与 `build` 退出码 0（分包明示 PlayCanvas/应用体积与 gzip），加载遮罩/DPR `<= 2`/按需 `preserveDrawingBuffer` 落地且离线可玩（`build.log` + `verify.mjs`）。（是/否）
- **[QNT-02 | 6分 | automated]** `03_reference_solution` 全部 28 条 Vitest 确定性单测 100% 通过，同种子逐位一致，`window.__GAME_STATE__` 深度冻结且与 `weapons_waves.json` 100% 同步（`unit_test.log` + `world.test.ts`）。（是/否）
- **[QNT-03 | 7分 | automated]** 官方托管 Chromium（`playwright_managed`）连续 2 遍执行 `e2e_playtest.mjs` 均 12/12 通过，记录 SwiftShader FPS/`p95FrameMs` 与轨迹，`console.error === 0`、`pageerror === 0`（`e2e_report.json`）。（是/否）
- **[QNT-04 | 6分 | automated]** 20 种子平衡模拟（`balance_sim.mjs`）达标（熟练通关率 70%–90%、胜利均时 45–70s、0 局 Wave 1 暴毙、弱策略基线显著更弱），且 `starter_template` 独立 `build` 退出码 0 并附防空壳测试（`balance_report.json` + `build.log` + `anti_shell.test.mjs`）。（是/否）

## 四、合规与完整度（Compliance · 8 分）
- **[CMP-01 | 4分 | manual]** 全部源码、配置、SVG、截图与日志为原创或 MIT/Apache-2.0/BSD-3-Clause/ISC 依赖，附精确版本与传递依赖汇总的 `ASSETS_LICENSE.md` 及覆盖 AI 训练改写的 `LICENSE`。（是/否）
- **[CMP-02 | 4分 | manual+automated]** 干净副本按 README 一条 `node verify.mjs` 从零跑通且无残留进程；`TRACEABILITY.md`、`UNIQUENESS.md`（0 mismatch）、`.gitattributes` 及 3 项加分文档数字全仓一致且零敏感路径残留。（是/否）
