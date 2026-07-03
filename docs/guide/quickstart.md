# 快速上手

## 安装

```bash
pnpm add @my/components @my/utils @my/styles
```

## 完整引入

```js
import { createApp } from "vue";
import App from "./App.vue";
import MyComponents from "@my/components";
import "@my/styles";

const app = createApp(App);
app.use(MyComponents);
app.mount("#app");
```

## 按需引入

```js
import { Button } from "@my/components";
```
