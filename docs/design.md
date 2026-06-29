# 团队公共库 Monorepo 设计文档

> 日期：2026-06-24
> 状态：设计阶段

## 一、目标

搭建一个团队内的 monorepo，统一管理：

- **组件库** `@my/components`：Vue 3 业务组件
- **方法库** `@my/utils`：通用工具函数（axios 封装、格式化等）
- **样式库** `@my/styles`：设计 token、主题变量、reset 样式
- **ESLint 共享配置** `@my/eslint-config`：统一代码规范

发布到团队**私有 npm 注册表**（如 Verdaccio），供内部项目按需安装。

## 二、技术选型

| 维度 | 选择 | 理由 |
|------|------|------|
| 语言 | Vue 3 + JavaScript（暂不上 TS，后续平滑迁移） | 团队现状 |
| 包管理 | pnpm workspace | 软链本地包，改了立即生效；磁盘占用低 |
| 任务编排 | Turborepo | 并行构建 + 缓存，增量构建快 |
| 构建工具 | Vite 库模式（内置 Rollup） | Vue 生态原生，配置简单，输出 ESM + UMD |
| 文档站 | VitePress | Vue 官方生态，写 demo 和写 Markdown 一套语法 |
| 版本管理 | changesets | monorepo 版本管理事实标准，自动联动 bump |
| 代码规范 | ESLint + Prettier | 抽公共配置包，所有包 extends |

## 三、目录结构

```
test-monorepo2/
├── pnpm-workspace.yaml          # workspace 声明
├── package.json                 # 根 package.json
├── turbo.json                   # Turborepo 任务配置
├── .changeset/
│   └── config.json              # changesets 配置
├── .npmrc                       # 私有 registry 配置
├── .nvmrc                       # Node 版本锁定
├── packages/
│   ├── components/              # @my/components  组件库
│   │   ├── package.json
│   │   ├── vite.config.js       # 库模式构建
│   │   └── src/
│   │       ├── index.js         # 统一导出
│   │       └── button/
│   │           ├── index.js
│   │           ├── Button.vue
│   │           └── style.css
│   ├── utils/                   # @my/utils  方法库
│   │   ├── package.json
│   │   ├── vite.config.js
│   │   └── src/
│   │       ├── index.js
│   │       ├── request.js
│   │       └── format.js
│   ├── styles/                  # @my/styles  样式库
│   │   ├── package.json
│   │   └── src/
│   │       ├── variables.scss
│   │       ├── reset.css
│   │       └── index.scss
│   └── eslint-config/           # @my/eslint-config  共享规范
│       ├── package.json
│       └── index.js
├── docs/                        # VitePress 文档站
│   ├── package.json
│   ├── .vitepress/
│   │   ├── config.js
│   │   └── theme/
│   └── components/
│       └── button.md            # 每个组件一份文档
└── playground/                  # 本地调试项目
    ├── package.json
    └── vite.config.js
```

### 设计要点

- **`@my` scope**：所有包统一前缀，避免与公共包冲突
- **`packages/eslint-config`**：规则改一处，所有包生效
- **`playground/`**：开发时直接引用本地包，HMR 调试，不必跑文档站
- **`docs/`**：对外文档站，部署内网

## 四、构建流程

每个库包用 Vite 库模式。以 `packages/components` 为例：

**`vite.config.js`**：

```js
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  build: {
    lib: {
      entry: 'src/index.js',
      name: 'MyComponents',
      fileName: (format) => `index.${format}.js`
    },
    rollupOptions: {
      external: ['vue'],
      output: {
        globals: { vue: 'Vue' },
        exports: 'named'
      }
    }
  }
})
```

**`package.json` 关键字段**：

```json
{
  "name": "@my/components",
  "version": "0.1.0",
  "main": "./dist/index.umd.js",
  "module": "./dist/index.es.js",
  "exports": {
    ".": {
      "import": "./dist/index.es.js",
      "require": "./dist/index.umd.js"
    },
    "./dist/style.css": "./dist/style.css"
  },
  "sideEffects": ["**/*.css"],
  "files": ["dist"]
}
```

**Turborepo 串联** —— `turbo.json`：

```json
{
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "dev": { "cache": false, "persistent": true }
  }
}
```

`pnpm build` 按依赖拓扑并行构建，未改动包走缓存。

## 五、版本与发布流程

使用 changesets：

```bash
# 改完代码，记录本次变更（影响哪些包、语义化级别）
pnpm changeset

# 消费 changeset，自动 bump 版本 + 更新 CHANGELOG
pnpm changeset version

# 构建 + 发布
pnpm release
```

**私有 registry 配置** —— `.npmrc`：

```ini
@my:registry=http://verdccio地址:4873
```

**CI 自动化（推荐）**：监听 main 分支，changeset 检测到变更自动发布。

## 六、包间依赖关系

```
playground ──→ @my/components ──→ @my/utils
                                   ↑
              @my/styles ──────────┘

docs ──→ @my/components, @my/utils（演示用）
```

- `@my/components` 依赖 `@my/utils`、`@my/styles`
- `@my/utils`、`@my/styles` 无内部依赖
- `playground` 和 `docs` 依赖所有库包（开发用）

## 七、后续可扩展

- `@my/hooks`：Vue 3 组合式函数集
- TypeScript 接入：各包加 `tsconfig.json`，Vite 配置加类型生成
- 单元测试：Vitest
- 组件按需引入：unplugin-vue-components 配合
