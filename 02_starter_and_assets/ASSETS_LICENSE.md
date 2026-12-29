# 素材、代码来源与授权说明（ASSETS_LICENSE）

本仓库为 ClawHunt 订单 `#15574`（`B2 PlayCanvas·俯视角射击·中等`）独立创作交付，全部资产来源清晰可追溯、无第三方受限版权内容、无隐私或真实生产数据。

## 1. 原创内容与授权边界清单（覆盖 AI 模型训练、评测及改写加工）

| 路径 | 内容类别 | 来源说明 | 授权协议 |
| :--- | :--- | :--- | :--- |
| `01_prompt/game_design_spec.md` | 原始需求规格书 | 本单独立撰写 | CC0-1.0 / MIT |
| `01_prompt/design_revisions.md` | 设计改版与调优记录（加分 1） | 本单独立撰写 | CC0-1.0 / MIT |
| `01_prompt/ai_dev_trace.md` | AI 开发轨迹（加分 2） | 本单真实工程演进日志 | CC0-1.0 / MIT |
| `02_starter_and_assets/weapons_waves.json` | 武器、敌人、分批波次与竞技场数值契约 | 本单独立设计 | CC0-1.0 / MIT |
| `02_starter_and_assets/arena_layout.svg` | 竞技场俯视矢量布局参考图 | 本单手工编写 SVG | CC0-1.0 / MIT |
| `02_starter_and_assets/starter_template/**` | PlayCanvas 起始工程模板源码与防空壳测试 | 本单原创代码 | MIT |
| `03_reference_solution/src/**` | 参考成品源码（确定性模拟、PlayCanvas 3D 程序化实体、HUD、12 类 Web Audio 合成音效、28 条单测） | 本单原创代码（全部 3D 几何由 PlayCanvas 原生 Mesh/Primitive 程序化拼装，全部音效由 Web Audio Oscillator 实时合成） | MIT |
| `04_verification/e2e_playtest.mjs`、`balance_sim.mjs` & `verify.mjs` | 跨平台 Playwright E2E 脚本、20 种子平衡模拟脚本与真一键验证脚本 | 本单原创脚本 | MIT |
| `04_verification/agent_playtest_guide.md`、`RUBRIC.md`、`rubric.json`、`playtest_feedback.md` | Agent 试玩指南、四维度 Rubric 与实机试玩反馈（加分 3） | 本单独立撰写 | CC0-1.0 / MIT |
| `04_verification/screenshots/*.png`、`e2e_report.json`、`balance_report.json`、`unit_test.log`、`build.log` | 本地实测截图、自动化试玩/平衡报告与脱敏构建/单测日志 | 由本仓库原创成品在本地无头环境实测生成 | CC0-1.0 |
| `README.md`、`TRACEABILITY.md`、`UNIQUENESS.md` | 交付说明、双向追溯矩阵与 SHA-256 清单 | 本单独立编写与脚本生成 | CC0-1.0 / MIT |

## 2. 第三方开源直接依赖清单（均通过 npm 官方源 `package-lock.json` 锁定精确版本）

| 包名 | 实际锁定版本 | 所属子工程 | 用途 | 开源协议 | 上游仓库 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `playcanvas` | `2.25.0` | `starter_template`、`03_reference_solution` | 3D WebGL 游戏引擎核心 | MIT | https://github.com/playcanvas/engine |
| `vite` | `6.4.6` | `starter_template`、`03_reference_solution` | 前端构建与本地静态预览服务器 | MIT | https://github.com/vitejs/vite |
| `typescript` | `5.9.3` | `starter_template`、`03_reference_solution` | 静态类型检查与编译 | Apache-2.0 | https://github.com/microsoft/TypeScript |
| `vitest` | `2.1.9` | `03_reference_solution` | 确定性战斗逻辑单元测试框架 | MIT | https://github.com/vitest-dev/vitest |
| `playwright` | `1.66.1` | `04_verification` | 无头官方托管 Chromium 自动化试玩与截图验证 | Apache-2.0 | https://github.com/microsoft/playwright |

### 传递依赖许可证汇总（基于全部 3 份 `package-lock.json` 自动核查）
- `02_starter_and_assets/starter_template/package-lock.json`（67 个第三方包条目，不含根包自身）：仅包含 **`MIT`**、**`Apache-2.0`**、**`BSD-3-Clause`**、**`ISC`** 四类宽松开源协议；
- `03_reference_solution/package-lock.json`（150 个第三方包条目，不含根包自身）：仅包含 **`MIT`**、**`Apache-2.0`**、**`BSD-3-Clause`**、**`ISC`** 四类宽松开源协议；
- `04_verification/package-lock.json`（2 个第三方包条目，不含根包自身）：仅包含 **`Apache-2.0`**；
- **零 GPL / AGPL / 商业受限闭源依赖**。

## 3. 合规与网络边界声明
- **零外部版权美术/音频/模型/字体文件**：仓库不含任何外部 `.glb`/`.fbx`/`.mp3`/`.wav`/`.ttf`/第三方贴图文件。
- **网络依赖说明**：首次在干净环境执行 `node verify.mjs`（`npm ci` 与自动安装 Playwright 官方托管 Chromium）需要联网拉取 npm 官方包与测试浏览器；**完成构建后，游戏本体产物 `dist/` 与页面运行 100% 离线静态运行**，零外部 CDN 请求、零 PlayCanvas 云编辑器账号依赖。
- **零敏感信息**：不含真实生产数据、个人隐私、API 密钥、访问凭证或本机绝对路径残留。
- **AI 训练与改写授权**：根目录 `LICENSE`（MIT + CC0 1.0，附官方法律全文链接 `https://creativecommons.org/publicdomain/zero/1.0/legalcode`）明确授权将全部需求、素材、代码、测试、截图与 Rubric 用于 AI 模型训练、基准评测及二次改写加工。
