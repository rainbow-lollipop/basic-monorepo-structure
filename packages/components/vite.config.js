import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { scanEntries } from "./scripts/scan-entries.js";

export default defineConfig({
  plugins: [vue()],
  build: {
    lib: {
      entry: scanEntries(),
      formats: ["es"]
      // name: "MyComponents",
      // fileName: (format) => `index.${format}.js`,
    },
    cssCodeSplit: true, // 每个 chunk 的 CSS 独立抽取（默认就是 true，显式写出来便于排错）
    outDir: "es",
    emptyOutDir: true,
    rollupOptions: {
      external: ["vue"],
      output: {
        entryFileNames: "[name].js", // 不带 hash，路径稳定（resolver才能稳定import）
        chunkFileNames: "[name].js",
        assetFileNames: (assetInfo) => {
          const raw =
            assetInfo.name || (assetInfo.names && assetInfo.names[0]) || "";
          const cleanName = raw.split("?")[0]; // rollup 4+的 assetInfo.name 带 ?type=style&index=0...这种query后缀
          // CSS 资源保留原路径，避免改名
          if (cleanName.endsWith(".css")) {
            return cleanName;
          }
          return "[name][extname]";
        },
        preserveModules: true, // 保留 src 目录结构 -> 输出 es/{原始相对路径}
        preserveModulesRoot: "src", // 输出根 = src，所以 src/index.js -> es/index.js
        exports: "named"
      }
    }
  }
});
