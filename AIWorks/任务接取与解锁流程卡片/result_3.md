# 任务卡片复制与单步流程修复 · 交付结果

日期：2026-12-13
基线：`d20aadc`（v6.8）
提交：`472e7a0`
状态：已实现并验证

本文记录「复制选中任务」功能，以及单步解锁流程没有复制按钮的修复。修复是在第一版复制功能基础上的修改，因此合并记录在本文。Review 入口见文末。

## 交付摘要

- 卡片栏顶部增加「复制」按钮，复制当前选中任务的单行文本。
- 复制内容只包含任务名、NPC、接取地点、坐标四项核心字段。
- 单步解锁流程没有卡片栏，改为在地图标题右侧显示同一个复制按钮。
- 野怪、狩猎、FATE、图腾兑换等无任务信息的地图不显示复制按钮。
- 成功显示「已复制」，失败显示「复制失败」，1.5 秒后恢复。
- 剪贴板 API 失败时自动回退到 `textarea + execCommand`。

## 交付文件

| 文件 | 类型 | 改动 |
| --- | --- | --- |
| `src/lib/questCopy.ts` | 新增 | `formatQuestCopy()` 统一单行文案；`copyToClipboard()` 统一剪贴板与回退。 |
| `src/components/CopyTaskButton.vue` | 新增 | 共用复制按钮：`idle / copied / failed` 状态、文案、`aria-label`、样式和定时器清理。 |
| `src/components/QuestCardBar.vue` | 修改 | `selectedStep` / `copyText`；在 `.bar-head` 计数与右箭头之间渲染 `<CopyTaskButton>`。 |
| `src/components/MapModal.vue` | 修改 | `singleStep` / `copyText`；`!hasCards && copyText` 时在 `.map-info-main` 标题右侧渲染同一个按钮；标题容器改为 flex。 |

没有修改地图加载、卡片选中、滚轮、滚动锁定、深链或静态页生成逻辑。

## 复制文案

统一格式：

```text
任务：<任务名>｜NPC：<NPC>｜接取地点：<地图> (X:<x>, Y:<y>)
```

示例：

```text
任务：神秘的调查员｜NPC：维蒙德｜接取地点：乌尔达哈现世回廊 (X:9.9, Y:8.7)
任务：随风而逝的结局｜NPC：茱莉安｜接取地点：乌尔达哈来生回廊 · 政府层 (X:12.1, Y:11.8)
任务：黄金之谷｜NPC：奈德里克·艾恩哈特｜接取地点：西萨纳兰 (X:12, Y:14.4)
```

- 使用 `step.target`：末步副本解锁任务的 target 已按接取记录覆盖。
- 不受卡片栏滚轮位置影响；复制的始终是 `selectedId`。
- 不包含角色、步骤、副本名或技能名。

## 实际行为

### 多步流程（有卡片栏）

- 按钮位于卡片栏顶部：`[‹] 第 N / M 步 [复制] [›]`。
- 选中任意可选卡片后点击复制，文本对应该卡任务。
- 滚轮滚动卡片条不改变选中；复制内容仍对应选中任务。
- 末步副本解锁任务使用接取记录覆盖后的地图/坐标。

### 单步流程（无卡片栏）

- `steps.length === 1` 时不渲染卡片栏。
- 按钮出现在地图弹窗标题右侧，例如「怒视 · 任务接取 · 黄金之谷 · 奈德里克·艾恩哈特  [复制]」。
- 复制内容为单步任务的四项核心字段。
- 标题较长时自动换行，按钮不重叠、不溢出。

### 无任务地图

- 野怪/刷新点地图（如「怒视 · 孤眼巨人 Lv.98」）没有复制按钮。
- 图腾兑换地图（如「破防 · 图腾兑换 · 异男子嘎希迦」）没有复制按钮。
- 没有流程且没有单步任务的普通地图不显示按钮。

### 反馈与回退

- 成功：按钮显示「已复制」，1.5 秒后恢复「复制」。
- 剪贴板 API 抛错：使用 `textarea + execCommand` 回退，成功后同样显示「已复制」。
- 两种方式都失败：按钮显示「复制失败」，1.5 秒后恢复。
- 组件卸载时清理定时器。

## 验证证据

### 自动化

| 命令 | 结果 |
| --- | --- |
| `yarn typecheck` | 通过 |
| `yarn build` | 通过；124 个静态页正常生成 |
| `yarn verify:hydration` | 37 项全部通过 |

### 浏览器实测

| 场景 | 结果 |
| --- | --- |
| 22 步流程选中第 2 张「神秘的调查员」 | 剪贴板 `任务：神秘的调查员｜NPC：维蒙德｜接取地点：乌尔达哈现世回廊 (X:9.9, Y:8.7)`；按钮「已复制」 |
| 选中末步「随风而逝的结局」 | `任务：随风而逝的结局｜NPC：茱莉安｜接取地点：乌尔达哈来生回廊 · 政府层 (X:12.1, Y:11.8)` |
| 滚轮把卡片条滚到最左但不改选中 | `scrollLeft=0`，`selected=21`，复制内容仍为末步任务 |
| 模拟 `writeText` 抛错 | `execCommand` 回退捕获到相同文本；按钮「已复制」 |
| 模拟两种方式都失败 | 按钮「复制失败」，class 为 `copy-task failed` |
| 单步流程 `/?action=11404&method=0&map=quest` | 无卡片栏；标题右侧有复制按钮；文本 `任务：黄金之谷｜NPC：奈德里克·艾恩哈特｜接取地点：西萨纳兰 (X:12, Y:14.4)` |
| 野怪地图 `/?action=11404&method=2&map=encounter` | 无复制按钮 |
| 图腾地图 `/?action=11411&method=0&map=totem` | 无复制按钮 |
| 静态页 `/spell/11406/` | 卡片栏复制正常 |
| 静态页 `/spell/11404/`（390×844） | 单步流程标题换行，复制按钮不重叠；dialog 正常 |
| 390×844 卡片栏 | `.bar-head` 无横向溢出，计数与按钮不换行 |

## Review 指引

### 建议的 diff 命令

```bash
git show 472e7a0 --stat
git show 472e7a0 -- src/lib/questCopy.ts src/components/CopyTaskButton.vue
git show 472e7a0 -- src/components/QuestCardBar.vue
git show 472e7a0 -- src/components/MapModal.vue
```

该功能已提交为 `472e7a0`，基线为 `d20aadc`（v6.8）。

### 检查清单

1. `questCopy.ts` 的格式是否与用户确认的四项核心字段一致；坐标不足两项时是否返回空串。
2. `CopyTaskButton.vue` 是否处理 `copied / failed` 状态恢复、`disabled`、`aria-label` 和卸载清理。
3. `QuestCardBar.vue` 的 `copyText` 是否使用 `step.target`，复制对象是否为 `selectedId`。
4. `MapModal.vue` 的按钮条件是否为 `!hasCards && copyText`；卡片栏存在时不应重复显示标题按钮。
5. 单步流程是否 `steps.length === 1`；无流程的野怪/图腾地图不应显示按钮。
6. 标题容器 flex 是否导致长标题溢出或按钮重叠；390px 需检查。
7. 剪贴板 API 失败时是否走 `textarea + execCommand`，且 textarea 被移除。
8. 复制是否**不**调用 `select`、不修改 `selectedId`、不移动地图。

### 容易踩的坑

- **单步流程没有卡片栏**：`hasCards = steps.length > 1`；第一版只把按钮放在 `QuestCardBar`，单步流程因此没有入口。修复按钮在 `MapModal` 标题右侧。
- **复制对象不是滚动位置**：不要从可见卡片或悬停卡片取数据，必须用 `selectedId`。
- **末步 target 覆盖**：使用 `step.target`，不要用 `step.map` / `step.position`；末步的接取记录可能覆盖显示地图。
- **无任务地图**：野怪/图腾地图没有 `steps`，不要为它们生成复制按钮。
- **剪贴板安全上下文**：`navigator.clipboard` 在非安全上下文可能不存在；必须保留 `execCommand` 回退。
- **按钮宽度**：`min-width: 52px` 避免「复制」↔「已复制」切换时布局跳动。
- **单步标题**：示例「怒视 · 任务接取 · 黄金之谷 · 奈德里克·艾恩哈特」较长；390px 下标题会换行，按钮保持右侧。

## 维护指引

- **修改复制格式**：只改 `src/lib/questCopy.ts` 的 `formatQuestCopy()`，两个入口同步生效。
- **新增任务地图类型**：在 `MapModal.vue` 里提供单步/任务文案并复用 `CopyTaskButton`；无任务地图不要接入。
- **调整按钮样式**：改 `CopyTaskButton.vue` 的 scoped 样式；卡片栏和地图标题会自动一致。
- **单步流程规则**：当前只在 `steps.length === 1` 时显示标题按钮；如果以后单步流程也渲染卡片栏，需要重新评估是否保留两个入口。

## 备注

- 本次改动已提交为 `472e7a0`，基线为 `d20aadc`（v6.8）；`yarn build` 的 `prebuild` 会把 `src/App.vue` 的帮助文案日期自动更新为构建当天。
- 滚轮/滚动锁定见 `plan_2.md` / `result_2.md`；第一张支线任务标题调整已合并进 `plan.md` / `result.md`。
