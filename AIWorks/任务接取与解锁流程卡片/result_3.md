# 任务卡片复制与全覆盖修复 · 交付结果

日期：2026-12-13
基线：`d20aadc`（v6.8）
提交：`472e7a0`（初版复制按钮）；覆盖修复：本次提交
状态：已实现并验证

本文记录复制功能的三个连续调整：卡片栏多步流程复制、单步流程标题复制、以及无流程任务/图腾地图的覆盖修复。Review 入口见文末。

## 交付摘要

- 多步流程：卡片栏顶部「复制」按钮，复制当前选中任务。
- 单步流程：地图标题右侧按钮，复制唯一任务。
- 无流程任务地图：`questMap` 生成 `copyText`，地图标题按钮复制任务名/NPC/地点/坐标。
- 图腾地图：复制 `图腾兑换：天青图腾｜NPC：…｜地点：…`。
- 遭遇地图（野怪/狩猎/FATE）与无地图分类不显示复制按钮。
- 最终覆盖 413 条途径中的 252 条；其余 137 条遭遇地图、24 条无地图途径不适用。

## 全量覆盖审计

| 分类 | 方法数 | 地图形态 | 复制状态 |
| --- | ---: | --- | --- |
| `map` | 82 | 遭遇地图（野怪） | 不适用 |
| `hunt` | 28 | 遭遇地图（狩猎） | 不适用 |
| `fate` | 27 | 遭遇地图（FATE） | 不适用 |
| `dungeon` | 114 | 多步 53 / 单步 13 / 无流程 48 | 全部可复制 |
| `raid` | 64 | 多步 53 / 无流程 11 | 全部可复制 |
| `trail` | 41 | 多步 27 / 无流程 14 | 全部可复制 |
| `carnivale` | 13 | 多步 13 | 可复制 |
| `levequests` | 5 | 无流程接取点 | 可复制 |
| `jobquest` | 2 | 无流程接取点 | 可复制 |
| `totem` | 13 | 图腾兑换地图 | 可复制 |
| `treasure` | 18 | 无地图目标 | 无复制 |
| `guildhests` | 5 | 无地图目标 | 无复制 |
| `special` | 1 | 无地图目标 | 无复制 |

```text
可复制：146 多步 + 13 单步 + 80 无流程 + 13 图腾 = 252
不适用：137 遭遇地图 + 24 无地图 = 161
总计：413
```

> 用户提到的「单步 raid」实际是 11 条**无流程** raid（`steps.length === 0`）。真正的单步流程只有 13 条 dungeon，之前已经支持。

## 交付文件

| 文件 | 类型 | 改动 |
| --- | --- | --- |
| `src/lib/questCopy.ts` | 修改 | 保留 `formatQuestCopy`；新增 `formatTotemCopy`；剪贴板回退不变。 |
| `src/components/CopyTaskButton.vue` | 修改 | `aria-label` 改为通用「复制当前信息」，兼顾任务与图腾。 |
| `src/components/QuestCardBar.vue` | 已有 | 多步流程选中任务复制，格式与行为不变。 |
| `src/components/MapModal.vue` | 修改 | `copyText` 优先单步步骤，否则回退 `method.copyText`。 |
| `src/lib/spell.ts` | 修改 | `MethodMapTarget.copyText`；`questMap` 任务名 fallback、`label`、`copyText`。 |
| `src/lib/totem.ts` | 修改 | 为图腾地图生成 `copyText`。 |

`encounterMap` 不设置 `copyText`；`treasure` / `guildhests` / `special` 没有地图目标。

## 复制文案

任务：

```text
任务：<任务名>｜NPC：<NPC>｜接取地点：<地图> (X:<x>, Y:<y>)
```

图腾：

```text
图腾兑换：<物品>｜NPC：<NPC>｜地点：<地图> (X:<x>, Y:<y>)
```

实际示例：

```text
任务：神秘的调查员｜NPC：维蒙德｜接取地点：乌尔达哈现世回廊 (X:9.9, Y:8.7)
任务：黄金之谷｜NPC：奈德里克·艾恩哈特｜接取地点：西萨纳兰 (X:12, Y:14.4)
任务：焚书任务：回收禁书«假面怪物» - 自由假面｜NPC：艾洛因｜接取地点：伊修加德基础层 (X:10.1, Y:10.3)
任务：欧米茄零式时空狭缝 德尔塔幻境3｜NPC：魔导终端｜接取地点：神拳痕 (X:13.5, Y:12.4)
任务：前往密约之塔｜NPC：塔塔露｜接取地点：石之家 (X:6.1, Y:6)
任务：魔法城邦玛哈的阴谋｜NPC：斯里托·卡里托｜接取地点：拉诺西亚高地 (X:25.6, Y:22.3)
图腾兑换：天青图腾｜NPC：异男子嘎希迦｜地点：乌尔达哈来生回廊 · 来生回廊 (X:12.5, Y:12.9)
```

任务名 fallback 顺序：

```text
start.quest → method.name → method.mob → start.npc
```

并 `trim()` 处理数据中的尾随空格。

## 实际行为

### 多步流程（卡片栏）

- 按钮位于 `.bar-head` 计数与右箭头之间。
- 复制 `selectedId` 对应的任务，不受卡片条滚轮位置影响。
- 末步副本解锁任务使用接取记录覆盖后的地图/坐标。
- 标题区域不重复显示复制按钮（`hasCards` 为 true）。

### 单步流程（地图标题）

- `steps.length === 1` 时不渲染卡片栏。
- 按钮在地图标题右侧，使用单步步骤数据。
- 例：怒视 / 黄金之谷。

### 无流程任务地图（地图标题）

- `steps.length === 0` 但 `questMap` 有目标。
- 按钮使用 `method.copyText`。
- 标题 `label` 现在包含任务名，不再只有 NPC。
- 例：levequests、jobquest、mainScenario dungeon、零式 raid。

### 图腾地图（地图标题）

- `totemMap` 生成图腾格式文案。
- 标题仍为「技能 · 图腾兑换 · 异男子嘎希迦」。
- 按钮使用 `method.copyText`。

### 遭遇地图 / 无地图分类

- 野怪、狩猎、FATE 地图没有 `copyText`，不显示按钮。
- `treasure` / `guildhests` / `special` 没有地图入口，也没有复制按钮。

### 反馈与回退

- 成功：按钮显示「已复制」，1.5 秒后恢复。
- `navigator.clipboard.writeText` 失败：`textarea + execCommand` 回退，成功后同样显示「已复制」。
- 两种方式都失败：显示「复制失败」。
- 组件卸载时清理定时器。

## 验证证据

### 数据审计

| 检查 | 结果 |
| --- | --- |
| `questMap` 目标数 | 239 |
| 有 `copyText` | 239 / 239 |
| 多步 / 单步 / 无流程 | 146 / 13 / 80 |
| 图腾目标 | 13 |
| 图腾有 `copyText` | 13 / 13 |
| 遭遇地图 | 137 |
| 遭遇地图有 `copyText` | 0 |

### 自动化

| 命令 | 结果 |
| --- | --- |
| `yarn typecheck` | 通过 |
| `yarn build` | 通过 |
| `yarn verify:hydration` | 37 项全部通过 |

### 浏览器实测

| 场景 | 结果 |
| --- | --- |
| levequests `/?action=11401&method=3&map=quest` | 标题按钮存在；复制 `任务：焚书任务：回收禁书«假面怪物» - 自由假面｜NPC：艾洛因｜接取地点：伊修加德基础层 (X:10.1, Y:10.3)` |
| 无流程 raid `/?action=11406&method=2&map=quest` | 复制 `任务：欧米茄零式时空狭缝 德尔塔幻境3｜NPC：魔导终端｜接取地点：神拳痕 (X:13.5, Y:12.4)` |
| mainScenario dungeon `/?action=11402&method=1&map=quest` | 复制 `任务：前往密约之塔｜NPC：塔塔露｜接取地点：石之家 (X:6.1, Y:6)` |
| jobquest `/?action=11391&method=8&map=quest` | 复制 `任务：魔法城邦玛哈的阴谋｜NPC：斯里托·卡里托｜接取地点：拉诺西亚高地 (X:25.6, Y:22.3)` |
| 图腾 `/?action=11411&method=0&map=totem` | 复制 `图腾兑换：天青图腾｜NPC：异男子嘎希迦｜地点：乌尔达哈来生回廊 · 来生回廊 (X:12.5, Y:12.9)` |
| 单步流程 `/?action=11404&method=0&map=quest` | 继续复制 `任务：黄金之谷｜NPC：奈德里克·艾恩哈特｜接取地点：西萨纳兰 (X:12, Y:14.4)` |
| 多步流程 `/?action=11406&method=1&map=quest` | 卡片栏复制正常；`headerCopy=false`、`barCopy=true` |
| 遭遇地图 `/?action=11404&method=2&map=encounter` | 有地图弹窗，无复制按钮 |
| treasure `/?action=11391&method=9&map=quest` | 无地图弹窗，无复制按钮 |
| special `/?action=11385&method=0&map=quest` | 无地图弹窗，无复制按钮 |
| 静态页 `/spell/11401/`、`/spell/11406/`、`/spell/11411/` | 地图弹窗复制按钮与文案均正确 |
| 390×844 长标题 | 零式 raid 标题换行 3 行，按钮不重叠、不溢出 |

## Review 指引

### 建议的 diff 命令

初版复制功能提交为 `472e7a0`：

```bash
git show 472e7a0 --stat
git show 472e7a0 -- src/lib/questCopy.ts src/components/CopyTaskButton.vue
git show 472e7a0 -- src/components/QuestCardBar.vue src/components/MapModal.vue
```

覆盖修复已包含在本次提交中，可直接查看本次提交的改动：

```bash
git show HEAD -- src/lib/questCopy.ts src/lib/spell.ts src/lib/totem.ts
git show HEAD -- src/components/MapModal.vue src/components/CopyTaskButton.vue
```

### 检查清单

1. `questMap` 的 `taskName` fallback 是否为 `start.quest → method.name → method.mob → start.npc`，并 `trim()`。
2. `questMap` 的 `label` 是否使用 `taskName`，无流程地图标题是否带上任务名。
3. `MethodMapTarget.copyText` 是否只在有任务/兑换信息时设置；`encounterMap` 是否没有设置。
4. `totemMap` 的文案是否为 `图腾兑换：…｜NPC：…｜地点：…`。
5. `MapModal.copyText` 是否优先单步步骤，否则回退 `method.copyText`。
6. `hasCards` 为 true 时标题按钮是否不渲染；多步流程是否仍由卡片栏负责。
7. 无地图分类（treasure/guildhests/special）是否没有地图入口。
8. `showMainScenarioUnlocks` 关闭时是否没有地图目标/复制按钮。
9. 静态页是否通过 `mapLink` 自动获得 `copyText`。

### 容易踩的坑

- **无流程条目不一定有 `start.quest`**：零式 raid 常只有 `npc`/`map`/`position`，必须用 `method.name`；levequests 必须用 `method.mob`。
- **数据尾随空格**：`method.mob` 可能带空格，复制前 `trim()`。
- **单步流程与 `method.copyText`**：两者都存在时优先单步步骤，避免文案差异。
- **多步流程**：`method.copyText` 也会存在，但 `hasCards` 为 true 时标题按钮隐藏，不能重复显示。
- **图腾不是任务**：不要用 `formatQuestCopy`，否则会显示「任务：天青图腾」。
- **遭遇地图不是任务**：不要给 `encounterMap` 设置 `copyText`，多点坐标也不适合单行任务格式。
- **无地图分类**：`treasure` / `guildhests` / `special` 没有地图目标，不要为它们伪造复制按钮。
- **静态页**：`copyText` 必须挂在 `MethodMapTarget` 上，才能随 `mapLink`/`...target` 自动传入 `MapModal`。

## 维护指引

- **修改任务文案**：只改 `src/lib/questCopy.ts` 的 `formatQuestCopy`。
- **修改图腾文案**：只改 `formatTotemCopy`。
- **新增任务地图类型**：在对应的 map target 构造器里设置 `copyText`；`MapModal` 会自动显示按钮。
- **新增图腾地图**：编辑 `tools/data/totem-exchange.json`，`totemMap` 会自动生成文案。
- **以后要给遭遇地图加复制**：在 `encounterMap` 里设置 `copyText`，并先决定多点坐标的文案格式；当前明确不做。

## 备注

- 覆盖修复已包含在本次提交中，基线为 `d20aadc`；初版复制按钮提交为 `472e7a0`。
- `yarn build` 的 `prebuild` 会把 `src/App.vue` 的帮助文案日期自动更新为构建当天。
- 滚轮/滚动锁定见 `plan_2.md` / `result_2.md`；支线任务标题调整见 `plan.md` / `result.md`。
