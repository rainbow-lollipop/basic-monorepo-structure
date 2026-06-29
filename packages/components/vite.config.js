import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
	plugins: [vue()],
	build: {
		lib: {
			entry: "src/index.js",
			name: "MyComponents",
			fileName: (format) => `index.${format}.js`,
		},
		rollupOptions: {
			external: ["vue"],
			output: {
				globals: { vue: "Vue" },
				exports: "named",
				assetFileNames: (assetInfo) => {
					// Vite 库模式下 CSS 默认以包名命名（@my/components → components.css）
					// 统一改成 style.css，让使用方能 import '@my/components/dist/style.css'
					if (assetInfo.name && assetInfo.name.endsWith(".css")) {
						return "style.css";
					}
					return assetInfo.name;
				},
			},
		},
	},
});
