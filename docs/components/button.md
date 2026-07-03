# Button 按钮

常用操作触发器

## 基础用法

```vue
<template>
  <MyButton type="primary">主要按钮</MyButton>
  <MyButton type="success">成功按钮</MyButton>
  <MyButton type="warning">警告按钮</MyButton>
  <MyButton type="danger">危险按钮</MyButton>
</template>

<script setup>
import { Button as MyButton } from "@my/components";
</script>
```

## 禁用状态

```vue
<template>
  <MyButton type="primary" disabled>禁用按钮</MyButton>
</template>

<script setup>
import { Button as MyButton } from "@my/components";
</script>
```

## API

### Props

| 属性     | 说明     | 类型                                                           | 默认值      |
| -------- | -------- | -------------------------------------------------------------- | ----------- |
| type     | 类型     | `'default' \| 'primary' \| 'success' \| 'warning' \| 'danger'` | `'default'` |
| disabled | 是否禁用 | `boolean`                                                      | `false`     |

### Events

| 事件  | 说明       | 回调参数                  |
| ----- | ---------- | ------------------------- |
| click | 点击时触发 | `(e: MouseEvent) => void` |
