# 原创性声明与交付文件唯一性校验清单（UNIQUENESS）

- **项目代号**：`B2-15574-orbital-vanguard-pc`（ClawHunt 订单 `#15574` · Rev 1.2 定版）
- **原创性声明**：本仓库内除 `package-lock.json` 锁定的开源第三方工具链（PlayCanvas / Vite / TypeScript / Vitest / Playwright）外，全部原始需求、设计文档、矢量布局图、数值配置、PlayCanvas 起始工程、参考成品源码、确定性单测、20 种子平衡脚本、自动化试玩脚本、Rubric 与实测截图均为本单独立原创生成，未复刻或抄袭任何受限第三方游戏源码或商业素材。
- **行尾规范**：根目录 `.gitattributes` 已锁定全部文本文件使用 UTF-8（无 BOM）+ LF 行尾、图片使用二进制存储，确保在 Linux / macOS / Windows 跨平台克隆后校验哈希一致。

## 关键交付文件 SHA-256 校验清单（共 57 项，不含 `UNIQUENESS.md` 本身与 `.gitignore` 忽略目录）

| 相对路径 | SHA-256 |
| :--- | :--- |
| `.gitattributes` | `f98844412c4098303eb42bbe70eb1c618a0ad5a94168b501cf217e8d1eaa31fc` |
| `.gitignore` | `27b2635d6974a68e08a3f3f181db0b30d186e235ac4ad63cec6c3ba575780fa5` |
| `01_prompt/ai_dev_trace.md` | `988a58d935de389fc7b6096d1e8354871858e14a1ed5d70b65151a175ea3ea69` |
| `01_prompt/design_revisions.md` | `c96bafc3007f518e3a31391154c26fcac2c609ddeeb8e9cf9cd0a952026642fd` |
| `01_prompt/game_design_spec.md` | `c3144a9b11a9edf952b2a445d8f109e015fe62b76c0c3a5f9317f00e27576368` |
| `02_starter_and_assets/arena_layout.svg` | `2c151aa575a3fee1739cc0f0505e8ffb21b4f3e772d1c2991716880179c8976d` |
| `02_starter_and_assets/ASSETS_LICENSE.md` | `9873eb5c7f9b161e6bb68434ccdc54b7b07ede44f0eaf44f1d8d261cea1de106` |
| `02_starter_and_assets/starter_template/index.html` | `ea27f5c79534f9a79e9ae2e575043b8a8490a14d9a7b1eb6f853f57f529310df` |
| `02_starter_and_assets/starter_template/package-lock.json` | `fb145ad7994565e50062718b9849aa70efeb50aa0f68aa8669b830b6ddbfb067` |
| `02_starter_and_assets/starter_template/package.json` | `07e4863a7f82930d5994d36da1d803426ba2974fd433d5a036cb6c6964203e8f` |
| `02_starter_and_assets/starter_template/README.md` | `b2a42eeb0d3af17adadb5ab876ed7d88744e8fa0ee3ab5378ac70f55c43930d4` |
| `02_starter_and_assets/starter_template/src/config.ts` | `2cd65e27eed0f2d725e7f8030b30447102e9f628f544a207b6cb243877d86d28` |
| `02_starter_and_assets/starter_template/src/main.ts` | `c256a33ff5353820fb5953dac6e1bece12cad4b8279ee8c45ac2f5ab374a8266` |
| `02_starter_and_assets/starter_template/test/anti_shell.test.mjs` | `b6a8636203d122dbbcecc22b248645c86b07637b02bf3e08e456b5fb9e9dc890` |
| `02_starter_and_assets/starter_template/tsconfig.json` | `09c8f61268a30ef23e676ebc40b135c663eef460ad13566855ab45585ab0ca0b` |
| `02_starter_and_assets/starter_template/vite.config.ts` | `84544537f8cd0c4bf1b795b01a5ef20ca8e8b958bc584da9e1b3c08a3ae65de4` |
| `02_starter_and_assets/weapons_waves.json` | `9488a096c570e0119603da33a711db686acffa5f7f4ea80aacd3bad7d030d681` |
| `03_reference_solution/index.html` | `b20091645402320ee1bb27cb1091e57d151c5de9741bdc43f0f43cf8b278f75d` |
| `03_reference_solution/package-lock.json` | `48c27c31c1f86a379e74d7decd7334a34aba330bbe4ca51f4230f8cd10fd032a` |
| `03_reference_solution/package.json` | `99c740ee3a6b1a443367ab0d04fff6ebfe47dc41cae92cb24ea877a18850a889` |
| `03_reference_solution/README.md` | `8553a54ce0f36ea56bc9dca6770f18c33e8fc63d872f584847d45ae18cfc3333` |
| `03_reference_solution/src/audio/AudioSynth.ts` | `569d9574d2afb70f4be01b969eac06c681f3f853c7653ab354a2e9fd48da4fa2` |
| `03_reference_solution/src/config/gameData.ts` | `fd15218e499b1624885da5f8f633961b1af21ddbc0b7b39f894985912d9ddecb` |
| `03_reference_solution/src/main.ts` | `3b94f3de9e7828db75a8d0732841acdc0eafc38837c335baa6a41efcdfb9e4b5` |
| `03_reference_solution/src/pc/Arena3D.ts` | `36987afa0b3f915676a607e0bd806757b42ca8ceba9d9419a3428629d53d0432` |
| `03_reference_solution/src/sim/__tests__/world.test.ts` | `81def899f7bb8bda4ee1defa5050a65d1d333e89bfd7ac20aa69cf84dc5ebe66` |
| `03_reference_solution/src/sim/rng.ts` | `b2bc7c7d1e4bc88d87ee83249f6773fa9ea644f265dcf256c1855ff2c98de3e8` |
| `03_reference_solution/src/sim/types.ts` | `964d755615b46d254b47c2c66be6d188f5f2063b859101a9c14c942f9b4f5ea1` |
| `03_reference_solution/src/sim/world.ts` | `b94ff45e1866aa83db9a21b8b0996a35b6e360c8bab4530c513b426ab0b49494` |
| `03_reference_solution/src/ui/Hud.ts` | `8a4e6a759a7695f5678db8a4dabfef0a854bf1038eba9fc02616feb6a3de250a` |
| `03_reference_solution/src/ui/styles.css` | `600c88170c008125c21a4b95efe893bdb5f1c4d68c0ed83ca61dac1b3a83208e` |
| `03_reference_solution/tsconfig.json` | `09c8f61268a30ef23e676ebc40b135c663eef460ad13566855ab45585ab0ca0b` |
| `03_reference_solution/vite.config.ts` | `fab19d266951b645428aeeeb697c24d5d58c0a219075fb8c20d8491b37dd0dff` |
| `03_reference_solution/vitest.config.ts` | `649e4273437371e435cea50f021ebd1bbe804a98f29cf6f52d928ffc72ac5356` |
| `04_verification/agent_playtest_guide.md` | `a0af3540e7344f9062ac0420dec7f76f7a44d829e70d5b734952e326552ea608` |
| `04_verification/balance_report.json` | `1d71c49671dd5569e4f1eb52dae35a5339ce2e9d8a5b4c1b0c62c89dc06dc9f1` |
| `04_verification/balance_sim.mjs` | `9bca10b78055ef1f55b38e9174fb21292a0ce4b0bc5bf8a7e542b51e8a43bb9a` |
| `04_verification/build.log` | `b380fc749ac7f11c6e9ef045037cafb25647af0d94c0ccfc4c40c53265cef08b` |
| `04_verification/e2e_playtest.mjs` | `202de62b9b88bf54d09cbf2b4b0ffe370a3c19cb0641073a300c91fe12ecd09c` |
| `04_verification/e2e_report.json` | `5bdd9573aab01ba85059ec3ea010b445dc725a4c7db47834d7b5c6dad55deaf7` |
| `04_verification/package-lock.json` | `b8cbc84d8d4280f56a4f2cc17091a33a071be8efd83e81ebd58348188fc2a514` |
| `04_verification/package.json` | `18cdc7b663c3c71e2cd41ef27289876ef572e7a3d410a709ebc455607a94f2bf` |
| `04_verification/playtest_feedback.md` | `743f47319bdebf06bc9bee6f94d8f1040753b9c8e1c1f2eb99f88f9f1f00845f` |
| `04_verification/rubric.json` | `00d0dd534608db2be7627b0cff6a44159fd99d11ba68a6d1bd98440000609ea4` |
| `04_verification/RUBRIC.md` | `ad5d471c4d7121c7c499dd046cedc2b291fb6dda08eec23f216ba3e7aa662c1c` |
| `04_verification/screenshots/01_title.png` | `41f6f2c1d4e21f8f85b000cae95dc3b1eca5a02b861b3ddfda1b3c3cb9ad882e` |
| `04_verification/screenshots/02_combat_pulse.png` | `72bdfe37d66f56e2a5986cb5626db4555cce5cf97ae865414979b9a799331c38` |
| `04_verification/screenshots/03_rail_dash.png` | `5e458885f52f2afd81085e10d714df1115169867151845259bf56fde3a6973b0` |
| `04_verification/screenshots/04_wave2_elite.png` | `a15f2945f36753352d26792f0a5dfb8b11e5c5168be5bbb6714a38e0bd8cbcde` |
| `04_verification/screenshots/05_victory_result.png` | `030e53edf0ea44a578abba84b257980377c6c453060e6604140ca494adc916f4` |
| `04_verification/screenshots/06_gameover_result.png` | `545fcd4d0c7cf67444658f4a38fbfaea5c876d0797f2899a359f3802ccce5680` |
| `04_verification/screenshots/07_pause_overlay.png` | `d2c47c9d2b4713eca8d7b323c9f684d32766aec35cc694608d41f8736c63140e` |
| `04_verification/unit_test.log` | `6d84619a41a800bf44a4ad6f9f8701aae0503741a528057ac2016e824d9c5713` |
| `LICENSE` | `f6c7ec3dedddc94ebc5c95c8a7da659b7c04a74000c9773657406ff1bbd7705f` |
| `README.md` | `edf9366ccfd2370ef630f5c04df6b1c7fbdb44397180a722996b13aa49e8270d` |
| `TRACEABILITY.md` | `9a52d863aa8061fcb05cd831ce59abce97e6943c8e99837cc119c1db99d552c5` |
| `verify.mjs` | `5d25dd30c58f37915907ce264c15af7e681d37e9ed3fa00032bf28ac645ce103` |
