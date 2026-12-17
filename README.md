# 小猴学堂（Monkey Academy）

给学龄前 / 低年级孩子玩的算一算小游戏。一套前端代码同时分发给 **Windows 桌面（Tauri 2）** 与 **Android TV（原生 WebView 壳）**，也支持手柄和电视遥控器操作。

- 固定 1920×1080 逻辑舞台，等比缩放适配任意窗口比例
- 纯逻辑与渲染彻底分离，玩法规则全部可单测（当前 79 个用例）
- 兼容下限做到 Chromium 66（适配小米电视 MIUI TV 2.28 实测 WebView 66.0.3359.158）
- 存档沿用旧版键名（`mathBest` 等），升级不丢进度

## 快速开始

```bash
npm install
npm run dev        # 开发服务器，默认打开第一个游戏
npm run typecheck  # tsc --noEmit（strict + noUnusedLocals）
npm test           # vitest run
npm run build      # typecheck + vite build → dist/
npm run preview    # 预览构建产物
```

开发时用查询参数或 hash 指定游戏：`http://localhost:5173/?game=math` 或 `http://localhost:5173/#math`。

## 目录结构

```
src/
├─ main.ts                 # 只做 bootstrap：取 #stage → 选游戏 → 挂载
├─ assets/brand/           # 跨游戏共享的品牌图（猴子表情）
├─ games/
│  ├─ registry.ts          # import.meta.glob 自动发现 games/*/index.ts
│  └─ math/
│     ├─ index.ts          # GameDefinition（id / name / storagePrefix / mount）
│     ├─ controller.ts     # 装配层：动作 → 会话方法，事件 → 视图
│     ├─ core/             # 纯逻辑，零浏览器 API，可跑在 node 环境
│     ├─ render/           # 视图与模板，只认 core 抛出的事件
│     └─ styles/           # 按屏幕区域切分的样式
└─ shared/
   ├─ core/                # 通用分/随机数/音效名/主循环
   ├─ platform/            # 存储、音频、壳探测(shell)、全屏、输入（键盘/手柄）、调试探针
   ├─ shell/               # GameHost / GameDefinition 契约与外壳初始化
   ├─ ui/                  # 舞台、场景、特效（ts 与 css 同目录）
   └─ styles/              # 只剩全局：tokens / base

android/                   # Android TV 壳（Kotlin，约 150 行）
src-tauri/                 # Windows 壳（Tauri 2，Rust 0 行业务代码）
scripts/                   # 构建期脚本（同步 dist 到 android assets）
```

路径别名：`@/` → `src/`，`@assets/` → `src/assets/`。新增代码请用别名，不要再写 `../../..`。

## 三条架构约定

1. **`core/` 不碰浏览器。** 不改 DOM、不读 localStorage、不自己起定时器；时间由外部 `update(now)` 注入，随机源通过 `Rng` 注入。这样玩法规则能在 `environment: 'node'` 下直接测。
2. **事件单向流。** `core` 只 `emit` 「发生了什么」（`score` / `reward` / `settings` …），`render` 决定长什么样，`platform` 决定发什么声音。新增表现不要反过来让 core 认识 DOM。
3. **一切坐标都在舞台坐标系里。** 舞台整体被 `transform: scale()` 缩放，所以「先量位置再定位」必须过 `toStagePoint()` 换算；直接写 `getBoundingClientRect()` 的结果会在非 1:1 窗口下偏移。

## 新增一款小游戏

1. 建目录 `src/games/<id>/`，在其中写 `index.ts` 并导出 `game`：

   ```ts
   import './styles/game.css';
   import type { GameDefinition } from '@/shared/shell/types';

   export const game: GameDefinition = {
     id: 'pinyin',
     name: '认一认',
     storagePrefix: 'pinyin', // 存档键自动加前缀，与其它游戏隔离
     mount: mountPinyinGame,
   };
   ```

2. 写 `controller.ts`，实现 `mount(host): { unmount }`。宿主给到 `root`（舞台）、`profile`（desktop/tv）、`audio`、`storage`、`onAction`、`onGamepadConnected`。
3. 按 `core/`（纯逻辑 + 测试）、`render/`（视图）、`styles/`（样式）三层拆分，规则别写进 controller。
4. `unmount` 里做干净收尾：停循环、退订 `onAction`、清定时器、清空 `root`。
5. 跑 `npm run typecheck && npm test`，注册表会自动发现新游戏，公共层无需改动。

## 操作映射

| 动作 | 键盘 | Xbox 手柄 | 电视遥控器 |
| --- | --- | --- | --- |
| 移动焦点 | 方向键 | 十字键 / 左摇杆 | 方向键 |
| 输入当前数字 | 数字键 | A | OK |
| 提交答案 | Enter | B | 长按 OK |
| 退格 | Backspace | X | 返回（短按） |
| 打开设置 | Esc | Y / Select | 长按返回 |
| 图鉴 | G | RB | — |
| 全屏 | F / F11 | — | — |
| 重开一局 | — | Start | — |

长按阈值 450ms；遥控器只保证方向键 + OK + 返回，所以「提交」「设置」用长按补齐，**「返回」短按承担退格**（否则输错一位数字就只能提交认罚）。

部分电视的 WebView 对遥控器只给 `keyCode`、`e.key` 是 `Unidentified`，`keymap` 里按 Android KeyEvent 码（19~22 / 23 / 66 / 4）做了兜底。

## 存档

`localStorage` 键名 = `storagePrefix + key`，前缀 `math` 与旧版兼容：

| 键 | 内容 |
| --- | --- |
| `mathBest` | 最高分 |
| `mathCollection` | 已解锁的食物 id |
| `mathFoodCounts` | 每种食物累计获得次数 |
| `mathSettings` | 难度 / 加法档 / 减法档 / 音效 / 自动下一题 |

读盘一律过 `sanitizeSettings()` 之类的白名单校验，脏值退回默认；`localStorage` 不可用（受限 WebView、`file://`）时自动降级到内存存储。

## 打包 Windows（Tauri 2）

```bash
npm run build:windows
# → src-tauri/target/release/bundle/nsis/MonkeyAcademy_1.0.0_x64-setup.exe
```

- 安装包约 **4–6MB**，不带运行时，依赖系统 WebView2（Win10/11 已内置）
- 退出走 `src/shared/platform/shell.ts`：检测到 `window.__TAURI__` 就调 `plugin:process|exit`
- 未签名会有 SmartScreen 提示，家庭使用可接受；要消除需买代码签名证书

首次构建会下载 Rust 依赖（400+ crate），本地需要 Rust + MSVC。

## 打包 Android TV

```bash
npm run build:android      # 构建前端并同步到 android/app/src/main/assets/www
cd android
gradle assembleRelease     # 需要 JDK 17 + Android SDK 34
# → android/app/build/outputs/apk/release/app-release.apk
```

- APK 约 **2MB**，不含 native so，单包兼容 armv7 / arm64
- 装法：U 盘拷贝安装、`adb install`、或当贝市场等第三方市场
- 电视桌面能显示图标的前提：manifest 里有 `LEANBACK_LAUNCHER` category + `android:banner`（320×180）

壳只做 HTML 做不到的四件事：**D-pad 键值转发、返回键语义、沉浸式全屏、保持屏幕常亮**。

另外壳里按扩展名兜底静态资源 MIME（避免老 Android 把 `.js` 识别成 `text/plain` 导致 ES module 被严格 MIME 检查拦掉），并把 WebView 的 JS 控制台输出打到 logcat：`adb logcat -s MonkeyAcademy`。

一项容易踩的坑：assets 通过 `WebViewAssetLoader` 映射到 `https://appassets.androidplatform.net/`，**不能用 `file://`** —— 后者会让 `<script type="module">` 被 CORS 拦掉，页面直接白屏。

## 兼容下限（Chromium 66）

下限是 **Chromium 66**，对应小米电视 MIUI TV 2.28 自带的系统 WebView（实测 66.0.3359.158），写死在 `vite.config.ts` 的 `build.target` / `cssTarget`。ES2020 语法（`?.`、`??`、逻辑赋值等）由 esbuild 降级；Windows 端 WebView2 始终满足。

以下能力在 Chromium 66 已支持，可以直接用：

| 能力 | 起始内核 |
| --- | --- |
| CSS 变量 | 49 |
| Pointer Events | 55 |
| CSS Grid、`grid-gap` | 57 |
| ES Module、`import.meta` | 61 / 64 |
| `ResizeObserver` | 64 |

以下写法在 Chromium 66 上会直接白屏或布局失效，**不要使用**：

| 能力 | 起始内核 | 替代做法 |
| --- | --- | --- |
| 可选链、空值合并 | 80 | 交给 esbuild 按 target 降级即可 |
| `Array.prototype.flat` | 69 | `reduce` + `concat` |
| `replaceChildren` | 86 | `textContent = ''` |
| `Element.getAnimations` / `Animation.finished` | 76 / 84 | 自己保存 `Animation` 句柄 + 定时器 |
| `conic-gradient` | 69 | 预生成 SVG 背景 |
| `min()/max()/clamp()` | 79 | 定值 + `max-width` 等 |
| flex `gap` | 84 | 子项 margin |
| `inset` 简写 | 87 | 构建期会自动降级，源文件仍可写 |
| `:has()`、容器查询 | 105 | 避免使用 |

## TV 轻量模式

`createHost` 在 `profile === 'tv'` 时给 `#stage` 挂 `.tv` class，`src/shared/ui/tv-mode.css` 用 `.stage.tv` 覆盖电视端样式；桌面端保持完整动效。同时渲染层按 `profile` 做运行时降级：

| 项 | 桌面端 | TV 端 |
| --- | --- | --- |
| 常驻装饰动画（太阳/云/扫光/按钮脉冲/奖励射线/稀有发光/危险脉冲） | 开启 | 关闭（`animation: none`） |
| 隐藏层的动画（开场页收起后、奖励层未弹出时） | 已按状态门控，不空转 | 同左 |
| `filter`（drop-shadow / blur / grayscale） | 保留 | 移除；云改为静态位置 |
| `backdrop-filter` 毛玻璃 | 保留 | 移除，仅保留渐变底色 |
| 倒计时刷新 | 10Hz，仅变化时写 DOM | 同左；用 `transform: scaleX()`，无 transition |
| 答对粒子 / 星星 | 34 / 7 | 10 / 3 |
| 奖励礼花 | 32（稀有）/ 16 | 10 / 6 |
| 猴子帧素材 | 31 张 256×256 WebP（约 450KB） | 同左；按状态预加载并 `decode()`，`img.decoding = 'async'` |
| 手柄轮询 | 有手柄才启动 rAF，无手柄不空转 | 同左 |

另外 `E00.webp` 原为 0 字节损坏文件，已用同状态的 `E01.webp` 补回；所有帧统一从 512×512 降采样到 256×256（显示区域最大 250px），总大小从约 1.27MB 降到约 0.45MB。

**真机核对键值**：在电视上打开 `index.html?keys=1`（或壳里改 URL 加 `?keys=1`），屏幕会实时显示每次按键的 `key` / `code` / `keyCode` / 是否 repeat / 映射成了什么动作，以及当前内核版本与 `gap` / `inset` / `:has()` 的支持情况。遥控器键值只能这样读一次，不要靠猜。

`?profile=tv` 可强制电视按键映射（不依赖 UA 里是否写了 `Android TV`，部分国产电视通常不写）。
