# 任务接取与解锁流程卡片 · 计划

记录日期：2026-12-11 ～ 2026-12-13
状态：两次基础改动均已实施并验证；2026-12-13 补充了第一张支线任务的标题调整

本文记录两次基础改动的计划：第一次把「解锁流程」和「任务接取」合并为地图上方的任务卡片栏；第二次为卡片增加支线起点与副本解锁任务的视觉锚点。2026-12-13 的后续调整把第一张支线任务的标题改为「支线任务开端」，已合并进改动二。

---

## 改动一：统一「解锁流程」与「任务接取」

### 背景与目标

改动前每条学习途径有两个入口：

- **任务接取**：`MapButton` → `MapModal`，在地图上标出接取 NPC。
- **解锁流程**：`Method.vue` 的文字按钮 → `QuestFlowPanel.vue` 侧栏/底部面板，逐步列出任务链，每一步再单独打开地图。

玩家想从接取点追溯前置任务时必须反复切换界面。目标是合并为一个界面：打开任务接取地图后，地图上方出现横向任务卡片栏，卡片即解锁流程的每个步骤；选卡时地图定位到该任务的接取 NPC。主页与静态技能详情页共用同一个 `MapModal`，两处同时生效。

### 设计决策

| 决策点 | 结论 |
| --- | --- |
| 入口处理 | 只保留任务接取地图入口，删除「解锁流程」按钮和 `QuestFlowPanel.vue` |
| 卡片顺序 | 按流程正序（最早前置 → … → 副本解锁任务），默认选中最后一张 |
| 卡片信息 | 任务名、NPC、接取地点、坐标，另加角色标签与多前置条件 |
| 多前置条件 | 直接列前置任务名，任务名可点击跳到对应卡片，不再用「第 N 步」 |
| 横栏交互 | 横向滚动 + 点击 + 左右箭头 + 键盘 ←/→，选中卡滚入视野，跳过置灰卡 |
| 长流程总览 | 显示「第 N / M 步」+ 细进度轨（横栏可见时始终显示） |
| 单步流程 | `steps.length === 1` 时不渲染横栏，按普通地图打开 |
| 缺资料步骤 | 卡片置灰不可选，标注「接取资料缺失」（当前仅任务 66735） |
| 弹窗头部 | 有卡片时只显示「技能名 · 副本名」 |
| 静态详情页 | 地图弹窗与主页统一；保留可折叠流程文字供 SEO / 无脚本阅读 |
| 深链 | 保留 `&questStep=<id>` 作为初始选中卡；切换卡片不写 URL |

### 实现方案

#### 1. 流程视图模型：`src/lib/questFlow.ts`

新增 `QuestFlowRole`、`QuestFlowParent`、`QuestFlowStep`、`QuestMapTarget` 与 `questFlowSteps(method)`：

- 复用现有 `questFlow(method)`、`quests`、`stepMap(id)`，不新增数据字段。
- 角色判定与旧面板一致：末步 = 副本解锁任务；`main` = 主线进度要求；是某个 `join === "any"` 步骤的前置 = 备选前置；有前置 = 支线任务（第一张在 2026-12-13 调整中显示为「支线任务开端」）；否则 = 从这里开始。
- `parents` 解析任务名，`selectable` 表示该前置在当前流程内且有地图目标。
- 末步（副本解锁任务）的 NPC/地图/坐标优先取接取记录（`method.questStart ?? duty-unlocks`），保证与 `MapButton` 悬浮预览一致。
- `QuestMapTarget extends MethodMapTarget`，附带 `dutyName`、`steps`、`selectedStepId`，作为 `openMap` 的统一载荷。

#### 2. 卡片横栏：新建 `src/components/QuestCardBar.vue`

- Props：`steps`、`selectedId`；Emits：`select(id)`。
- 顶部：`解锁流程`、`第 N / M 步`、细进度轨、左右箭头。
- 卡片主体是 `<button>`；角色标签、任务名、开始 NPC、接取地点与坐标。
- 多前置条件用任务名按钮（与卡片按钮同级，避免按钮嵌套），点击跳到对应卡片。
- 横向滚动 + 键盘 ←/→ + 选中卡 `scrollTo` 居中；方向键只绑在卡片上，不劫持地图平移。
- 置灰卡使用原生 `disabled`，箭头与键盘跳过。

#### 3. 地图弹窗：`src/components/MapModal.vue`

- `method` 类型改为 `QuestMapTarget`，卡片数据随 `method` 传递，静态页 `detail-map.ts` 无需额外接线。
- `selectedId` 初始化：优先 `method.selectedStepId`，否则最后一张可选卡片。
- `activeTarget` 由选中卡片计算，取不到时回退到 `method`。
- 地图实例只创建一次：
  - `sessionToken`（打开/关闭周期）+ `applyToken`（选卡周期）+ 串行 `applyQueue`。
  - 切卡时若 map key 相同只清 marker 重加；不同才 `loadMapKey`。
  - `loadMapKey` 成功后先记录实际 `appliedKey`，再判断是否过期，避免旧任务完成后让后续任务误判同图。
- 有卡片时头部只留上下文；无卡片时保持原有完整头部与坐标展开区。
- 地图高度在有卡片时收窄，弹窗 `max-height: calc(100dvh - 32px)` 可滚动，避免窄屏裁切。

#### 4. 入口与事件链

- `src/components/Method.vue`：删除独立流程按钮与面板；`pickup` 在流程存在时携带 `dutyName` 与 `steps`。
- `src/components/SpellItem.vue`、`SpellList.vue`、`src/App.vue`：`openMap` 载荷类型改为 `QuestMapTarget`，仅透传。
- `src/components/MapButton.vue`：有流程时悬浮预览追加「解锁流程 N 步」，作为删除独立入口后的提示。
- 删除 `src/components/QuestFlowPanel.vue`。

#### 5. 深链与静态详情页

- `src/lib/mapLink.ts`：
  - `questStep` 必须在流程内且该步有 `target` 才作为初始选中；否则落到 `map=quest` 或保持原有死链行为。
  - `map=quest` 附带 `steps`；`map=encounter` 永不附带 `steps`。
  - 返回 `{ spellName, method: QuestMapTarget }`。
- `src/detail-map.ts` 无需修改：字段都在 `method` 上，`...target` 自动传给 `MapModal`。
- `tools/pagegen/spell-page-template.js`：保留可折叠流程文字与全部 `questStep` / `map=quest` 链接；角色判定与 `questFlow.ts` 对齐并加同步注释；不静态渲染卡片 HTML。

### 边界情况

- 野怪/刷新点地图不传 steps，界面不变。
- 流程只有 1 步时隐藏横栏。
- 任务 66735 缺 NPC/地点，置灰占位；「暗之世界」「古代人迷宫」两条流程受影响。
- 多张卡片同一地图时只刷新 marker，不重载图块。
- 快速连续切卡、加载中关闭弹窗：串行队列 + 双 token 保证最后一次生效。
- 有流程但无接取地图：当前数据为 0 条，代码仍做防御。
- 静态页原生 `<dialog>` 内的地图弹窗在桌面、390px、360px 下均可达。

### 验证计划

1. `yarn typecheck`。
2. `yarn dev` 手工验证：22 步长流程、多前置、缺资料卡、单步流程、野怪地图、`questStep` 深链、快速切卡、键盘操作。
3. 1280×800、390×844、360×640 三种宽度检查卡片栏、地图、关闭按钮。
4. 静态详情页检查任务接取链接与每个 `questStep` 链接。
5. `yarn build`、`yarn verify:hydration`。

---

## 改动二：卡片视觉锚点

### 背景与目标

卡片栏里所有未选中卡片外观一致，长流程不容易一眼定位「支线链从哪开始」和「哪张才是真正的副本解锁任务」。本次只增加视觉锚点：

- 未选中状态下，第一张支线任务（显示为「支线任务开端」）加蓝色高亮。
- 未选中状态下，最后一张「副本解锁任务」加绿色高亮。
- 选中卡仍使用金色样式，蓝/绿只在非选中时显示。

### 设计决策

| 决策点 | 结论 |
| --- | --- |
| 蓝色目标 | 第一张 `role === "支线任务开端"` 的卡片，跳过主线、备选前置、从这里开始 |
| 绿色目标 | 最后一张 `role === "副本解锁任务"` 的卡片 |
| 标题文案 | 第一张支线任务显示「支线任务开端」，后续支线仍为「支线任务」 |
| 高亮样式 | 彩色边框 + 淡色背景，与选中卡的金色语言一致 |
| 选中时 | 金色选中样式优先，蓝/绿只在 `:not(.selected)` 时出现 |
| 无支线流程 | 不显示蓝色；绿色规则不变 |
| 静态页 | 共享同一套角色判定，静态流程文字与卡片一致 |

### 实现方案

改 `src/lib/questFlow.ts`、`src/components/QuestCardBar.vue` 和 `tools/pagegen/spell-page-template.js`：

1. `QuestFlowRole` 增加「支线任务开端」；`questFlowSteps()` 找出第一张基础角色为「支线任务」的步骤（非末步、非主线、非备选前置、有前置），改标为「支线任务开端」。
2. `QuestCardBar` 的 `startSideId` 改为查找 `role === "支线任务开端"`；`unlockId` 仍从末尾查找「副本解锁任务」。
3. `spell-page-template.js` 的 `questFlowDetails` 同步 `firstSideId` 与角色文案。
4. 卡片 `:class` 追加 `start-side` / `unlock`。
5. CSS：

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

### 边界情况

- 默认选中的就是末卡，所以初始看不到绿色；切到别的卡后末卡变绿，再选回末卡恢复金色。
- 蓝色目标被选中（如 `questStep` 深链指向第一张支线任务）时显示金色选中样式，标题仍为「支线任务开端」。
- 含备选前置的流程里，置灰的 66735 不会被蓝框包住；蓝色落在后面的第一张「支线任务开端」。
- 后续支线任务仍显示「支线任务」，不会重复出现「支线任务开端」。
- 无支线任务的流程没有「支线任务开端」，也没有蓝卡；单步流程横栏隐藏，视觉不变。

### 验证计划

1. `yarn typecheck`。
2. 数据检查：159 条带流程的途径中，91 条有「支线任务开端」；不存在有支线但缺少开端、重复开端或开端排在普通支线之后的情况。
3. `/?action=11406&method=1&map=quest`：第 2 张「神秘的调查员」角色为「支线任务开端」且有蓝框；第 3 张起仍为「支线任务」；默认末卡金色；选中第 1 张后末卡绿色；选回末卡绿色消失。
4. `/?action=11414&method=1&map=quest`：备选前置不带蓝框；「灵砂与未来的创造者」为「支线任务开端」。
5. `/?action=11402&method=0&map=quest`：无支线任务，不出现新标题、没有蓝卡。
6. 390×844 与 1280×800 检查颜色、可读性、无布局位移。
7. 静态详情页 `/spell/11406/`：折叠流程中第一张支线任务的 `<small>` 为「支线任务开端」，后续为「支线任务」。
8. `yarn build`、`yarn verify:hydration`。
