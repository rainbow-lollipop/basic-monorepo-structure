# Element Plus 风格组件库架构改造设计

> 日期：2026-06-29
> 状态：设计阶段
> 关联文档：[docs/design.md](../../design.md)、[docs/plan.md](../../plan.md)

## 一、目标

把 `@my/components` 从**单入口 Vite 库模式**改造成 **Element Plus 风格的多入口架构**，支持按需引入 + 编译期自动注入 CSS，同时保留全量入口。

完成后使用方有三种用法：

```js
// 用法 1：全量注册（适合快速上手）
import MyComponents from '@my/components'
import '@my/components/es/index.css'
app.use(MyComponents)

// 用法 2：显式按需引入（适合精细控制）
import { Button } from '@my/components/es/button'
import '@my/components/es/components/button/index.css'

// 用法 3：unplugin 自动按需（推荐，业务代码最干净）
// vite.config.js 里配 unplugin-vue-components + MyComponentResolver
// 模板里直接写 <MyButton>，编译期自动注入 JS + CSS import
```

## 二、动机

当前 `@my/components` 是单入口构建，存在三个问题：

1. **使用方必须手动 import CSS**，忘了就组件渲染出来没样式
2. **没有按需引入能力**，业务侧只能整包 `app.use`，tree-shaking 失效
3. **playground/docs 走 dist 产物**，改 Button.vue 必须重新 build 才能看到效果，HMR 失效

改造后同时解决三件事：CSS 跟着组件走（resolver 自动注入）、JS 可按组件粒度 import、playground/docs 走源码 HMR 飞快。

## 三、最终目录结构

### 源码侧

```
packages/components/
├── package.json
├── vite.config.js                    ← 多入口 + preserveModules 配置
├── scripts/
│   ├── resolver.js                   ← unplugin-vue-components resolver
│   └── scan-entries.js               ← 扫描组件生成 entry 对象的工具
└── src/
    ├── index.js                      ← 全量入口（聚合所有组件 + install）
    └── components/
        ├── button/
        │   ├── index.js              ← 按需入口：导出 Button 组件
        │   ├── Button.vue
        │   └── style.css             ← SFC 通过 <style src> 引用它
        ├── input/                    ← 未来扩展示例
        │   ├── index.js
        │   ├── Input.vue
        │   └── style.css
        └── ...
```

### 构建产物（`pnpm --filter @my/components build` 后）

```
packages/components/es/
├── index.js                          ← 全量 JS（聚合入口）
├── index.css                         ← 全量 CSS（合并所有组件）
├── components/
│   ├── button/
│   │   ├── index.js                  ← Button 组件 JS（不含 CSS import）
│   │   └── index.css                 ← Button 样式
│   ├── input/
│   │   ├── index.js
│   │   └── index.css
│   └── ...
└── scripts/
    └── resolver.js                   ← resolver 也复制一份到产物里
```

**关键约定：**
- 组件 JS 路径：`@my/components/es/components/{name}/index.js`
- 组件 CSS 路径：`@my/components/es/components/{name}/index.css`
- 全量 JS：`@my/components/es/index.js`
- 全量 CSS：`@my/components/es/index.css`

## 四、构建方案（方案 A：纯 Vite 多入口）

### 4.1 entry 扫描脚本

```js
// packages/components/scripts/scan-entries.js
import { glob } from 'glob'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

// 扫描 src/components/*/index.js，返回 rollup 入口对象
// key 是输出路径（不含扩展名），value 是源文件绝对路径
export function scanEntries() {
  const entries = {
    index: resolve(__dirname, '../src/index.js')   // 全量入口
  }

  const files = glob.sync('../src/components/*/index.js', { cwd: __dirname })
  for (const file of files) {
    const match = file.match(/components\/([^/]+)\/index\.js$/)
    if (!match) continue
    const name = match[1]                          // 'button'
    entries[`components/${name}/index`] = resolve(__dirname, file)
  }

  return entries
}

// 用于直接命令行调用调试
if (process.argv[1] && process.argv[1].endsWith('scan-entries.js')) {
  console.log(JSON.stringify(scanEntries(), null, 2))
}
```

预期输出（当前只有 button 时）：
```json
{
  "index": "/abs/path/packages/components/src/index.js",
  "components/button/index": "/abs/path/packages/components/src/components/button/index.js"
}
```

### 4.2 vite.config.js

```js
// packages/components/vite.config.js
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { scanEntries } from './scripts/scan-entries.js'

export default defineConfig({
  plugins: [vue()],
  build: {
    lib: {
      entry: scanEntries(),                          // 多入口对象
      formats: ['es']                                // EP 风格只出 ESM
    },
    rollupOptions: {
      external: ['vue'],
      output: {
        entryFileNames: '[name].js',                 // 不带 hash
        chunkFileNames: '[name].js',
        assetFileNames: (assetInfo) => {
          // CSS 文件名去掉 hash；其他资源保留原名
          // assetInfo.name 形如 'components/button/index.css' 或 'style.css'
          if (assetInfo.name && assetInfo.name.endsWith('.css')) {
            return assetInfo.name                    // 保留路径，输出到 es/components/button/index.css
          }
          return '[name][extname]'
        },
        preserveModules: true,                       // 保留 src 目录结构
        preserveModulesRoot: 'src'                   // 输出根 = src，所以 src/index.js → es/index.js
      }
    },
    outDir: 'es',                                    // 输出目录
    emptyOutDir: true
  }
})
```

### 4.3 CSS 抽取的预期与备选

**预期行为：** Vite + `@vitejs/plugin-vue` 会把每个 Vue SFC 的 `<style>` 块抽出来，配合 `preserveModules` + 多入口，每个组件的 CSS 应该独立输出到 `es/components/{name}/index.css`。

**如果 CSS 抽取不工作（例如所有 CSS 合并成一个文件）：** 备选有两步——

1. **第一步**：在 `vite.config.js` 加 `cssCodeSplit: true`（Vite 默认就是 true，但要确认）
2. **第二步**：如果还不行，给每个组件改用独立 `.css` 文件 + `<style src="./style.css">`，并把组件的 `<style>` 块挪到外部 css（这一步已经在 Button.vue 里这么做了）

### 4.4 package.json 的关键字段

```json
{
  "name": "@my/components",
  "version": "0.0.0",
  "description": "团队 Vue 3 业务组件库（EP 风格多入口）",
  "type": "module",
  "main": "./es/index.js",
  "module": "./es/index.js",
  "exports": {
    ".": {
      "import": "./es/index.js"
    },
    "./es": "./es/index.js",
    "./es/*": "./es/*",
    "./resolver": "./scripts/resolver.js",
    "./package.json": "./package.json"
  },
  "files": ["es", "scripts"],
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
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^6.0.7",
    "vue": "^3.5.39",
    "glob": "^11.0.0"
  }
}
```

**字段说明：**

| 字段 | 含义 |
|------|------|
| `main` / `module` | 都指向 `es/index.js`，Node 和打包器都走 ESM |
| `exports['.']` | `import '@my/components'` 的解析目标 |
| `exports['./es/*']` | 允许 `import '@my/components/es/components/button/index.js'` 这种深路径 |
| `exports['./resolver']` | 使用方 `import { MyComponentResolver } from '@my/components/resolver'` |
| `files` | 发布时打包 `es/` 和 `scripts/`（resolver 源码要发出去） |
| `sideEffects` | CSS 文件有副作用（不能 tree-shake）；JS 文件保持 tree-shakable，使用方没用到的组件会被打包器剔除 |

## 五、Resolver 设计

### 5.1 resolver 实现

```js
// packages/components/scripts/resolver.js

/**
 * @my/components 的 unplugin-vue-components resolver
 *
 * 命名约定：
 *   - 模板里写 <MyButton> → 解析为 button 组件
 *   - 模板里写 <MyInput>  → 解析为 input 组件
 *   - 组件名规则：My + PascalCase 组件名
 *
 * 使用方配置示例：
 *   import Components from 'unplugin-vue-components/vite'
 *   import { MyComponentResolver } from '@my/components/resolver'
 *
 *   Components({
 *     resolvers: [MyComponentResolver()]
 *   })
 */
export function MyComponentResolver() {
  return {
    type: 'component',
    resolve(rawName) {
      // 兼容 kebab-case 和 PascalCase（unplugin 通常给 PascalCase）
      if (!rawName.startsWith('My')) return

      // MyButton → Button
      const partialName = rawName.slice(2)
      if (!partialName) return

      // Button → button（目录名用 kebab-case，方便扩展到 MyFormItem → form-item）
      const kebabName = partialName
        .replace(/([A-Z])/g, (_, c) => '-' + c.toLowerCase())
        .replace(/^-/, '')

      return {
        // 从按需入口 import 默认导出
        name: 'default',
        from: `@my/components/es/components/${kebabName}/index.js`,
        // CSS 作为副作用依赖，unplugin 会自动追加 import 语句
        sideEffects: `@my/components/es/components/${kebabName}/index.css`
      }
    }
  }
}
```

### 5.2 使用方配置

使用方项目的 `vite.config.js`：

```js
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { MyComponentResolver } from '@my/components/resolver'

export default defineConfig({
  plugins: [
    vue(),
    Components({
      dts: false,                          // JS 项目不生成 d.ts；TS 项目设为 true
      resolvers: [MyComponentResolver()]
    })
  ]
})
```

配置完成后，业务代码直接写：

```vue
<template>
  <!-- 不需要 import，不需要 app.use，编译期自动注入 -->
  <MyButton type="primary" @click="onClick">点击</MyButton>
</template>

<script setup>
function onClick() { alert('hi') }
</script>
```

unplugin 编译后会变成（用户不可见）：

```js
import MyButton from '@my/components/es/components/button/index.js'
import '@my/components/es/components/button/index.css'
```

## 六、playground 和 docs 的适配

### 6.1 playground

**核心改动：通过 alias 直接走源码，不走 es 产物。**

```js
// playground/vite.config.js
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      // 直接指向源码，改 Button.vue → 毫秒级 HMR，不用重新 build
      '@my/components': fileURLToPath(new URL('../packages/components/src/index.js', import.meta.url)),
      '@my/utils': fileURLToPath(new URL('../packages/utils/src/index.js', import.meta.url))
      // @my/styles 已经是源码分发，不需要 alias
    }
  },
  server: { port: 5173 }
})
```

`playground/src/main.js` 去掉手动 CSS import：

```js
import { createApp } from 'vue'
import App from './App.vue'
import MyComponents from '@my/components'
import '@my/styles'

const app = createApp(App)
app.use(MyComponents)
app.mount('#app')
```

> 不再需要 `import '@my/components/dist/style.css'` —— 因为现在走的是源码，Vite 直接处理 SFC `<style>` 块，自动注入到页面。

`App.vue` 里的写法可以同时验证两种用法：

```vue
<template>
  <MyButton type="primary" @click="onClick">Primary</MyButton>
  <MyButton type="success">Success</MyButton>
</template>

<script setup>
import { Button as MyButton } from '@my/components'
// 显式 import 也是 OK 的，因为 alias 已经把 @my/components 指向了 src/index.js
</script>
```

### 6.2 docs（VitePress）

VitePress 的 vite 配置通过 `.vitepress/config.js` 的 `vite` 字段注入：

```js
// docs/.vitepress/config.js
import { defineConfig } from 'vitepress'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  title: 'Team UI',
  description: '团队公共组件库文档',
  vite: {
    resolve: {
      alias: {
        '@my/components': fileURLToPath(new URL('../../packages/components/src/index.js', import.meta.url)),
        '@my/utils': fileURLToPath(new URL('../../packages/utils/src/index.js', import.meta.url))
      }
    }
  },
  themeConfig: { /* nav 和 sidebar 保持不变 */ }
})
```

`docs/.vitepress/theme/index.js` 同样去掉手动 CSS import：

```js
import DefaultTheme from 'vitepress/theme'
import MyComponents from '@my/components'
import '@my/styles'
import './styles.css'

export default {
  extends: DefaultTheme,
  enhanceApp(app) {
    app.use(MyComponents)
  }
}
```

文档站写 demo 时也可以选择用 resolver：

```js
// docs/.vitepress/config.js（可选，让 .md 里的 <MyButton> 也自动 import）
import Components from 'unplugin-vue-components/vite'

export default defineConfig({
  vite: {
    plugins: [
      Components({ resolvers: [/* 在 docs 内复用 resolver，但因为走 alias，要 import 源文件 */] })
    ],
    // ...
  }
})
```

> 文档站走 alias 时，resolver 里写的 `@my/components/es/...` 路径无效（没有 es 目录）。所以文档站 demo 还是显式 import 比较直接。等使用方真实接入时再享受 resolver 的便利。

## 七、源码侧改造（Button 组件为例）

### 7.1 目录重组

把现有 `packages/components/src/button/` 迁移到 `packages/components/src/components/button/`：

```
packages/components/src/
├── index.js                          ← 全量入口
└── components/
    └── button/
        ├── index.js                  ← 按需入口
        ├── Button.vue
        └── style.css
```

### 7.2 `src/components/button/index.js`（按需入口）

```js
import Button from './Button.vue'

Button.install = (app) => {
  app.component('MyButton', Button)
}

export default Button
```

### 7.3 `src/index.js`（全量入口）

```js
import Button from './components/button/index.js'

// 全量注册：app.use(MyComponents) 时调用
const components = [Button]

export const install = (app) => {
  components.forEach((c) => app.use(c))
}

export default { install }
// 命名导出：业务侧也可以 import { Button } from '@my/components'
export { Button }
```

### 7.4 `src/components/button/Button.vue`

保持现有写法不变（已通过 `<style src="./style.css">` 引用外部样式）：

```vue
<template>
  <button class="my-btn" :class="[`my-btn--${type}`, { 'is-disabled': disabled }]" :disabled="disabled" @click="handleClick">
    <slot />
  </button>
</template>

<script setup>
defineProps({ type: { type: String, default: 'default' }, disabled: { type: Boolean, default: false } })
const emit = defineEmits(['click'])
function handleClick(e) { emit('click', e) }
</script>

<style src="./style.css"></style>
```

## 八、向后兼容

| 现状 | 改造后 | 兼容情况 |
|------|--------|---------|
| `import MyComponents from '@my/components'; app.use(MyComponents)` | 同上 | ✅ 完全兼容 |
| `import '@my/components/dist/style.css'` | `import '@my/components/es/index.css'` | ⚠ 路径变了 |
| `import { Button } from '@my/components'` | 同上 | ✅ 兼容 |

**迁移影响：** 因为 playground 和 docs 都改成走源码 alias，全量入口 CSS 路径变化对内部项目无感；外部使用方目前只有计划内的团队项目，发版时同步通知即可。

## 九、不在本次范围

| 项目 | 原因 | 何时做 |
|------|------|-------|
| TypeScript 类型声明（`.d.ts`） | 项目当前是 JS，先迁 TS 时再加 | TS 接入时 |
| unplugin-auto-import（API 自动导入，如 `ElMessage`） | 当前组件都是 SFC，没有独立 API | 出现独立 API 组件时 |
| 主题系统（CSS 变量 + 暗色） | 当前 `@my/styles` 已经有 token，暂不需要 | 设计系统正式化时 |
| SSR 友好的样式加载 | 当前组件没有 SSR 场景 | 出现 SSR 需求时 |
| 每组件的 `style/css.js` 入口（EP 完全克隆） | resolver 的 `sideEffects` 已经能搞定 CSS 自动注入，不需要这层间接 | 出现主题覆盖需求时 |

## 十、风险与回退路径

### 风险 1：CSS 抽取不按预期工作

**症状：** 构建后 `es/components/button/index.css` 不存在，所有 CSS 合并到 `es/index.css`。

**排查：**
1. 确认 `build.cssCodeSplit` 没被关闭（默认是 `true`）
2. 确认 `output.assetFileNames` 没把 CSS 重定向到错误位置
3. 在 `vite.config.js` 加 `build.minify: false` 看清楚每个 chunk 的内容

**回退：** 改用方案 B（node 脚本循环跑 vite build）。每个组件一次 lib build，CSS 一定能独立抽出。脚本伪代码：

```js
// scripts/build.js（方案 B 回退）
import { build } from 'vite'
import { glob } from 'glob'

const components = glob.sync('src/components/*/index.js')

// 先构建所有按需入口（每个独立一次 build）
for (const entry of components) {
  await build({ /* lib mode 配置，entry 指向单个组件 */ })
}
// 再构建全量入口
await build({ /* lib mode 配置，entry 指向 src/index.js */ })
```

### 风险 2：resolver 命名规则不覆盖某些组件

**症状：** 业务侧写 `<MyFormItem>` 时 resolver 不识别。

**预防：** resolver 用 PascalCase → kebab-case 的标准转换，能覆盖 `MyFormItem → form-item`、`MyIconUpload → icon-upload` 等常见命名。命名规则在 resolver 文件头注释里写清楚，新增组件时遵守即可。

### 风险 3：preserveModules 导致 chunk 文件碎片化

**症状：** 共享代码（如 utils 里的辅助函数）被拆成大量小 chunk。

**预防：** 在 `output.manualChunks` 里把 `@my/utils` 等共享依赖聚合成单个 chunk。本次 Button 单组件场景不会触发，等组件多了再加。

## 十一、验收标准

- [ ] `pnpm --filter @my/components build` 成功，`es/` 目录下有 `index.js`、`index.css`、`components/button/index.js`、`components/button/index.css`
- [ ] `es/components/button/index.js` 内部**不含** `import './index.css'`（CSS 由 resolver 注入，不在 JS 里）
- [ ] playground 启动后改 `Button.vue` 的 padding，浏览器毫秒级 HMR 更新（不重启 vite、不重新 build components）
- [ ] playground 页面按钮样式正常显示
- [ ] docs 站启动后改 `Button.vue` 同样能 HMR，文档里 `<MyButton>` demo 渲染正常
- [ ] 新建一个 `@my/playground-test` 模拟外部使用方项目（或用现有 playground），配置 unplugin-vue-components + resolver，模板里直接写 `<MyButton>` 能正确渲染 + 带样式
- [ ] `pnpm build`（全 monorepo）通过 Turbo 编排，components 依赖 utils/styles 先构建
