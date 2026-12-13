<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { copyToClipboard } from "../lib/questCopy";

const props = defineProps<{ text: string }>();
const state = ref<"idle" | "copied" | "failed">("idle");
let timer: ReturnType<typeof setTimeout> | null = null;

const label = computed(() =>
  state.value === "copied" ? "已复制" : state.value === "failed" ? "复制失败" : "复制"
);
const ariaLabel = computed(() =>
  state.value === "copied" ? "已复制" : state.value === "failed" ? "复制失败" : "复制当前任务信息"
);

async function copy() {
  if (!props.text) return;
  const ok = await copyToClipboard(props.text);
  state.value = ok ? "copied" : "failed";
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    state.value = "idle";
    timer = null;
  }, 1500);
}

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
});
</script>

<template>
  <button type="button" class="copy-task"
    :class="{ copied: state === 'copied', failed: state === 'failed' }"
    :disabled="!text" :aria-label="ariaLabel" @click="copy">
    {{ label }}
  </button>
</template>

<style scoped>
.copy-task {
  flex: none;
  min-width: 52px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid #666;
  border-radius: 4px;
  background: transparent;
  color: #ffce77;
  font-size: .75rem;
  cursor: pointer;
}
.copy-task:hover:not(:disabled) {
  background: #ffbe31;
  border-color: #ffbe31;
  color: #1a1a1a;
}
.copy-task:disabled {
  opacity: .4;
  cursor: default;
}
.copy-task.copied {
  border-color: #4cd964;
  color: #4cd964;
}
.copy-task.failed {
  border-color: #ff8a8a;
  color: #ff8a8a;
}
.copy-task:focus-visible {
  outline: 2px solid #ffbe31;
  outline-offset: 2px;
}
</style>
