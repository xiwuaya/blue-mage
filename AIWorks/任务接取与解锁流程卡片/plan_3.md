# 任务卡片复制与全覆盖修复 · 计划

记录日期：2026-12-13
状态：已实施并验证

本文记录复制功能的三个连续调整：

1. 为地图面板的选中任务增加「复制」按钮（卡片栏多步流程）。
2. 修复单步解锁流程没有卡片栏、因此没有复制按钮的问题（地图标题按钮）。
3. 补齐没有解锁流程的任务地图（levequests、jobquest、mainScenario/零式等）和图腾兑换地图的复制入口。

后两次都是在第一版复制功能基础上的修改，因此合并更新本文件。

## 背景与目标

玩家需要把当前任务的名称、NPC、接取地点和坐标带到游戏里。复制功能最初只覆盖：

- 多步流程：卡片栏顶部按钮，复制当前选中的卡片。
- 单步流程：地图标题右侧按钮。

全量审计发现，没有解锁流程但有接取点的地图（`steps.length === 0`）没有复制入口：

- `levequests` 5 条、`jobquest` 2 条。
- `dungeon` 48 条、`trail` 14 条、`raid` 11 条：多为 `mainScenario`、零式或没有 `questId` 的解锁记录。
- `totem` 13 条：图腾兑换地图，不是任务，但有 NPC、地点和坐标。

用户看到的「单步 raid」实际是上述 11 条无流程 raid；真正的单步流程（`steps.length === 1`）只有 13 条 dungeon，已经全部有复制按钮。

## 全量分类审计

| 分类 | 方法数 | 地图形态 | 复制状态 |
| --- | ---: | --- | --- |
| `map` | 82 | 遭遇地图（野怪） | 不适用：无任务/NPC，用户确认不加 |
| `hunt` | 28 | 遭遇地图（狩猎） | 不适用 |
| `fate` | 27 | 遭遇地图（FATE） | 不适用 |
| `dungeon` | 114 | 多步 53 / 单步 13 / 无流程 48 | 多步与单步已有；补 48 条无流程 |
| `raid` | 64 | 多步 53 / 无流程 11 | 多步已有；补 11 条无流程 |
| `trail` | 41 | 多步 27 / 无流程 14 | 多步已有；补 14 条无流程 |
| `carnivale` | 13 | 多步 13 | 已有 |
| `levequests` | 5 | 无流程接取点 | 本次补 |
| `jobquest` | 2 | 无流程接取点 | 本次补 |
| `totem` | 13 | 图腾兑换地图 | 本次补 |
| `treasure` | 18 | 无地图目标 | 无复制 |
| `guildhests` | 5 | 无地图目标 | 无复制 |
| `special` | 1 | 无地图目标 | 无复制 |

合计 413 条途径。修复后 252 条有复制入口：

```text
多步流程 146 + 单步流程 13 + 无流程任务 80 + 图腾 13 = 252
```

其余 137 条遭遇地图、24 条无地图途径不显示复制按钮。

## 已确认方案

| 决策点 | 结论 |
| --- | --- |
| 卡片栏多步流程 | 复制当前选中任务，不受滚轮位置影响 |
| 单步流程 | 地图标题右侧按钮，优先使用单步步骤数据 |
| 无流程任务地图 | 使用任务名 fallback + `method.copyText` |
| 图腾地图 | `图腾兑换：天青图腾｜NPC：…｜地点：…` |
| 遭遇地图 | 本次不添加复制按钮（用户确认） |
| 无地图分类 | `treasure` / `guildhests` / `special` 不显示 |
| 格式 | 单行，全角 `｜` 分隔 |
| 反馈 | 「已复制 / 复制失败」，1.5 秒恢复 |
| 剪贴板 | Clipboard API 失败时回退 `textarea + execCommand` |
| 共享实现 | `questCopy.ts` + `CopyTaskButton.vue` |

## 实现

### 1. 文案与剪贴板：`src/lib/questCopy.ts`

保留任务格式：

```ts
export function formatQuestCopy(source: QuestCopySource): string {
  const position = source.position;
  if (!position || position.length < 2) return "";
  const [x, y] = position;
  return `任务：${source.name}｜NPC：${source.npc || "资料待补充"}｜接取地点：${source.map} (X:${x}, Y:${y})`;
}
```

新增图腾格式：

```ts
export function formatTotemCopy(source: TotemCopySource): string {
  const position = source.position;
  if (!position || position.length < 2) return "";
  const [x, y] = position;
  return `图腾兑换：${source.item}｜NPC：${source.npc}｜地点：${source.map} (X:${x}, Y:${y})`;
}
```

`copyToClipboard` 继续负责 Clipboard API 和 `execCommand` 回退。

### 2. 共享按钮：`src/components/CopyTaskButton.vue`

- Props：`text`。
- `idle / copied / failed` 状态，1.5 秒后恢复。
- 可见文案「复制 / 已复制 / 复制失败」；`aria-label` 使用更通用的「复制当前信息」，兼顾任务与图腾。
- 28px 高、52px 最小宽度；悬停反色，成功绿色，失败红色；卸载时清理定时器。

### 3. 卡片栏：`src/components/QuestCardBar.vue`

- 使用 `selectedId` 找选中步骤，`formatQuestCopy` 生成单行文案。
- 在 `.bar-head` 计数和右箭头之间渲染 `<CopyTaskButton>`。
- 使用 `step.target`，末步副本解锁任务的地图/坐标与接取记录一致。
- 不调用 `select`、不修改 `selectedId`。

### 4. 地图目标：`src/lib/spell.ts`

`MethodMapTarget` 增加：

```ts
copyText?: string;
```

`questMap`：

```ts
const taskName = (start.quest
  || ("name" in method ? method.name : "")
  || ("mob" in method ? method.mob : "")
  || start.npc).trim();
const label = [purpose, taskName, start.npc].filter(Boolean).join(" · ");
return {
  map: start.map,
  mapKey: start.mapKey,
  label,
  positions: [start.position],
  copyText: formatQuestCopy({
    name: taskName,
    npc: start.npc,
    map: start.map,
    position: start.position
  })
};
```

- `start.quest` 优先；否则用 `method.name`（jobquest、零式、部分 raid）；否则 `method.mob`（levequests）；最后 `start.npc`。
- `trim()` 处理数据中的尾随空格。
- `label` 也使用 `taskName`，无流程地图标题不再只有 NPC。
- `encounterMap` 不设置 `copyText`，因此野怪/狩猎/FATE 不显示复制按钮。

### 5. 图腾地图：`src/lib/totem.ts`

```ts
copyText: formatTotemCopy({
  item: exchange.item || "天青图腾",
  npc: exchange.npc,
  map: exchange.map,
  position: exchange.position
})
```

### 6. 地图弹窗：`src/components/MapModal.vue`

```ts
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
```

- 单步流程优先使用步骤数据。
- 无流程任务地图和图腾地图使用 `method.copyText`。
- 多步流程 `hasCards` 为 true，标题按钮不渲染，仍由卡片栏负责。
- 条件为 `!hasCards && copyText`；遭遇地图和无地图目标没有按钮。

## 边界情况

- **`showMainScenarioUnlocks` 关闭**：`questMap` 返回 `undefined`，没有地图目标，也没有复制按钮。
- **任务名 fallback**：审计缺失数为 0；`trim()` 处理尾随空格。
- **`mainScenario` / 零式无 `quest`**：用 `method.name`；标题可能显示「对话解锁」，复制文案仍用「任务：」前缀。
- **levequests**：用 `method.mob` 作为任务名；文本可能较长，不截断。
- **对话解锁**：`start.quest` 不存在时用 `method.name`（副本/内容名），`label` 保留「对话解锁」。
- **单步流程**：`method.copyText` 也会存在，但 `MapModal` 优先使用单步步骤，避免文案差异。
- **多步流程**：卡片栏复制不受影响；标题不重复显示按钮。
- **图腾**：标题「技能 · 图腾兑换 · 异男子嘎希迦」，复制文本使用图腾格式。
- **遭遇地图**：无复制按钮；多点刷新点不生成复制文本。
- **无地图分类**：`treasure` / `guildhests` / `special` 没有地图目标，无法打开地图，也没有复制按钮。
- **静态页**：`copyText` 随 `MethodMapTarget` / `mapLink` 传递，静态页地图弹窗自动生效。

## 验证

1. `yarn typecheck`。
2. 数据审计：`questMap` 的 239 条目标全部有 `copyText`；其中多步 146、单步 13、无流程 80；图腾 13 条全部有 `copyText`；遭遇地图 137 条均无 `copyText`。
3. `yarn dev` 逐类验证：
   - levequests：`/?action=11401&method=3&map=quest` → `任务：焚书任务：回收禁书«假面怪物» - 自由假面｜NPC：艾洛因｜接取地点：伊修加德基础层 (X:10.1, Y:10.3)`。
   - 无流程 raid：`/?action=11406&method=2&map=quest` → `任务：欧米茄零式时空狭缝 德尔塔幻境3｜NPC：魔导终端｜接取地点：神拳痕 (X:13.5, Y:12.4)`。
   - mainScenario dungeon：`/?action=11402&method=1&map=quest` → `任务：前往密约之塔｜NPC：塔塔露｜接取地点：石之家 (X:6.1, Y:6)`。
   - jobquest：`/?action=11391&method=8&map=quest` → `任务：魔法城邦玛哈的阴谋｜NPC：斯里托·卡里托｜接取地点：拉诺西亚高地 (X:25.6, Y:22.3)`。
   - 图腾：`/?action=11411&method=0&map=totem` → `图腾兑换：天青图腾｜NPC：异男子嘎希迦｜地点：乌尔达哈来生回廊 · 来生回廊 (X:12.5, Y:12.9)`。
   - 单步流程：`/?action=11404&method=0&map=quest`（怒视）仍正常。
   - 多步流程：`/?action=11406&method=1&map=quest` 卡片栏复制仍正常，标题无重复按钮。
   - 遭遇地图：`/?action=11404&method=2&map=encounter` 无复制按钮。
   - treasure / guildhests / special：没有地图入口，无复制按钮。
4. 静态页 `/spell/11401/`、`/spell/11406/`、`/spell/11411/` 检查复制按钮和文案。
5. 390×844 检查长任务名 + 复制按钮的换行与不重叠。
6. `yarn build`、`yarn verify:hydration`。

## 不做的事

- 不给野怪/狩猎/FATE 遭遇地图添加复制按钮。
- 不给 `treasure` / `guildhests` / `special` 补地图或复制。
- 不修改卡片栏复制格式、地图加载、选中逻辑或滚动锁定。
- 不新增 `plan_4` 文档；复制功能仍使用 `plan_3.md` / `result_3.md`。
