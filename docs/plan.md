# 团队公共库 Monorepo 搭建实施计划（详细版）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 从零搭建一个 pnpm + Turborepo monorepo，包含组件库、方法库、样式库、ESLint 配置、VitePress 文档站和本地调试 playground。

**Architecture:** pnpm workspace 管依赖，Turborepo 管任务编排与缓存，每个库包用 Vite 库模式打包 ESM+UMD，changesets 管版本与发布，VitePress 做组件文档。

**Tech Stack:** pnpm 10, Turborepo 2, Vite 5, Vue 3, VitePress, changesets, ESLint, Prettier

**前置条件：** 已安装 Node.js ≥ 18 和 pnpm ≥ 9。

---

## 进度概览

> 根据当前 git 历史推断的完成状态。勾选题对应已经 commit 的 Task，方括号内是该 Task 对应的最近一次提交。

- [x] Task 1：初始化根工程与 workspace
- [x] Task 2：配置 Turborepo
- [x] Task 3：创建 ESLint 共享配置包 `@my/eslint-config`
- [x] Task 4：创建样式库 `@my/styles`
- [x] Task 5：创建方法库 `@my/utils`
- [x] Task 6：创建组件库 `@my/components`
- [x] Task 7：验证 Turborepo 整体构建链
- [x] Task 8：创建本地调试 playground
- [x] Task 9：创建 VitePress 文档站
- [x] Task 10：配置 changesets 版本管理（Step 1-6 已完成，**Step 7 Verdaccio 发布尚未跑通**）
- [x] Task 11：配置 ESLint 到所有包
- [ ] Task 12：全链路冒烟测试与最终提交
- [ ] Task 13：配置 Git 钩子（husky + lint-staged + commitlint。husky 已装好但 `.husky/pre-commit` 还是占位的 `pnpm test`，待按 Task 13 改成 lint-staged；commitlint 依赖和 `.husky/commit-msg` 钩子待装）
- [ ] **Task 10 Step 7：装 Verdaccio + 首次真实发布**（详细步骤见下文）

**当前最该做的两件事：**

1. 按下面 **Task 10 Step 7** 装好 Verdaccio，跑通一次真实发布（记录 changeset → bump → release）
2. 完成 **Task 12** 的全链路冒烟测试，确认 working tree 干净

做完这两件，整个 plan 的目标就闭环了。再往后的扩展方向见文末「[后续路线图](#后续路线图学完之后的扩展方向)」。

---

## 核心概念速读（先理解再动手）

### 为什么用 pnpm workspace？

普通 npm/yarn 在每个项目都重复装一遍 `node_modules`，磁盘和安装都浪费。**pnpm workspace** 把所有子包放到一个 workspace 里，子包之间通过**软链接**互相引用：

- 你在 `packages/utils` 里改一行代码，`packages/components` 立刻就能用到新代码（因为是软链，不是拷贝）
- 第三方依赖（如 `axios`）只在全局 store 存一份，各项目硬链接过去，磁盘占用极低

### 为什么用 Turborepo？

monorepo 包多了之后，跑 `build` 会很慢。Turborepo 三个核心能力：

1. **拓扑排序并行执行** —— 自动识别包之间的依赖关系，能并行的并行，必须串行的按依赖顺序排好
2. **本地缓存** —— 每个任务根据输入文件算 hash，同样的输入直接返回上次的结果（`FULL TURBO`）
3. **远程缓存** —— 团队 CI 之间共享缓存，同事跑过的构建你不用再跑

### 什么是 Vite 库模式？

Vite 平时用来跑开发服和打包应用（输出 `index.html` + 一堆 chunk）。**库模式（library mode）** 是它专门给"开发 npm 库"准备的：

- 输出 `dist/index.es.js`（ESM 格式，给现代构建工具用）
- 输出 `dist/index.umd.js`（UMD 格式，给 `<script>` 直接引入用）
- `vue` 这种 peer 依赖不打进包，由使用方提供

### 什么是 scope（作用域）？

npm 包名前面的 `@xxx/` 前缀，如 `@my/components`。作用：

1. **防命名冲突** —— 公共 npm 上 `components` 名字早被占了，但 `@my/components` 是你的专属命名空间
2. **绑定私有 registry** —— `.npmrc` 里 `@my:registry=...` 表示"凡 `@my` 开头的包都去私有仓库拉/推"

---

## 文件结构总览

搭建完成后应存在的文件（每个文件职责单一）：

| 文件                                        | 职责                                                             |
| ------------------------------------------- | ---------------------------------------------------------------- |
| `package.json`                              | 根 manifest，定义 workspace 脚本                                 |
| `pnpm-workspace.yaml`                       | 声明 workspace 包目录                                            |
| `turbo.json`                                | Turborepo 任务编排与缓存配置                                     |
| `.npmrc`                                    | pnpm 行为配置（私有 registry 可选）                              |
| `.nvmrc`                                    | 锁定 Node 版本                                                   |
| `.gitignore`                                | 忽略 node_modules、dist 等                                       |
| `.husky/pre-commit`                         | git commit 前自动跑 lint-staged（见 Task 13）                    |
| `.husky/commit-msg`                         | git commit 前校验提交信息格式（见 Task 13）                      |
| `lint-staged.config.mjs`                    | lint-staged 配置：暂存文件按后缀跑 eslint/prettier（见 Task 13） |
| `commitlint.config.mjs`                     | commitlint 配置：继承 Conventional Commits 规范（见 Task 13）    |
| `packages/eslint-config/package.json`       | ESLint 共享包定义                                                |
| `packages/eslint-config/index.js`           | ESLint 规则                                                      |
| `packages/styles/package.json`              | 样式包定义                                                       |
| `packages/styles/src/variables.scss`        | 设计 token                                                       |
| `packages/styles/src/reset.css`             | 样式重置                                                         |
| `packages/styles/src/index.scss`            | 统一出口                                                         |
| `packages/utils/package.json`               | 方法库包定义                                                     |
| `packages/utils/vite.config.js`             | 库模式构建配置                                                   |
| `packages/utils/src/index.js`               | 统一导出                                                         |
| `packages/utils/src/format.js`              | 格式化函数                                                       |
| `packages/utils/src/request.js`             | axios 封装                                                       |
| `packages/components/package.json`          | 组件库包定义                                                     |
| `packages/components/vite.config.js`        | 库模式构建配置                                                   |
| `packages/components/src/index.js`          | 组件注册与导出                                                   |
| `packages/components/src/button/index.js`   | button 子模块导出                                                |
| `packages/components/src/button/Button.vue` | Button 组件                                                      |
| `packages/components/src/button/style.css`  | button 样式                                                      |
| `playground/package.json`                   | 调试项目定义                                                     |
| `playground/index.html`                     | 入口 HTML                                                        |
| `playground/src/main.js`                    | playground 启动                                                  |
| `playground/src/App.vue`                    | playground 根组件                                                |
| `playground/vite.config.js`                 | 调试服配置                                                       |
| `docs/package.json`                         | 文档站定义                                                       |
| `docs/.vitepress/config.js`                 | VitePress 配置                                                   |
| `docs/.vitepress/theme/index.js`            | 文档站主题（注册组件）                                           |
| `docs/components/button.md`                 | button 文档                                                      |
| `docs/guide/quickstart.md`                  | 快速上手                                                         |
| `docs/index.md`                             | 文档首页                                                         |
| `.changeset/config.json`                    | changesets 配置                                                  |

---

## Task 1: 初始化根工程与 workspace

**目标：** 把仓库根目录配置成一个 pnpm workspace 根，让 pnpm 知道哪些子目录是 workspace 包。

**Files:**

- Modify: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `.gitignore`
- Create: `.nvmrc`
- Modify: `.npmrc`

### Step 1: 确认 Node 与 pnpm 版本

```bash
node -v   # 应 ≥ v18
pnpm -v   # 应 ≥ 9
```

**说明：** Node ≥ 18 是 Vite 5 和 VitePress 的要求。pnpm ≥ 9 是 workspace 和 `workspace:*` 协议稳定的要求。如果没装 pnpm，用 `npm install -g pnpm` 安装。

### Step 2: 补全根 `package.json`

把根 `package.json` 改成以下内容（`packageManager` 字段保留你机器实际的 pnpm 版本，不要改）：

```json
{
  "name": "team-ui",
  "version": "0.0.0",
  "private": true,
  "description": "团队公共组件库、方法库 monorepo",
  "scripts": {
    "dev": "turbo dev",
    "build": "turbo build",
    "lint": "turbo lint",
    "preview": "turbo preview",
    "changeset": "changeset",
    "version": "changeset version",
    "release": "turbo build && changeset publish"
  },
  "devDependencies": {
    "turbo": "^2.3.3"
  },
  "packageManager": "pnpm@10.21.0"
}
```

**字段逐行解释：**

| 字段                                      | 作用                                                               |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `"name": "team-ui"`                       | 根包名字，仅作标识，不会发布                                       |
| `"private": true`                         | **关键**：防止根包被 `npm publish` 误发布。monorepo 根永远不能发布 |
| `"version": "0.0.0"`                      | 占位，根包不发布所以无所谓                                         |
| `"scripts"`                               | 根命令入口，所有命令都委托给 turbo 调度                            |
| `"dev": "turbo dev"`                      | 跑所有子包的 `dev` 脚本（并行，dev 服、文档服等）                  |
| `"build": "turbo build"`                  | 跑所有子包的 `build`，按依赖顺序                                   |
| `"changeset"` / `"version"` / `"release"` | 版本管理流程，见 Task 10                                           |
| `"devDependencies.turbo"`                 | turborepo 作为开发依赖装到根                                       |
| `"packageManager"`                        | corepack 用，锁定团队所有人用同一个 pnpm 版本                      |

### Step 3: 写 `pnpm-workspace.yaml`

```yaml
packages:
  - "packages/*"
  - "playground"
  - "docs"
```

**说明：** 这是 pnpm workspace 的核心配置文件，告诉 pnpm："这些目录下的包都属于同一个 workspace，它们之间可以互相用 `workspace:*` 引用"。

- `packages/*` —— 匹配 `packages/components`、`packages/utils`、`packages/styles`、`packages/eslint-config` 等所有子目录
- `playground`、`docs` —— 这两个是应用项目（不是库），也加进来，这样它们能引用 `@my/*` 包

### Step 4: 写 `.gitignore`

```gitignore
# 依赖目录，绝不入库
node_modules

# 构建产物
dist

# Turborepo 本地缓存
.turbo

# 日志
*.log

# 系统文件
.DS_Store

# VitePress 构建与缓存
.vitepress/cache
.vitepress/dist

# 测试覆盖率
coverage
```

**说明：** 这些目录要么是依赖（应在每台机器 `pnpm install` 时生成），要么是构建产物（应由 CI 重新构建），都不该进 git。`node_modules` 尤其重要 —— 入库会让仓库膨胀几百倍。

### Step 5: 写 `.nvmrc`

```
20
```

**说明：** nvm/fnm/volta 等 Node 版本管理器读到这个文件会自动切到 Node 20。保证团队所有人本地 Node 版本一致，避免 "我这里能跑你那里不行"。

### Step 6: 写 `.npmrc`

先写最简版（暂时不接私有 registry，因为还没装 Verdaccio）：

```ini
# 自动安装 peer 依赖（如 vue 之于组件库），避免手动加一遍
auto-install-peers=true

# peer 依赖版本不匹配时不报错（避免 Vue 版本小差异导致 install 失败）
strict-peer-dependencies=false
```

**说明：** `.npmrc` 是 pnpm/npm 的行为配置文件。这里先不配私有 registry，因为：

- 装依赖阶段不需要 registry（依赖都来自公共 npm）
- 只有发布时才需要 registry（见 Task 10）
- 等你装好 Verdaccio（`pnpm add -g verdaccio && verdaccio`，默认跑在 `http://localhost:4873`），再加这行：

```ini
@my:registry=http://localhost:4873
```

这行的意思是："凡 `@my` 开头的包，都去这个地址拉/推，不去公共 npm"。详见 Task 10。

### Step 7: 安装根依赖

```bash
pnpm install
```

**会发生什么：**

1. pnpm 读取 `package.json` 把 `turbo` 装到根 `node_modules`
2. pnpm 读取 `pnpm-workspace.yaml` 发现 workspace 包，建立内部依赖图
3. 创建 `pnpm-lock.yaml` 锁定所有依赖版本

**验证：** 跑 `pnpm exec turbo --version` 能输出版本号（如 `2.3.3`），说明 turbo 装好了。

### Step 8: Commit

```bash
git add -A
git commit -m "chore: 初始化 monorepo 根工程与 workspace 配置"
```

**说明：** `git add -A` 把所有改动加入暂存区（`.gitignore` 已排除 `node_modules`）。约定俗成用 `chore:` 前缀表示"工程化/配置类改动"，`feat:` 表示新功能，`fix:` 表示修 bug。

---

## Task 2: 配置 Turborepo

**目标：** 告诉 Turborepo 有哪些任务、任务之间怎么依赖、缓存什么产物。

**Files:**

- Modify: `turbo.json`

### Step 1: 写 `turbo.json`

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"],
      "inputs": ["src/**", "package.json", "vite.config.js"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    },
    "lint": {
      "outputs": []
    },
    "preview": {
      "cache": false,
      "persistent": true
    },
    "clean": {
      "cache": false
    }
  }
}
```

**字段逐个解释：**

| 字段                            | 作用                                                                                                                        |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `"$schema"`                     | JSON Schema 地址，让 IDE 有自动补全和校验                                                                                   |
| `"tasks"`                       | 任务定义表，key 是任务名（对应子包 `package.json` 的 `scripts`）                                                            |
| `"build.dependsOn": ["^build"]` | **关键**：`^` 表示"先跑依赖包的同名任务"。比如 components 依赖 utils，那 components 的 build 会等 utils 的 build 跑完才开始 |
| `"build.outputs": ["dist/**"]`  | 告诉 turbo 哪些是构建产物，需要缓存。下次同样输入就直接恢复这些文件                                                         |
| `"build.inputs"`                | 告诉 turbo 哪些文件变化才算"输入变了"。只有这些文件改了才会重新构建，否则命中缓存                                           |
| `"dev.cache": false`            | dev 是开发服，永远不缓存                                                                                                    |
| `"dev.persistent": true`        | 标记为长期运行任务（不会自己退出），turbo 不会等它结束                                                                      |
| `"lint.outputs": []`            | lint 不产生文件产物，所以 outputs 为空                                                                                      |

### Step 2: 验证 turbo 配置有效

```bash
pnpm exec turbo --help
```

**预期：** 打印 turbo 帮助文档，无报错。如果报 `turbo: command not found`，说明 Step 7 的 `pnpm install` 没成功。

### Step 3: Commit

```bash
git add turbo.json
git commit -m "chore: 配置 Turborepo 任务编排"
```

---

## Task 3: 创建 ESLint 共享配置包 `@my/eslint-config`

**目标：** 把团队的代码规范抽成一个独立 npm 包，所有子包都 `extends` 它，规则改一处全团队生效。

**Files:**

- Create: `packages/eslint-config/package.json`
- Create: `packages/eslint-config/index.js`

### Step 1: 创建目录

```bash
mkdir -p packages/eslint-config
```

### Step 2: 写 `packages/eslint-config/package.json`

```json
{
  "name": "@my/eslint-config",
  "version": "0.0.0",
  "description": "团队共享 ESLint 配置",
  "main": "index.js",
  "files": ["index.js"],
  "dependencies": {
    "eslint-plugin-vue": "^9.32.0",
    "@vue/eslint-config-prettier": "^10.1.0"
  },
  "peerDependencies": {
    "eslint": "^9.0.0"
  }
}
```

**字段解释：**

| 字段                          | 作用                                                                                                |
| ----------------------------- | --------------------------------------------------------------------------------------------------- |
| `"name": "@my/eslint-config"` | scope `@my` 下叫 `eslint-config`，约定俗成 ESLint 配置包叫这个名                                    |
| `"main": "index.js"`          | 别人 `extends: ['@my/eslint-config']` 时，加载这个文件                                              |
| `"files": ["index.js"]`       | 发布时只包含 `index.js`，不把测试文件等带进去                                                       |
| `"dependencies"`              | eslint-config 实际依赖的插件（plugin-vue 提供 Vue 规则集，prettier 配置关闭和 Prettier 冲突的规则） |
| `"peerDependencies"`          | ESLint 本身由使用方装（避免一个项目装两份 ESLint）                                                  |

### Step 3: 写规则文件 `packages/eslint-config/index.js`

```js
/**
 * 团队共享 ESLint 配置
 * 这是个 CommonJS 模块，导出一个 ESLint 配置对象
 * 使用方在 .eslintrc.cjs 里写 extends: ['@my/eslint-config'] 即可继承
 */
module.exports = {
  root: true, // 标记为配置根，ESLint 不会继续往上层目录找配置
  env: {
    browser: true, // 允许 window、document 等浏览器全局变量
    es2022: true, // 启用 ES2022 语法全局（如 Promise.allSettled）
    node: true // 允许 process、require 等 Node 全局
  },
  extends: [
    "eslint:recommended", // ESLint 官方推荐规则（catch 未使用变量等）
    "plugin:vue/vue3-recommended", // Vue 3 官方推荐规则（组件命名、props 顺序等）
    "@vue/eslint-config-prettier" // 关闭所有和 Prettier 冲突的格式规则
  ],
  parserOptions: {
    ecmaVersion: "latest", // 支持最新 ES 语法
    sourceType: "module" // 允许 import/export（ESM）
  },
  rules: {
    // 自定义规则覆盖（团队习惯）
    "vue/multi-word-component-names": "off", // 允许单词组件名（如 Item.vue），团队不强制
    "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }] // 未使用变量警告但不报错；下划线开头的参数不算
  }
};
```

### Step 4: 安装依赖

```bash
pnpm install
```

**会发生什么：** pnpm 发现 workspace 里多了 `@my/eslint-config` 包，把它注册进 workspace 依赖图，安装它的 `eslint-plugin-vue` 等依赖。

### Step 5: Commit

```bash
git add packages/eslint-config
git commit -m "feat(eslint-config): 新增团队共享 ESLint 配置"
```

---

## Task 4: 创建样式库 `@my/styles`

**目标：** 把设计 token（颜色、字号、圆角等）和 reset 样式集中管理，所有项目共享一套视觉规范。

**Files:**

- Create: `packages/styles/package.json`
- Create: `packages/styles/src/variables.scss`
- Create: `packages/styles/src/reset.css`
- Create: `packages/styles/src/index.scss`

### Step 1: 创建目录

```bash
mkdir -p packages/styles/src
```

### Step 2: 写 `packages/styles/package.json`

```json
{
  "name": "@my/styles",
  "version": "0.0.0",
  "description": "团队共享样式、设计 token",
  "main": "src/index.scss",
  "style": "src/index.scss",
  "files": ["src"],
  "exports": {
    ".": "./src/index.scss",
    "./reset": "./src/reset.css",
    "./variables": "./src/variables.scss"
  }
}
```

**字段解释：**

| 字段               | 作用                                                                                                                              |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `"main"`           | 兼容旧规范的入口字段                                                                                                              |
| `"style"`          | 一些工具（如 webpack 的 style-loader）会读这个字段定位样式入口                                                                    |
| `"files": ["src"]` | **样式库不打包**，直接把 `src/` 源码发布出去，让使用方用 sass 编译（这样可以拿到设计 token 变量）                                 |
| `"exports"`        | 现代子路径导出：<br>`@my/styles` → 全量样式<br>`@my/styles/reset` → 只引 reset<br>`@my/styles/variables` → 只引变量（设计 token） |

### Step 3: 写 `src/variables.scss`

```scss
// =============================================================
// 设计 token —— 团队所有项目共享的颜色/字号/圆角规范
// 使用方在自己的 scss 里 @use '@my/styles/variables' as *;
// 就能用 $color-primary 等变量
// =============================================================

// 主题色
$color-primary: #409eff; // 主操作色（确认按钮、选中态）
$color-success: #67c23a; // 成功反馈
$color-warning: #e6a23c; // 警告反馈
$color-danger: #f56c6c; // 危险操作（删除）
$color-info: #909399; // 次要信息

// 字号阶梯
$font-size-sm: 12px; // 辅助文本
$font-size-base: 14px; // 正文（默认）
$font-size-lg: 16px; // 标题

// 圆角
$radius-base: 4px; // 按钮、输入框
$radius-round: 20px; // 标签、chip
$radius-circle: 100%; // 圆形头像
```

### Step 4: 写 `src/reset.css`

```css
/* =============================================================
 * 样式重置 —— 抹平浏览器默认样式差异
 * 使用方在入口文件 import '@my/styles/reset'
 * ============================================================= */

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box; /* 关键：让 width 包含 padding 和 border，布局更直观 */
}

body {
  font-family:
    -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 14px;
  color: #303133;
  line-height: 1.5;
}
```

### Step 5: 写 `src/index.scss`

```scss
// =============================================================
 * 样式库统一出口
 * 使用方在入口文件 import '@my/styles' 即可
 * 会先引入变量（供后续 scss 文件使用），再引入 reset
 * ============================================================= */
@use './variables.scss' as *;   // as * 表示把变量导出到当前作用域
@import './reset.css';
```

**为什么用 `@use` 而不是 `@import`：** Sass 官方推荐用 `@use`，它会创建独立命名空间，避免变量污染；`@import` 已被弃用。

### Step 6: Commit

```bash
git add packages/styles
git commit -m "feat(styles): 新增样式库与设计 token"
```

---

## Task 5: 创建方法库 `@my/utils`

**目标：** 把团队通用工具函数（日期格式化、axios 封装等）集中到一个 npm 包，避免每个项目都 copy 一份。

**Files:**

- Create: `packages/utils/package.json`
- Create: `packages/utils/vite.config.js`
- Create: `packages/utils/src/index.js`
- Create: `packages/utils/src/format.js`
- Create: `packages/utils/src/request.js`

### Step 1: 创建目录

```bash
mkdir -p packages/utils/src
```

### Step 2: 写 `packages/utils/package.json`

```json
{
  "name": "@my/utils",
  "version": "0.0.0",
  "description": "团队通用工具函数",
  "type": "module",
  "main": "./dist/index.umd.js",
  "module": "./dist/index.es.js",
  "exports": {
    ".": {
      "import": "./dist/index.es.js",
      "require": "./dist/index.umd.js"
    }
  },
  "files": ["dist"],
  "sideEffects": false,
  "scripts": {
    "build": "vite build",
    "dev": "vite build --watch"
  }
}
```

**字段解释：**

| 字段                   | 作用                                                                     |
| ---------------------- | ------------------------------------------------------------------------ |
| `"type": "module"`     | 整个包默认用 ESM（import/export），而不是 CommonJS（require）            |
| `"main"`               | CommonJS 入口（老规范，`require('@my/utils')` 走这里）                   |
| `"module"`             | ESM 入口（现代打包工具如 Vite/Webpack 走这里）                           |
| `"exports"`            | **现代规范**，优先级最高。`import` 走 ESM，`require` 走 UMD              |
| `"files": ["dist"]`    | 发布时只包含 `dist/`，源码不入库                                         |
| `"sideEffects": false` | 告诉打包工具"本包没有副作用"，使用方可以放心 tree-shaking 掉没用到的函数 |
| `"scripts.build"`      | 用 Vite 库模式打包                                                       |
| `"scripts.dev"`        | watch 模式，文件改了自动重新打包（给 monorepo 内其他包热更新用）         |

### Step 3: 写 `packages/utils/vite.config.js`

```js
import { defineConfig } from "vite";

// Vite 库模式配置
// 区别于应用模式（输出 html + chunks），库模式输出可复用的 JS 模块
export default defineConfig({
  build: {
    lib: {
      entry: "src/index.js", // 打包入口
      name: "MyUtils", // UMD 全局变量名（<script> 引入时挂到 window.MyUtils）
      fileName: (format) => `index.${format}.js` // 输出文件名：index.es.js / index.umd.js
    },
    rollupOptions: {
      output: {
        exports: "named" // 使用命名导出（export { foo }），而不是 default 导出
      }
    }
  }
});
```

**说明：** utils 库不依赖 Vue，所以 `external` 不需要排除 vue。axios 会被打进包里（使用方装了 `@my/utils` 就不需要再装 axios）。

### Step 4: 写 `src/format.js`

```js
/**
 * 日期格式化
 * @param {Date|string|number} date - 日期对象/时间戳/日期字符串
 * @param {string} fmt - 格式模板，支持 YYYY MM DD HH mm ss
 * @returns {string} 格式化后的字符串，无效输入返回空串
 *
 * @example
 *   formatDate(new Date(), 'YYYY-MM-DD')           // '2026-06-24'
 *   formatDate(Date.now(), 'YYYY年MM月DD日 HH:mm')  // '2026年06月24日 14:30'
 */
export function formatDate(date, fmt = "YYYY-MM-DD HH:mm:ss") {
  const d = new Date(date);
  if (isNaN(d.getTime())) return ""; // Invalid Date 兜底

  const map = {
    YYYY: d.getFullYear(),
    MM: String(d.getMonth() + 1).padStart(2, "0"), // 月份从 0 开始，+1；padStart 补零
    DD: String(d.getDate()).padStart(2, "0"),
    HH: String(d.getHours()).padStart(2, "0"),
    mm: String(d.getMinutes()).padStart(2, "0"), // 注意小写 mm = 分钟
    ss: String(d.getSeconds()).padStart(2, "0")
  };
  return fmt.replace(/YYYY|MM|DD|HH|mm|ss/g, (key) => map[key]);
}

/**
 * 数字千分位格式化
 * @param {number|string} num
 * @returns {string} 千分位分隔的字符串，空值返回空串
 *
 * @example
 *   formatThousand(1234567.89)   // '1,234,567.89'
 *   formatThousand(12345)         // '12,345'
 */
export function formatThousand(num) {
  if (num == null || num === "") return "";
  const parts = String(num).split("."); // 拆分整数和小数部分
  // 正则解释：\B 非单词边界，(?=(\d{3})+(?!\d)) 后面每三位一组且组后非数字
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return parts.join(".");
}
```

### Step 5: 写 `src/request.js`

```js
import axios from "axios";

/**
 * 创建预配置的 axios 实例
 * 团队不同项目可以传不同 baseURL，复用拦截器逻辑
 *
 * @param {object} options
 * @param {string} options.baseURL - 接口前缀，如 '/api' 或 'https://api.xxx.com'
 * @param {number} options.timeout - 超时时间（毫秒），默认 15s
 * @returns {import('axios').AxiosInstance} axios 实例
 *
 * @example
 *   const request = createRequest({ baseURL: '/api' })
 *   const data = await request.get('/users')         // 实际请求 /api/users
 *   const data = await request.post('/login', body)   // 响应拦截器已剥掉 .data
 */
export function createRequest(options = {}) {
  const instance = axios.create({
    baseURL: options.baseURL || "/",
    timeout: options.timeout || 15000
  });

  // 请求拦截器：可在此加 token、改 header
  instance.interceptors.request.use(
    (config) => {
      // const token = localStorage.getItem('token')
      // if (token) config.headers.Authorization = `Bearer ${token}`
      return config;
    },
    (error) => Promise.reject(error)
  );

  // 响应拦截器：直接返回 response.data，调用方不用每次写 res.data.data
  instance.interceptors.response.use(
    (response) => response.data,
    (error) => {
      // 统一错误处理（如 401 跳登录）
      // if (error.response?.status === 401) router.push('/login')
      return Promise.reject(error);
    }
  );

  return instance;
}
```

### Step 6: 写 `src/index.js`（统一导出）

```js
// 统一出口：使用方 import { formatDate, createRequest } from '@my/utils'
// 这里重新导出，让包内部结构对外部透明
export { formatDate, formatThousand } from "./format.js";
export { createRequest } from "./request.js";
```

### Step 7: 安装 axios 作为 utils 的依赖

```bash
pnpm --filter @my/utils add axios
```

**命令解释：** `--filter` 是 pnpm workspace 的过滤语法，`pnpm --filter <包名> add axios` 表示"只给 `@my/utils` 这个包装 axios"。执行后 `packages/utils/package.json` 的 `dependencies` 会自动多出 `axios` 字段。

### Step 8: 构建验证

```bash
pnpm --filter @my/utils build
```

**预期：** `packages/utils/dist/` 下生成 `index.es.js` 和 `index.umd.js`。

如果报错 `vite: command not found`，是因为 Vite 没装。临时方案：在根目录 `pnpm add -Dw vite`，或者用 `pnpm --filter @my/utils exec vite build`。

### Step 9: 产物验证

```bash
ls -la packages/utils/dist
```

**预期：** 列出 `index.es.js`（ESM 格式）和 `index.umd.js`（UMD 格式）两个文件。

### Step 10: Commit

```bash
git add packages/utils
git commit -m "feat(utils): 新增方法库（format、request）"
```

---

## Task 6: 创建组件库 `@my/components`

**目标：** 搭建 Vue 3 组件库骨架，含一个示例 Button 组件，能被 Vue 应用 `app.use()` 安装。

**Files:**

- Create: `packages/components/package.json`
- Create: `packages/components/vite.config.js`
- Create: `packages/components/src/index.js`
- Create: `packages/components/src/button/index.js`
- Create: `packages/components/src/button/Button.vue`
- Create: `packages/components/src/button/style.css`

### Step 1: 创建目录

```bash
mkdir -p packages/components/src/button
```

### Step 2: 写 `packages/components/package.json`

```json
{
  "name": "@my/components",
  "version": "0.0.0",
  "description": "团队 Vue 3 业务组件库",
  "type": "module",
  "main": "./dist/index.umd.js",
  "module": "./dist/index.es.js",
  "exports": {
    ".": {
      "import": "./dist/index.es.js",
      "require": "./dist/index.umd.js"
    },
    "./dist/style.css": "./dist/style.css"
  },
  "files": ["dist"],
  "sideEffects": ["**/*.css"],
  "scripts": {
    "build": "vite build",
    "dev": "vite build --watch"
  },
  "peerDependencies": {
    "vue": "^3.4.0"
  },
  "dependencies": {
    "@my/utils": "workspace:*",
    "@my/styles": "workspace:*"
  }
}
```

**关键字段解释：**

| 字段                                       | 作用                                                                                                       |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `"exports"./dist/style.css`                | 额外导出 CSS 文件路径，使用方 `import '@my/components/dist/style.css'`                                     |
| `"sideEffects": ["**/*.css"]`              | **重要**：CSS 文件有副作用（import 就会注入样式），不能被 tree-shake 掉。否则按需引入时样式会丢失          |
| `"peerDependencies.vue"`                   | **关键**：Vue 放 peer，由使用方提供。否则组件库会自己装一份 Vue，和应用的 Vue 实例冲突（指令、响应式都坏） |
| `"dependencies.@my/utils": "workspace:*"`  | 引用本地 workspace 包。`workspace:*` 表示"用 workspace 里的版本"，发布时 changesets 会自动替换成真实版本号 |
| `"dependencies.@my/styles": "workspace:*"` | 同上                                                                                                       |

### Step 3: 写 `packages/components/vite.config.js`

```js
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()], // 让 Vite 能编译 .vue 单文件组件
  build: {
    lib: {
      entry: "src/index.js",
      name: "MyComponents", // UMD 全局变量名
      fileName: (format) => `index.${format}.js`
    },
    rollupOptions: {
      // external：这些依赖不打包进产物，由使用方提供
      external: ["vue"],
      output: {
        globals: { vue: "Vue" }, // UMD 模式下 vue 的全局变量名
        exports: "named",
        // 固定 CSS 产物文件名为 style.css
        // Vite 库模式下 CSS 默认以包名命名（@my/components → components.css）
        // 这里把所有 .css 资源统一改名为 style.css，使用方就能稳定 import '@my/components/dist/style.css'
        assetFileNames: (assetInfo) => {
          if (assetInfo.name && assetInfo.name.endsWith(".css"))
            return "style.css";
          return assetInfo.name;
        }
      }
    }
  }
});
```

**为什么 `external: ['vue']`：** 因为 Vue 是 peerDependencies，使用方已经装了。如果再打包进组件库，产物会很大，而且会出现两个 Vue 实例导致各种诡异问题。

### Step 4: 写 `src/button/Button.vue`

```vue
<!--
 * Button 按钮 —— 业务组件示例
 * 支持类型（type）和禁用状态（disabled），点击触发 click 事件
-->
<template>
  <button
    class="my-btn"
    :class="[`my-btn--${type}`, { 'is-disabled': disabled }]"
    :disabled="disabled"
    @click="handleClick"
  >
    <!-- slot 让使用方自定义按钮内容 -->
    <slot />
  </button>
</template>

<script setup>
// defineProps：声明组件接收的 props
defineProps({
  // type：按钮类型，控制颜色
  type: {
    type: String,
    default: "default" // default | primary | success | warning | danger
  },
  // disabled：是否禁用
  disabled: {
    type: Boolean,
    default: false
  }
});

// defineEmits：声明组件会触发的事件
const emit = defineEmits(["click"]);
function handleClick(e) {
  emit("click", e);
}
</script>

<!-- 引入同目录下的样式文件 -->
<style src="./style.css"></style>
```

### Step 5: 写 `src/button/style.css`

```css
/* Button 基础样式 —— 与设计 token 颜色保持一致 */
.my-btn {
  display: inline-block;
  padding: 8px 16px;
  font-size: 14px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  background: #fff;
  color: #606266;
  cursor: pointer;
  transition: all 0.2s;
  line-height: 1;
}
.my-btn:hover {
  opacity: 0.85;
}

/* 类型变体 */
.my-btn--primary {
  background: #409eff;
  border-color: #409eff;
  color: #fff;
}
.my-btn--success {
  background: #67c23a;
  border-color: #67c23a;
  color: #fff;
}
.my-btn--warning {
  background: #e6a23c;
  border-color: #e6a23c;
  color: #fff;
}
.my-btn--danger {
  background: #f56c6c;
  border-color: #f56c6c;
  color: #fff;
}

/* 禁用状态 */
.my-btn.is-disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
```

### Step 6: 写 `src/button/index.js`

```js
import Button from "./Button.vue";

// 给组件加一个 install 方法，让它能被 app.use(Button) 注册
// 这是 Vue 插件规范：app.use(plugin) 会调用 plugin.install(app)
Button.install = (app) => {
  app.component(Button.name || "MyButton", Button);
};

export default Button;
```

**为什么需要 `install`：** Vue 的 `app.use()` 接受一个对象或函数，如果是对象会调用它的 `install` 方法。这样使用方就可以 `app.use(Components)` 一次性注册所有组件，也可以 `app.use(Button)` 只注册一个。

### Step 7: 写 `src/index.js`（统一注册与导出）

```js
import Button from "./button/index.js";

// 把所有组件收集起来
const components = [Button];

// 整个组件库的 install 方法
// 使用方：app.use(Components) → 全部注册
export const install = (app) => {
  components.forEach((c) => app.use(c));
};

// 默认导出：带 install 方法的对象，可被 app.use() 直接使用
export default { install };

// 命名导出：支持按需引入
// 使用方：import { Button } from '@my/components'
export { Button };
```

### Step 8: 安装 Vue 编译依赖

```bash
# plugin-vue 是开发依赖（构建时编译 .vue）
pnpm --filter @my/components add -D @vitejs/plugin-vue
# vue 也作为开发依赖（构建时需要），运行时由 peerDependencies 提供约定
pnpm --filter @my/components add -D vue
```

**为什么 vue 同时出现在 devDependencies 和 peerDependencies：**

- `peerDependencies`：告诉使用方"你需要装 vue"，运行时用使用方的 vue
- `devDependencies`：组件库自己构建时需要 vue 来编译模板，所以也得装一份

这俩不矛盾 —— peer 是约定，dev 是构建工具链。

### Step 9: 触发 workspace 重新链接

```bash
pnpm install
```

**会发生什么：** pnpm 读取 `@my/components` 的 `workspace:*` 依赖，把 `packages/utils` 和 `packages/styles` 软链到 `packages/components/node_modules/@my/` 下。之后 components 里 `import { foo } from '@my/utils'` 就能直接用了。

### Step 10: 构建验证

```bash
pnpm --filter @my/components build
```

**预期：** `packages/components/dist/` 下生成三个文件：

- `index.es.js`（ESM 产物）
- `index.umd.js`（UMD 产物）
- `style.css`（提取出的样式）

### Step 11: 产物验证

```bash
ls -la packages/components/dist
```

确认三个文件都在。

### Step 12: Commit

```bash
git add packages/components
git commit -m "feat(components): 新增组件库与 Button 组件"
```

---

## Task 7: 验证 Turborepo 整体构建链

**目标：** 确认 turbo 能按依赖顺序构建、能命中缓存、能增量构建。这一步不写代码，纯验证。

**前置：** 如果还没初始化 git，先 `git init`，否则 turbo 会输出一条 `failed to get git status for dirty hash` 的告警（不影响功能，turbo 会回退到内容哈希，但告警看着烦）。

### Step 1: 清理所有产物

```bash
find packages -name dist -type d -exec rm -rf {} + 2>/dev/null
rm -rf .turbo    # turbo 的本地缓存目录
```

**说明：** 清掉 `dist` 和 `.turbo`，模拟全新环境。

### Step 2: 首次全量构建

```bash
pnpm build
```

**预期输出（关键部分）：**

```
@my/utils:build: vite v8.x building...
@my/utils:build: ✓ built in xxx ms

@my/components:build: vite v8.x building...
@my/components:build: ✓ built in xxx ms

 Tasks:    2 successful, 2 total      ← 只统计有 build 脚本的包
Cached:    0 cached, 2 total          ← 首次全部未命中
  Time:    985ms                      ← 秒级
```

**关键观察：**

- 只有 `@my/utils` 和 `@my/components` 两个包跑了构建 —— 因为 `eslint-config`、`styles` 的 `package.json` 里没有 `build` 脚本，turbo 直接跳过（不计入 `Tasks` 总数）
- `@my/components` 在 `@my/utils` 之后构建 —— `dependsOn: ["^build"]` 让它先等依赖项构建完

### Step 3: 再次构建，验证缓存

```bash
pnpm build
```

**预期输出：**

```
@my/utils:build: vite v8.x building...        ← 看起来又跑了一次！
@my/utils:build: ✓ built in 74 ms
@my/components:build: vite v8.x building...
@my/components:build: ✓ built in 74 ms

 Tasks:    2 successful, 2 total
Cached:    2 cached, 2 total      ← ★ 真正的命中指标
  Time:    11ms >>> FULL TURBO    ← ★ 毫秒级 + FULL TURBO 横幅
```

**⚠ 常见误区：** 第二次构建依然会打印 `vite v8.x building...`、`✓ built in 74 ms`，看起来"vite 又跑了一次"。实际上 **vite 进程根本没启动**，turbo 只是把上一次缓存的任务 stdout 原样重放出来。

**判断缓存命中的可靠指标（三选一即可）：**

| 指标              | 命中缓存              | 未命中              |
| ----------------- | --------------------- | ------------------- |
| 末尾 `Cached:` 行 | `2 cached, 2 total`   | `0 cached, 2 total` |
| 末尾横幅          | `>>> FULL TURBO`      | 不出现              |
| 总耗时            | 毫秒级（通常 < 50ms） | 秒级（接近首次）    |

### Step 3.5: 用 `--output-logs` 看干净的缓存输出（可选）

如果不想看被重放的日志，可以用 `--output-logs` 选项：

```bash
pnpm build --output-logs=hash-only     # 只打印 cache hit/bypass 和 hash
pnpm build --output-logs=new-only      # 只打印真正执行的任务日志
pnpm build --output-logs=errors-only   # 完全安静，只有报错才输出
pnpm build --output-logs=full          # 默认行为：重放所有命中任务的日志
```

`hash-only` 的输出示例：

```
@my/utils:build: cache hit, suppressing logs a9be8ddd8e77ad73
@my/components:build: cache hit, suppressing logs 5f8f3e1959650785

 Tasks:    2 successful, 2 total
Cached:    2 cached, 2 total
  Time:    24ms >>> FULL TURBO
```

### Step 4: 改动 utils 触发增量

```bash
echo "// touch" >> packages/utils/src/format.js
pnpm build
```

**预期：**

- `@my/utils:build` 重新构建（输入变了）→ `Cached: 1 cached, 2 total`
- `@my/components:build` 也重新构建（依赖 utils，`^build` 让下游跟着重建）
- 两者的 `Cached` 都是 `0`，没有 `FULL TURBO` 横幅

**为什么 components 也跟着重建：** turbo 把 utils 的产物作为 components 的输入（通过依赖关系推断）。utils 变了 → utils 的 hash 变 → components 的 hash 跟着变 → 两者都 cache miss。

### Step 5: 撤销改动

如果项目已经 `git init`：

```bash
git checkout packages/utils/src/format.js
```

如果还没初始化 git，手动删掉追加的那行：

```bash
# 用 sed 删除文件末尾最后一条 '// touch' 行
sed -i '' -e '$d' packages/utils/src/format.js   # macOS
# sed -i -e '$d' packages/utils/src/format.js    # Linux/Git Bash
```

撤销后再次 `pnpm build` 应重新命中缓存（`2 cached, 2 total` + `FULL TURBO`）。

---

## Task 8: 创建本地调试 playground

**目标：** 搭一个最小 Vue 应用，引用 workspace 里的 `@my/*` 包，开发组件时在这里实时调试 HMR。

**Files:**

- Create: `playground/package.json`
- Create: `playground/index.html`
- Create: `playground/src/main.js`
- Create: `playground/src/App.vue`
- Create: `playground/vite.config.js`

### Step 1: 创建目录

```bash
mkdir -p playground/src
```

### Step 2: 写 `playground/package.json`

```json
{
  "name": "@my/playground",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "preview": "vite preview"
  },
  "dependencies": {
    "vue": "^3.4.0",
    "@my/components": "workspace:*",
    "@my/utils": "workspace:*",
    "@my/styles": "workspace:*"
  },
  "devDependencies": {
    "vite": "^8.1.0",
    "@vitejs/plugin-vue": "^6.0.7",
    "sass-embedded": "^1.0.0"
  }
}
```

**为什么 devDependencies 里要显式声明这三个：**

- `vite` —— `vite.config.js` 第一行 `import { defineConfig } from 'vite'` 需要它
- `@vitejs/plugin-vue` —— `vite.config.js` 第二行 `import vue from '@vitejs/plugin-vue'` 需要它
- `sass-embedded` —— `src/main.js` 里 `import '@my/styles'`，而 styles 入口是 `.scss`，Vite 8 需要这个预处理器来编译

> ⚠ pnpm 的 `node_modules` 是**严格隔离**的，不会像 npm/yarn 那样把根目录的依赖"穿透"给子包。所以即使根目录装了 vite，playground 不显式声明也 import 不到，会报 `Could not resolve '@vitejs/plugin-vue'`。
>
> 如果忘了声明，事后补救：`pnpm --filter @my/playground add -D vite @vitejs/plugin-vue sass-embedded`

````

**字段解释：**

| 字段 | 作用 |
|------|------|
| `"private": true` | playground 不发布 |
| `"scripts.dev"` | 启动 Vite 开发服 |
| `"scripts.preview"` | 预览构建产物（一般 dev 时不用） |
| `"dependencies.vue"` | 真实安装 vue（playground 是应用，提供 vue 给 components） |
| `"workspace:*"` | 引用本地包，改了立即生效 |

### Step 3: 写 `vite.config.js`

```js
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173    // 默认端口，被占用会自动换
  }
})
````

### Step 4: 写 `index.html`

```html
<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Playground - @my/components</title>
  </head>
  <body>
    <!-- Vue 应用挂载点 -->
    <div id="app"></div>
    <!-- 入口脚本，type=module 表示用 ESM -->
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

### Step 5: 写 `src/main.js`

```js
import { createApp } from "vue";
import App from "./App.vue";
import MyComponents from "@my/components"; // 引入本地组件库（软链）
import "@my/styles"; // 引入全局样式

const app = createApp(App);
app.use(MyComponents); // 全局注册所有组件
app.mount("#app");
```

### Step 6: 写 `src/App.vue`

```vue
<template>
  <div class="demo">
    <h1>Playground</h1>

    <!-- 测试不同类型的 Button -->
    <MyButton type="primary" @click="onClick">Primary</MyButton>
    <MyButton type="success">Success</MyButton>
    <MyButton type="warning">Warning</MyButton>
    <MyButton type="danger">Danger</MyButton>

    <!-- 测试 utils 函数 -->
    <p>formatDate: {{ today }}</p>
    <p>formatThousand: {{ money }}</p>
  </div>
</template>

<script setup>
import { Button as MyButton } from "@my/components"; // 按需引入
import { formatDate, formatThousand } from "@my/utils";
import { ref } from "vue";

const today = ref(formatDate(new Date()));
const money = ref(formatThousand(1234567.89));

function onClick() {
  alert("clicked");
}
</script>

<style scoped>
.demo {
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: flex-start;
}
</style>
```

**为什么 `scoped`：** playground 的样式只作用于本组件，不污染组件库。

### Step 7: 安装 playground 依赖

```bash
pnpm install
```

**会发生什么：** pnpm 把 `@my/components`、`@my/utils`、`@my/styles` 软链到 `playground/node_modules/@my/`。

### Step 8: 启动调试服

```bash
pnpm --filter @my/playground dev
```

**预期：**

- 终端显示 `Local: http://localhost:5173/`
- 浏览器自动打开（或手动打开）
- 看到 4 个不同颜色的按钮 + 日期 + 千分位数字

### Step 9: 验证热更新（HMR）

修改 `packages/components/src/button/Button.vue`，把 `<style src="./style.css">` 上面的 padding 从 `8px 16px`（在 style.css 里）改成 `16px 32px`，保存。

**预期：** playground 页面按钮变大，无需刷新。这就是 workspace + Vite 软链的威力 —— 改库的源码，应用立即热更新。

撤销改动：

```bash
git checkout packages/components/src/button/style.css
```

### Step 10: Commit

```bash
git add playground
git commit -m "feat(playground): 新增本地调试项目"
```

---

## Task 9: 创建 VitePress 文档站

**目标：** 给组件库搭一个对外文档站，团队成员查阅组件 API 和 demo。

**Files:**

- Create: `docs/package.json`
- Create: `docs/.vitepress/config.js`
- Create: `docs/.vitepress/theme/index.js`
- Create: `docs/.vitepress/theme/styles.css`
- Create: `docs/index.md`
- Create: `docs/guide/quickstart.md`
- Create: `docs/components/button.md`

### Step 1: 创建目录

```bash
mkdir -p docs/.vitepress/theme docs/components docs/guide
```

**目录约定：**

| 目录               | 作用                                 |
| ------------------ | ------------------------------------ |
| `docs/`            | 文档根目录，VitePress 默认从这里启动 |
| `docs/.vitepress/` | VitePress 配置和主题                 |
| `docs/components/` | 组件文档（每个组件一个 md）          |
| `docs/guide/`      | 指南类文档                           |

### Step 2: 写 `docs/package.json`

```json
{
  "name": "@my/docs",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vitepress dev",
    "build": "vitepress build",
    "preview": "vitepress preview"
  },
  "dependencies": {
    "vue": "^3.4.0",
    "@my/components": "workspace:*",
    "@my/utils": "workspace:*",
    "@my/styles": "workspace:*"
  },
  "devDependencies": {
    "vitepress": "^1.5.0",
    "sass-embedded": "^1.0.0"
  }
}
```

**为什么需要 `sass-embedded`：** 文档站的 `.vitepress/theme/index.js` 里 `import '@my/styles'`，而 `@my/styles` 入口是 `.scss`，VitePress 底层用 Vite，Vite 8 编译 scss 需要这个预处理器。不装的话启动时会看到 `Preprocessor dependency "sass-embedded" not found`。

> VitePress 已经把 `vite`、`@vitejs/plugin-vue` 作为传递依赖装好了，所以 docs 这边不用像 playground 那样再显式声明。

### Step 3: 写 `.vitepress/config.js`

```js
import { defineConfig } from "vitepress";

// VitePress 站点配置
export default defineConfig({
  title: "Team UI", // 浏览器标签 + 站点标题
  description: "团队公共组件库文档", // SEO 描述
  themeConfig: {
    // 顶部导航
    nav: [
      { text: "指南", link: "/guide/quickstart" },
      { text: "组件", link: "/components/button" }
    ],
    // 侧边栏（按目录分组）
    sidebar: {
      "/guide/": [
        {
          text: "开始",
          items: [{ text: "快速上手", link: "/guide/quickstart" }]
        }
      ],
      "/components/": [
        {
          text: "基础组件",
          items: [{ text: "Button 按钮", link: "/components/button" }]
        }
      ]
    }
  }
});
```

### Step 4: 写主题注册文件 `.vitepress/theme/index.js`

```js
// 继承 VitePress 默认主题，并注入我们的组件库
// 这样所有 md 文档里都能直接用 <MyButton>
import DefaultTheme from "vitepress/theme";
import MyComponents from "@my/components";
import "@my/styles";
import "./styles.css";

export default {
  extends: DefaultTheme, // 继承默认主题（导航、侧边栏等）
  enhanceApp(app) {
    app.use(MyComponents); // 注册组件库
  }
};
```

**`enhanceApp` 是什么：** VitePress 提供的钩子，在 Vue 应用创建后调用。在这里 `app.use()` 注册插件/组件，所有 md 文档渲染时都能用。

### Step 5: 写主题样式 `.vitepress/theme/styles.css`

```css
/* 文档站额外样式，可留空占位。
 * 比如调整 demo 容器间距、代码块颜色等。
 */
```

### Step 6: 写首页 `docs/index.md`

```markdown
---
layout: home

hero:
  name: Team UI
  text: 团队公共组件库
  tagline: 基于 Vue 3，按需引入，开箱即用
  actions:
    - theme: brand
      text: 快速上手
      link: /guide/quickstart
    - theme: alt
      text: 组件
      link: /components/button
---
```

**说明：** `---` 之间的部分叫 frontmatter，是页面的元数据。`layout: home` 使用 VitePress 内置的首页布局，hero 区显示标题和按钮。

### Step 7: 写快速上手 `docs/guide/quickstart.md`

````markdown
# 快速上手

## 安装

```bash
pnpm add @my/components @my/utils @my/styles
```

## 完整引入

```js
import { createApp } from "vue";
import App from "./App.vue";
import MyComponents from "@my/components";
import "@my/styles";

const app = createApp(App);
app.use(MyComponents);
app.mount("#app");
```

## 按需引入

```js
import { Button } from "@my/components";
```
````

**注意：** 这里的代码块用四个反引号 ` ```` ` 包裹，因为代码块内部本身就有三个反引号的代码块，需要外层多一个反引号来嵌套。

### Step 8: 写 Button 文档 `docs/components/button.md`

````markdown
# Button 按钮

常用操作触发器。

## 基础用法

```vue
<template>
  <MyButton type="primary">主要按钮</MyButton>
  <MyButton type="success">成功按钮</MyButton>
  <MyButton type="warning">警告按钮</MyButton>
  <MyButton type="danger">危险按钮</MyButton>
</template>

<script setup>
import { Button as MyButton } from "@my/components";
</script>
```

## 禁用状态

```vue
<template>
  <MyButton type="primary" disabled>禁用按钮</MyButton>
</template>

<script setup>
import { Button as MyButton } from "@my/components";
</script>
```

## API

### Props

| 属性     | 说明     | 类型                                                           | 默认值      |
| -------- | -------- | -------------------------------------------------------------- | ----------- |
| type     | 类型     | `'default' \| 'primary' \| 'success' \| 'warning' \| 'danger'` | `'default'` |
| disabled | 是否禁用 | `boolean`                                                      | `false`     |

### Events

| 事件  | 说明       | 回调参数                  |
| ----- | ---------- | ------------------------- |
| click | 点击时触发 | `(e: MouseEvent) => void` |
````

**Vue 代码块自动渲染：** VitePress 看到 ` ```vue ` 代码块会自动编译并渲染成真实可交互的 demo，下方还能展开看源码。这是 VitePress 写组件文档最爽的地方。

### Step 9: 安装依赖

```bash
pnpm install
```

### Step 10: 启动文档站

```bash
pnpm --filter @my/docs dev
```

**预期：**

- 浏览器打开 `http://localhost:5173`
- 首页显示 hero 卡片（Team UI 标题 + 两个按钮）
- 点击导航 → 组件 → Button，看到真实可点击的按钮 demo
- demo 下方有"展开源码"按钮

### Step 11: Commit

```bash
git add docs
git commit -m "feat(docs): 新增 VitePress 文档站与 Button 文档"
```

---

## Task 10: 配置 changesets 版本管理

**目标：** 接入 changesets，让版本号管理和发布变成一条命令搞定，自动处理多包联动版本。

**Files:**

- Modify: `.changeset/config.json`

### Step 1: 安装 changesets

```bash
pnpm add -Dw @changesets/cli
```

**命令解释：** `-D` 表示装到 devDependencies，`-w` 表示装到 workspace 根（不是某个子包）。

### Step 2: 初始化 changeset

```bash
pnpm changeset init
```

**会发生什么：** 生成 `.changeset/config.json` 和 `.changeset/README.md`。如果已存在会跳过。

### Step 3: 写 `.changeset/config.json`

```json
{
  "$schema": "https://unpkg.com/@changesets/config@3.0.0/schema.json",
  "changelog": "@changesets/cli/changelog",
  "commit": false,
  "fixed": [],
  "linked": [],
  "access": "restricted",
  "baseBranch": "develop",
  "updateInternalDependencies": "patch",
  "ignore": ["@my/playground", "@my/docs"]
}
```

**字段逐个解释：**

| 字段                                  | 作用                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `changelog`                           | 用 changesets 内置的 changelog 生成器（自动生成 CHANGELOG.md）                                                                                                                                                                                                                                                           |
| `commit`: false                       | 改动后不自动 git commit（手动控制）                                                                                                                                                                                                                                                                                      |
| `fixed`                               | 空数组 —— 不强制多个包版本同步（如不要求 utils 和 components 版本完全一致）                                                                                                                                                                                                                                              |
| `linked`                              | 空数组 —— 不联动版本（如不要求 A 升级时 B 也升级）                                                                                                                                                                                                                                                                       |
| `access: "restricted"`                | **关键**：发布的包是私有的（restricted），不公开                                                                                                                                                                                                                                                                         |
| `baseBranch: "develop"`               | 主分支名，changesets 据此判断哪些是新增改动。**必须填仓库里真实存在的分支**，否则 `pnpm changeset` 启动时会 warn `Failed to find where HEAD diverged from "xxx"`，所有包都会被标成 "unchanged"。`pnpm changeset init` 默认填 `master`，按你团队的实际集成分支改（git-flow 用 `develop`，github-flow 用 `main`/`master`） |
| `updateInternalDependencies: "patch"` | 当 A 依赖 B 且 B 升级时，A 的 patch 版自动 +1                                                                                                                                                                                                                                                                            |
| `ignore`                              | 这些包不参与发布（playground 和 docs 是内部用的）                                                                                                                                                                                                                                                                        |

### Step 4: 确认可发布包没有 private 字段

检查这 4 个包的 `package.json`，**不能有** `"private": true`：

- `packages/components/package.json`
- `packages/utils/package.json`
- `packages/styles/package.json`
- `packages/eslint-config/package.json`

而根 `package.json`、`playground/package.json`、`docs/package.json` **必须** `"private": true`（它们不发布）。

### Step 5: 演练 changeset 流程

生成一个变更记录：

```bash
pnpm changeset
```

**交互流程：**

1. 用空格勾选 `@my/components`（你想发布的包）
2. 回车确认
3. 选改动级别：`patch`（修 bug）/ `minor`（新功能）/ `major`（破坏性）
4. 写一句摘要，如 `fix: Button disabled 样式失效`
5. 回车确认

完成后 `.changeset/` 下会多出一个随机名的 md 文件，记录了这次变更。

消费变更、bump 版本：

```bash
pnpm run version
```

> ⚠️ 必须写 `pnpm run version`，**不能**写 `pnpm version`。
> `pnpm version` 是 pnpm/npm 的内置命令（mirror 自 `npm version`），会打印 node、v8、openssl 等一堆依赖版本，根本不会触发 `package.json` 里 `scripts.version` 这个脚本。和 `pnpm install`、`pnpm test`、`pnpm publish` 一样是被 pnpm 保留的字段，必须用 `pnpm run` 显式调用。

**会发生什么：**

- 读取 `.changeset/` 下所有 md 文件
- 根据记录自动 bump 对应包的 `version`
- 在对应包目录生成/更新 `CHANGELOG.md`
- 删除已消费的 changeset md 文件

预期：`@my/components` 的 `version` 从 `0.0.0` 变成 `0.0.1`。

撤销演练（避免留下脏版本号）：

```bash
git checkout packages/components/package.json
rm -f packages/components/CHANGELOG.md
rm -f .changeset/*.md
```

### Step 6: Commit 配置

```bash
git add .changeset
git commit -m "chore: 配置 changesets 版本管理"
```

### Step 7: 实际发布（含 Verdaccio 私有 registry 搭建）

> 前面的 Step 1-6 把 changesets 配好了，但还没真正发布过。这一步搭一个本地私有 registry，把整个发布-消费链路跑通。

#### 7.1 认识 Verdaccio

**Verdaccio** 是一个开源的、本地可跑的 npm 私有 registry。它解决了两件事：

1. **隔离** —— `@my/components` 这种内部包发到公共 npm 会重名，必须有私有空间
2. **缓存** —— 它会代理公共 npm，团队第二次装 `axios`、`vue` 时直接走 Verdaccio 缓存，安装快很多

工作原理：你把 `.npmrc` 里 `@my:registry` 指向 Verdaccio，pnpm 看到 `@my/...` 开头的包就去 Verdaccio 拉/推，其他包继续走公共 npm。

#### 7.2 安装 Verdaccio

```bash
# 全局安装（任选其一，推荐用 pnpm）
pnpm add -g verdaccio
# 或：npm install -g verdaccio

# 验证安装成功
verdaccio --version    # 应输出如 v5.x
```

#### 7.3 启动服务

**新开一个终端窗口**（服务要常驻运行，下面的发布命令在另一个终端跑）：

```bash
verdaccio
```

**预期输出（关键部分）：**

```
...
warn --- config file  - /Users/you/.config/verdaccio/config.yaml
warn --- Verdaccio started on port 4873
...
info (http) http://localhost:4873/ - "GET /" ...
```

浏览器打开 `http://localhost:4873`，能看到 Verdaccio 默认页面（顶部有动物 logo + 搜索框）即说明服务正常。

> 💡 默认端口 4873。被占用时改用 `verdaccio --listen 4000`。配置文件在 `~/.config/verdaccio/config.yaml`，本地调试用默认配置即可，不用改。
>
> 💡 Verdaccio 默认把发布的包存在 `~/.local/share/verdaccio/`（macOS/Linux）或 `%LOCALAPPDATA%/verdaccio/`（Windows），重启服务不会丢。**不要** 把这个目录加进 git。

#### 7.4 创建第一个用户

第一次发布前必须先注册一个账号（Verdaccio 默认没有任何用户）：

```bash
npm adduser --registry=http://localhost:4873
```

**交互流程：**

```
npm notice Log in on http://localhost:4873/
Username: lym           ← 输入用户名（自己定，本地用随便）
Password:               ← 输入密码（看不到回显是正常的）
Email: (this IS public) you@example.com    ← 输入邮箱（本地可填占位邮箱）
Logged in on localhost:4873/.
```

**会发生什么：**

- Verdaccio 在它的存储目录里建 `htpasswd` 记录用户名密码
- 本地 `~/.npmrc`（**注意是家目录那个，不是项目根的**）自动写入一行：
  ```ini
  //localhost:4873/:_authToken="xxxxx"
  ```
  这行就是登录凭证，发布时 pnpm 会带上它

> ⚠️ 如果提示 `npm ERR! E418 Precondition Failed`，多半是 Verdaccio 版本太老或 npm 太新。改用 `pnpm login --registry=http://localhost:4873` 也可以。

#### 7.5 确认项目的 `.npmrc` 指向私有源

打开项目根的 `.npmrc`，应该有这一行（Task 1 Step 6 已经预先写过）：

```ini
@my:registry=http://localhost:4873
```

**这一行的含义：** 凡 `@my` 开头的包（`@my/components`、`@my/utils` 等），都去 `http://localhost:4873` 拉/推，不去公共 npm。

**为什么不会影响 `vue`、`axios`：** registry 配置是按 scope 区分的。没匹配到 `@my` 的包仍走默认 registry（`https://registry.npmjs.org/`）。

如果之前没配过，现在补上即可。配完跑一次 `pnpm install` 确认不会因为换源导致公共包安装失败。

#### 7.6 完整发布流程

```bash
# 1. 改完代码（比如修了 Button 的 bug），记录变更
pnpm changeset
#   → 空格勾选 @my/components
#   → 选 patch（修 bug）/ minor（新功能）/ major（破坏性）
#   → 写一句摘要，如 "fix: Button disabled 样式失效"
#   → 回车确认

# 2. bump 版本 + 更新 CHANGELOG（注意是 pnpm run version，不是 pnpm version）
pnpm run version
#   → 自动把 packages/components/package.json 的 version 从 0.0.0 改成 0.0.1
#   → 自动生成 packages/components/CHANGELOG.md

# 3. commit 版本变更
git add -A
git commit -m "chore(release): 发布 @my/components@0.0.1"

# 4. 构建并发布（根 package.json 的 release 脚本 = turbo build && changeset publish）
pnpm release
```

**预期：** 终端最后一行类似：

```
🦋  @my/components@0.0.1 published to http://localhost:4873
```

去 Verdaccio 页面（`http://localhost:4873`）刷新，左侧导航能看到 `@my/components`，点进去能看到 `0.0.1` 版本和发布时间。

#### 7.7 验证消费（在新项目里安装）

新建一个空目录，模拟同事/新项目使用你的包：

```bash
mkdir /tmp/test-consume && cd /tmp/test-consume
pnpm init

# 配置 registry（必须，否则会去公共 npm 找，找不到）
echo '@my:registry=http://localhost:4873' > .npmrc

# 安装（会去 Verdaccio 拉）
pnpm add @my/components @my/utils
```

**预期：** 安装成功，`node_modules/@my/components` 里能看到 `es/`（注意不是 `dist/`，components 的 `files` 字段声明的是 `["es", "scripts"]`，入口是 `./es/index.js`）。

写个最小的 main.js 验证：

```js
import { Button } from "@my/components";
console.log(Button);
```

如果输出了 Button 组件对象，说明整条 发布 → 存储 → 消费 链路通了。

#### 7.8 日常关闭 / 重启 Verdaccio

- **停服务：** 在跑 Verdaccio 的终端按 `Ctrl+C`
- **重启：** 数据持久化在 `~/.local/share/verdaccio/`，重启直接 `verdaccio` 即可，已发布的包不会丢
- **想彻底清空：** 删掉 `~/.local/share/verdaccio/storage/` 目录（**慎用**，所有已发布的包都会没）

#### 7.9 常见问题

| 现象                                      | 原因                              | 解决                                                                   |
| ----------------------------------------- | --------------------------------- | ---------------------------------------------------------------------- |
| `npm ERR! need auth` / 401                | 没登录或 token 过期               | 重新 `npm adduser --registry=http://localhost:4873`                    |
| `Cannot publish over existing version`    | 同一版本号已发布过                | 改代码后再 `pnpm changeset` 走流程，或手动改 `package.json` 的 version |
| 发布到公共 npm 而不是 Verdaccio           | `.npmrc` 里没有 `@my:registry` 行 | 检查项目根 `.npmrc`，补上 `@my:registry=http://localhost:4873`         |
| `pnpm install` 时 `vue` 也去 Verdaccio 找 | scope 写错（写成不带 `@` 的全包） | 只能按 scope 区分，公共包仍走默认源，别加 `registry=` 全局覆盖         |
| Verdaccio 页面打开是空白                  | 服务没起来 / 端口被占             | 看启动日志报错；或换端口 `verdaccio --listen 4000`                     |

---

## Task 11: 配置 ESLint 到所有包（可选但推荐）

**目标：** 让所有子包都跑 ESLint，统一代码风格。

**Files:**

- Create: 根目录 `.eslintrc.cjs`
- Modify: 各包 `package.json` 加 lint 脚本

### Step 1: 在根目录创建 `.eslintrc.cjs`

```js
// 根 ESLint 配置，所有子包会向上查找找到这个文件
// 直接继承我们写的 @my/eslint-config
module.exports = {
  root: true,
  extends: ["@my/eslint-config"]
};
```

**为什么用 `.cjs` 后缀：** 因为根 `package.json` 设了 `"type": "module"`，`.js` 会被当 ESM。ESLint 配置用 CommonJS 写更稳，所以加 `.cjs`。

### Step 2: 给每个需要 lint 的包加 lint 脚本

在 `packages/components/package.json`、`packages/utils/package.json`、`playground/package.json` 的 `scripts` 中加：

```json
"lint": "eslint . --ext .js,.vue --fix"
```

**命令解释：**

- `eslint .` —— 从当前目录开始检查
- `--ext .js,.vue` —— 检查这些后缀的文件
- `--fix` —— 自动修复能修的（如缩进、引号）

### Step 3: 安装 eslint 到根 devDependencies

```bash
pnpm add -Dw eslint
```

### Step 4: 运行 lint

```bash
pnpm lint
```

**预期：** turbo 并行跑各包 lint，自动修复风格问题。第一次可能会有一些警告，按提示改即可。

### Step 5: Commit

```bash
git add -A
git commit -m "chore: 接入 ESLint 到所有包"
```

---

## Task 12: 全链路冒烟测试与最终提交

**目标：** 把所有模块串起来跑一遍，确认整个 monorepo 工作正常。

### Step 1: 全量构建

```bash
pnpm build
```

**预期：** utils、components、docs 全部构建成功，无错误。

### Step 2: 启动 playground 验证

```bash
pnpm --filter @my/playground dev
```

访问 `http://localhost:5173`，确认：

- 4 个不同颜色的按钮正常显示（验证 components）
- 日期格式化正确显示（验证 utils 的 formatDate）
- 千分位数字正确显示（验证 utils 的 formatThousand）
- 全局样式生效（验证 styles）

按 `Ctrl+C` 退出。

### Step 3: 启动文档站验证

```bash
pnpm --filter @my/docs dev
```

确认：

- 首页 hero 卡片正常
- 导航跳转正常
- Button 文档中 demo 渲染为真实可点击按钮
- "展开源码"按钮可用

按 `Ctrl+C` 退出。

### Step 4: 查看最终目录结构

```bash
find . -type d -not -path '*/node_modules/*' -not -path '*/.git/*' -not -path '*/dist/*' -not -path '*/.turbo/*' | sort
```

对照"文件结构总览"检查是否齐全。

### Step 5: 检查 git 状态干净

```bash
git status
```

**预期：** `nothing to commit, working tree clean`（或仅剩未跟踪的 `dist` 等 gitignore 内容）。

### Step 6: 完成

至此 monorepo 搭建完成。后续日常开发工作流：

```bash
# 1. 开发：在 packages 下改源码，playground 实时验证
pnpm --filter @my/playground dev

# 2. 写文档：在 docs 下改 md
pnpm --filter @my/docs dev

# 3. 发布：等私有 registry 就绪后
pnpm changeset       # 记录变更
pnpm run version     # bump 版本（必须 run，pnpm version 是内置命令）
pnpm release         # 构建 + 发布
```

---

## Task 13: 配置 Git 钩子（husky + lint-staged + commitlint）

**目标：** `git commit` 时自动做两道检查——pre-commit 钩子**只对本次暂存的文件**跑 ESLint 和 Prettier（代码质量），commit-msg 钩子用 commitlint 校验提交信息格式（提交规范）。不合规的代码和信息都进不了仓库。

**Files:**

- Modify: `package.json`
- Modify: `.husky/pre-commit`
- Create: `.husky/commit-msg`
- Create: `lint-staged.config.mjs`
- Create: `commitlint.config.mjs`

### 核心概念：husky 和 lint-staged 各干什么？

**husky —— Git hooks 的"安装器"。** Git 本身支持钩子（commit 前触发 `pre-commit`、push 前触发 `pre-push` 等），但钩子文件存在 `.git/hooks/` 里，**不会随仓库提交**，团队每个人都得手动配一遍。husky 做两件事：

1. 把钩子定义放到项目根的 `.husky/` 目录（入库，全员共享）
2. 把 Git 的 `core.hooksPath` 指到这个目录（真正生效）

**lint-staged —— 只检查"本次要提交的文件"。** 如果 pre-commit 里直接写 `pnpm lint` 有两个问题：

- 全仓库 lint，慢
- `--fix` 会顺手改掉**别人正在改、还没打算提交**的文件，污染工作区

lint-staged 只取 `git diff --staged` 出来的文件，按 glob 匹配后逐个跑配置的命令，改完自动 `git add` 回暂存区。两者是标准搭配：husky 负责"commit 时触发"，lint-staged 负责"只碰暂存文件"。

**commitlint —— 校验提交信息。** pre-commit 管的是"代码能不能进"，commit-msg 管的是"提交信息写得对不对"。它强制所有 commit 走 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/) 格式（`type: 描述`），好处：git log 可读、后面接 changesets 或自动化工具（如根据 `feat:`/`fix:` 自动判定版本级别）时有结构化数据可解析。

### Step 1: 安装依赖

```bash
pnpm add -Dw husky lint-staged
```

### Step 2: 启用 husky

```bash
pnpm exec husky init
```

**会发生什么：**

1. `package.json` 的 `scripts` 里自动加 `"prepare": "husky"` —— **关键**：`prepare` 是 npm 生命周期钩子，任何人（包括新 clone 仓库的同事）跑 `pnpm install` 时都会自动执行，把 Git 钩子装好，无需任何手动步骤
2. 生成 `.husky/pre-commit`，内容是占位命令 `npm test`
3. 生成 `.husky/_/` 目录 —— husky 的运行时脚本，已被它内置的 `.gitignore` 忽略，不用管也不用提交

> ⚠️ `husky init` 写入的 `npm test` 只是占位。根 `package.json` 没有 `test` 脚本，不改掉它**每次 commit 都会失败**。下一步就是改它。

### Step 3: 改 `.husky/pre-commit`

```sh
pnpm exec lint-staged
```

husky v9 的钩子文件就是一行 shell 命令，不需要旧版那种 `#!/usr/bin/env sh` + source husky.sh 的模板（v9 已内置处理）。

### Step 4: 创建 `lint-staged.config.mjs`

在项目根创建：

```js
// lint-staged 配置：key 是 glob，value 是要对匹配文件执行的命令数组
// @type 注释给 IDE 提供类型补全（不用装额外依赖）
/** @type {import('lint-staged').Configuration} */
export default {
  "*.{js,mjs,cjs,vue}": ["eslint --fix", "prettier --write"],
  "*.{css,scss,md,json,yaml}": ["prettier --write"]
};
```

**为什么要独立文件而不是写在 `package.json` 里：** lint-staged 两种写法都支持，但独立配置文件有三个好处——package.json 保持干净（配置和清单分离）、支持 JS 写法（能写注释、能按条件生成配置）、`.mjs` 后缀显式声明 ESM 不受根 package.json 的 `type` 字段影响。

**配置解释：**

| glob 匹配                   | 命令               | 作用                                                     |
| --------------------------- | ------------------ | -------------------------------------------------------- |
| `*.{js,mjs,cjs,vue}`        | `eslint --fix`     | 修代码质量问题（未定义变量、未使用变量等），修不了就报错 |
| 同上                        | `prettier --write` | 统一格式（缩进、引号）。先 eslint 后 prettier，顺序别反  |
| `*.{css,scss,md,json,yaml}` | `prettier --write` | 非 JS 文件只需要格式化                                   |

两点说明：

- 这里给 eslint **不带** `--ext`——lint-staged 会把匹配到的文件名直接作为参数传给命令，显式传文件时 `--ext` 无效（它只对目录扫描有意义）。这和 Task 11 各包 lint 脚本里的 `eslint . --ext .js,.vue --fix` 不冲突，只是两种调用方式
- 任何一条命令以非零退出码结束，整个 commit 就会中止；改完问题重新 `git add` 再提交

### Step 5: 验证钩子生效

```bash
# 故意追加一个未定义变量（no-undef 是 error 级别）
echo "console.log(undefinedVar)" >> packages/utils/src/format.js
git add packages/utils/src/format.js
git commit -m "test: 验证 husky"
```

**预期：** ESLint 报 `no-undef`，commit 被拦截。清掉再提交就能过：

```bash
sed -i '' -e '$d' packages/utils/src/format.js   # macOS
# sed -i -e '$d' packages/utils/src/format.js    # Linux
git add packages/utils/src/format.js
git commit -m "chore: 接入 husky + lint-staged 提交钩子"
```

> 注意验证要用 error 级别的规则（如 `no-undef`）。我们 `@my/eslint-config` 里把 `no-unused-vars` 设成了 `warn`，warning 不会让命令失败，拦不住 commit。

### Step 6: 安装 commitlint

```bash
pnpm add -Dw @commitlint/cli @commitlint/config-conventional
```

- `@commitlint/cli` —— 命令行工具，负责读 commit message 并按规则校验
- `@commitlint/config-conventional` —— 官方预置规则集，实现 Conventional Commits 规范

### Step 7: 创建 `commitlint.config.mjs`

在项目根创建：

```js
// 该配置用于表示 commit message 的检查标准
export default {
  extends: ["@commitlint/config-conventional"]
};
```

**规则效果：** 提交信息必须符合 `type(scope?): subject` 格式，如 `feat(components): 新增 Input 组件`。config-conventional 内置 type 白名单：

| type     | 用途                                     |
| -------- | ---------------------------------------- |
| feat     | 新功能                                   |
| fix      | 修 bug                                   |
| docs     | 只改文档                                 |
| style    | 代码格式调整（不影响逻辑）               |
| refactor | 重构（既不是 feat 也不是 fix）           |
| perf     | 性能优化                                 |
| test     | 增删测试                                 |
| build    | 构建系统或外部依赖变更（如 vite、turbo） |
| ci       | CI 配置变更                              |
| chore    | 杂项（不影响 src 和 test 的其他改动）    |
| revert   | 回滚某次提交                             |

常见被拦的写法：type 不在白名单（如 `更新: xxx`）、冒号后没空格（`feat:xxx`）、用了中文冒号（`feat：xxx`）、subject 为空。

### Step 8: 添加 commit-msg 钩子并验证

创建 `.husky/commit-msg`：

```sh
pnpm exec commitlint --edit "$1"
```

**解释：** `commit-msg` 是 Git 在真正生成 commit 对象前触发的钩子；`$1` 是 Git 传入的参数，指向存放本次提交信息的临时文件（`.git/COMMIT_EDITMSG`），`--edit` 让 commitlint 校验这个文件的内容。

验证：

```bash
git commit -m "随便写的信息"
# 预期被拦：✖ type may not be empty / subject may not be empty

git commit -m "chore: 接入 husky + lint-staged + commitlint 提交钩子"
# 预期通过
```

> 到这里三个工具形成闭环：husky 触发 → pre-commit 跑 lint-staged 查代码 → commit-msg 跑 commitlint 查信息。本 plan 前面所有 Task 示例的 commit message（`feat:`、`chore:` 等）本来就符合规范，正好验证了这套约定。

### 常见问题

| 现象                         | 原因                           | 解决                                                                     |
| ---------------------------- | ------------------------------ | ------------------------------------------------------------------------ |
| commit 直接过了，钩子没触发  | 钩子没装上（`prepare` 没跑过） | `pnpm exec husky` 手动装一次，或重跑 `pnpm install`                      |
| commit 一直被拦，报错看不清  | lint-staged 把输出吞了         | 单独跑 `pnpm exec lint-staged` 看完整报错                                |
| 提示 `type must be one of`   | type 不在白名单                | 换成 Step 7 表格里的合法 type；确需自定义 type 就在配置里加 `rules` 覆盖 |
| 急着提交想跳过检查           | ——                             | `git commit --no-verify`（应急用，别养成习惯）                           |
| CI 环境装依赖时报 husky 警告 | CI 里不需要 Git 钩子           | 环境变量 `HUSKY=0` 禁用（CI env 里设）                                   |

---

## 自检结果

- ✅ **Spec 覆盖**：设计文档中提到的组件库、方法库、样式库、eslint-config、文档站、playground、构建、版本发布均有对应 Task
- ✅ **无占位符**：所有代码步骤都给了完整内容
- ✅ **命名一致**：`@my/components`、`@my/utils`、`@my/styles`、`@my/eslint-config` 在所有 Task 中命名一致；Button 组件 props（type/disabled）和事件（click）在 components、playground、docs 中一致
- ✅ **顺序依赖**：utils 先于 components 构建（Task 5 → Task 6），styles 先于 components（Task 4 → Task 6），turbo 依赖链通过 `workspace:*` 自动建立

---

## 后续路线图（学完之后的扩展方向）

到这里 monorepo 的核心骨架就闭环了：能开发、能构建、能调试、能文档、能发布。再往下走，常见的扩展方向按优先级排：

### 一、工程化与质量（建议先做）

- **CI/CD（GitHub Actions / GitLab CI）** —— PR 时自动跑 `pnpm lint && pnpm build && pnpm test`，merge 到 main 自动发到 Verdaccio。turbo 自带的远程缓存在这一步会发挥最大价值。
- **单元测试（Vitest）** —— utils 是纯函数，最适合先加测试；组件用 `@vue/test-utils`。Vitest 配合 Vite 工作流，配置成本极低。
- **类型支持** —— 短期用 `vite-plugin-dts` 给 utils/components 输出 `.d.ts`，使用方有类型提示；长期可把整个仓库迁移到 TypeScript。
- **Prettier 集成** —— 你已经装了格式化工具（`25a6476`），可以让 ESLint 通过 `@vue/eslint-config-prettier` 把格式规则交给 Prettier（ESLint 只管代码质量）。
- **Visual regression** —— 组件库达到一定规模后，用 Chromatic / Percy 截图比对，防止样式意外漂移。

### 二、组件库功能扩展

- **更多基础组件** —— Input、Select、Table、Form、Dialog、Message、Notification 等，按业务驱动逐步加。
- **按需引入插件** —— 集成 `unplugin-vue-components` + 自定义 resolver，使用方 import 后自动注册，省掉手动 `app.use()`。
- **主题系统** —— CSS 变量 + dark mode。参考 Element Plus 的 CSS Variables 设计，使用方一行 CSS 就能换肤。
- **国际化（i18n）** —— 集成 `vue-i18n`，组件内的文案统一走 `t()`，预留 `locale` 注入点。
- **无障碍（a11y）** —— 键盘导航、`aria-*` 属性、focus 管理。可以参考 WAI-ARIA Authoring Practices。

### 三、文档与发布

- **文档站部署** —— `pnpm --filter @my/docs build` 产物部署到 GitHub Pages / Vercel / Netlify，团队有公网可查的地址。
- **CHANGELOG 汇总** —— changesets 已内置，可在 release 脚本里把 `CHANGELOG.md` 提交到仓库，根目录放一份汇总版。
- **多包版本策略** —— 用 changesets 的 `fixed`（强制版本一致）或 `linked`（同步 bump）字段，控制 utils / components / styles 之间的版本联动。
- **公开 npm 发布**（如果决定开源）—— 把 `.changeset/config.json` 的 `access` 改成 `public`，包名从 `@my/...` 换成不带 scope 或公开 scope。

### 四、协作与治理

- **PR / Issue 模板** —— `.github/PULL_REQUEST_TEMPLATE.md`、`.github/ISSUE_TEMPLATE/`，规范协作信息。
- **CODEOWNERS** —— `.github/CODEOWNERS` 指定每个包的负责人，PR 自动请求 review。
- **Renovate / Dependabot** —— 自动更新依赖，每周开 PR 让人 review，避免依赖长期不更新。
- **Commit 规范** —— commitlint 已在 Task 13 接入；可再加 commitizen（`git cz` 交互式生成符合规范的 commit message），省去手写记忆 type 白名单。

### 推荐优先级

刚跑完当前 plan，建议的下一步顺序：

1. **CI/CD + Vitest** —— 给已有代码加保护网，避免后续重构翻车（一两周）
2. **类型支持（d.ts）** —— 用户体验立刻提升，使用方有补全（一两天）
3. **再加 2-3 个核心组件** —— 验证多组件下的目录结构和样式系统是否扛得住（按业务节奏）
4. **文档站部署 + 主题系统** —— 把"能用"提升到"好用"（一两周）

每加一个新方向，建议先在 `docs/plan.md` 里追加一个独立的 Task，写清楚目标和文件清单再动手 —— 这正是这份 plan 教给你的工作方式。
