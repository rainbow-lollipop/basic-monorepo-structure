import { defineConfig } from "vitepress";

export default defineConfig({
	title: "Team UI", // 浏览器标签 + 站点标题
	description: "团队公共组件库文档", // SEO 描述
	themeConfig: {
		// 顶部导航
		nav: [
			{ text: "指南", link: "/guide/quickstart" },
			{ text: "组件", link: "/components/button" },
		],
		sidebar: {
			"/guide/": [
				{
					text: "开始",
					items: [{ text: "快速上手", link: "/guide/quickstart" }],
				},
			],
			"/components/": [
				{
					text: "基础组件",
					items: [{ text: "Button 按钮", link: "/components/button" }],
				},
			],
		},
	},
});
