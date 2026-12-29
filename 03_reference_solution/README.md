# Orbital Vanguard — PlayCanvas 参考成品（`03_reference_solution`）

基于 npm `playcanvas@2.25.0` + TypeScript + Vite 构建的 3D 俯视角科幻机甲射击完整参考实现，零外部美术/音频素材依赖，构建产物 `dist/` 支持 100% 离线静态运行。

## 核心架构
- `src/config/gameData.ts`：强类型武器、敌人、分批波次、竞技场配置（通过单测 `#26` 与 `02_starter_and_assets/weapons_waves.json` 逐字段强一致校验）。
- `src/sim/world.ts`：无 DOM/WebGL 依赖的固定步长（`dt = 1/60`）确定性战斗内核、`Mulberry32` 伪随机、扫掠贴脸碰撞、切向绕柱寻路、远程视线/前摇、分批增援预警、激光边界裁剪与 `deepFreeze` 快照。
- `src/pc/Arena3D.ts`：纯代码 PlayCanvas 3D 渲染层（陡角软阴影、镂空中心双环战术标记、1:1 比例能量柱、武器联动配色机甲、双翼无人机、双管炮台、双环旋转护盾精英、裁剪激光束、出生预警环、带光环血包、钳制式高净空相机、DPR `<= 2` 上限、按需 `preserveDrawingBuffer`、`ResizeObserver` 与 FPS/帧时间采集）。
- `src/audio/AudioSynth.ts`：纯 Web Audio API 12 类事件程序化合成音效（含取消静音自动解锁与无头环境静默降级）。
- `src/ui/Hud.ts` & `src/ui/styles.css`：5 状态（`title`/`playing`/`paused`/`victory`/`gameover`）响应式零溢出无重叠 UI、加载与 WebGL 异常提示、安全区钳制敌方血/盾条、连击倒计时条、`aria-label`/`:focus-visible` 无障碍与按钮自动 `blur()` 防串扰。
- `src/main.ts`：窗口级实时鼠标地面投影、`Q/E` 微调与鼠标重锁、`P/Esc` 与失焦自动暂停、深度冻结只读 `window.__GAME_STATE__`。

## 包体与性能说明
- **构建产物分包（`vite.config.ts`）**：通过 `manualChunks: { playcanvas: ['playcanvas'] }` 将上游 `playcanvas@2.25.0` WebGL 引擎单独拆出，业务应用代码仅约 **`53.29 kB`**（gzip **`16.49 kB`**），CSS 约 **`6.56 kB`**（gzip **`1.99 kB`**），HTML 约 **`6.94 kB`**（gzip **`2.41 kB`**）。
- **PlayCanvas chunk 体积说明**：`playcanvas` 独立引擎包约 **`2,176.14 kB`**（gzip **`562.02 kB`**），源于上游全功能 WebGL 引擎单体导出；配置中保留 `chunkSizeWarningLimit: 2500` 并在 `vite.config.ts` 注释明示原因，不以“压警告”掩盖真实包体数据。
- **运行时性能策略**：设置 `maxPixelRatio <= 2` 防止高分屏过度填充像素；普通游玩默认 `preserveDrawingBuffer: false`，仅在截图/自动化验证（`?capture=1` 或 `?e2e=1`）时按需开启。

## 构建、28 条单测与运行
> 注：首次 `npm ci` 需联网拉取 npm 依赖；Node 要求 `^20.19.0 || >=22.12.0`（避免 Node 21）。构建后 `dist/` 支持纯离线打开游玩。

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run preview
```
默认静态预览地址：`http://127.0.0.1:4173`。
