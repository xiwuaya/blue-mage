# 任务接取与解锁流程卡片 · 交付结果

完成日期：2026-12-12
状态：已实现并验证

---

## 改动一：统一「解锁流程」与「任务接取」

### 交付文件

| 文件 | 交付内容 |
| --- | --- |
| `src/lib/questFlow.ts` | 新增 `QuestFlowRole`、`QuestFlowParent`、`QuestFlowStep`、`QuestMapTarget` 与 `questFlowSteps()`。集中角色判定、前置任务名、坐标与缺资料标记；末步以接取记录为准。 |
| `src/components/QuestCardBar.vue` | 新建卡片横栏：横向滚动、左右箭头、键盘 ←/→、选中卡滚入视野、跳过置灰卡；显示「第 N / M 步」与进度轨；多前置任务名可点击跳转。 |
| `src/components/MapModal.vue` | 支持 `QuestMapTarget` 携带的 `steps` / `selectedStepId` / `dutyName`；地图实例创建一次，切卡通过串行队列应用；同地图只换 marker，换图才 `loadMapKey`。 |
| `src/components/Method.vue` | 删除独立「解锁流程」按钮与面板；任务接取入口在流程存在时附带卡片数据。 |
| `src/components/MapButton.vue` | 有流程时悬浮预览追加「解锁流程 N 步」。 |
| `src/components/SpellItem.vue`、`src/components/SpellList.vue`、`src/App.vue` | `openMap` 载荷类型改为 `QuestMapTarget`，仅透传。 |
| `src/lib/mapLink.ts` | `questStep` 深链校验后选中对应卡片；`map=quest` 附带卡片；`map=encounter` 永不附带。 |
| `tools/pagegen/spell-page-template.js` | 保留静态流程文字与全部深链；角色判定与前端对齐并加同步注释。 |
| `src/components/QuestFlowPanel.vue` | 已删除，全仓库无残留引用。 |
| `AIWorks/支线副本解锁流程/开发记录.md` | 同步更新流程界面、代码审阅表和回归说明。 |

### 实际行为

- 有解锁流程的途径：打开任务接取地图后，地图上方出现卡片横栏，默认选中最后一张「副本解锁任务」，地图定位与原任务接取一致。
- 卡片顺序为流程正序；每张卡显示角色、任务名、开始 NPC、接取地点与坐标。
- 多前置显示「完成其一 / 均需完成」，任务名可点击跳到对应卡片。
- 流程只有 1 步时隐藏横栏，保持原有普通地图界面。
- 缺资料的 66735 卡片置灰不可选，显示「接取资料缺失」，箭头与键盘自动跳过。
- 野怪、狩猎、FATE 等遭遇地图不携带卡片，界面与改动前一致。
- 静态详情页的每个 `questStep` 链接都能打开带卡片的地图，并选中对应步骤。

### 数据核对

用 `tools/data/spells.json`、`duty-unlocks.json`、`quest-flows.json` 全量跑过一遍：

- 159 条途径有解锁流程；不存在「有流程但无接取地图」的途径。
- 所有流程末步都有 NPC/地点/坐标；末步目标与 `questMap` 的显示地图、坐标完全一致（0 处不一致）。
- 只有 66735 一个任务缺接取资料，出现在 5 条流程中。
- 13 条途径的流程只有 1 步，会隐藏横栏。
- 45 条流程的第一张「支线任务」可作为蓝色锚点；2 条含备选前置的流程会跳过置灰的 66735/备选卡；35 条流程没有「支线任务」卡。

### 验证结果

- `yarn typecheck`：通过。
- `yarn build`：通过；124 个静态详情页、sitemap（125 条 URL）、`llms.txt` / `llms-full.txt` 正常生成。
- `yarn verify:hydration`：37 项全部通过。
- 浏览器实测：
  - `/?action=11406&method=1&map=quest`：22 步，默认末卡「随风而逝的结局」，计数 22/22，横栏自动滚到最右。
  - `/?action=11406&method=1&questStep=70058`：第一张卡选中并滚入视野，地址栏不变。
  - `/?action=11414&method=1&map=quest`：66735 置灰，方向键跳过，点击无效；前置任务名可跳转。
  - `/?action=11404&method=0&map=quest`：单步流程，无横栏。
  - `/?action=11404&method=2&map=encounter`：野怪地图，无卡片。
  - 快速连续切卡：最终选择生效，旧 marker 清理，无加载残留或 console 错误。
  - 1280×800、390×844、360×640：卡片栏、地图、关闭按钮均可达；静态页原生 `<dialog>` 内也不裁切。
  - 静态详情页 `/spell/11406/`、`/spell/11414/`：任务接取与每个 `questStep` 链接均打开卡片地图并选中正确步骤；禁用 JS 时折叠流程文字仍在。

### 备注

- 地图实例复用过程中修复了一个切图竞态：旧 `loadMapKey` 完成时先记录实际 key，再判断是否过期，避免后续同 key 任务误判为已加载。
- `yarn build` 会触发仓库既有 `prebuild`，`src/App.vue` 的帮助文案日期自动更新为构建当天。
- 地图弹窗按需加载 chunk 约 10.6 KB；`mapLink` chunk 约 174 KB，包含技能与流程数据。

---

## 改动二：卡片视觉锚点

### 交付文件

只修改 `src/components/QuestCardBar.vue`：

- 新增 `startSideId`：第一张 `role === "支线任务"` 的卡片。
- 新增 `unlockId`：最后一张 `role === "副本解锁任务"` 的卡片。
- 卡片 class 增加 `start-side` / `unlock`。
- 新增未选中态样式：

```css
.card.start-side:not(.selected) {
  border-color: #4aa3ff;
  background: #1b2a3a;
}
.card.unlock:not(.selected) {
  border-color: #4cd964;
  background: #1b2f22;
}
```

### 实际行为

- 非选中的支线起点卡片显示蓝色边框 + 淡蓝背景。
- 非选中的副本解锁任务卡片显示绿色边框 + 淡绿背景。
- 选中卡仍为金色；`start-side` / `unlock` 带 `:not(.selected)`，选中时蓝/绿自动隐藏。
- 默认打开选中的就是末卡，因此初始看不到绿色；切到前置卡后末卡变绿，再选回末卡恢复金色。
- 含备选前置的流程不会把蓝框加在置灰的 66735 上；蓝色落在后面的第一张「支线任务」。
- 无支线任务的流程没有蓝卡；单步流程横栏隐藏，视觉不变。
- 静态详情页共享同一组件，效果一致。

### 验证结果

- `yarn typecheck`：通过。
- `yarn build`：通过；`yarn verify:hydration`：37 项全部通过。
- 浏览器实测：
  - `/?action=11406&method=1&map=quest`：第 2 张「神秘的调查员」为蓝色；选中第 1 张后末卡「随风而逝的结局」为绿色；选回末卡后绿色消失、恢复金色。
  - `/?action=11414&method=1&map=quest`：置灰 66735 与备选前置 67245 均无蓝框；「灵砂与未来的创造者」为蓝色。
  - `/?action=11402&method=0&map=quest`：两步流程无蓝卡；末卡非选中时为绿色，选中时为金色。
  - 390×844 移动端与 1280×800 桌面端颜色清晰、无布局位移。
  - 静态详情页 `/spell/11406/`：蓝色支线起点与绿色解锁任务均正常，选中时金色优先。
  - 浏览器 console 无错误。

---

## 总体验证命令

```bash
yarn typecheck
yarn build
yarn verify:hydration
```

结果：类型检查通过；构建与静态页生成通过；37 项 hydration 回归全部通过。两次改动均位于工作区，未创建提交。
