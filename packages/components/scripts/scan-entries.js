import { glob } from "glob";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

/***
 * 扫描 src\components\*\index.js，生成 Rollup 多入口对象。
 *
 * 当前只有 button 时返回:
 * {
 * 	 ‘index’: '/绝对路径/path/src/index.js',
 *   'components/button/index': '绝对路径/path/src/components/button/index.js'
 * }
 */
export function scanEntries() {
  const entries = {
    index: resolve(__dirname, "../src/index.js")
  };

  const files = glob.sync("../src/components/*/index.js", { cwd: __dirname });
  for (const file of files) {
    const match = file.match(/components\/([^/]*)\/index\.js$/);
    if (!match) continue;
    const name = match[1];
    entries[`components/${name}/index`] = resolve(__dirname, file);
  }
  return entries;
}

if (process.argv[1] && process.argv[1].endsWith("scan-entries.js")) {
  console.log(JSON.stringify(scanEntries(), null, 2));
}
