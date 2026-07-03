import { createApp } from "vue";
import App from "./App.vue";
import MyComponents from "@my/components"; // 引入本地组件库（软链）
// import "@my/components/dist/style.css"; // 组件库样式（Vite 库模式不会自动注入，必须手动 import）
import "@my/styles";

const app = createApp(App);
app.use(MyComponents);
app.mount("#app");
