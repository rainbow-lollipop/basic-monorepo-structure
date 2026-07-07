<template>
  <div class="demo">
    <h1>Playground</h1>

    <MyButton type="primary" @click="onClick">Primary</MyButton>
    <MyButton type="success">Success</MyButton>
    <MyButton type="warning">Warning</MyButton>
    <MyButton type="danger">Danger</MyButton>

    <p>formatDate: {{ today }}</p>
    <p>formatThousand: {{ money }}</p>
  </div>
</template>

<script setup>
import { Button as MyButton } from "@my/components";
import { formatDate, formatThousand } from "@my/utils";
import { ref } from "vue";

const today = ref(formatDate(new Date()));
const money = ref(formatThousand(1000000));

const onClick = () => {
  alert("click");
};
</script>

<style scoped>
.demo {
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: flex-start;
}
</style>
