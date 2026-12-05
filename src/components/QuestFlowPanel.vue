<script setup lang="ts">
import { defineAsyncComponent, nextTick, onMounted, onBeforeUnmount, ref } from "vue";
import { quests, stepMap } from "../lib/questFlow";
import type { MethodMapTarget } from "../lib/spell";

const MapModal = defineAsyncComponent(() => import("./MapModal.vue"));
const props = defineProps<{ duty: string; steps: number[] }>();
const emit = defineEmits<{ (event: "close"): void }>();
// TypeScript 4.5 predates the modal methods in lib.dom.
const panel = ref<HTMLDialogElement & { showModal(): void; close(): void }>();
const target = ref<MethodMapTarget>();
let mapTrigger: HTMLElement | null = null;

onMounted(() => panel.value?.showModal());
onBeforeUnmount(() => panel.value?.close());

function openMap(id: number, event: MouseEvent) {
  mapTrigger = event.currentTarget as HTMLElement;
  target.value = stepMap(id);
  nextTick(() => panel.value?.focus());
}
function back() {
  if (target.value) {
    target.value = undefined;
    nextTick(() => mapTrigger?.focus());
  } else {
    panel.value?.close();
  }
}
function role(id: number) {
  if (id === props.steps[props.steps.length - 1]) return "副本解锁任务";
  if (quests[id].main) return "主线进度要求";
  if (props.steps.some(other => quests[other].join === "any" && quests[other].parents.includes(id))) return "备选前置";
  return quests[id].parents.length ? "支线任务" : "从这里开始";
}
</script>

<template>
  <dialog ref="panel" class="quest-panel" tabindex="-1" :aria-label="duty + ' · 解锁流程'"
    @cancel.prevent="back" @close="emit('close')" @click.self="back">
    <section v-show="!target">
      <header><div><small>解锁流程</small><h2>{{ duty }}</h2></div>
        <button type="button" autofocus @click="back">关闭</button></header>
      <ol><li v-for="id in steps" :key="id">
        <small>{{ role(id) }}</small>
        <strong>任务名称：{{ quests[id].name }}</strong>
        <p v-if="steps.length === 1">无前置任务</p>
        <p v-if="quests[id].parents.length > 1">
          {{ quests[id].join === 'any' ? '完成其一' : '均需完成' }}：{{ quests[id].parents.map(p => '第' + (steps.indexOf(p) + 1) + '步「' + quests[p].name + '」').join('、') }}
        </p>
        <p>开始NPC：{{ quests[id].npc || '资料待补充' }}</p>
        <p v-if="quests[id].position">
          <button type="button" @click="openMap(id, $event)">{{ quests[id].map }} (X:{{ quests[id].position?.[0] }}, Y:{{ quests[id].position?.[1] }}) · 地图</button>
        </p>
      </li></ol>
    </section>
    <MapModal v-if="target" inline :show="true" :spell-name="duty" :method="target" @close="back" />
  </dialog>
</template>

<style scoped>
.quest-panel { position: fixed; inset: 0 0 0 auto; margin: 0; box-sizing: border-box; width: min(28rem, 100%);
  max-width: 100%; height: 100%; max-height: 100%; padding: 0; border: 0; background: #272727; color: #eee; }
:global(html:has(.quest-panel[open])) { overflow: hidden; }
.quest-panel::backdrop { background: rgb(0 0 0 / 55%); }
section { height: 100%; overflow: auto; overscroll-behavior: contain; }
header { position: sticky; top: 0; background: #272727; border-bottom: 1px solid #555; padding: 1rem 1.25rem;
  display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
h2 { font-size: 1.15rem; margin: .2rem 0; }
small { color: #ffce77; }
ol { padding: 0 1.25rem 1rem 2.8rem; }
li { padding: .5rem 0; }
strong { display: block; }
p { margin: .25rem 0; }
button { color: #ffcf83; background: transparent; border: 1px solid #666; border-radius: 4px; padding: .35rem .6rem; cursor: pointer; }
@media (max-width: 700px) {
  .quest-panel { inset: auto 0 0; width: 100%; height: 80%; border-radius: 14px 14px 0 0; padding-bottom: env(safe-area-inset-bottom); }
}
</style>
