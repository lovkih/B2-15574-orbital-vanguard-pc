# 实机试玩反馈、平衡数据与截图核验报告（加分材料 3）

基于 `Node v26.14.0` + `PlayCanvas 2.25.0` + **Playwright 官方托管 Chromium (`chromium-1260` / SwiftShader)** 连续 2 遍自动试玩、20 种子可复现无作弊平衡模拟、双工程包体统计与 7 张 `1280×720` 截图逐张像素/矩形/文字核验记录。

> **口径说明**：本文件核心数据全部对应 **Rev 1.2 终版**，与 `unit_test.log`、`build.log`、`balance_report.json`、`e2e_report.json` 及 `screenshots/` 一一严格对应；文末简要归档 Rev 1.0/1.1 历史演进。

---

## 1. 核心玩法手感与视觉可读性观察（Rev 1.2 终版）
1. **3D 场地构图与空间层次**：改用低调镂空中心双环标记、`74°` 陡角软阴影（`SHADOW_PCF3, 2048, 0.52`）与 `r=1.25, h=2.6` 1:1 比例能量柱后，画面干净通透、无长条黑影与大圆盘抢戏；穿透激光束加粗并严格裁剪于 `44×32` 围栏之内（`ttl=0.38s`，7 张截图边界紫色像素溢出严格 `0 px`），玩家冲刺升级为亮青半透明护盾球 + 正交双旋转发光能量环。
2. **四类实体、预警环与血包可读性**：青蓝双管机甲随武器同步变色并配喷焰与枪口闪光；橙红双翼追击无人机、紫红双管炮台与金色重甲双环护盾精英一眼可辨；Wave 2 护盾精英部署于北半中区 `(0, -8.0)`，避开底部武器栏遮挡，头顶血/盾条稳定钳制在 HUD 安全区内；分批增援前地面亮起 `1.0s` 脉冲预警环，战斗中击杀掉落带地面光环的绿色十字血包（`E2E-07 sawPickup=true`）。
3. **操控手感、焦点与无障碍**：贴脸扫掠与刚体分离彻底消除空枪；窗口级每帧鼠标投影实测侧移 `aimDuringMove = 0`（无 180° 翻转），`Q/E` 微调后动鼠标立即恢复锁定；HUD 按钮支持 `aria-label` 与 `:focus-visible` 并自动 `blur()`，点击静音后按 `Enter` 零误触；低血量同时给出 `[危急]` 文本标签。
4. **三视口零溢出与 HUD 零重叠**：`1280×720`、`1024×768`、`800×600` 三个桌面视口均通过自动化滚动条与 4 大 HUD 面板包围盒零重叠检测（`overlaps: []`）。

---

## 2. 20 种子可复现无作弊平衡实测（`04_verification/balance_sim.mjs`）

种子集：`202601 – 202620`（共 20 颗显式种子，纯合法输入零作弊，完整原始数据见 `04_verification/balance_report.json`）：

| 策略组 | 样本数 | 胜/负 | 通关率 | 平均时长 | 中位时长 | 胜利剩余 HP（min / med / avg / max） | 平均得分 | 阵亡波次分布 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **`skilled_kiter`（合法熟练策略）** | 20 | **15 / 5** | **75%** | **46.2s**（胜局 **47.0s**） | **46.7s**（胜局 **47.0s**） | `17 / 79 / 71.3 / 100` | `5088` | Wave 3: 5（**0 局 Wave 1 暴毙**） |
| `stand_still_pulse`（站桩纯脉冲） | 20 | 0 / 20 | **0%** | 40.7s | 40.5s | `0 / 0 / 0 / 0` | `3809` | Wave 3: 20 |
| `circle_pulse_only`（盲绕纯脉冲） | 20 | 0 / 20 | **0%** | 39.7s | 39.6s | `0 / 0 / 0 / 0` | `3979` | Wave 3: 20 |
| `scatter_only_no_dash`（无冲刺纯散弹） | 20 | 0 / 20 | **0%** | 9.5s | 4.5s | `0 / 0 / 0 / 0` | `464` | Wave 1: 12, Wave 2: 8 |

- **平衡结论**：5 项自动化目标（`seedsAtLeast20`、`skilledWinRateIn70to90`、`skilledDurationIn45to70`、`noWave1InstantDeaths`、`weakStrategiesClearlyWeaker`）全部 `true`；走位、躲弹、冲刺无敌帧与三武器切换带来清晰明确的策略收益。

---

## 3. 官方托管 Chromium 连续 2 遍 12 项 E2E 与性能/包体数据

- **确定性单元测试（`npm test`）**：**28 / 28 PASS**（`38–51ms`，含 `#26` JSON 强一致、`#27` 激光边界裁剪、`#28` 分批增援预警）。
- **构建产物真实包体（`vite v6.4.6`，0 警告）**：
  - `03_reference_solution`：应用 JS `53.29 kB`（gzip `16.49 kB`）、CSS `6.56 kB`（gzip `1.99 kB`）、HTML `6.94 kB`（gzip `2.41 kB`）；PlayCanvas 2.25.0 独立引擎 chunk `2,176.14 kB`（gzip `562.02 kB`）。
  - `starter_template`：模板 JS `5.58 kB`（gzip `2.49 kB`）、HTML `2.79 kB`（gzip `1.16 kB`）；PlayCanvas 引擎 chunk `2,176.11 kB`（gzip `562.00 kB`）。
  - 运行时默认 `maxPixelRatio <= 2`、`preserveDrawingBuffer: false`（仅 `?capture=1`/`?e2e=1` 按需开启）。
- **Playwright 官方托管 Chromium（`chromium-1260` / SwiftShader CPU 软件渲染）连续 2 遍全绿（`e2e_report.json`）**：
  - **Run 1 / 2（`73.27s`，12 / 12 PASS）**：
    - 激光+冲刺同帧硬校验：`dashActive=true, invulnerable=true`，激光 `2351px`（跨度 `641px`）、双环冲刺护盾 `2998px`、4 边溢出 `0px`；
    - Wave 2 精英居中硬校验：`barRect=(609,166)-(685,186)`，距底部武器栏（`top=638`）净空 `337px`；
    - 真实胜利：`phase=victory, wave=3, kills=22, score=5695, remainingHp=63, elapsedSec=53.3s` + 重开清零；
    - 真实交火战败：`phase=gameover, hp=0, kills=3, score=325, maxCombo=2, elapsedSec=17.2s` + `R` 重开清零；
    - SwiftShader 实测帧率（非真机 GPU）：`avgFps=19.0, minFps=10, p95FrameMs=66.7ms, sampleFrames=240, peakEntityCount=118`；`60` 节点轨迹；`consoleErrors=[]`、`pageErrors=[]`。
  - **Run 2 / 2（`82.91s`，12 / 12 PASS，产出 7 张终版截图）**：
    - WebGL 量化色 `69`、动态帧差 `29.61%`；WASD 位移 `10.12u`、鼠标转向 `3.103 rad`、静止鼠标侧移 `aimDuringMove=0`（无翻转）、`Q/E` 微调后动鼠标恢复锁定（`0.607 -> -2.797`）、按钮焦点防 `Enter` 串扰通过；
    - 激光+冲刺同帧硬校验：`dashActive=true, invulnerable=true, dashCooldown=1.67s`，激光 `2068px`（跨度 `600px`）、双环冲刺护盾 `2998px`、4 边溢出 `0px`；
    - Wave 2 精英居中硬校验：`barRect=(607,153)-(683,173)`，距底部武器栏（`top=638`）净空 `350px`；
    - 真实胜利：`phase=victory, wave=3, kills=22, score=5755, remainingHp=17, elapsedSec=51.27s` + 重开清零；
    - 真实交火战败：`phase=gameover, hp=0, kills=3, score=325, maxCombo=2, elapsedSec=27.57s` + `R` 重开清零；
    - SwiftShader 实测帧率（非真机 GPU）：`avgFps=19.4, minFps=15, p95FrameMs=66.7ms, sampleFrames=240, peakEntityCount=95`；`57` 节点轨迹；`consoleErrors=[]`、`pageErrors=[]`。

---

## 4. 终版 7 张实测截图逐张核验清单（均 `1280×720`，与 Run 2 一一对应）
1. `screenshots/01_title.png`：标题遮罩清晰居中、操作说明完整，背景 3D 竞技场通透无溢出，加载遮罩已正常退场。
2. `screenshots/02_combat_pulse.png`：脉冲步枪实机战斗，青蓝机甲、橙红双翼无人机、紫红炮台、1:1 能量柱与自然陡角软阴影清晰，顶部与底部 HUD 零重叠。
3. `screenshots/03_rail_dash.png`：**经纯 Node PNG 像素硬校验通过**：玩家处于冲刺无敌帧（`dashActive=true, invulnerable=true, dashCooldown=1.67s`），机甲周身亮青色双环冲刺护盾清晰可见（`2998px`, `x=[579,853], y=[222,397]`），白芯紫晕穿透激光束醒目贯穿场内（`2068px`, 跨度 `600px`, `x=[567,1081], y=[142,451]`），四周边沿紫色溢出严格 **`0 px`**。
4. `screenshots/04_wave2_elite.png`：**经 DOM 矩形净空硬校验通过**：`WAVE 2 / 3`（`1405 分 · 2.00x 连击`），金色重甲双环护盾精英位于画面正中偏上完整无裁切（`gold=3419px, x=[607,681], y=[163,235]`），头顶金色护盾条与红血条清晰（`barRect=(607,153)-(683,173)`），距底部武器栏（`top=638`）净空 **`350 px`** 零遮挡；血包掉落由同局 `E2E-07` 中 `sawPickup=true` 与单测 `#14/#24` 独立证实。
5. `screenshots/05_victory_result.png`：真实通关 3 波 22 敌触发的胜利结算面板（`MISSION COMPLETE · 5755 分 · 22 杀 · 8 连杀 · 51.3s`），按钮完整无截断。
6. `screenshots/06_gameover_result.png`：真实交火取得击杀得分后阵亡触发的失败结算面板（`MECH DESTROYED · 325 分 · 3 杀 · 2 连杀 · 27.6s`），按钮与文字排版清晰，支持按 `R` 干净重置。
7. `screenshots/07_pause_overlay.png`：按 `P` 触发的暂停弹窗（`SYSTEM PAUSED`，提供继续与重开按钮，仿真 `tick` 冻结验证通过）。

---

## 5. 历史演进归档摘要
- **Rev 1.0**：初跑发现 `/favicon.ico` 404，补内联 SVG 后 7/7 PASS（20 单测）。
- **Rev 1.1**：修复贴脸判定、动态鼠标投影、阴影与双环精英、10 种子 90%（28.4s）、26 单测与 10/10 E2E。
- **Rev 1.2（当前定版）**：完成双结局真实验证（2 遍 × 12/12）、官方托管 Chromium、20 种子 45–70s 平衡、3D 视觉与双环冲刺护盾/加粗裁剪激光精修、截图像素与精英净空硬校验、真实交火战败结算、防空壳起始工程与一键 `node verify.mjs` 复现。
