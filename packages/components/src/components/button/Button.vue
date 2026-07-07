<template>
  <button
    class="my-btn"
    :class="[`my-btn--${type}`, { 'is-disabled': disabled }]"
    :disabled="disabled"
    @click="handleClick"
  >
    <!-- slot 让使用方自定义按钮内容 -->
    <slot />
  </button>
</template>

<script setup>
// defineProps：声明组件接收的 props
defineProps({
  // type：按钮类型，控制颜色
  type: {
    type: String,
    default: "default" // default | primary | success | warning | danger
  },
  // disabled：是否禁用
  disabled: {
    type: Boolean,
    default: false
  }
});

// defineEmits：声明组件会触发的事件
const emit = defineEmits(["click"]);
function handleClick(e) {
  emit("click", e);
}
</script>

<!-- 引入同目录下的样式文件 -->
<style src="./index.css"></style>
