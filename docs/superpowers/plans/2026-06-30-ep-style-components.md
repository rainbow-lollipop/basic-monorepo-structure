# EP 风格组件库改造 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 `@my/components` 从单入口 Vite 库模式改造成 Element Plus 风格的多入口架构，支持按需引入 + 编译期 resolver 自动注入 CSS，并让 playground/docs 走源码 HMR。

**Architecture:** Vite 多入口 + `preserveModules` 输出 `es/` 目录（每个组件独立 JS+CSS），resolver 跟着包发布（`@my/components/resolver`），playground/docs 通过 vite alias 直接引用 `src/`。

**Tech Stack:** Vite 8, Vue 3, `@vitejs/plugin-vue` 6, `glob` 11, `unplugin-vue-components`

**Spec:** [docs/superpowers/specs/2026-06-29-ep-style-components-design.md](../specs/2026-06-29-ep-style-components-design.md)

**前置条件：** 已经完成设计文档评审。当前项目状态：`packages/components/src/button/` 是单层目录（没有 `components/` 中间层），构建走 `dist/` 单入口。

---

## 文件结构总览

改造完成后的关键文件（每个职责单一）：

| 文件                                                   | 职责                               | 动作                            |
| ------------------------------------------------------ | ---------------------------------- | ------------------------------- |
| `packages/components/src/index.js`                     | 全量入口（聚合所有组件 + install） | 修改 import 路径                |
| `packages/components/src/components/button/index.js`   | button 按需入口                    | 新位置（从 `src/button/` 迁移） |
| `packages/components/src/components/button/Button.vue` | Button 组件                        | 迁移                            |
| `packages/components/src/components/button/index.css`  | button 样式（与 index.js 同名约定）| 迁移 + 重命名（原 style.css）   |
| `packages/components/scripts/scan-entries.js`          | 扫描组件生成 entry 对象            | 新建                            |
| `packages/components/scripts/aggregate-css.js`         | 构建后聚合所有组件 CSS 到 es/index.css | 新建                       |
| `packages/components/scripts/resolver.js`              | unplugin-vue-components resolver   | 新建                            |
| `packages/components/scripts/test-resolver.js`         | resolver 单元测试脚本              | 新建                            |
| `packages/components/vite.config.js`                   | 多入口 + preserveModules           | 重写                            |
| `packages/components/package.json`                     | exports/files/sideEffects          | 重写                            |
| `playground/vite.config.js`                            | alias 走源码                       | 修改                            |
| `playground/src/main.js`                               | 去掉手动 CSS import                | 修改                            |
| `docs/.vitepress/config.js`                            | 加 vite alias                      | 修改                            |
| `docs/.vitepress/theme/index.js`                       | （如有手动 CSS import 则去掉）     | 修改                            |

---

## Task 1: 初始化 git（如尚未）

**目标：** 改造涉及多个文件迁移和重写，没有 git 等于裸奔。先把项目纳入版本控制，每个 Task 后能回滚。

**Files:**

- Create: `.gitignore`（如已有则跳过）

- [x] **Step 1: 检查 git 状态**

```bash
git status
```

**预期：** 若输出 `fatal: not a git repository`，继续 Step 2。若已初始化（输出当前分支），跳过本 Task。

- [x] **Step 2: 初始化 git**

```bash
git init
git add -A
git commit -m "chore: 项目纳入版本控制（EP 改造前快照）"
```

**预期：** `git log` 能看到一条 commit。后续 Task 末尾都有 commit 步骤，没装 git 就执行不了。

---

## Task 2: 重组源码目录（button → components/button）

**目标：** 按设计文档第三节的目录约定，给按需入口预留 `src/components/{name}/` 这层命名空间。

**Files:**

- Move: `packages/components/src/button/` → `packages/components/src/components/button/`
- Modify: `packages/components/src/index.js`

- [x] **Step 1: 创建 components 子目录并迁移 button**

```bash
mkdir -p packages/components/src/components
git mv packages/components/src/button packages/components/src/components/button
```

如果 `git mv` 报错（旧版 git 不支持目录移动），用：

```bash
mkdir -p packages/components/src/components
mv packages/components/src/button packages/components/src/components/button
```

- [x] **Step 2: 验证迁移结果**

```bash
ls packages/components/src/components/button/
```

**预期：** 输出 `Button.vue`、`index.js`、`index.css` 三个文件（如果还是 `style.css`，参见 Task 2 Step 7 重命名）。

- [x] **Step 3: 更新 `src/index.js` 的 import 路径**

把 `packages/components/src/index.js` 改成：

```js
import Button from "./components/button/index.js";

const components = [Button];

// 整个组件库的 install 方法
// 使用方：app.use(MyComponents) -> 全部注册
export const install = (app) => {
	components.forEach((c) => app.use(c));
};

// 默认导出：带 install 方法的对象，可被 app.use() 直接使用
export default { install };

// 命名导出：支持按需引入
// 使用方：import { Button } from '@my/components'
export { Button };
```

**改动点：** 第一行 `'./button/index.js'` → `'./components/button/index.js'`。

- [x] **Step 4: 更新 `src/components/button/index.js` 里的相对路径（如有）**

读取当前文件内容：

```bash
cat packages/components/src/components/button/index.js
```

**预期内容**（无需改动，确认即可）：

```js
import Button from "./Button.vue";

Button.install = (app) => {
	app.component(Button.name || "MyButton", Button);
};

export default Button;
```

`./Button.vue` 是同目录引用，迁移后路径仍正确，不用改。

- [x] **Step 5: 确认 playground/docs 仍能解析（防止 import 链断裂）**

```bash
pnpm --filter @my/playground dev > /tmp/pg.log 2>&1 &
DEV_PID=$!
sleep 4
kill $DEV_PID 2>/dev/null
wait $DEV_PID 2>/dev/null
grep -iE "error|fail|ready" /tmp/pg.log | head -5
```

**预期：** 出现 `VITE v8.x ready`，无 `Failed to resolve import` 等错误。如果报错 `Cannot find module './button/index.js'`，回 Step 3 检查 `src/index.js` 是否改对。

- [x] **Step 6: Commit**

```bash
git add packages/components/src
git commit -m "refactor(components): button 迁移到 src/components/ 命名空间"
```

- [ ] **Step 7: 把 `style.css` 重命名为 `index.css`**

为了让构建产物 CSS 名（`es/components/button/index.css`）跟 Task 7 resolver 返回的路径（`@my/components/es/components/button/index.css`）对齐，源码侧的 CSS 文件统一命名为 `index.css`（跟同目录的 `index.js` 同名）。

```bash
git mv packages/components/src/components/button/style.css packages/components/src/components/button/index.css
```

然后修改 `packages/components/src/components/button/Button.vue` 最后一行：

```vue
<style src="./index.css"></style>
```

**改动点：** `'./style.css'` → `'./index.css'`。

**为什么要这么约定：** 多入口 + preserveModules 模式下，源码文件名直接决定产物文件名（`src/components/button/index.css` → `es/components/button/index.css`）。resolver 写死了 `index.css` 这个名字，源码必须配合。后续新增组件也都要遵守 `index.css` 这个命名。

- [ ] **Step 8: Commit 重命名**

```bash
git add packages/components/src/components/button
git commit -m "refactor(components): button 样式文件重命名为 index.css 与 resolver 约定对齐"
```

---

## Task 3: 写 entry 扫描脚本

**目标：** 多入口构建需要把 `src/components/*/index.js` 全部收集为 Vite 的 entry 对象，写成可复用脚本，避免硬编码。

**Files:**

- Create: `packages/components/scripts/scan-entries.js`
- Modify: `packages/components/package.json`（加 `glob` 依赖）

- [x] **Step 1: 安装 glob**

```bash
pnpm --filter @my/components add -D glob
```

**预期：** `packages/components/package.json` 的 `devDependencies` 多出 `"glob": "^13.0.6"`（版本号以实际装的为准，写作时的最新版）。

- [x] **Step 2: 写 `packages/components/scripts/scan-entries.js`**

```js
import { glob } from 'glob'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

/**
 * 扫描 src/components/*/index.js，生成 Rollup 多入口对象。
 *
 * @returns {Record<string, string>} key = 输出路径（不含扩展名），value = 源文件绝对路径
 *
 * 当前只有 button 时返回：
 *   {
 *     'index': '/abs/path/src/index.js',
 *     'components/button/index': '/abs/path/src/components/button/index.js'
 *   }
 */
export function scanEntries() {
  const entries = {
    index: resolve(__dirname, '../src/index.js')
  }

  const files = glob.sync('../src/components/*/index.js', { cwd: __dirname })
  for (const file of files) {
    const match = file.match(/components\/([^/]+)\/index\.js$/)
    if (!match) continue
    const name = match[1]
    entries[`components/${name}/index`] = resolve(__dirname, file)
  }

  return entries
}

// 命令行直接调用时打印 entry 对象，方便调试
if (process.argv[1] && process.argv[1].endsWith('scan-entries.js')) {
  console.log(JSON.stringify(scanEntries(), null, 2))
}
```

- [x] **Step 3: 跑脚本验证输出**

```bash
node packages/components/scripts/scan-entries.js
```

**预期输出：**

```json
{
	"index": "/Users/lym/.../packages/components/src/index.js",
	"components/button/index": "/Users/lym/.../packages/components/src/components/button/index.js"
}
```

如果只看到 `index` 一项，检查 `glob.sync` 的 cwd 是否正确（应该是 `scripts/` 目录，脚本里通过 `__dirname` 自动取）。

- [x] **Step 4: Commit**

```bash
git add packages/components/scripts packages/components/package.json pnpm-lock.yaml
git commit -m "feat(components): 新增 entry 扫描脚本 scan-entries.js"
```

---

## Task 4: 改造 vite.config.js 为多入口

**目标：** 用 Vite 多入口 + `preserveModules` 输出 EP 风格的 `es/` 目录，每个组件 JS 和 CSS 独立。

**Files:**

- Modify: `packages/components/vite.config.js`（整文件重写）

- [x] **Step 1: 重写 `packages/components/vite.config.js`**

```js
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { scanEntries } from "./scripts/scan-entries.js";

export default defineConfig({
	plugins: [vue()],
	build: {
		lib: {
			entry: scanEntries(),
			formats: ["es"],
		},
		cssCodeSplit: true, // 每个 chunk 的 CSS 独立抽取（默认就是 true，显式写出来便于排错）
		outDir: "es",
		emptyOutDir: true,
		rollupOptions: {
			external: ["vue"],
			output: {
				entryFileNames: "[name].js", // 不带 hash，路径稳定（resolver 才能稳定 import）
				chunkFileNames: "[name].js",
				assetFileNames: (assetInfo) => {
					// @vitejs/plugin-vue 处理 SFC <style> 时会给资源 id 加 query 后缀
					// 形如 'style.css?type=style&index=0&src=true&lang.css'
					// 这个 query 会泄漏到 assetInfo.name，文件名不能带这些，要先 split('?')[0] 去掉
					// Rollup 4+ 推荐用 assetInfo.names[0]，老字段 assetInfo.name 兼容性回退
					const raw =
						assetInfo.name || (assetInfo.names && assetInfo.names[0]) || "";
					const cleanName = raw.split("?")[0];
					if (cleanName.endsWith(".css")) {
						return cleanName;
					}
					return "[name][extname]";
				},
				preserveModules: true, // 保留 src 目录结构 → 输出 es/{原始相对路径}
				preserveModulesRoot: "src", // 输出根 = src，所以 src/index.js → es/index.js
				exports: "named",
			},
		},
	},
});
```

**关键点说明：**

- `entry` 是对象（来自 `scanEntries()`），每个 key 控制输出路径
- `preserveModules: true` + `preserveModulesRoot: 'src'` 让产物镜像 src 目录结构
- `formats: ['es']` 只输出 ESM（EP 风格不强求 UMD）
- `assetFileNames` 函数保证 CSS 文件名不被加 hash；同时需要 `split('?')[0]` 去掉 `@vitejs/plugin-vue` 给 SFC `<style>` 加的 query 后缀（形如 `style.css?type=style&index=0&src=true&lang.css`），否则产物文件名会带 `?...` 损坏

- [x] **Step 2: 跑构建**

```bash
pnpm --filter @my/components build
```

**预期：** 命令成功，无报错。

- [x] **Step 3: 验证产物结构**

```bash
find packages/components/es -type f | sort
```

**预期输出（顺序可能不同）：**

```
packages/components/es/components/button/Button.js       ← 组件 SFC 编译产物（preserveModules 拆分）
packages/components/es/components/button/index.css       ← ★ button 的 CSS（关键）
packages/components/es/components/button/index.js        ← ★ button 的 JS
packages/components/es/index.js                          ← ★ 全量 JS
```

**注意：此时还没有 `es/index.css`！** `preserveModules` 模式下 Vite 不会自动聚合组件 CSS —— 每个 CSS 留在各自组件目录里。`es/index.css`（全量 CSS）由 Step 4 的 aggregate-css.js 脚本生成。

**如果产物不对（见 Task 5 排错）：**

- 只有 `es/index.js`，没有 `es/components/button/*`：`preserveModules` 没生效，检查是否被 lib mode 覆盖
- `es/components/button/index.js` 有，但没 `index.css`：CSS 抽取失败，看 Task 5 Step 1 排错
- 文件名带 `?type=style&...` 后缀：`assetFileNames` 的 query 处理漏了，回到 Task 4 Step 1 检查

- [ ] **Step 4: 写 aggregate-css.js（聚合全量 CSS）**

新建 `packages/components/scripts/aggregate-css.js`，作用是把所有 `es/components/*/index.css` 拼成 `es/index.css`，让全量入口使用方能 `import '@my/components/es/index.css'`：

```js
import { glob } from 'glob'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

/**
 * 把所有组件 CSS 聚合成 es/index.css，给全量入口使用方用：
 *   import MyComponents from '@my/components'
 *   import '@my/components/es/index.css'
 *
 * preserveModules 模式下 Vite 不会自动聚合 CSS，所以构建后单独跑这一步。
 * 新增组件无需改这个脚本，glob 自动扫描 es/components/*/index.css。
 */
async function aggregateCss() {
  const files = glob.sync('es/components/*/index.css', { cwd: root })
  if (files.length === 0) {
    console.warn('[aggregate-css] 未找到任何组件 CSS，跳过')
    return
  }

  // 按字母序拼接，确保构建可重现
  files.sort()

  const chunks = []
  for (const rel of files) {
    const abs = resolve(root, rel)
    const content = await readFile(abs, 'utf8')
    chunks.push(`/* ${rel} */\n${content.trim()}`)
  }

  const output = chunks.join('\n\n') + '\n'
  const outPath = resolve(root, 'es/index.css')
  await mkdir(dirname(outPath), { recursive: true })
  await writeFile(outPath, output, 'utf8')

  console.log(`[aggregate-css] 写入 ${files.length} 个组件 CSS 到 es/index.css`)
}

aggregateCss().catch((err) => {
  console.error('[aggregate-css] 失败:', err)
  process.exit(1)
})
```

**为什么需要这一步：** Vite 的 `preserveModules` 让 CSS 跟着源码结构散落到 `es/components/*/index.css`，没有"总文件"。全量入口（`app.use(MyComponents)`）的使用方需要一次性导入所有样式，得有个聚合文件。这个脚本就是干这事的，EP 的 gulpfile 里也有类似的 CSS 聚合步骤。

- [ ] **Step 5: 把 aggregate-css.js 串到 build 脚本**

修改 `packages/components/package.json` 的 `scripts.build`：

```json
"scripts": {
  "build": "vite build && node scripts/aggregate-css.js",
  "dev": "vite build --watch"
}
```

重新跑构建：

```bash
pnpm --filter @my/components build
```

**预期：** vite build 完成后，看到 `[aggregate-css] 写入 1 个组件 CSS 到 es/index.css`。再次 `find packages/components/es -type f` 应能看到 `es/index.css` 出现。

- [ ] **Step 6: Commit**

```bash
git add packages/components/vite.config.js packages/components/scripts/aggregate-css.js packages/components/package.json
git commit -m "feat(components): vite 多入口 + preserveModules + CSS 聚合脚本"
```

---

## Task 5: 排查 CSS 抽取（如有问题）

**目标：** 如果 Task 4 Step 3 发现 CSS 没按组件拆分，按本任务排查；如果产物已正确，跳过本 Task。

> 这是 spec 第十节"风险 1"的实操排查清单。

- [ ] **Step 1: 先决条件——确认 SFC 用的是外部 CSS**

```bash
cat packages/components/src/components/button/Button.vue | grep "<style"
```

**预期：** 出现 `<style src="./index.css"></style>`，而不是内联 `<style>`。如果用的是内联 `<style>`，改成 `<style src="./index.css"></style>` 并把样式挪到 `index.css`（命名约定见 Task 2 Step 7）。

- [ ] **Step 2: 检查 cssCodeSplit 是否被关闭**

```bash
grep cssCodeSplit packages/components/vite.config.js
```

**预期：** `cssCodeSplit: true`（或没写，默认就是 true）。如果是 `false`，改回 `true`。

- [ ] **Step 3: 临时关 minify 看清 chunk 结构**

修改 `packages/components/vite.config.js`，在 `build` 里加：

```js
build: {
  // ...其他配置
  minify: false,    // ← 临时加，调试完删
}
```

重新 `pnpm --filter @my/components build`，然后：

```bash
ls packages/components/es/components/button/
```

看是否有 `index.css`。

- [ ] **Step 4: 如果以上都不行——回退到方案 B（每组件独立 build）**

放弃单 vite.config.js + preserveModules，改用脚本循环跑 build。重写 `packages/components/scripts/build.js`：

```js
import { build } from "vite";
import { glob } from "glob";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

// 单个组件的 vite 配置工厂
function buildConfig(entryPath, outDir) {
	return {
		root,
		logLevel: "warn",
		build: {
			lib: { entry: entryPath, formats: ["es"] },
			outDir,
			emptyOutDir: false,
			cssCodeSplit: true,
			rollupOptions: {
				external: ["vue"],
				output: {
					entryFileNames: "index.js",
					assetFileNames: "index[extname]",
				},
			},
		},
	};
}

// 1. 先构建每个组件（清空 es 目录）
const components = glob.sync("src/components/*/index.js", { cwd: root });
for (const rel of components) {
	const match = rel.match(/components\/([^/]+)\/index\.js$/);
	const name = match[1];
	console.log(`Building component: ${name}`);
	await build(buildConfig(resolve(root, rel), `es/components/${name}`));
}

// 2. 再构建全量入口
console.log("Building full entry");
await build({
	root,
	logLevel: "warn",
	build: {
		lib: { entry: resolve(root, "src/index.js"), formats: ["es"] },
		outDir: "es",
		emptyOutDir: false,
		cssCodeSplit: true,
		rollupOptions: {
			external: ["vue"],
			output: {
				entryFileNames: "index.js",
				assetFileNames: "index[extname]",
			},
		},
	},
});

console.log("All builds done");
```

把 `packages/components/package.json` 的 `build` 脚本改成：

```json
"build": "node scripts/build.js"
```

重新 `pnpm --filter @my/components build`，再 `find packages/components/es -type f` 确认结构。

> 一旦切到方案 B，后续 Task 里凡涉及 vite.config.js 多入口特性的说明都按 build.js 来理解。

- [ ] **Step 5: 调试完恢复 minify**

如果走的是方案 A（没回退到 B），把 Task 4 里临时加的 `minify: false` 删掉。

- [ ] **Step 6: Commit（如果改了配置）**

```bash
git add packages/components
git commit -m "fix(components): 调整 CSS 抽取配置，确保按组件拆分"
```

或方案 B 回退：

```bash
git commit -m "refactor(components): 构建脚本回退到方案 B（每组件独立 build）"
```

---

## Task 6: 改造 package.json

**目标：** 让 `@my/components` 的 `main`/`module`/`exports` 指向新的 `es/` 产物，并暴露 `@my/components/resolver` 子路径。

**Files:**

- Modify: `packages/components/package.json`（整文件重写）

- [ ] **Step 1: 重写 `packages/components/package.json`**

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
		"build": "vite build && node scripts/aggregate-css.js",
		"dev": "vite build --watch"
	},
	"peerDependencies": {
		"vue": "^3.4.0"
	},
	"dependencies": {
		"@my/styles": "workspace:*",
		"@my/utils": "workspace:*"
	},
	"devDependencies": {
		"@vitejs/plugin-vue": "^6.0.7",
		"glob": "^13.0.6",
		"vue": "^3.5.39"
	}
}
```

**字段说明：**

| 字段                    | 含义                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| `main` / `module`       | 都指向 `es/index.js`（全量入口），Node 和打包器都走 ESM                                    |
| `exports['.']`          | `import '@my/components'` 的解析目标                                                       |
| `exports['./es/*']`     | 允许 `import '@my/components/es/components/button/index.js'` 这种深路径（resolver 用得到） |
| `exports['./resolver']` | 使用方 `import { MyComponentResolver } from '@my/components/resolver'`                     |
| `files`                 | 发布时打包 `es/` 和 `scripts/`（resolver 源码要随包发出去）                                |
| `sideEffects`           | CSS 不能 tree-shake；JS 保持 tree-shakable                                                 |

- [ ] **Step 2: 重新 install 让 workspace 链接生效**

```bash
pnpm install
```

**预期：** 无报错。

- [ ] **Step 3: 验证包能被解析**

> ⚠ 必须从 **playground 目录**跑，不能从项目根跑。pnpm workspace 默认严格隔离，根 `node_modules` 不会建 `@my/components` 软链（根 `package.json` 没引用它），只有 playground 这种声明了 `@my/components: workspace:*` 的子包才会建。

```bash
cd playground
node -e "import('@my/components/es/components/button/index.js').then(m => console.log('OK:', Object.keys(m))).catch(e => console.error('FAIL:', e.message))"
cd ..
```

**预期：** `OK: [ 'default' ]`。

**如果还报 `Cannot find package '@my/components'`：** 检查 `playground/node_modules/@my/components` 软链是否存在（`ls -la playground/node_modules/@my/`），不存在就重跑 `pnpm install`。

- [ ] **Step 4: Commit**

```bash
git add packages/components/package.json pnpm-lock.yaml
git commit -m "feat(components): package.json 改为多入口 exports + 暴露 resolver 子路径"
```

---

## Task 7: 写 resolver

**目标：** 实现 `MyComponentResolver`，让使用方配 `unplugin-vue-components` 后写 `<MyButton>` 自动注入 JS + CSS。

**Files:**

- Create: `packages/components/scripts/resolver.js`

- [ ] **Step 1: 写 `packages/components/scripts/resolver.js`**

```js
/**
 * @my/components 的 unplugin-vue-components resolver
 *
 * 命名约定：
 *   - 模板里写 <MyButton>   → button
 *   - 模板里写 <MyFormItem> → form-item
 *   - 模板里写 <MyIconUpload> → icon-upload
 *   - 不以 My 开头的组件名不处理
 *
 * 使用方配置示例：
 *   import Components from 'unplugin-vue-components/vite'
 *   import { MyComponentResolver } from '@my/components/resolver'
 *
 *   Components({
 *     resolvers: [MyComponentResolver()]
 *   })
 *
 * @returns {{ type: 'component', resolve: (name: string) => { name: string, from: string, sideEffects: string } | undefined }}
 */
export function MyComponentResolver() {
	return {
		type: "component",
		resolve(rawName) {
			if (!rawName.startsWith("My")) return;

			// MyButton → Button
			const partialName = rawName.slice(2);
			if (!partialName) return;

			// Button → button（PascalCase → kebab-case，方便扩展到 MyFormItem → form-item）
			const kebabName = partialName
				.replace(/([A-Z])/g, (_, c) => "-" + c.toLowerCase())
				.replace(/^-/, "");

			return {
				name: "default",
				from: `@my/components/es/components/${kebabName}/index.js`,
				sideEffects: `@my/components/es/components/${kebabName}/index.css`,
			};
		},
	};
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/components/scripts/resolver.js
git commit -m "feat(components): 新增 MyComponentResolver for unplugin-vue-components"
```

---

## Task 8: 测试 resolver

**目标：** resolver 是纯函数，写一个 node 脚本跑断言，验证命名转换规则正确。

**Files:**

- Create: `packages/components/scripts/test-resolver.js`

- [ ] **Step 1: 写测试脚本 `packages/components/scripts/test-resolver.js`**

```js
import { MyComponentResolver } from "./resolver.js";

const resolver = MyComponentResolver();

// 测试用例：[输入名, 期望输出]
const cases = [
	[
		"MyButton",
		{
			name: "default",
			from: "@my/components/es/components/button/index.js",
			sideEffects: "@my/components/es/components/button/index.css",
		},
	],
	[
		"MyFormItem",
		{
			name: "default",
			from: "@my/components/es/components/form-item/index.js",
			sideEffects: "@my/components/es/components/form-item/index.css",
		},
	],
	[
		"MyIconUpload",
		{
			name: "default",
			from: "@my/components/es/components/icon-upload/index.js",
			sideEffects: "@my/components/es/components/icon-upload/index.css",
		},
	],
	["NotMine", undefined], // 不以 My 开头
	["My", undefined], // My 后面为空
	["my-button", undefined], // kebab-case 不匹配（unplugin 默认传 PascalCase）
];

let pass = 0;
let fail = 0;

for (const [input, expected] of cases) {
	const actual = resolver.resolve(input);
	const actualJson = JSON.stringify(actual);
	const expectedJson = JSON.stringify(expected);

	if (actualJson === expectedJson) {
		console.log(`PASS: ${input}`);
		pass++;
	} else {
		console.error(`FAIL: ${input}`);
		console.error(`  expected: ${expectedJson}`);
		console.error(`  actual:   ${actualJson}`);
		fail++;
	}
}

console.log(`\n${pass} passed, ${fail} failed`);

if (fail > 0) {
	process.exit(1);
}
```

- [ ] **Step 2: 跑测试，预期全过**

```bash
node packages/components/scripts/test-resolver.js
```

**预期输出：**

```
PASS: MyButton
PASS: MyFormItem
PASS: MyIconUpload
PASS: NotMine
PASS: My
PASS: my-button

6 passed, 0 failed
```

如果有 FAIL，回到 Task 7 Step 1 检查 resolver 的正则转换逻辑。

- [ ] **Step 3: 在 package.json 加 test 脚本**

修改 `packages/components/package.json`，在 `scripts` 里加一行：

```json
"scripts": {
  "build": "vite build",
  "dev": "vite build --watch",
  "test:resolver": "node scripts/test-resolver.js"
}
```

验证：

```bash
pnpm --filter @my/components test:resolver
```

**预期：** 输出同 Step 2。

- [ ] **Step 4: Commit**

```bash
git add packages/components/scripts/test-resolver.js packages/components/package.json
git commit -m "test(components): 新增 resolver 单元测试脚本"
```

---

## Task 9: 改造 playground 走源码 alias

**目标：** playground 通过 vite alias 直接引用 `packages/components/src/`，改 Button.vue 毫秒级 HMR，不需要重新 build。

**Files:**

- Modify: `playground/vite.config.js`
- Modify: `playground/src/main.js`

- [ ] **Step 1: 重写 `playground/vite.config.js`**

```js
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
	plugins: [vue()],
	resolve: {
		alias: {
			// 直接指向源码入口，改 Button.vue → 毫秒级 HMR，不用重新 build
			"@my/components": fileURLToPath(
				new URL("../packages/components/src/index.js", import.meta.url),
			),
			"@my/utils": fileURLToPath(new URL("../packages/utils/src/index.js", import.meta.url)),
			// @my/styles 已经是源码分发，不需要 alias
		},
	},
	server: {
		port: 5173,
	},
});
```

- [ ] **Step 2: 修改 `playground/src/main.js`，去掉手动 CSS import**

```js
import { createApp } from "vue";
import App from "./App.vue";
import MyComponents from "@my/components";
import "@my/styles";

const app = createApp(App);
app.use(MyComponents);
app.mount("#app");
```

**改动点：** 删掉之前手动加的 `import "@my/components/dist/style.css";` 那一行。

**为什么可以删：** 现在 `@my/components` 通过 alias 走的是 `src/index.js`（源码），Vite 直接处理 Vue SFC 的 `<style>` 块，CSS 自动注入到页面，不需要手动 import 构建产物。

- [ ] **Step 3: 启动 dev server 验证**

```bash
pnpm --filter @my/playground dev > /tmp/pg.log 2>&1 &
DEV_PID=$!
sleep 4
kill $DEV_PID 2>/dev/null
wait $DEV_PID 2>/dev/null
grep -iE "error|fail|ready" /tmp/pg.log | head -5
```

**预期：** 出现 `VITE v8.x ready in xxx ms`，无错误。

- [ ] **Step 4: Commit**

```bash
git add playground/vite.config.js playground/src/main.js
git commit -m "feat(playground): 走源码 alias 实现 HMR，去掉手动 CSS import"
```

---

## Task 10: 验证 playground HMR

**目标：** 实际改一下 Button.vue 的样式，确认浏览器自动热更新，且不需要重新 build components。

- [ ] **Step 1: 启动 dev server**

```bash
pnpm --filter @my/playground dev
```

记录控制台输出的端口（默认 5173，被占用会换成 5166/5167 等）。

- [ ] **Step 2: 浏览器打开页面**

打开 `http://localhost:<port>/`，确认：

- 4 个不同颜色的按钮（primary 蓝、success 绿、warning 橙、danger 红）
- 按钮文字 `Primary`、`Success`、`Warning`、`Danger`
- `formatDate:` 和 `formatThousand:` 显示日期和 `1,234,567.89`

- [ ] **Step 3: 改 Button.vue padding，验证 HMR**

修改 `packages/components/src/components/button/index.css`，把 `.my-btn` 的 padding 从 `8px 16px` 改为 `20px 40px`：

```css
.my-btn {
	display: inline-block;
	padding: 20px 40px; /* ← 改这里 */
	/* ...其他不变 */
}
```

**预期：** 保存后浏览器自动刷新，按钮变大。Vite 终端输出 `[vite] hmr update ./index.css`，耗时 < 100ms。

- [ ] **Step 4: 验证 HMR 不需要 build**

确认 vite 终端**没有**输出 ` rebuilding components` 之类的信息，也没触发 turbo build。HMR 应该是即时的。

- [ ] **Step 5: 撤销 padding 改动**

```bash
git checkout packages/components/src/components/button/index.css
```

或手动把 padding 改回 `8px 16px`。

- [ ] **Step 6: 停止 dev server**

在 vite 终端按 `Ctrl+C`。

---

## Task 11: 改造 docs 站

**目标：** VitePress 也走源码 alias，文档 demo 改 Button.vue 同样能 HMR。

**Files:**

- Modify: `docs/.vitepress/config.js`
- Modify: `docs/.vitepress/theme/index.js`

- [ ] **Step 1: 检查 docs 当前是否已存在**

```bash
ls docs/.vitepress/ 2>&1
```

**预期：** 输出 `config.js`、`theme/` 等。如果报 `No such file or directory`，说明 docs 还没建（原计划 Task 9 未完成），需要先按 `docs/plan.md` Task 9 完成 VitePress 基础搭建再继续本任务。

- [ ] **Step 2: 修改 `docs/.vitepress/config.js`，加 vite.alias**

读取当前文件：

```bash
cat docs/.vitepress/config.js
```

在 `defineConfig({ ... })` 内加 `vite` 字段（保留原 `title`、`description`、`themeConfig` 等不变）。改造后形如：

```js
import { defineConfig } from "vitepress";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
	title: "Team UI",
	description: "团队公共组件库文档",
	// 新增：让 docs 也走源码 alias
	vite: {
		resolve: {
			alias: {
				"@my/components": fileURLToPath(
					new URL("../../packages/components/src/index.js", import.meta.url),
				),
				"@my/utils": fileURLToPath(
					new URL("../../packages/utils/src/index.js", import.meta.url),
				),
			},
		},
	},
	themeConfig: {
		nav: [
			{ text: "指南", link: "/guide/quickstart" },
			{ text: "组件", link: "/components/button" },
		],
		sidebar: {
			"/guide/": [{ text: "开始", items: [{ text: "快速上手", link: "/guide/quickstart" }] }],
			"/components/": [
				{ text: "基础组件", items: [{ text: "Button 按钮", link: "/components/button" }] },
			],
		},
	},
});
```

**改动点：** 在 `defineConfig({...})` 顶层加了 `vite.resolve.alias` 字段。其他字段保持原样。

**路径说明：** `../../packages/...` 是因为 `config.js` 位于 `docs/.vitepress/`，相对根目录要往上跳两级。

- [ ] **Step 3: 检查 `docs/.vitepress/theme/index.js` 是否有手动 CSS import**

```bash
cat docs/.vitepress/theme/index.js
```

如果看到 `import '@my/components/dist/style.css'` 或类似行，删掉它（理由同 Task 9 Step 2）。保留 `import '@my/styles'`。

预期最终内容：

```js
import DefaultTheme from "vitepress/theme";
import MyComponents from "@my/components";
import "@my/styles";
import "./styles.css";

export default {
	extends: DefaultTheme,
	enhanceApp(app) {
		app.use(MyComponents);
	},
};
```

- [ ] **Step 4: 启动 docs 验证**

```bash
pnpm --filter @my/docs dev > /tmp/docs.log 2>&1 &
DEV_PID=$!
sleep 5
kill $DEV_PID 2>/dev/null
wait $DEV_PID 2>/dev/null
grep -iE "error|fail|ready" /tmp/docs.log | head -5
```

**预期：** 出现 `vitepress dev` 启动信息、端口号（通常 5173），无错误。

- [ ] **Step 5: Commit**

```bash
git add docs/.vitepress/config.js docs/.vitepress/theme/index.js
git commit -m "feat(docs): 走源码 alias 实现 HMR"
```

---

## Task 12: 验证 docs HMR + Button demo 渲染

**目标：** 实际打开 docs 站，确认 Button 文档 demo 渲染正常，改 Button.vue 能 HMR。

- [ ] **Step 1: 启动 docs**

```bash
pnpm --filter @my/docs dev
```

记录端口号。

- [ ] **Step 2: 浏览器验证首页和导航**

打开 `http://localhost:<port>/`：

- 首页 hero 卡片显示 `Team UI`、`团队公共组件库`
- 顶部导航 `指南`、`组件` 可点击

- [ ] **Step 3: 进入 Button 文档页，确认 demo 渲染**

点击导航 `组件` → `Button 按钮`，预期：

- 看到 "基础用法" 标题下的 4 个彩色按钮 demo
- 看到 "禁用状态" 下的灰色禁用按钮
- 按钮有边框、padding、hover 效果（说明 CSS 加载成功）

- [ ] **Step 4: 改 Button.vue 的 padding 验证 HMR**

修改 `packages/components/src/components/button/index.css`，把 `.my-btn` 的 padding 改为 `20px 40px`。

**预期：** docs 页面的按钮 demo 同步变大，无需重启 vitepress。

- [ ] **Step 5: 撤销改动**

```bash
git checkout packages/components/src/components/button/index.css
```

- [ ] **Step 6: 停止 docs dev**

按 `Ctrl+C`。

---

## Task 13: 端到端验证 resolver（模拟外部使用方）

**目标：** 临时关掉 playground 的 alias、装上 unplugin-vue-components + resolver，确认 `<MyButton>` 编译期自动注入 JS+CSS。验证完恢复 alias 配置。

**Files:**

- Modify: `playground/vite.config.js`（临时改）
- Modify: `playground/src/App.vue`（临时改）

- [ ] **Step 1: 安装 unplugin-vue-components**

```bash
pnpm --filter @my/playground add -D unplugin-vue-components
```

**预期：** `playground/package.json` 的 `devDependencies` 多出 `unplugin-vue-components`。

- [ ] **Step 2: 临时改写 `playground/vite.config.js`（备份原内容）**

把当前内容（Task 9 的 alias 版本）整段替换为：

```js
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import Components from "unplugin-vue-components/vite";
import { MyComponentResolver } from "@my/components/resolver";

export default defineConfig({
	plugins: [
		vue(),
		Components({
			dts: false,
			resolvers: [MyComponentResolver()],
		}),
	],
	server: {
		port: 5173,
	},
});
```

**注意：** 这里**故意去掉了** `@my/components` 的 alias，让 import 解析到 `es/` 产物（模拟外部使用方）。需要先确保 `es/` 已构建。

- [ ] **Step 3: 确保 components 已构建**

```bash
pnpm --filter @my/components build
ls packages/components/es/components/button/
```

**预期：** 看到 `index.css`、`index.js`。

- [ ] **Step 4: 临时改写 `playground/src/App.vue`，去掉显式 import**

把当前 App.vue 的 `<script setup>` 部分（原显式 `import { Button as MyButton } from '@my/components'`）改成不 import，让 unplugin 自动注入。改造后形如：

```vue
<template>
	<div class="demo">
		<h1>Playground (resolver mode)</h1>
		<MyButton
			type="primary"
			@click="onClick"
			>Primary</MyButton
		>
		<MyButton type="success">Success</MyButton>
		<MyButton type="warning">Warning</MyButton>
		<MyButton type="danger">Danger</MyButton>

		<p>formatDate: {{ today }}</p>
		<p>formatThousand: {{ money }}</p>
	</div>
</template>

<script setup>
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

**关键改动：** 删掉了 `import { Button as MyButton } from '@my/components'`。`@my/utils` 的 import 保留（utils 没参与 resolver 验证）。

- [ ] **Step 5: 临时改写 `playground/src/main.js`，不要 `app.use(MyComponents)`**

```js
import { createApp } from "vue";
import App from "./App.vue";
import "@my/styles";

const app = createApp(App);
// 注意：不再 app.use(MyComponents)，按需模式下 resolver 直接注册用到的组件
app.mount("#app");
```

- [ ] **Step 6: 启动 dev server 验证**

```bash
pnpm --filter @my/playground dev
```

打开 `http://localhost:<port>/`，**预期：**

- 4 个彩色按钮正常显示，有边框/padding/hover（说明 resolver 注入的 CSS 生效）
- 点击 Primary 弹出 `clicked`（说明 JS 注入也正常）
- 日期和千分位数字正常显示

**如果按钮没样式：** 检查浏览器 DevTools → Network，看是否有 `index.css` 请求 404，是的话说明 resolver 输出的 CSS 路径不对，回到 Task 7 检查。

- [ ] **Step 7: 停止 dev server 并恢复配置**

按 `Ctrl+C` 停止。然后用 git 恢复三个文件：

```bash
git checkout playground/vite.config.js playground/src/App.vue playground/src/main.js
```

- [ ] **Step 8: （可选）保留 unplugin-vue-components 依赖**

如果觉得后续 playground 也想用 resolver 模式（而不是 alias），可以保留依赖；否则卸载：

```bash
pnpm --filter @my/playground remove unplugin-vue-components
```

- [ ] **Step 9: Commit 演练痕迹（如保留依赖）**

如果 Step 8 保留了 unplugin-vue-components：

```bash
git add playground/package.json pnpm-lock.yaml
git commit -m "chore(playground): 保留 unplugin-vue-components 用于 resolver 验证"
```

否则跳过本步（已用 `git checkout` 还原所有改动，无内容可提交）。

---

## Task 14: 最终验收与清单核对

**目标：** 跑一遍 spec 第十一节的验收清单，确认所有项满足。

- [ ] **Step 1: 全量构建**

```bash
pnpm --filter @my/components build
find packages/components/es -type f | sort
```

**预期产物：**

```
packages/components/es/components/button/index.css
packages/components/es/components/button/index.js
packages/components/es/index.css
packages/components/es/index.js
```

- [ ] **Step 2: 验证 JS 不含 CSS import（核心约定）**

```bash
grep -E "import.*\.css" packages/components/es/components/button/index.js
```

**预期：** 没有任何输出（grep 返回非零）。说明 button 的 JS 不 import CSS，符合"CSS 由 resolver 注入"的约定。

- [ ] **Step 3: resolver 测试通过**

```bash
pnpm --filter @my/components test:resolver
```

**预期：** `6 passed, 0 failed`。

- [ ] **Step 4: playground HMR 可用**

按 Task 10 的步骤实际操作一遍：改 padding → 浏览器秒级更新 → 撤销。

- [ ] **Step 5: docs 站可用**

按 Task 12 的步骤打开 docs，确认 Button demo 渲染、HMR 正常。

- [ ] **Step 6: resolver 端到端可用**

按 Task 13 步骤跑一遍模拟外部使用方验证。

- [ ] **Step 7: turbo 全量构建**

```bash
pnpm build
```

**预期：** utils、components 都构建成功。`Cached: N cached, N total` 视情况（首次构建是 0 cached）。

- [ ] **Step 8: 检查 git 状态干净**

```bash
git status
```

**预期：** `nothing to commit, working tree clean`（或仅 dist/es 等被 gitignore 的产物未跟踪）。

- [ ] **Step 9: 改造完成**

后续工作流：

```bash
# 改组件源码 → playground/docs 实时 HMR 验证
pnpm --filter @my/playground dev

# 发布前构建（生成 es/ 产物）
pnpm --filter @my/components build

# 发版（按原 plan.md Task 10 的 changesets 流程）
pnpm changeset
pnpm version
pnpm release
```

---

## 自检结果

- ✅ **Spec 覆盖：** 设计文档第三节目录结构 → Task 2；第四节构建方案 → Task 3/4/5；第五节 resolver → Task 7/8；第六节 playground/docs 适配 → Task 9/11；第七节源码改造 → Task 2；第十节风险与回退 → Task 5；第十一节验收标准 → Task 14
- ✅ **无占位符：** 所有代码步骤给了完整内容；Task 5 排查步骤给了具体的 grep 命令、预期输出和回退方案
- ✅ **命名一致：** `MyComponentResolver`、`scanEntries`、`es/components/{name}/index.js` 在所有 Task 中路径和命名一致；`MyButton` 命名约定贯穿 resolver、test、playground、docs
- ✅ **顺序依赖：** Task 2（重组目录）→ Task 3（扫描脚本，依赖新目录）→ Task 4（vite 配置，依赖 scanEntries）→ Task 6（package.json，依赖构建产物）→ Task 7（resolver，引用 es 路径）→ Task 8（测试 resolver）→ Task 9/11（playground/docs 适配）→ Task 13（端到端验证，依赖前面所有）
