# 灰色途径共同学习统计修复 · 交付结果

日期：2026-12-12
基线：`683412f`（dev 分支本次改动前的 HEAD）
状态：已实现并验证，**尚未提交**
计划与决策过程见同目录 `plan.md`

本文是本次改动的交付记录与 review 入口。行号以 2026-12-12 的工作区为准，后续改动可能使其偏移。

## 交付摘要

多人模式「可共同学习」的统计口径由「有途径属于已启用分类」改为：

1. 途径属于当前启用的分类；
2. 不是灰色途径（`grey` / `#666`，确定无法学会）——**任何情况下都不计入**；
3. 若「隐藏了糟糕的学习途径」开关开启（默认），也不是红色途径（`red` / `#ff0000`）。

修复后，「最多可共同学习的技能数」「最优队伍构成」「多队伍组合推荐」「共可学习 N 个技能」
与「应用该配置」的悬停预览都不再出现灰色途径技能。

## 两次修改

### 修改一：多人统计口径（核心修复）

- `PartyModal.vue` 的 `validSpellNos` 增加颜色判定。这是唯一修复点，`buildAlgoInputData`
  与 `buildTeamPreview` 都消费它，因此算法计数与「应用该配置」预览同时生效。
- 灰色始终排除；红色跟随 `hideSpecialColor`。
- `algoSourceSignature` 加入 `hideSpecialColor`，切换开关会重算最优队伍、
  作废旧的多队伍组合结果。

### 修改二：开关口径打通

- `hideSpecialColor` 从 `SpellList.vue` 的内部 ref 提升到 `App.vue`，成为唯一数据源并继续持久化到
  `hide-special-color`。
- `SpellList` 改为受控组件（prop + `update:hideSpecialColor`），主列表与多人统计共用同一状态。
- 颜色判定抽到 `src/lib/spell.ts`，主列表与多人弹窗不再各自维护颜色清单。

## 改动文件

| 文件 | 类型 | 改动 |
| --- | --- | --- |
| `src/lib/spell.ts` | 修改 | 新增 `isGreyMethod()` / `isRedMethod()`，统一颜色判定 |
| `src/App.vue` | 修改 | 持有并持久化 `hideSpecialColor`；传给 `SpellList`（v-model）与 `PartyModal` |
| `src/components/SpellList.vue` | 修改 | 改为受控开关；`hiddenColors` 改为共享判定；搜索灰名单复用 `isGreyMethod` |
| `src/components/PartyModal.vue` | 修改 | `validSpellNos` 加入颜色口径；`algoSourceSignature` 加入开关状态；新增 prop |
| `docs/adr/0007-party-preview-filtering.md` | 修改 | 口径表与实现锚点补充颜色口径，链接到 0008 |
| `docs/adr/0008-grey-pathway-exclusion.md` | 新增 | 记录「灰色始终排除、红色跟随开关」的决策与回归用例 |
| `AIWorks/灰色途径共同学习统计修复/plan.md` | 新增 | 本次计划 |
| `AIWorks/灰色途径共同学习统计修复/result.md` | 新增 | 本文 |

没有修改：`src/lib/partyGrouping.ts`、`partyGrouping.worker.ts`、`useSpellSync.ts`、
主列表的其余过滤逻辑、`FilterTypes` / `TypeFilter`。

## 关键实现

### 颜色判定（`src/lib/spell.ts:177` / `:180`）

```ts
export const isGreyMethod = (method: { color?: string }) =>
  ["grey", "#666"].includes((method.color || "").toLowerCase());

export const isRedMethod = (method: { color?: string }) =>
  ["red", "#ff0000"].includes((method.color || "").toLowerCase());
```

### 统计口径（`src/components/PartyModal.vue:245`）

```ts
const validSpellNos = computed<Set<number>>(() => {
  const set = new Set<number>();
  for (const spell of spells) {
    if (spell.method.some((method) =>
      props.filterTypes[getFilterKey(method)] &&
      !isGreyMethod(method) &&
      !(props.hideSpecialColor && isRedMethod(method)))) {
      set.add(Number(spell.no));
    }
  }
  return set;
});
```

### 开关提升（`src/App.vue:62`、`:80`、`:155`、`:226`）

```ts
const hideSpecialColor = ref(loadSetting<boolean>("hide-special-color") ?? true);
watch(hideSpecialColor, val => saveSetting("hide-special-color", val));
```

```html
<SpellList v-model:hideSpecialColor="hideSpecialColor" ... />
<PartyModal :hideSpecialColor="hideSpecialColor" ... />
```

### 主列表受控（`src/components/SpellList.vue:34`、`:41`、`:55`、`:76`）

```ts
const hideSpecialColor = computed({
  get: () => props.hideSpecialColor,
  set: (value: boolean) => emit("update:hideSpecialColor", value),
});

const isHiddenMethod = (method: { color?: string }) =>
  isGreyMethod(method) || isRedMethod(method);
```

### 结果失效（`src/components/PartyModal.vue:633`）

`algoSourceSignature` 现在包含 `props.hideSpecialColor`，所以开关变化会触发
`calculateBestParty()` 重算，并让 `resetMultiTeam()` 清空旧的 Worker 结果。

## 行为变化与边界

- **默认开关开启**：可学习技能数会比修复前低，因为红色途径也被排除。与主列表默认显示
  范围一致；这是预期变化，不是回归。
- **关闭开关**：主列表显示红色和灰色途径；红色参与统计，灰色仍不参与。
- **「设为我」预览**：仍展示该用户数据里的全部未掌握技能，不套用分类或颜色过滤。
- **「应用该配置」预览**：继续跟随分类过滤，并新增颜色口径；与行内数字、多队伍结果保持一致。
- **全部分类开启**：124 个技能都有非灰色途径，数量与修复前相同；bug 只在关闭部分分类时显现。

## 验证证据

### 自动化

| 检查 | 结果 |
| --- | --- |
| `yarn typecheck` | 通过（`Done in 4.41s`） |
| `git diff --check` | 通过（无空白错误） |
| 数据级脚本：64 种分类组合 × 开关两态 | 0 failures |
| 其中「已启用分类下方法全为灰色」的（组合, 技能）对 | 110 对，全部未被计入 |
| 其中「仅红色途径」在开关关闭时的（组合, 技能）对 | 396 对，全部被计入 |

数据级脚本的判定与 `validSpellNos` 实现保持一致：

```js
const counted = (s, ft, hide) => s.method.some(m =>
  ft[keyOf(m)] && !grey(m) && !(hide && red(m)));
```

### 手工验证（`yarn dev` + Playwright，localhost:5173）

预置：两名成员、`m = 2`、打开「最优组队推荐」。

| 场景 | 结果 |
| --- | --- |
| 仅启用 raid，双方未掌握 `26 51` | 「最多可共同学习的技能数：**1** 个」；预览「共 1 个未掌握技能 / No.51 万变水波 / 2人」，No.26 4星吨 不出现 |
| 仅启用 other，双方未掌握 `12`，开关开启 | 显示「当前可见分类下暂无可共同学习技能 (或强制限制导致无解)」 |
| 同上，关闭开关 | 「最多可共同学习的技能数：**1** 个」；主列表出现 No.12 怒发冲冠 |
| 仅启用 dungeon，未掌握 `51 96`，开关关闭 | 主列表显示 No.51 / No.96（灰色途径可见），但共同学习计数仍为 **0** |
| 多队伍组合：先算出「队伍1 … 共可学习1个技能」，再切换开关 | 结果被清空，按钮回到「开始计算」，证明 `algoSourceSignature` 生效 |

### 复现时的注意事项

- 直接用 localStorage 灌注设置时，值必须是 JSON 编码：`loadSetting()` 使用 `JSON.parse()`。
  例如 `user1-spells` 要写成带引号的 `"26 51"`，否则解析失败会回退到旧存档或全量未掌握。
  更稳妥的做法是在页面文本框中直接填写。
- 全部分类开启时 bug 不显现；复现必须关闭部分分类（raid / dungeon / map / other）。
- 灰色与红色的区别：灰色在开关关闭后仍不计入；红色在开关关闭后才计入。

## Review 指引

### 建议的 diff 命令

```bash
git status --short
git diff -- src/lib/spell.ts src/App.vue src/components/SpellList.vue src/components/PartyModal.vue
git diff -- docs/adr/0007-party-preview-filtering.md
cat docs/adr/0008-grey-pathway-exclusion.md
cat "AIWorks/灰色途径共同学习统计修复/plan.md"
```

改动尚未提交，`docs/adr/0008-...` 与本目录是未跟踪文件，`git diff 683412f` 不会列出它们。
需要完整 diff 时先执行：

```bash
git add -N docs/adr/0008-grey-pathway-exclusion.md "AIWorks/灰色途径共同学习统计修复"
git diff 683412f
```

提交后，把 `683412f` 换成该提交的父提交，或直接 `git show <commit>`。

### Review 检查清单

1. **核心口径**：`validSpellNos` 是否同时判断分类、灰色、红色（受开关）；灰色是否无条件排除。
2. **单一修复点**：`buildAlgoInputData` 与 `buildTeamPreview` 是否仍只消费 `validSpellNos`，
   没有各自新增一份过滤。
3. **开关接线**：`App.vue` 的 `v-model:hideSpecialColor` 与 `PartyModal` 的 prop 是否都接上；
   `SpellList` 是否删除了本地 ref 与持久化 watch，没有出现两份状态。
4. **结果失效**：`algoSourceSignature` 是否包含 `props.hideSpecialColor`。
5. **颜色定义**：`isGreyMethod` / `isRedMethod` 是否只此一份；主列表不再出现 `hiddenColors` 数组。
6. **主列表行为未变**：`hiddenColors` 替换为 `isGreyMethod || isRedMethod` 后，
   `notLearned` / `all` / `showSpells` / `search` 的行为是否与修复前一致。
7. **预览口径**：没有把「设为我」也改成颜色过滤（见 ADR 0007）。
8. **文档一致**：ADR 0007 的口径表与 ADR 0008 的描述是否一致。

### 容易踩的坑

- **不要再次统一两个预览的过滤口径**：ADR 0007 记录过「统一后又回调」的历史；
  「设为我」用于核对存档，必须不过滤。
- **不要把灰色改成跟随开关**：灰色是「确定无法学会」，显示开关只影响展示。
- **不要只改主列表或只改算法**：两者现在共用 `App.vue` 的同一个开关状态。
- **新增统计入口时**：直接复用 `validSpellNos`，不要另写 `filterTypes` 判断，否则会再次漂移。
- **两份 `getFilterKey`**：`SpellList.vue` 与 `PartyModal.vue` 仍各有一份，修改分类映射时
  必须同步；本次未合并，属于已知技术债。

## 溯源锚点

| 内容 | 位置 |
| --- | --- |
| 灰色 / 红色判定 | `src/lib/spell.ts:177`、`:180` |
| 开关状态与持久化 | `src/App.vue:62`、`:80` |
| `SpellList` 受控接线 | `src/App.vue:155`；`src/components/SpellList.vue:34`、`:41`、`:55` |
| 主列表颜色过滤 | `src/components/SpellList.vue:76`、`:126`、`:136`、`:150` |
| 多人统计口径 | `src/components/PartyModal.vue:18`、`:245`–`:256` |
| 结果失效签名 | `src/components/PartyModal.vue:628`–`:636` |
| 决策记录 | `docs/adr/0008-grey-pathway-exclusion.md` |
| 既有预览口径 | `docs/adr/0007-party-preview-filtering.md` |

## 已知限制 / 本次未做

- 未新增单元测试：仓库目前没有测试运行器；本次使用数据级临时脚本 + `typecheck` + 浏览器手测。
- `SpellList.vue` 与 `PartyModal.vue` 的 `getFilterKey` 仍是两份实现，未合并。
- 主列表与多人统计现在对「红色是否计入」使用同一开关，但主列表的搜索模式仍无条件忽略
  灰色途径的搜索文本（既有行为，本次仅复用判定，不改变语义）。
