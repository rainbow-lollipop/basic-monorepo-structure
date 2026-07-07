import { glob } from "glob";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

/**
 * 把所有组件的 CSS 聚合成 es/index.css，给全量入口使用方用：
 *   import MyComponents from '@my/components'
 *   import '@my/components/es/index.css'
 *
 * preserveModules 模式下 Vite 不会自动聚合 CSS，所以构建后单独跑这一步。
 *
 * 新增组件无需改这个脚本，glob 自动扫描 es\components\*\index.css。
 **/
async function aggregateCss() {
  const files = glob.sync("es/components/*/index.css", { cwd: root });
  if (files.length === 0) {
    console.warn("[aggregate-css] 未找到任何组件 CSS，跳过");
    return;
  }

  // 按字母序拼接，确保构建可重现
  // 多组件场景下若需特定顺序（如 reset 在前），可改成显式数组
  files.sort();

  const chunks = [];
  for (const rel of files) {
    const abs = resolve(root, rel);
    const content = await readFile(abs, "utf8");
    chunks.push(`/* ${rel} */\n${content.trim()}`);
  }

  const output = chunks.join("\n\n") + "\n";
  const outPath = resolve(root, "es/index.css");
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, output, "utf8");

  console.log(
    `[aggregate-css] 写入 ${files.length} 个组件 CSS 到 es/index.css`
  );
}

aggregateCss().catch((err) => {
  console.error("[aggregate-css] 失败:", err);
  process.exit(1);
});
