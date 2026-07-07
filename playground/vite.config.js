import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      // 直接指向源码入口，改 Button.vue -> 毫秒级 HMR，不用重新 build
      "@my/components": fileURLToPath(
        new URL("../packages/components/src/index.js", import.meta.url)
      ),
      "@my/utils": fileURLToPath(
        new URL("../packages/utils/src/index.js", import.meta.url)
      )
      // @my/styles 已经是源码分支，不需要alias
    }
  },
  server: {
    port: 5166
  }
});
