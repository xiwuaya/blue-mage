<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import type { QuestFlowStep } from "../lib/questFlow";
import { formatQuestCopy } from "../lib/questCopy";
import CopyTaskButton from "./CopyTaskButton.vue";

const props = defineProps<{
  steps: QuestFlowStep[];
  selectedId: number | null;
}>();
const emit = defineEmits<{ (e: "select", id: number): void }>();

const listEl = ref<HTMLElement | null>(null);

const selectedIndex = computed(() => {
  if (props.selectedId === null) return -1;
  return props.steps.findIndex(step => step.id === props.selectedId);
});

const progress = computed(() => {
  if (props.steps.length <= 1 || selectedIndex.value < 0) return "0%";
  return `${(selectedIndex.value / (props.steps.length - 1)) * 100}%`;
});

/** 第一张真正的支线任务：跳过主线门槛和备选前置。 */
const startSideId = computed(() => {
  const step = props.steps.find(entry => entry.role === "支线任务开端");
  return step ? step.id : null;
});

/** 最后一张实际副本解锁任务。 */
const unlockId = computed(() => {
  for (let i = props.steps.length - 1; i >= 0; i--) {
    if (props.steps[i].role === "副本解锁任务") return props.steps[i].id;
  }
  return null;
});

const selectedStep = computed(() => {
  if (props.selectedId === null) return undefined;
  return props.steps.find(step => step.id === props.selectedId);
});

/** 单行复制文案：任务名、NPC、接取地点、坐标。 */
const copyText = computed(() => {
  const step = selectedStep.value;
  if (!step?.target) return "";
  return formatQuestCopy({
    name: step.name,
    npc: step.npc,
    map: step.target.map,
    position: step.target.positions[0]
  });
});

function isSelectable(step: QuestFlowStep) {
  return !!step.target;
}

function prevSelectableIndex(from: number) {
  for (let i = from - 1; i >= 0; i--) {
    if (isSelectable(props.steps[i])) return i;
  }
  return -1;
}

function nextSelectableIndex(from: number) {
  for (let i = from + 1; i < props.steps.length; i++) {
    if (isSelectable(props.steps[i])) return i;
  }
  return -1;
}

const prevIndex = computed(() => {
  if (selectedIndex.value >= 0) return prevSelectableIndex(selectedIndex.value);
  return nextSelectableIndex(-1);
});

const nextIndex = computed(() => {
  if (selectedIndex.value < 0) return -1;
  return nextSelectableIndex(selectedIndex.value);
});

function selectIndex(index: number) {
  const step = props.steps[index];
  if (!step || !step.target) return;
  emit("select", step.id);
}

function cardButton(index: number) {
  const list = listEl.value;
  if (!list) return null;
  const item = list.children[index] as HTMLElement | undefined;
  return item ? item.querySelector<HTMLButtonElement>(".card") : null;
}

function focusIndex(index: number) {
  nextTick(() => cardButton(index)?.focus({ preventScroll: true }));
}

function move(delta: -1 | 1) {
  const index = selectedIndex.value < 0
    ? nextSelectableIndex(-1)
    : delta < 0 ? prevSelectableIndex(selectedIndex.value) : nextSelectableIndex(selectedIndex.value);
  if (index < 0) return;
  selectIndex(index);
  focusIndex(index);
}

function selectParent(id: number) {
  const index = props.steps.findIndex(step => step.id === id && !!step.target);
  if (index < 0) return;
  selectIndex(index);
  focusIndex(index);
}

function scrollToSelected() {
  const list = listEl.value;
  const index = selectedIndex.value;
  if (!list || index < 0) return;
  const item = list.children[index] as HTMLElement | undefined;
  if (!item) return;

  const listRect = list.getBoundingClientRect();
  const itemRect = item.getBoundingClientRect();
  const left = list.scrollLeft + (itemRect.left - listRect.left)
    - (listRect.width - itemRect.width) / 2;
  const reduced = typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;

  list.scrollTo({ left: Math.max(0, left), behavior: reduced ? "auto" : "smooth" });
}

function onMountedScroll() {
  nextTick(() => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(scrollToSelected);
    } else {
      scrollToSelected();
    }
  });
}

function onKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null;
  if (!target || !target.classList.contains("card")) return;
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    move(-1);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    move(1);
  }
}

/**
 * 鼠标滚轮只横向滚动卡片条，不改变选中任务。
 * 卡片栏区域始终消费滚轮：滚到两端后也不让主界面或地图弹窗继续滚动。
 */
function onWheel(event: WheelEvent) {
  const list = listEl.value;
  if (!list) return;

  // 卡片栏区域始终吃掉滚轮，避免滚到边缘后继续滚主界面或地图弹窗
  event.preventDefault();

  // 触控板横向手势优先用 deltaX，普通滚轮用 deltaY
  let delta = Math.abs(event.deltaX) > Math.abs(event.deltaY)
    ? event.deltaX
    : event.deltaY;
  if (!delta) return;

  // deltaMode: 0 像素、1 行、2 页
  if (event.deltaMode === 1) delta *= 16;
  else if (event.deltaMode === 2) delta *= list.clientWidth;

  const max = list.scrollWidth - list.clientWidth;
  if (max <= 0) return;

  list.scrollLeft = Math.max(0, Math.min(max, list.scrollLeft + delta));
}

onMounted(onMountedScroll);
watch(() => props.selectedId, onMountedScroll);
</script>

<template>
  <section class="quest-bar" aria-label="解锁流程" @wheel="onWheel">
    <div class="bar-head">
      <button type="button" class="nav" aria-label="上一个任务" :disabled="prevIndex < 0"
        @click="move(-1)">&#8249;</button>
      <span class="counter" aria-live="polite">
        第 {{ Math.max(selectedIndex + 1, 1) }} / {{ steps.length }} 步
      </span>
      <CopyTaskButton :text="copyText" />
      <button type="button" class="nav" aria-label="下一个任务" :disabled="nextIndex < 0"
        @click="move(1)">&#8250;</button>
    </div>
    <div class="track" aria-hidden="true"><span :style="{ width: progress }"></span></div>

    <ol ref="listEl" class="cards" @keydown="onKeydown">
      <li v-for="(step, index) in steps" :key="step.id" class="card-wrap">
        <button type="button" class="card"
          :class="{ selected: step.id === selectedId, missing: !step.target,
            'start-side': step.id === startSideId, unlock: step.id === unlockId }"
          :disabled="!step.target"
          :tabindex="step.id === selectedId ? 0 : -1"
          :aria-current="step.id === selectedId ? 'step' : undefined"
          @click="selectIndex(index)">
          <span class="role">{{ step.role }}</span>
          <span class="name">{{ step.name }}</span>
          <template v-if="step.target">
            <span class="npc">开始NPC：{{ step.npc || "资料待补充" }}</span>
            <span class="place">
              接取地点：{{ step.target.map }}
              (X:{{ step.target.positions[0][0] }}, Y:{{ step.target.positions[0][1] }})
            </span>
          </template>
          <span v-else class="missing-text">接取资料缺失</span>
        </button>
        <p v-if="step.parents.length > 1" class="condition">
          {{ step.join === "any" ? "完成其一" : "均需完成" }}：
          <template v-for="(parent, parentIndex) in step.parents" :key="parent.id">
            <span v-if="parentIndex > 0" class="separator"> / </span>
            <button v-if="parent.selectable" type="button" class="parent-link"
              :tabindex="step.id === selectedId ? 0 : -1"
              @click.stop="selectParent(parent.id)">{{ parent.name }}</button>
            <span v-else class="parent-missing" title="接取资料缺失">{{ parent.name }}</span>
          </template>
        </p>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.quest-bar {
  flex: none;
  margin-bottom: 10px;
  padding: 8px 10px 10px;
  border: 1px solid #444;
  border-radius: 6px;
  background: #222;
}

.bar-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.nav {
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid #666;
  border-radius: 4px;
  background: transparent;
  color: #ffce77;
  cursor: pointer;
  font-size: 1.1rem;
  line-height: 1;
}
.nav:disabled {
  opacity: .3;
  cursor: default;
}

.counter {
  flex: 1;
  text-align: center;
  color: #ccc;
  font-size: .8rem;
}

.track {
  height: 3px;
  margin-bottom: 8px;
  border-radius: 2px;
  background: #3a3a3a;
  overflow: hidden;
}
.track span {
  display: block;
  height: 100%;
  background: #ffbe31;
  transition: width .2s;
}

.cards {
  display: flex;
  gap: 8px;
  margin: 0;
  padding: 2px 2px 6px;
  list-style: none;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  /* 滚轮横向滚动后不吸附到某张卡，避免看起来像切换了选中任务 */
  scroll-snap-type: none;
  scrollbar-width: thin;
  scrollbar-color: #666 transparent;
}

.card-wrap {
  flex: none;
  width: clamp(180px, 38vw, 240px);
}

.card {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border: 1px solid #4d4d4d;
  border-radius: 6px;
  background: #2b2b2b;
  color: #eee;
  text-align: left;
  cursor: pointer;
  font: inherit;
}
.card.selected {
  border-color: #ffbe31;
  background: #332f25;
  box-shadow: 0 0 0 1px #ffbe31 inset;
}
/* 未选中时的流程锚点：蓝色 = 支线链起点，绿色 = 实际副本解锁任务 */
.card.start-side:not(.selected) {
  border-color: #4aa3ff;
  background: #1b2a3a;
}
.card.unlock:not(.selected) {
  border-color: #4cd964;
  background: #1b2f22;
}
.card.missing {
  opacity: .45;
  cursor: not-allowed;
}
.card .role {
  color: #ffce77;
  font-size: .72rem;
}
.card .name {
  font-weight: bold;
  font-size: .9rem;
}
.card .npc,
.card .place {
  color: #bbb;
  font-size: .75rem;
  line-height: 1.35;
}
.card .missing-text {
  color: #ff8a8a;
  font-size: .75rem;
}

.condition {
  margin: 4px 2px 0;
  color: #aaa;
  font-size: .72rem;
  line-height: 1.4;
}
.parent-link {
  padding: 0 2px;
  border: 0;
  background: transparent;
  color: #ffce77;
  cursor: pointer;
  font: inherit;
  text-decoration: underline;
}
.parent-link:hover {
  color: #fff;
}
.parent-missing {
  color: #888;
}

.card:focus-visible,
.nav:focus-visible,
.parent-link:focus-visible {
  outline: 2px solid #ffbe31;
  outline-offset: 2px;
}
</style>
