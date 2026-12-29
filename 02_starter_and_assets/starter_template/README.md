# Orbital Vanguard — PlayCanvas 起始工程模板（候选人发题脚手架）

本目录是面向待评测模型 / 候选人的干净 PlayCanvas + Vite + TypeScript 起始工程。

> **评测分发边界（严格隔离）**：
> - **候选人仅接收**：`01_prompt/` 与 `02_starter_and_assets/`（含本模板、`weapons_waves.json`、`arena_layout.svg`、`ASSETS_LICENSE.md`）；
> - **验收侧隐藏目录**：`03_reference_solution/`、`04_verification/` 与根目录 `verify.mjs` 不向候选人分发，仅在评测侧运行黑盒验收。

## 1. 已预置的最小可扩展骨架
- `44 × 32` 俯视角 3D 竞技场地板、**发光地面网格**、外围能量护栏与 4 根 1:1 物理/视觉比例掩体能量柱（`r=1.25, h=2.6`）；
- 俯视透视摄像机、DPR 上限（`<= 2`）、按需 `preserveDrawingBuffer`（`?capture=1`）、`ResizeObserver` 自适应；
- 固定步长主循环骨架（`FIXED_DT = 1/60`）、键盘输入状态收集器、最小 HUD/按钮占位与每帧 `deepFreeze(window.__GAME_STATE__)` 契约发布；
- 完整契约类型定义（`src/config.ts`）与零依赖防空壳自检脚本（`test/anti_shell.test.mjs`，在未实现的起始模板上预期失败，实现后应通过）。

## 2. 候选人提交要求与必须保留的接口
1. **提交目录结构**：在当前工程目录内补齐解耦模块（建议 `src/sim/world.ts`、`src/pc/Arena3D.ts`、`src/ui/Hud.ts`、`src/audio/AudioSynth.ts` 与单元测试），保证 `npm ci && npm run typecheck && npm run build` 退出码为 `0`。
2. **必须保留的标准 DOM 钩子 ID**：
   - `#application-canvas`（PlayCanvas 主画布）
   - `#start-btn`（开始任务按钮）
   - `#pause-btn`（暂停/继续按钮）
   - `#mute-btn`（静音开关按钮）
   - `#restart-btn`（结算页重开按钮）
3. **必须实现的只读状态契约**：每帧向 `window.__GAME_STATE__` 发布深度冻结（`deepFreeze`）快照，字段完整对齐 `src/config.ts` 的 `StarterGameStateContract` 与 `01_prompt/game_design_spec.md` 第 3.3 节。
4. **禁用项与合规红线**：
   - 严禁依赖 PlayCanvas 云编辑器账号或外链 CDN 美术/音频/字体素材；构建产物 `dist/` 必须可纯离线静态运行；
   - 严禁通过伪造 `window.__GAME_STATE__` 或绕过真实渲染/物理碰撞来应付黑盒测试（验收侧会检查 WebGL 色彩数、动态帧差、物理位移与真实胜负闭环）；
   - 不包含多人联机后端与原生移动端打包。

## 3. 运行、构建与自检命令
> 注：首次 `npm ci` 需联网拉取 npm 官方包；Node 版本要求 `^20.19.0 || >=22.12.0`（避免非 LTS Node 21）。构建产物 `dist/` 支持纯离线静态运行。

```bash
npm ci
npm run typecheck
npm run build
npm run preview
# 候选人完成核心实现后可运行零依赖防空壳自检（未实现模板上预期失败）：
npm run test:candidate
```

## 4. 评测评分流程
验收侧将把候选人提交产物放入独立环境，按 `04_verification/`（隐藏）执行：静态构建与类型检查 → 确定性模拟单测 → 20 种子平衡检查 → Playwright SwiftShader 黑盒自动试玩（含真实胜利、真实失败、重开清零、动态帧差与截图目检），对照 19 条四维度 Rubric（总权重 100 分，全部通过为达标）完成评分。
