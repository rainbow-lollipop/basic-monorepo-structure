import Button from "./Button.vue";

// 给组件加一个 install 方法，让它能被 app.use(Button) 注册
// 这是 Vue 插件规范：app.use(plugin) 会调用 plugin.install(app)
Button.install = (app) => {
  app.component(Button.name || "MyButton", Button);
};

export default Button;
