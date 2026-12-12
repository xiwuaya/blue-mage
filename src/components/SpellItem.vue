<script setup lang="ts">
import type { Spell } from "@/lib/spell";
import type { QuestMapTarget } from "@/lib/questFlow";
import { spellIcon, spellIconSrcset } from "../icon";
import SpellMethod from "./Method.vue";
import PatchVersion from "./PatchVersion.vue";
import Tag from "./Tag.vue";
import Indicator from "./Indicator.vue";

const props = defineProps<{
  spell: Spell;
  learned: boolean;
  /** 锁定技能：恒为已学会，勾选不可点击（No.1 水泡） */
  locked?: boolean;
  unlearnedCount?: number;
  unlearnedNames?: string[];
  unlearnedUsers?: { name: string; color: string }[];
  showUnlearnedCount?: boolean;
  showPatchVersion: boolean;
  showMainScenarioUnlocks: boolean;
  showUnlearnedUsers: boolean;
}>();

const emit = defineEmits<{
  (e: "change", status: boolean): void;
  (e: "search", keyword: string): void;
  (e: "openMap", payload: { spellName: string; method: QuestMapTarget }): void;
}>();

// 构建期生成的静态详情页（效果描述 + 全部获取途径）。BASE_URL 保证在
// 根域（/）与 GitHub Pages 子路径（/blue-mage/）两种部署下都指对地方。
const detailUrl = `${import.meta.env.BASE_URL}spell/${props.spell.action}/`;

// 锁定技能的勾选只作展示，不发出变更事件
const toggleLearned = () => {
  if (props.locked) return;
  emit("change", !props.learned);
};
</script>

<template>
  <div class="spell">
    <img
      class="icon"
      :src="spellIcon(props.spell, true)"
      :srcset="spellIconSrcset(props.spell, true)"
      :data-ck-action-id="props.spell.action"
    />
    <div class="content">
      <h4>
        <patch-version v-show="props.showPatchVersion" :version="spell.patch" />
        <Tag
          color="#eee1c5"
          :title="props.locked ? '该技能自动习得，已锁定，不可更改' : '点击切换学习状态'"
          :style="{ cursor: props.locked ? 'not-allowed' : 'pointer' }"
          @click="toggleLearned"
        >
          <Indicator :checked="props.locked || props.learned" />
          No.{{ props.spell.no }}
          <span v-if="props.locked" class="lock-badge" aria-hidden="true">🔒</span>
        </Tag>
        {{ props.spell.spell }}
        <small>(Lv.{{ props.spell.level }})</small>
        <!-- 与版本号标签共用同一开关。用 v-show 而非 v-if：关闭时锚点仍留在
             预渲染 HTML 里（仅 display:none），bot 抓取的静态页互链不受
             「默认关闭」影响，只对人类用户隐藏视觉入口。 -->
        <a
          v-show="props.showPatchVersion"
          class="detail-link"
          :href="detailUrl"
          title="查看技能详情页：效果描述与全部获取途径"
        >详情页</a>
        <small v-if="props.showUnlearnedCount" class="unlearned-count text-gold">
          (未掌握: {{ props.unlearnedCount }}人<span v-if="props.showUnlearnedUsers && props.unlearnedUsers && props.unlearnedUsers.length"> - <span class="unlearned-users"><span v-for="(user, index) in props.unlearnedUsers" :key="`${user.name}-${index}`" class="unlearned-user" :style="{ color: user.color }">{{ user.name }}</span></span></span>)
        </small>
      </h4>
      <ul class="methods">
        <li v-for="(m, mi) in props.spell.method" :key="mi">
          <spell-method
            :method="m"
            :showMainScenarioUnlocks="props.showMainScenarioUnlocks"
            @search="emit('search', $event)"
            @openMap="emit('openMap', { spellName: props.spell.spell, method: $event })"
          />
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.spell {
  display: flex;
  min-height: 48px;
  padding: 10px;
}

.icon {
  float: left;
  width: 48px;
  height: 48px;
  margin-right: 12px;
  border-radius: 5px;
  box-shadow: 0 2px 2px #070707;
}

.content {
  min-width: 0;
  color: #fff;
}

.content h4 {
  margin: 0;
  line-height: 24px;
  font-size: 1rem;
  font-weight: normal;
}

.detail-link {
  margin-left: 8px;
  font-size: 0.75rem;
  color: #ffbe31;
  opacity: 0.65;
  text-decoration: none;
}

.detail-link:hover {
  opacity: 1;
  text-decoration: underline;
}

.content .indicator {
  margin-right: 3px;
}

.lock-badge {
  margin-left: 3px;
  font-size: 0.7rem;
  line-height: 1;
}

.unlearned-count {
  margin-left: 8px;
  font-weight: bold;
}
.text-gold {
  color: #ffbe31;
}

.methods {
  list-style: none;
  margin: 0;
  padding: 0;
}

.unlearned-users {
  display: inline;
}

.unlearned-user + .unlearned-user::before {
  content: ', ';
  color: #aaa;
}
</style>
