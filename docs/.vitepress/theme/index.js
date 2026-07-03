// 继承 VitePress 默认主题，并注入我们的组件库
// 这样所有 md 文档里都能直接用 <MyButton>
import DefaultTheme from "vitepress/theme";
import MyComponents from "@my/components";
import "@my/styles";
import "./styles.css";

export default {
  extends: DefaultTheme, // 继承默认主题（导航、侧边栏）
  enhanceApp({ app }) {
    // VitePress 提供的钩子，在 Vue 应用创建后调用
    app.use(MyComponents); // 注入组件库
  }
};
