<script setup lang="ts">
// 顺序要紧：leaflet 的布局样式必须在地图库主题之前引入
import "leaflet/dist/leaflet.css";
import "@thewakingsands/eorzea-interactive-map/dist/map.css";

import { ref, watch, nextTick, onBeforeUnmount, computed } from "vue";
import type { ComponentPublicInstance } from "vue";
import type { EorzeaMapInstance, EorzeaMapMarker } from "@thewakingsands/eorzea-interactive-map";
import { resolveMapKey } from "@/lib/map";
import type { MethodMapTarget } from "../lib/spell";
import { defaultQuestStep } from "../lib/questFlow";
import type { QuestFlowStep, QuestMapTarget } from "../lib/questFlow";
import { formatQuestCopy } from "../lib/questCopy";
import CopyTaskButton from "./CopyTaskButton.vue";
import QuestCardBar from "./QuestCardBar.vue";

const props = defineProps<{
  show: boolean;
  inline?: boolean;
  spellName: string;
  method: QuestMapTarget;
}>();

const emit = defineEmits<{
  (e: "close"): void;
}>();

const loading = ref(false);
const error = ref("");
const steps = computed<QuestFlowStep[]>(() => props.method.steps ?? []);
const hasCards = computed(() => steps.value.length > 1);
const singleStep = computed(() => steps.value.length === 1 ? steps.value[0] : undefined);
const copyText = computed(() => {
  const step = singleStep.value;
  if (step?.target) {
    return formatQuestCopy({
      name: step.name,
      npc: step.npc,
      map: step.target.map,
      position: step.target.positions[0]
    });
  }
  return props.method.copyText ?? "";
});
const dutyName = computed(() => props.method.dutyName);
const selectedId = ref<number | null>(null);

/**
 * 用函数 ref 而不是 `ref="mapElement"` 字符串 ref。
 * 本项目的 Vue 3.2 + Volar 0.31 + TS 4.5 组合下，
 * 字符串模板 ref 会让 mapElement.value 被推断成一份结构上"像"HTMLElement
 * 但并不等同的类型，传给库的 create(el) 会报 TS2345。
 */
let mapEl: HTMLElement | null = null;
const setMapElement = (el: Element | ComponentPublicInstance | null) => {
  mapEl = el as HTMLElement | null;
};

let instance: EorzeaMapInstance | null = null;
let api: typeof import("@thewakingsands/eorzea-interactive-map") | null = null;
let markers: EorzeaMapMarker[] = [];
let appliedKey: number | null = null;

/** 每次打开自增，用于丢弃"弹窗已关闭但异步流程还没走完"的过期结果 */
let sessionToken = 0;
/** 每次选卡自增，只让最新一次卡片切换生效 */
let applyToken = 0;
/** loadMapKey 不能并发，所有应用任务排队执行 */
let applyQueue: Promise<void> = Promise.resolve();

const activeTarget = computed<MethodMapTarget>(() => {
  if (selectedId.value !== null) {
    const step = steps.value.find(entry => entry.id === selectedId.value);
    if (step?.target) return step.target;
  }
  return props.method;
});

function resolveInitialStep(): number | null {
  const preferred = props.method.selectedStepId;
  if (preferred !== undefined) {
    const step = steps.value.find(entry => entry.id === preferred);
    if (step?.target) return step.id;
  }
  const fallback = defaultQuestStep(steps.value);
  return fallback ? fallback.id : null;
}

function clearMarkers() {
  markers.forEach(marker => {
    try {
      marker.remove();
    } catch {
      /* 地图已销毁时忽略 */
    }
  });
  markers = [];
}

function destroyMap() {
  sessionToken++;
  applyToken++;
  clearMarkers();
  if (instance) {
    try {
      // 继承自 Leaflet：注销 window resize 监听、移除 pane/control
      instance.remove();
    } catch (e) {
      console.warn("地图实例销毁失败", e);
    }
  }
  instance = null;
  api = null;
  appliedKey = null;
}

async function applyTarget(token: number) {
  const map = instance;
  const lib = api;
  if (token !== applyToken || !map || !lib) return;

  const target = activeTarget.value;
  loading.value = true;
  error.value = "";
  clearMarkers();

  if (!target.positions.length) {
    error.value = "该地点缺少坐标";
    loading.value = false;
    return;
  }

  const key = target.mapKey ?? await resolveMapKey(target.map);
  if (token !== applyToken || instance !== map) return;

  if (key === null) {
    error.value = `未找到地图「${target.map}」（可能是地名有误）`;
    loading.value = false;
    return;
  }

  // 同一张地图只换 marker，避免重新加载图块；换地图时 loadMapKey 会清空 markers。
  if (key !== appliedKey) {
    await map.loadMapKey(key);
    if (instance !== map) return;
    // 先记录「地图实际已加载的 key」，即使本次任务已被更新的一次取代，
    // 后续任务也不能误判为同图而跳过 loadMapKey。
    appliedKey = key;
    if (token !== applyToken) return;
  }

  // 标记必须加在 loadMapKey 之后
  const iconUrl = lib.loader.getIconUrl("ui/icon/060000/060561.tex");
  const centers = target.positions.map(([x, y]) => {
    const marker = lib.simpleMarker(x, y, iconUrl, map.mapInfo);
    marker.bindTooltip(`X:${x}, Y:${y}`);
    map.addMarker(marker);
    markers.push(marker);
    return map.mapToLatLng2D(x, y);
  });

  if (centers.length === 1) {
    map.setView(centers[0], 0, { animate: false });
  } else {
    map.fitBounds(centers, { padding: [24, 24], maxZoom: 0, animate: false });
  }
  loading.value = false;
}

function scheduleApply() {
  const token = ++applyToken;
  applyQueue = applyQueue
    .then(() => applyTarget(token))
    .catch(e => {
      if (token !== applyToken) return;
      console.error("地图加载失败", e);
      error.value = "地图加载失败，请检查网络后重试";
      loading.value = false;
    });
}

async function initMap() {
  const token = ++sessionToken;

  // Transition 是先渲染再过渡，容器需要等一帧才有尺寸
  await nextTick();
  if (token !== sessionToken) return;

  const el = mapEl;
  if (!el) return;

  loading.value = true;
  error.value = "";

  try {
    // 动态 import 而不是模块顶层静态 import：该包的 UMD 包装在模块顶层就访问
    // window，而预渲染的 SSR 构建会把动态 import 内联进单文件产物，顶层静态
    // import 会变成急切求值的 require，node 里加载即抛 "window is not defined"。
    const eorzeaMap = await import("@thewakingsands/eorzea-interactive-map");
    if (token !== sessionToken) return;

    // create() 会清空容器 innerHTML，并内部拉取 region.json（失败即 reject）
    // create() 会先缩放到默认视图。关闭初始缩放动画，避免动画结束时覆盖刷新点视图。
    eorzeaMap.L.Map.mergeOptions({ zoomAnimation: false });
    const map = await eorzeaMap.create(el);
    if (token !== sessionToken) {
      // 创建过程中弹窗已被关闭
      try {
        map.remove();
      } catch {
        /* 忽略 */
      }
      return;
    }

    api = eorzeaMap;
    instance = map;
    appliedKey = null;
    scheduleApply();
  } catch (e) {
    if (token !== sessionToken) return;
    console.error("地图加载失败", e);
    error.value = "地图加载失败，请检查网络后重试";
    loading.value = false;
  }
}

function selectStep(id: number) {
  const step = steps.value.find(entry => entry.id === id);
  if (!step?.target) return;
  selectedId.value = id;
}

onBeforeUnmount(() => {
  destroyMap();
});

function handleClose() {
  destroyMap();
  emit("close");
}

watch(
  () => props.show,
  (show) => {
    if (show) {
      selectedId.value = resolveInitialStep();
      initMap();
    } else {
      destroyMap();
      loading.value = false;
      error.value = "";
    }
  },
  { immediate: true }
);

watch(selectedId, () => {
  // 实例尚在创建时无需处理：initMap 完成时会应用当前选中项
  if (props.show && instance) scheduleApply();
});
</script>

<template>
  <Teleport to="body" :disabled="inline">
    <Transition name="fade">
      <div v-if="show" class="modal-backdrop" @click.self="handleClose">
        <div class="modal-content map-modal" :class="{ 'with-cards': hasCards }">
          <button class="close-btn" @click="handleClose" title="关闭弹窗">&times;</button>

          <div class="map-info">
            <div class="map-info-main">
              <span class="map-info-title">
                <template v-if="hasCards">
                  {{ spellName }} · {{ dutyName || method.label }}
                </template>
                <template v-else>{{ spellName }} · {{ method.label }}</template>
              </span>
              <CopyTaskButton v-if="!hasCards && copyText" :text="copyText" />
            </div>
            <div v-if="!hasCards" class="map-info-sub">
              {{ method.map }}
              <span v-if="method.positions.length === 1">(X:{{ method.positions[0][0] }}, Y:{{ method.positions[0][1] }})</span>
              <span v-else>· {{ method.positions.length }} 个可能刷新点</span>
            </div>
          </div>

          <details v-if="!hasCards && method.positions.length > 1" class="coordinates">
            <summary>查看刷新点坐标</summary>
            <ul>
              <li v-for="([x, y], index) in method.positions" :key="`${x},${y}-${index}`">X:{{ x }}, Y:{{ y }}</li>
            </ul>
          </details>

          <QuestCardBar v-if="hasCards" :steps="steps" :selected-id="selectedId" @select="selectStep" />

          <!-- 容器必须有显式尺寸，库不提供任何宽高样式 -->
          <div :ref="setMapElement" class="map-container"></div>

          <div v-if="loading" class="map-overlay">地图加载中…</div>
          <div v-else-if="error" class="map-overlay map-error">{{ error }}</div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.map-modal {
  /* box-sizing + calc(100% - 32px)：保证窄屏时左右各留 16px 边距。
     实测原来在 360px 下是 left=0 right=360，弹窗贴满整屏没有留白。 */
  box-sizing: border-box;
  width: min(900px, calc(100% - 32px));
  /* 覆盖全局 .modal-content 的 max-width: 500px */
  max-width: none;
  padding: 20px;
  /* 卡片栏 + 地图可能高于视口；让弹窗自身可滚动，避免上下被裁掉 */
  max-height: calc(100dvh - 32px);
  overflow: auto;
}

.map-info {
  margin-bottom: 12px;
  padding-right: 30px;
}

.map-info-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: #ffbe31;
  font-size: 1rem;
  line-height: 22px;
}

.map-info-title {
  min-width: 0;
}

.map-info-sub {
  color: #ccc;
  font-size: 0.85rem;
  line-height: 20px;
}

.coordinates {
  font-size: 0.85rem;
  margin-bottom: 8px;
}
.coordinates summary { cursor: pointer; }
.coordinates ul {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 16px;
  max-height: 12vh;
  overflow: auto;
  padding: 0;
  margin: 4px 0;
  list-style: none;
}

.map-container {
  box-sizing: border-box;
  width: 100%;
  height: 60vh;
  /* dvh：移动端地址栏收起/展开时不会让地图高度跳动。
     不支持的浏览器会忽略这行，沿用上面的 60vh。 */
  height: 60dvh;
  background: #1a1a1a;
  border: 1px solid #444;
  border-radius: 4px;
  overflow: hidden;
}

/* 有卡片时给卡片栏让出高度；地图尺寸在 create() 前已布局完成。 */
.map-modal.with-cards .map-container {
  height: min(46dvh, 440px);
  min-height: 240px;
}

.map-overlay {
  margin-top: 10px;
  text-align: center;
  color: #ccc;
  font-size: 0.9rem;
}

.map-error {
  color: #ff4c4c;
}

/* 地图弹窗打开时锁定主界面滚动；弹窗移除后自动解除。 */
:global(html:has(.map-modal)) {
  overflow: hidden;
}
</style>
