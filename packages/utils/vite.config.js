import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: "src/index.js", // 打包入口
      name: "MyUtils", // UMD 全局变量名（<script>引入时挂到window.MyUtils）
      fileName: (format) => `index.${format}.js` // 输出文件名：index.es.js / index.umd.js
    }
  },
  rollupOptions: {
    output: {
      exports: "named" // 使用命名导出（export { foo }）,而不是 default 导出
    }
  }
});
