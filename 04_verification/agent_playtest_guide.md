# Agent 试玩方案与操作说明（`agent_playtest_guide.md`）

本方案面向外部评测 Agent（视觉 / DOM / 键鼠驱动），明确给出环境启动、操控映射、只读观测契约、分阶段试玩策略与评分标准。

> **评测分发边界**：评测外部模型时，仅向候选人分发 `01_prompt/` 与 `02_starter_and_assets/`；本目录（`04_verification/`）、`03_reference_solution/` 与根目录 `verify.mjs` 仅保留在验收侧用于黑盒与自动化盲评。

---

## 1. 环境启动与真一键复现
1. 环境要求：`Node.js 20.19+` 或 `22.12+`（建议 LTS，避免非 LTS 的 Node 21），`npm 10+`。
2. **真一键全量验证**（干净环境直接执行，自动检查 Node 版本、安装三子工程依赖、检查并按需自动安装与 `playwright` 精确匹配的官方托管 Chromium，随后自动执行双工程 `typecheck` + `build`、28 条单测、20 种子平衡模拟、以及连续 2 遍 12 项 Playwright SwiftShader E2E，并自动清理 preview 进程）：
   ```bash
   node verify.mjs
   ```
   - 依赖与浏览器已就绪时可加 `--skip-ci`；极简 Linux 容器如缺系统动态库可执行：`cd 04_verification && npm ci && npx playwright install --with-deps chromium`；
   - 如确需指定本地浏览器可执行文件，可传 `--executable <path>` 或设置 `PLAYWRIGHT_EXECUTABLE_PATH`，报告会如实标注 `browserSource`。
3. 手动启动预览供独立 Agent 连接：进入 `03_reference_solution/` 执行 `npm ci && npm run build && npm run preview`（默认监听本机 `4173` 端口；截图验证可附加 `?capture=1` 参数按需开启 `preserveDrawingBuffer`，普通游玩无需该参数；推荐视口 `1280×720`，无头 Chromium 启用 `--use-gl=angle --use-angle=swiftshader`）。

---

## 2. 桌面端键鼠操控映射（不含移动端触屏）

| 操作 | 键盘 / 鼠标方式 | 预期游戏行为 |
| :--- | :--- | :--- |
| 开始游戏 | 点击 `#start-btn` 或按 `Enter` / `Space` | 从 `title` 切换至 `playing`（Wave 1：首批 3 敌在场 + 2 敌分批增援 = 5 敌，HP 100），清空残留按键防首帧误射 |
| 8 方向移动 | `W` / `A` / `S` / `D` 或方向键 | 机甲平滑归一化移动，严格受限于 `44×32` 边界与 4 根 `r=1.25` 掩体柱外部，非冲刺时与敌人实体分离 |
| 瞄准 | 移动鼠标指针（窗口级每帧动态投影，鼠标静止侧移不漂移）；按 `Q` / `E` 微调朝向（再动鼠标自动恢复锁定）；纯键盘无操作时自动锁定最近敌方 | 机甲朝向目标，地面 3D 十字准星实时跟踪落点 |
| 开火 | 按住鼠标左键，或按住 `J` / `Enter` | 按当前武器冷却持续射击（贴脸扫掠判定不空枪） |
| 切换武器 | 数字键 `1`（脉冲步枪）/ `2`（散弹冲击炮）/ `3`（穿透激光炮），或点击底部 HUD 槽位 | 立即切换武器，HUD 槽位、机甲炮管/核心与准星同步变色 |
| 推进冲刺（无敌帧） | `Space` 或 `Shift` | 高速冲刺 `0.22s`，期间 `invulnerable === true` 且展开青色护盾球可穿身；自触发起计 `1.80s` 总冷却 |
| 暂停 / 继续 | 按 `P` / `Esc` 或点击 `#pause-btn`（窗口失焦自动暂停） | 在 `playing` 与 `paused` 间切换，暂停时冻结仿真 `tick` |
| 音效静音 | 点击右上角 `#mute-btn`（含 `aria-label` 与 `:focus-visible`，点击自动 `blur()` 防 `Enter`/`Space` 串扰） | 切换 Web Audio 静音状态，先静音再取消静音自动解锁 AudioContext |
| 一键重开 | 结算页点击 `#restart-btn` 或按 `R` / `Enter` | 完整重置至 Wave 1、HP 100、Score 0、Kills 0、清空 3D/DOM 实体池与残留火花 |

---

## 3. 深度冻结只读状态观测契约（`window.__GAME_STATE__`）
Agent 可每帧通过 `page.evaluate(() => window.__GAME_STATE__)` 读取递归冻结快照（`Object.isFrozen` 对根对象与所有嵌套对象/数组均为 `true`，严禁篡改游戏内部状态）：
```json
{
  "phase": "playing",
  "tick": 180,
  "elapsedSec": 3.0,
  "wave": 1,
  "maxWaves": 3,
  "waveLabel": "第 1 波：侦察先遣",
  "waveBannerTimer": 0,
  "waveRemaining": 5,
  "pendingSpawns": 2,
  "score": 225,
  "kills": 2,
  "combo": 2,
  "comboMultiplier": 1.25,
  "comboTimer": 3.9,
  "maxCombo": 2,
  "player": {
    "x": 4.2, "z": -2.1, "hp": 100, "maxHp": 100,
    "aimAngle": -0.78, "weaponId": "rail",
    "dashCooldown": 1.45, "dashActive": false, "invulnerable": false
  },
  "enemies": [{ "id": 3, "type": "turret", "x": 0, "z": -11.5, "hp": 105, "maxHp": 105, "shield": 0, "maxShield": 0 }],
  "spawnTelegraphs": [],
  "pickups": [],
  "bullets": { "playerCount": 2, "enemyCount": 3, "beamCount": 1 },
  "enemyBullets": [{ "x": 0, "z": -8.2, "vx": 0, "vz": 14.5 }],
  "renderer": {
    "engine": "playcanvas", "canvasWidth": 1280, "canvasHeight": 720,
    "entityCount": 62, "peakEntityCount": 88, "dpr": 1,
    "preserveDrawingBuffer": true, "avgFps": 21.1, "minFps": 15.0,
    "p95FrameMs": 50.1, "sampleFrames": 240
  }
}
```

---

## 4. Agent 试玩策略、防空壳校验与达标目标
1. **阶段一（启动、三视口无重叠与渲染反作弊）**：确认加载遮罩隐藏、`phase === 'title'`、`renderer.engine === 'playcanvas'`、`window.__GAME_STATE__` 深度冻结；检验 `1280×720`、`1024×768`、`800×600` 均无滚动条且 4 大 HUD 面板包围盒零重叠；点击开始后 3D 画布非纯色（量化色 `>= 8`）且移动开火前后动态帧差 `> 1%`（防伪造 `__GAME_STATE__` 空壳）。
2. **阶段二（操控、武器循环与视觉反馈验证）**：
   - 验证鼠标移动实时改变 `aimAngle`、鼠标静止按 `D` 侧移准星不反转、`Q/E` 微调后动鼠标自动恢复锁定；
   - 验证 `P/Esc` 暂停冻结 `tick`（`07_pause_overlay.png`）、点击 `#mute-btn` 后按 `Enter` 不误切静音；
   - 切 `2` 号散弹与 `3` 号激光并按 `Space` 触发冲刺，同帧核验裁剪在场地内的白芯紫晕激光与青色护盾球（`03_rail_dash.png`）。
3. **阶段三（双结局真实验证与连续 2 遍稳定性）**：
   - 纯合法键鼠策略清空全部 3 波 22 敌真实进入 `victory`（`phase === 'victory' && wave === 3 && kills === 22`），拍摄 `04_wave2_elite.png` 与 `05_victory_result.png`，点击 `#restart-btn` 验证重置清零；
   - 单独再跑一局合法掉血至 `HP === 0` 进入 `gameover`，拍摄 `06_gameover_result.png`，按 `R` 验证重置清零；
   - 连续 2 遍均 12/12 通过，记录 SwiftShader FPS/`p95FrameMs` 与完整 `trajectory`，且 `0 console/page error`。
4. **评分依据**：逐条对照同目录 `rubric.json` 与 `RUBRIC.md` 的 19 条四维度判定项（总权重 100 分，含拆分的 `FUN-07a` 胜利闭环与 `FUN-07b` 失败闭环及防空壳守卫），全部为「是」方为满分达标。
