# Orbital Vanguard（轨道先锋）— PlayCanvas 3D 俯视角射击基准交付包

> ClawHunt 订单 `#15574`（`B2 PlayCanvas·俯视角射击·中等`）完整可复现交付仓库（Rev 1.2 定版）。
> 零外部版权美术/音频素材、零 PlayCanvas 云编辑器账号依赖；首次安装依赖后，构建产物 `dist/` 支持 100% 离线静态运行与无头自动化验证（桌面端键鼠操控，不含移动端触屏适配）。

## 目录结构与评测分发边界

- **候选人/待评测模型可见目录**：`01_prompt/` + `02_starter_and_assets/`
- **验收侧隐藏参考与测试目录**：`03_reference_solution/` + `04_verification/` + `verify.mjs`

```text
B2-15574-orbital-vanguard-pc/
├── .gitattributes                           # 强制文本 LF、PNG 二进制，保障跨平台克隆 SHA-256 一致
├── .gitignore                               # 排除 node_modules/、dist/ 与临时文件
├── LICENSE                                  # MIT + CC0 1.0 双重授权（附官方链接，覆盖 AI 训练、评测与改写）
├── TRACEABILITY.md                          # 验收标准 ↔ 原始需求 ↔ 四维度 19 条 Rubric ↔ 测试双向追溯矩阵
├── UNIQUENESS.md                            # 原创性声明与全仓交付文件 SHA-256 校验清单（0 mismatch）
├── verify.mjs                               # 真一键跨平台验收脚本（版本检查、依赖、官方浏览器、构建、28 单测、20 种子平衡、2 遍 E2E）
├── 01_prompt/
│   ├── game_design_spec.md                  # 完整原始需求（3 轮演进、分批波次、数值契约、DOM 钩子与深度冻结观测接口）
│   ├── design_revisions.md                  # 【加分 1】Rev 0.1 → 1.2 五版设计改版与数值平衡记录
│   └── ai_dev_trace.md                      # 【加分 2】完整 AI 开发、排错与多轮严审精修轨迹
├── 02_starter_and_assets/
│   ├── ASSETS_LICENSE.md                    # 原创资产、直接依赖精确版本与传递依赖许可证汇总（67/150/2）
│   ├── weapons_waves.json                   # 3 武器 / 3 类敌人 / 3 波分批增援 / 4 掩体柱唯一数值契约源
│   ├── arena_layout.svg                     # 原创俯视竞技场矢量布局图（r=1.25 1:1 掩体柱与分批出生点）
│   └── starter_template/                    # 可独立构建的 PlayCanvas 起始工程（最小循环骨架、契约桩与防空壳自检）
├── 03_reference_solution/                   # 完整可玩 PlayCanvas 3D 俯视角射击参考成品 + 28 条确定性单测
└── 04_verification/
    ├── balance_sim.mjs & balance_report.json # 20 种子可复现无作弊平衡模拟脚本与原始报告（熟练 75% vs 弱策略 0%）
    ├── e2e_playtest.mjs & e2e_report.json   # 【验收 1】官方托管 Chromium 连续 2 遍 × 12 项真胜/真败闭环自动试玩
    ├── agent_playtest_guide.md              # 【验收 2】Agent 试玩方案、反空壳指南与深度冻结只读状态观测契约
    ├── rubric.json & RUBRIC.md              # 四维度 19 条客观判定 Rubric（100 分权重，拆分胜利/失败闭环与防空壳守卫）
    ├── playtest_feedback.md                 # 【加分 3】实机试玩反馈、20 种子平衡表、性能包体数据与 7 张截图逐张核验
    ├── unit_test.log & build.log            # 脱敏、零 ANSI、零本机路径的 28 单测、双工程构建与防空壳日志
    └── screenshots/                         # 7 张 1280×720 终版实测截图（标题/脉冲/激光冲刺/Wave2精英/胜利/失败/暂停）
```

## 干净环境复现与验收命令

### 环境要求
- **Node.js**：`^20.19.0` 或 `>=22.12.0`（推荐 LTS 20/22/24，避免非 LTS 的 Node 21），`npm 10+`。
- **网络说明**：首次 `node verify.mjs`（含 `npm ci` 与自动安装与 `playwright` 精确匹配的官方托管 Chromium）需联网；**构建完成后，`dist/` 产物 100% 离线静态运行**。

### 方式一：真一键全量验收（推荐，克隆后直接运行，自动管理 preview 进程零残留）

```bash
node verify.mjs
```
`verify.mjs` 会自动依次完成：Node 版本校验 → 三子工程 `npm ci` → 校验并按需安装 Playwright 官方托管 Chromium → `03_reference_solution` 类型检查 / **28 条单测** / 构建 → `starter_template` 类型检查 / 构建 → **20 种子平衡模拟**（`balance_sim.mjs`）→ 自动起停 preview 并连续执行 **2 遍 12 项 Playwright SwiftShader E2E**（真实胜利 + 真实失败 + 双重开 + 三视口 HUD 零重叠 + 7 张截图）。

- 依赖已安装时可加 `--skip-ci` 跳过重复 `npm ci`；
- 极简 Linux 容器若缺少 Chromium 系统动态库，先执行一次：`cd 04_verification && npm ci && npx playwright install --with-deps chromium`；
- 若需显式指定本地浏览器，可传 `--executable <path>` 或环境变量 `PLAYWRIGHT_EXECUTABLE_PATH`。

### 方式二：分步手动命令（兼容 Linux / macOS bash 与 Windows PowerShell）

**Linux / macOS (bash)**：
```bash
cd 03_reference_solution && npm ci && npm run typecheck && npm test && npm run build
cd ../02_starter_and_assets/starter_template && npm ci && npm run typecheck && npm run build
cd ../../04_verification && npm ci && npx playwright install --with-deps chromium
node balance_sim.mjs --report balance_report.json
node e2e_playtest.mjs --serve --runs 2 --report e2e_report.json
```

**Windows (PowerShell)**：
```powershell
Set-Location 03_reference_solution; npm ci; npm run typecheck; npm test; npm run build
Set-Location ..\02_starter_and_assets\starter_template; npm ci; npm run typecheck; npm run build
Set-Location ..\..\04_verification; npm ci; npx playwright install chromium
node balance_sim.mjs --report balance_report.json
node e2e_playtest.mjs --serve --runs 2 --report e2e_report.json
```

> 如需亲自打开浏览器游玩：进入 `03_reference_solution` 运行 `npm run preview`，在浏览器访问本机预览地址 `localhost:4173`（按 `Ctrl+C` 停止预览服务）。
