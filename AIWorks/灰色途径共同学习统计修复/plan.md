# 灰色途径共同学习统计修复 · 计划

日期：2026-12-12
基线：`683412f`（dev 分支本次改动前的 HEAD）
状态：已按最终口径实施，交付与验证见同目录 `result.md`

## 背景与问题

多人模式里所有「共同学习」相关数字和「应用该配置」的悬停预览，都依赖
`src/components/PartyModal.vue` 的 `validSpellNos` computed。修复前它的判断只有一条：

```ts
spell.method.some((method) => props.filterTypes[getFilterKey(method)])
```

即「该技能有一条途径属于已启用分类」，**完全不看途径颜色**。当某技能在已启用分类下
只剩灰色途径（数据 `color: "grey"`，图例定义为「确定无法学会」）时，它仍会进入
`spellMasks`，被当成可共同学习技能统计。

主列表 `src/components/SpellList.vue` 会排除红色 / 灰色途径（受「隐藏了糟糕的学习途径」
开关控制，默认开启），于是出现「主列表看不到的技能，推荐数字和预览里却出现」的矛盾。

## 问题确认与影响范围

用 `tools/data/spells.json` 遍历 64 种分类组合确认 bug 存在：
默认全部分类开启时不触发；关闭部分分类后触发，单个分类组合最多多算 4 个，
raid + other 组合最多多算 6 个。

受影响的 12 个技能（在该分类下只剩灰色途径）：

| 分类 | 受影响技能 |
| --- | --- |
| map | No.33 寒冰咆哮、No.34 雷电咆哮 |
| dungeon | No.51 万变水波、No.96 以太火花 |
| raid | No.26 4星吨、No.42 死亡宣告、No.45 地火喷发、No.55 深渊贯穿 |
| other | No.27 诡异视线、No.38 火投枪、No.46 山崩、No.97 水力吸引 |

（carnivale、trail 无此类数据。）

受影响的界面：

1. 「最多可共同学习的技能数」（`bestParty.maxCommonCount`）
2. 「最优队伍构成」的推荐结果（多算的技能会改变共同技能数与并列取舍）
3. 「多队伍组合推荐」的 `commonSkillCount` 与分组评分（`COMMON_SKILL_POINTS` 非线性）
4. 「应用该配置」悬停预览的技能列表、每项「N人」及「共 N 个未掌握技能」

不受影响：主列表展示（已有自己的颜色过滤）、「设为我」用户预览（按设计不过滤）、
未掌握人数徽标、`unlearnedCountMap`、`src/lib/partyGrouping.ts` 与 Worker。

## 统计口径的修订过程

### 第一版（初始提案）

只排除灰色途径，红色继续计入。理由：图例中红色是「不建议考虑但仍可学会」。

### 最终版（按使用者确认）

- **灰色途径始终排除**：无论「隐藏了糟糕的学习途径」开关状态如何，都不计入。
  灰色代表确定无法学会，显示设置不应改变可学习性。
- **红色途径跟随开关**：开关开启（默认，主列表隐藏红/灰）时不计入；
  开关关闭（主列表显示红/灰）时计入。

即 `validSpellNos` 的判定为：

1. 途径属于当前启用的分类；
2. 颜色不是灰色；
3. 若开关开启，颜色也不是红色。

### 量化后的行为变化

按单个分类统计「可学习技能编号」数量（`ALL` 为全部分类开启）：

| 过滤分类 | 修复前（不看颜色） | 仅排除灰 | 灰 + 红排除（默认开关） |
| --- | ---: | ---: | ---: |
| carnivale | 24 | 24 | 24 |
| map | 42 | 40 | 39 |
| dungeon | 69 | 67 | 61 |
| trail | 24 | 24 | 24 |
| raid | 32 | 28 | 20 |
| other | 40 | 36 | 10 |
| ALL | 124 | 124 | 124 |

默认开关开启时数字下降是本修复的预期效果（与主列表实际显示范围一致），不是回归。

## 设计决策

| 决策点 | 结论 |
| --- | --- |
| 单一修复点 | 改 `validSpellNos`，算法计数与「应用该配置」预览自动共用 |
| 颜色判定位置 | `src/lib/spell.ts` 的 `isGreyMethod()` / `isRedMethod()`，避免第二份颜色清单 |
| 灰色 | 任何情况下都不计入 |
| 红色 | 跟随 `hideSpecialColor` |
| `hideSpecialColor` 归属 | 从 `SpellList` 提升到 `App.vue`，作为唯一数据源 |
| `SpellList` 形态 | 受控组件：prop + `update:hideSpecialColor`，模板里的赋值写法保持不变 |
| 结果失效 | `hideSpecialColor` 加入 `algoSourceSignature`，切换开关重算最优队伍并作废多队伍结果 |
| 预览口径 | 「设为我」仍不过滤；「应用该配置」继续跟随分类与颜色口径（不统一，见 ADR 0007） |

## 实现方案

### 1. 颜色判定

`src/lib/spell.ts` 新增：

```ts
export const isGreyMethod = (method: { color?: string }) =>
  ["grey", "#666"].includes((method.color || "").toLowerCase());

export const isRedMethod = (method: { color?: string }) =>
  ["red", "#ff0000"].includes((method.color || "").toLowerCase());
```

### 2. 提升开关

`src/App.vue`：

- 新增 `hideSpecialColor = ref(loadSetting("hide-special-color") ?? true)` 与持久化 watch；
- `<SpellList v-model:hideSpecialColor="hideSpecialColor">`；
- `<PartyModal :hideSpecialColor="hideSpecialColor">`。

### 3. 主列表改为受控

`src/components/SpellList.vue`：

- props 增加 `hideSpecialColor`，emits 增加 `update:hideSpecialColor`；
- 删除本地 ref 与持久化 watch，改成可写 computed；
- `hiddenColors` 数组替换为 `isHiddenMethod = isGreyMethod || isRedMethod`，
  `notLearned` / `all` / `showSpells` 三处复用；
- 搜索模式的灰名单改用 `isGreyMethod`（行为不变）。

### 4. 修正统计口径

`src/components/PartyModal.vue`：

```ts
if (spell.method.some((method) =>
  props.filterTypes[getFilterKey(method)] &&
  !isGreyMethod(method) &&
  !(props.hideSpecialColor && isRedMethod(method)))) {
```

并在 `algoSourceSignature` 中加入 `props.hideSpecialColor`。

### 5. 文档

- 新增 `docs/adr/0008-grey-pathway-exclusion.md`；
- 更新 `docs/adr/0007-party-preview-filtering.md` 的口径表与实现锚点。

## 验证计划

1. `yarn typecheck`。
2. 数据级脚本：64 种分类组合 × 开关两态，断言不存在「已启用分类下方法全为灰色」
   却被计入的技能；开关开启时也不存在「全为红/灰」却被计入的技能；开关关闭时
   仅含红色途径的技能会被计入。
3. 浏览器手测：
   - 仅 raid、双方未掌握 `26 51` → 计数 1，预览只列 No.51；
   - 仅 dungeon、`51 96`、关闭开关 → 主列表显示但计数为 0；
   - 仅 other、`12`（仅红色途径）→ 开关开启计数 0，关闭后计数 1；
   - 切换开关后多队伍结果作废。
4. `git diff --check`。

## 不在此次范围

- `SpellList.vue` 与 `PartyModal.vue` 中重复的 `getFilterKey` 仍是两份，本次不动。
- 主列表过滤、`unlearnedCountMap`、`partyGrouping.ts`、Worker 不改。
