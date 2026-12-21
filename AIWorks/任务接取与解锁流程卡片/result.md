# 任务接取与解锁流程卡片 · 交付结果

完成日期：2026-12-12（2026-12-13 补充标题调整）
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
- 45 条流程含支线任务，对应 91 条途径的第一张支线任务现在显示「支线任务开端」；2 条含备选前置的流程会跳过置灰的 66735/备选卡；35 条流程没有支线任务卡。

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

修改 `src/lib/questFlow.ts`、`src/components/QuestCardBar.vue` 和 `tools/pagegen/spell-page-template.js`：

- `questFlow.ts`：`QuestFlowRole` 增加「支线任务开端」；`questFlowSteps()` 把第一张基础角色为「支线任务」的步骤改标为「支线任务开端」，其余支线保持「支线任务」。
- `QuestCardBar.vue`：`startSideId` 改为查找 `role === "支线任务开端"`；`unlockId` 查找「副本解锁任务」；卡片 class 增加 `start-side` / `unlock`。
- `spell-page-template.js`：`questFlowDetails` 同步 `firstSideId` 与角色文案。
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

- 非选中的第一张支线任务标题为「支线任务开端」，显示蓝色边框 + 淡蓝背景；后续支线仍为「支线任务」。
- 非选中的副本解锁任务卡片显示绿色边框 + 淡绿背景。
- 选中卡仍为金色；`start-side` / `unlock` 带 `:not(.selected)`，选中时蓝/绿自动隐藏。
- 默认打开选中的就是末卡，因此初始看不到绿色；切到前置卡后末卡变绿，再选回末卡恢复金色。
- 含备选前置的流程不会把蓝框加在置灰的 66735 上；蓝色落在后面的第一张「支线任务开端」。
- 无支线任务的流程没有蓝卡，也没有「支线任务开端」；单步流程横栏隐藏，视觉不变。
- 静态详情页共享同一套角色判定，效果一致。

> 2026-12-13 后续调整：第一张支线任务的标题由「支线任务」改为「支线任务开端」；蓝色边框目标不变。

### 验证结果

- 数据检查：159 条带流程的途径中 91 条有「支线任务开端」；不存在有支线但缺少开端、重复开端或开端排在普通支线之后的情况。
- `yarn typecheck`、`yarn build`、`yarn verify:hydration`（37 项）通过。
- 浏览器实测：
  - 22 步流程：第 2 张「神秘的调查员」角色为「支线任务开端」且有蓝框；第 3 张起仍为「支线任务」。
  - 选中第 1 张后末卡「随风而逝的结局」为绿色；选回末卡绿色消失、恢复金色；选中的开端卡标题仍为「支线任务开端」。
  - 含备选前置的流程：66735 与 67245 仍为「备选前置」；「灵砂与未来的创造者」为「支线任务开端」。
  - 无支线的两步流程：不出现新标题、没有蓝卡；末卡非选中时为绿色。
  - 390×844 与 1280×800 颜色清晰、无布局位移。
  - 静态页 `/spell/11406/`：第一张支线任务 `<small>` 为「支线任务开端」，后续 19 张为「支线任务」；构建 HTML 中该标题出现 1 次。

---

## Review 指引

### 建议的 diff 命令

基础两次改动包含在提交 `39d7f52` 中：

```bash
git show 39d7f52 --stat
git show 39d7f52 -- src/lib/questFlow.ts src/components/QuestCardBar.vue src/components/MapModal.vue
git show 39d7f52 -- src/components/Method.vue src/lib/mapLink.ts tools/pagegen/spell-page-template.js
```

> 2026-12-13 的「支线任务开端」标题调整不在 `39d7f52` 中，已提交为 `d530f9b`（基线 `d20aadc` v6.8）。Review 标题调整时使用：
>
> ```bash
> git show d530f9b -- src/lib/questFlow.ts tools/pagegen/spell-page-template.js
> git show d530f9b -- src/components/QuestCardBar.vue
> ```

### 检查清单

1. `questFlowSteps()` 的角色优先级是否为：末步 → 主线 → 备选前置 → 支线开端 → 支线 → 从这里开始。
2. 末步 target 是否优先取接取记录，保证与旧 `MapButton` 预览一致。
3. `QuestCardBar` 的选中、箭头、键盘、滚轮是否都不改变 `selectedId` 以外的逻辑；置灰卡是否被跳过。
4. `MapModal` 是否只创建一次地图实例；`loadMapKey` 之后再加 marker；切图任务是否串行。
5. `appliedKey` 是否在 `loadMapKey` 成功后、token 判断之前更新，避免旧任务覆盖新地图视图。
6. `map=encounter` 是否永不携带 `steps`；`questStep` 是否只接受流程内且有 target 的步骤。
7. 静态页的 `...target` 是否仍能拿到 `steps` / `selectedStepId` / `dutyName`。
8. 单步流程是否隐藏横栏；这一行为也是后续「单步流程没有复制按钮」问题的来源，见 `plan_3.md`。
9. 66735 是否仍置灰且不可选中。

### 容易踩的坑

- **`loadMapKey` 会清空 markers**：标记必须加在 await 之后。
- **切图竞态**：只靠 token 不够，`loadMapKey` 必须串行；完成加载的旧任务也要先记录 `appliedKey`。
- **单步流程没有横栏**：任何只放在 `QuestCardBar` 的操作在 `steps.length === 1` 时都不会出现。
- **静态页弹窗**：`MapModal` 的字段都挂在 `method` 上，`detail-map.ts` 的 `...target` 才能零改动生效。
- **缺资料卡**：66735 只出现在「暗之世界」「古代人迷宫」两条流程，置灰卡不能成为选中目标。

---

## 相关记录

- 滚轮横向滚动与地图弹窗滚动锁定：`plan_2.md` / `result_2.md`
- 复制选中任务与单步流程修复：`plan_3.md` / `result_3.md`

---

## 提交记录

| 提交 | 内容 |
| --- | --- |
| `d530f9b` | 第一张支线任务标题改为「支线任务开端」 |
| `c8a9f66` | 卡片栏滚轮横向滚动 + 地图弹窗滚动锁定 |
| `472e7a0` | 复制选中任务 + 单步流程复制修复 |
| `1abe059` | `chore`：构建日期更新 |

---

## 总体验证命令

```bash
yarn typecheck
yarn build
yarn verify:hydration
```

结果：类型检查通过；构建与静态页生成通过；37 项 hydration 回归全部通过。两次基础改动已包含在提交 `39d7f52`；2026-12-13 的后续提交为 `d530f9b`（标题）、`c8a9f66`（滚轮/锁定）、`472e7a0`（复制）与 `1abe059`（构建日期）。
