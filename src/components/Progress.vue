<script setup lang="ts">
import type { SpellStatusArray } from "@/lib/interface";
import { spells } from "@/lib/spell";
import { computed } from "vue"; 
import PatchVersion from "./PatchVersion.vue";
import Title from "./Title.vue";
import Indicator from "./Indicator.vue"; // --- 新增：引入 Indicator 保持 UI 一致 ---

// 修改 props 和 emit 声明
const props = defineProps<{
  spellStatus: SpellStatusArray;
  isExpanded: boolean; // --- 新增：接收从 App.vue 传来的折叠状态 ---
  showPatchVersion: boolean;
  showMainScenarioUnlocks: boolean;
}>();

const emit = defineEmits<{
  (e: "change", i: number, status: boolean): void;
  (e: "update:isExpanded", val: boolean): void; // --- 新增：向父组件汇报折叠状态的更改 ---
  (e: "batchChange", patch: string, status: boolean): void; // --- 新增批量事件 ---
  (e: "update:showPatchVersion", val: boolean): void;
  (e: "update:showMainScenarioUnlocks", val: boolean): void;
}>();


class Counter {
  total = 0;
  learned = 0;

  get progress() {
    return this.total ? 0 : this.learned / this.total;
  }

  increase(learned: boolean) {
    this.total++;
    if (learned) {
      this.learned++;
    }
  }
}

const progress = computed(() =>
  spells.reduce<Record<string, Counter>>(
    (result, spell, index) => {
      if (!(spell.patch in result)) {
        result[spell.patch] = new Counter();
      }

      const isLearned = props.spellStatus[index] === 1;
      result.all.increase(isLearned);
      result[spell.patch].increase(isLearned);

      return result;
    },
    {
      all: new Counter(),
    }
  )
);

const setSpell = (i: number, status: boolean) => {
  if (!!props.spellStatus[i] === status) return;
  emit("change", i, status);
};

// --- 修改：为批量操作增加二次确认弹窗 ---
const batchSetSpell = (status: boolean, patch: string) => {
  // 根据传入的状态和版本号，动态生成友好的提示文本
  const actionText = status ? "全选" : "清空";
  const targetText = patch === "all" ? "总体" : `Patch ${patch}`;
  
  // 唤起浏览器原生确认框
  const isConfirmed = window.confirm(`危险操作确认：\n\n您确定要【${actionText}】【${targetText}】的所有技能进度吗？`);
  
  // 只有用户点击了“确定”，才向父组件发送修改指令
  if (isConfirmed) {
    emit("batchChange", patch, status);
  }
};


const width = (learned: number, total: number) => {
  return `${total ? (learned / total) * 100 : 0}%`;
};
</script>

<template>
  <div class="wrap">
    <Title @click="emit('update:isExpanded', !isExpanded)" class="collapsible-title">
      <span class="collapse-icon">{{ isExpanded ? '▼' : '▶' }}</span> 更多设置
    </Title>

    <section v-show="isExpanded" class="settings-card">
      <h4>技能进度</h4>
      <div
        v-for="(counter, patch) in progress"
        :key="patch"
        class="item"
      >
        <span>
          <patch-version v-if="patch !== 'all'" :version="patch" />
          <template v-else>总体</template>
        </span>
        <div class="detail">
          <button class="button" @click="batchSetSpell(false, patch)">
            清空
          </button>
          <div class="progress" :title="`${counter.learned}/${counter.total}`">
            <div :style="{ width: width(counter.learned, counter.total) }"></div>
          </div>
          <button class="button" @click="batchSetSpell(true, patch)">全选</button>
        </div>
      </div>
    </section>

    <section v-show="isExpanded" class="settings-card extra-setting">
      <h4>显示选项</h4>
      <div 
        class="order" 
        :class="{ checked: props.showPatchVersion }"
        @click="emit('update:showPatchVersion', !props.showPatchVersion)"
      >
        <Indicator :checked="props.showPatchVersion" bordered />
        在技能名前显示版本号和详情页
      </div>
      <button type="button" class="order unlock-setting" role="checkbox"
        :aria-checked="props.showMainScenarioUnlocks"
        :class="{ checked: props.showMainScenarioUnlocks }"
        @click="emit('update:showMainScenarioUnlocks', !props.showMainScenarioUnlocks)">
        <Indicator :checked="props.showMainScenarioUnlocks" bordered />
        显示主线副本的解锁途径
      </button>
    </section>
  </div>
</template>

<style scoped>
.wrap {
  user-select: none;
  display: grid;
  gap: 10px;
  min-width: 0;
  margin-bottom: 10px;
  background: #2b2b2b;
}

/* --- 新增：折叠标题和箭头的专属样式 --- */
.collapsible-title {
  margin-bottom: 0;
  cursor: pointer;
  transition: opacity 0.2s;
  width: 100%; /* 确保标题占满整行 */
}
.collapsible-title:hover {
  opacity: 0.8;
}
.collapse-icon {
  display: inline-block;
  width: 16px;
  font-size: 0.8rem;
  color: #ffbe31;
}

.item {
  width: 100%;
  display: flex;
}

.item + .item {
  margin-top: 5px;
}

.item > span {
  width: 50px;
}

.detail {
  display: flex;
  align-items: center;
  flex: 1;
}

.button {
  border: 0;
  background: none;
  color: #fff;
  font-size: 0.875rem;
  cursor: pointer;
}

.progress {
  height: 12px;
  flex: 1;
  background-color: #373737;
  border-radius: 6px;
}

.progress > div {
  height: 100%;
  background-color: #ffbe31;
  border-radius: 6px;
  transition: width 0.2s ease-in;
}

/* --- 新增：底部选项的样式 --- */
.extra-setting .order {
  display: flex;
  align-items: center;
  cursor: pointer;
  font-size: 0.9rem;
  color: #ccc;
}
.unlock-setting {
  margin-top: 6px;
  padding: 0;
  border: 0;
  background: transparent;
  font-family: inherit;
}
.extra-setting .indicator {
  margin-right: 6px;
}
</style>
