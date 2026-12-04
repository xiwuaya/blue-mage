<script setup lang="ts">
import { questFlow, stepMap } from "./lib/questFlow";
import Book from "./components/Book.vue";
import SpellList from "./components/SpellList.vue";
import Filter from "./components/Filter.vue";
import TypeFilter from "./components/TypeFilter.vue";
import PartyModal from "./components/PartyModal.vue";
import { loadSetting, saveSetting } from "./lib/setting";
import { defineAsyncComponent, onBeforeMount, onMounted, ref, computed, watch } from "vue";
import type { FilterTypes } from "./lib/interface";
import { encounterMap, questMap, spells, type MethodMapTarget } from "./lib/spell";
import Progress from "./components/Progress.vue";
import { useSpellSync } from "./lib/useSpellSync";

// 地图库（leaflet + eorzea-interactive-map，约 318 KB）的 UMD 包装在模块顶层
// 就摸 window，必须整条切掉才能做预渲染。lib/map.ts 只被 MapModal 引用，
// leaflet.css / map.css 也只在这里引，所以异步化这一处就断开了全部引用。
// 改异步后它在客户端变成独立 chunk，首屏 JS 也从 420 KB 降到 243 KB。
const MapModal = defineAsyncComponent(() => import("./components/MapModal.vue"));

const {
  spellStatus,
  mainUserName,
  focusedSlot,
  unlearnedCountMap,
  unlearnedNamesMap,
  unlearnedUsersMap,
  isPartyModeActive,
  handleStatusChange,
  handleBatchStatusChange
} = useSpellSync();

const partyFilter = ref("");
const userFilter = ref("");
const filter = computed({
  get: () => focusedSlot.value === null ? partyFilter.value : userFilter.value,
  set: (value: string) => {
    if (focusedSlot.value === null) partyFilter.value = value;
    else userFilter.value = value;
  },
});
watch(focusedSlot, () => { userFilter.value = ""; });
const filterTypes = ref<FilterTypes>({
  carnivale: true,
  map: true,
  dungeon: true,
  trail: true,
  raid: true,
  other: true,
});

const level = ref(loadSetting<number>("level") ?? 80);
const orderByLevel = ref(loadSetting<boolean>("order-by-level") ?? false);
const minUnlearned = ref(loadSetting<number>("min-unlearned") ?? 1);
const orderByUnlearned = ref(loadSetting<boolean>("order-by-unlearned") ?? false);

const showMoreConfig = ref(loadSetting<boolean>("show-more-config") ?? false);
const showPatchVersion = ref(loadSetting<boolean>("show-patch-version") ?? false);
const showMainScenarioUnlocks = ref(loadSetting<boolean>("show-main-scenario-unlocks") ?? false);
const showUnlearnedUsers = ref(loadSetting<boolean>("show-unlearned-users") ?? false)

const showHelpModal = ref(false);
const showPartyModal = ref(false);

// 当前要在地图中查看的途径；为 null 表示关闭地图弹窗
const mapTarget = ref<{ spellName: string; method: MethodMapTarget } | null>(null);
// 监听持久化配置自动保存

watch(level, val => saveSetting("level", val));
watch(orderByLevel, val => saveSetting("order-by-level", val));
watch(minUnlearned, val => saveSetting("min-unlearned", val));
watch(orderByUnlearned, val => saveSetting("order-by-unlearned", val));

watch(showMoreConfig, val => saveSetting("show-more-config", val));
watch(showPatchVersion, val => saveSetting("show-patch-version", val));
watch(showMainScenarioUnlocks, val => saveSetting("show-main-scenario-unlocks", val));
watch(showUnlearnedUsers, val => saveSetting("show-unlearned-users", val));

onBeforeMount(() => {
  filterTypes.value = { ...filterTypes.value, ...(loadSetting("filter-types") || {}) };
  delete (filterTypes.value as any).special;
  delete (filterTypes.value as any).fate;
  delete (filterTypes.value as any).treasure;
  delete (filterTypes.value as any).guildhests;
});

// 帮助弹窗的判定挪到 onMounted：SSR 不执行生命周期钩子，服务端 HTML 里永远
// 没有弹窗，留在 onBeforeMount 会让新访客首屏必然产生一次 hydration 不一致。
onMounted(() => {
  const params = new URLSearchParams(location.search);
  const spell = spells.find(entry => String(entry.action) === params.get("action"));
  const index = params.get("method");
  const selected = index && /^\d+$/.test(index) ? spell?.method[Number(index)] : undefined;
  if (selected && spell) {
    const step = Number(params.get("questStep"));
    const target = step && questFlow(selected)?.includes(step) ? stepMap(step) :
      params.get("map") === "quest" ? questMap(selected) :
      params.get("map") === "encounter" ? encounterMap(selected) : undefined;
    if (target) mapTarget.value = { spellName: spell.spell, method: target };
  }
  const hasSeenHelp = loadSetting<boolean>("has-seen-help");
  if (!hasSeenHelp && !mapTarget.value) {
    showHelpModal.value = true;
    saveSetting("has-seen-help", true);
  }

  // ?search= 深链：技能详情页的「在查询工具中打开」会把技能名放进 query。
  // 必须挂在 onMounted 而不是 setup / onBeforeMount —— 预渲染不读 URL，
  // 提前改 filter 会造成首屏 hydration 不一致。
  const q = params.get("search");
  if (q) filter.value = q;
});

// --- 补回被遗漏的类型变更处理器 ---
const handleTypeChange = (type: string, checked: boolean) => {
  filterTypes.value[type as keyof FilterTypes] = checked;
  saveSetting("filter-types", filterTypes.value);
};

</script>

<template>
  <section>
    <aside>
      <div v-if="focusedSlot !== null" class="main-user-banner">
        <span>当前浏览的是“{{ mainUserName }}”的存档，修改只对“{{ mainUserName }}”生效</span>
        <button class="switch-back-btn" @click="focusedSlot = null">返回多人视图</button>
      </div>
      <div class="sponsor-banner" @click="showHelpModal = true">
        <span>首次使用请点此查看帮助</span>
        <div class="help-icon" title="查看网页使用帮助">?</div>
      </div>
      <input class="search" v-model="filter" placeholder="搜索技能编号、名称或获取方式" />
      <TypeFilter :filterTypes="filterTypes" @typeChange="handleTypeChange" />
      <Book :spellStatus="spellStatus" @change="handleStatusChange" />
      <Progress 
        :spellStatus="spellStatus" 
        v-model:isExpanded="showMoreConfig"
        v-model:showPatchVersion="showPatchVersion"
        v-model:showMainScenarioUnlocks="showMainScenarioUnlocks"
        @change="handleStatusChange" 
        @batchChange="handleBatchStatusChange"
      />
      <Filter
        v-show="showMoreConfig"
        :filterTypes="filterTypes" 
        :level="level" 
        :orderByLevel="orderByLevel"
        :minUnlearned="minUnlearned" 
        :orderByUnlearned="orderByUnlearned"
        v-model:showUnlearnedUsers="showUnlearnedUsers"
        @typeChange="handleTypeChange" 
        @levelChange="val => level = val" 
        @orderLevelChange="val => orderByLevel = val"
        @unlearnedChange="val => minUnlearned = val" 
        @orderChange="val => orderByUnlearned = val" 
        @openConfig="showPartyModal = true" 
      />
    </aside>
    <SpellList
      :focusedSlot="focusedSlot"
      :filter="filter" 
      :filterTypes="filterTypes" 
      :level="level"
      :orderByLevel="orderByLevel"
      :minUnlearned="minUnlearned" 
      :spellStatus="spellStatus"
      :orderByUnlearned="isPartyModeActive && orderByUnlearned"
      :unlearnedCountMap="unlearnedCountMap"
      :unlearnedNamesMap="unlearnedNamesMap"
      :unlearnedUsersMap="unlearnedUsersMap"
      :isPartyModeActive="isPartyModeActive"
      :showPatchVersion="showPatchVersion"
      :showMainScenarioUnlocks="showMainScenarioUnlocks"
      :showUnlearnedUsers="showUnlearnedUsers"
      @change="handleStatusChange"
      @clearFilter="filter = ''"
      @search="filter = $event"
      @openMap="mapTarget = $event"
    />
    <!--
      全站唯一的 h1，放在页脚（备案信息 / copyright 通常所在的位置）。
      改前站点一个 h1 都没有，标题层级从 h3 起跳；搜索结果里的标题 Google 会
      综合 title 与 h1 标签生成，而 title 是简短品牌名，描述性关键词由这里承载。
      （注释里不写尖括号，避免被朴素的 HTML 解析工具误认成真实的 h1。）

      视觉上刻意做小、做淡，与页脚氛围一致；但**必须是真实可见的文本** ——
      display:none / visibility:hidden / 移出屏幕都属于「隐藏文本」，
      与 cloaking 同类，是搜索引擎明确禁止的做法。
    -->
    <footer class="site-footer">
      <h1>FF14 青魔法师技能学习地点查询</h1>
    </footer>
  </section>
  
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="showHelpModal" class="modal-backdrop" @click.self="showHelpModal = false">
        <div class="modal-content">
          <button class="close-btn" @click="showHelpModal = false">&times;</button>
          <h3>帮助指南</h3>
          <div class="help-text">
            <p>
              进本前建议在本网页<strong>单击副本名</strong>（将自动填入搜索框），以检查副本中是否有其他专属技能可以学。另外，据称若解限打本时，高难本的习得概率大于普通版本。
            </p>
            <p><strong>获取途径颜色标识：</strong></p>
            <ul>
              <li><span class="color-def text-gold">金色代表最推荐的学习途径</span></li>
              <li><span class="color-def text-white">白色代表其他可选途径</span></li>
              <li><span class="color-def text-red">红色代表不建议考虑的途径</span></li>
              <li><span class="color-def text-grey">灰色代表确定无法学会的途径，以免后人重复实验</span></li>
            </ul>
            <p>
              本网页内容最近一次更新于<strong>2026年12月4日</strong>（7.59版本）。有对网页的建议反馈、或帮忙提供新的学习途径样本，可以<a href="https://docs.qq.com/sheet/DSE1BTnd5YkNJeGNk" target="_blank"
                rel="noopener noreferrer">点此提出</a>
            </p>
            <p>
              数据来源于<a href="https://thewakingsands.github.io/blue-mage/" target="_blank"
                rel="noopener noreferrer">青魔法师技能学习指南</a>和<a href="https://ff14.huijiwiki.com/" target="_blank"
                rel="noopener noreferrer">最终幻想XIV中文维基</a>，同时参考了<a href="http://www.timelysnow.com.cn/bluemagicebook/"
                target="_blank" rel="noopener noreferrer">青魔法电子书</a>
            </p>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>

  <PartyModal 
    :filterTypes="filterTypes"
    :orderByUnlearned="orderByUnlearned"
    :show="showPartyModal"
    @close="showPartyModal = false"
    @resetMinUnlearned="minUnlearned = 1"
  />

  <MapModal
    v-if="mapTarget"
    :show="!!mapTarget"
    :spellName="mapTarget.spellName"
    :method="mapTarget.method"
    @close="mapTarget = null"
  />
</template>

<style>
html { font-size: 16px; }
body { background: #2b2b2b; color: #fff; margin: 0; }
#app { font-family: "Avenir", Helvetica, Arial, sans-serif; padding: 20px; }
#app aside { width: 320px; max-width: 100%; }
@media (min-width: 1000px) {
  #app { padding-left: 360px; }
  #app aside { position: fixed; top: 20px; left: 20px; max-height: calc(100vh - 40px); overflow-y: auto; }
  #app aside::-webkit-scrollbar { width: 6px; height: 6px; }
  #app aside::-webkit-scrollbar-thumb { background-color: #555; border-radius: 3px; }
}
input { padding: 0 10px; border: 0; outline: 0; line-height: 32px; background: #333; color: #fff; border-radius: 16px; box-sizing: border-box; }
input:focus { box-shadow: 0 0 2px #ffbe31; }
input[type="number"]::-webkit-inner-spin-button { -webkit-appearance: none; }
.settings-card {
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid #515151;
  border-radius: 8px;
  background: #323232;
}
.settings-card > h4 {
  margin: 0 0 8px;
  font-size: 1rem;
}
.search { width: 100%; margin-bottom: 20px; }
.sponsor-banner { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; padding: 8px 12px; background: rgba(255, 190, 49, 0.1); border-left: 4px solid #ffbe31; border-radius: 4px; font-size: 0.9rem; }
/* 主用户横幅：视觉上比帮助横幅更醒目一档，提示当前不是自己的存档 */
.main-user-banner { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 15px; padding: 8px 12px; background: rgba(255, 190, 49, 0.2); border: 1px solid #ffbe31; border-radius: 4px; font-size: 0.9rem; }
.switch-back-btn { background: transparent; border: 0; color: #ffbe31; font-weight: bold; cursor: pointer; text-decoration: underline; white-space: nowrap; }
.switch-back-btn:hover { color: #fff; }
.help-icon { width: 22px; height: 22px; background-color: #ffbe31; color: #1a1a1a; border-radius: 50%; text-align: center; line-height: 22px; font-weight: bold; cursor: pointer; transition: all 0.2s; }
.help-icon:hover { transform: scale(1.1); }
.modal-backdrop { position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; background-color: rgba(0, 0, 0, 0.7); display: flex; justify-content: center; align-items: center; z-index: 2000; }
.modal-content { background-color: #2c2c2c; padding: 30px; border-radius: 8px; width: 90%; max-width: 500px; position: relative; color: #e0e0e0; box-shadow: 0 4px 15px rgba(0, 0, 0, 0.5); border: 1px solid #444; }
.modal-content h3 {
  margin-top: 0;
  margin-bottom: 20px;
  border-bottom: 2px solid #ffbe31;
  padding-bottom: 10px;
  color: #ffbe31;
}


.help-text p {
  line-height: 1.6;
  margin: 15px 0;
}

.help-text ul {
  list-style: none;
  padding-left: 5px;
  margin: 15px 0;
}

.help-text li {
  margin-bottom: 12px;
}

.help-text a {
  color: #ffbe31;
  text-decoration: underline;
}

/* --- 特定颜色文字定义 --- */
.color-def {
  font-weight: bold;
  padding: 1px 4px;
  border-radius: 3px;
}

.text-gold {
  color: #ffff00;
}

.text-white {
  color: #ffffff;
}

.text-red {
  color: #ca3a3a;
}

.text-grey {
  color: #666;
}
.close-btn { position: absolute; top: 10px; right: 15px; background: none; border: none; color: #ccc; font-size: 1.5rem; cursor: pointer; }
.close-btn:hover { color: #ffbe31; }
.fade-enter-active, .fade-leave-active { transition: opacity 0.3s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

/* 页脚：承接全站唯一的 h1。做小做淡，与页脚/版权行的观感一致。
   #8a8a8a 在 #2b2b2b 上仍有约 3.9:1 对比度，是真实可读的文本，
   不是用隐藏手段骗爬虫。 */
.site-footer {
  margin-top: 32px;
  padding: 14px 0 4px;
  border-top: 1px solid #3a3a3a;
  text-align: center;
}
.site-footer h1 {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 400;
  letter-spacing: 1px;
  color: #8a8a8a;
}
</style>
