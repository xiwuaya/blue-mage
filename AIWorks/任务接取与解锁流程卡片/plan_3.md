# 任务卡片复制与单步流程修复 · 计划

记录日期：2026-12-13
状态：已实施并验证

本文记录两个连续调整：先为地图面板的选中任务增加「复制」按钮；随后修复单步解锁流程（没有卡片栏）没有复制按钮的问题。第二次是在第一版复制功能基础上的修改，因此合并更新本文件。

## 背景与目标

玩家经常需要把当前选中任务的名称、NPC 和接取地点带到游戏里（组队聊天、私聊、笔记或宏）。原来的卡片栏只能手动抄写。

目标：

- 选中任务后可以一键复制单行文本，直接粘贴到游戏聊天框。
- 复制内容只保留用户确认的四项核心字段：任务名、NPC、接取地点、坐标。
- 卡片栏多步流程和没有卡片栏的单步流程都能复制。
- 复制成功/失败有明确反馈，不改变选中任务或地图。

## 已确认方案

| 决策点 | 结论 |
| --- | --- |
| 交互 | 卡片栏顶部计数旁增加「复制」按钮 |
| 单步流程 | 地图标题右侧显示同一个复制按钮 |
| 复制对象 | 当前选中任务（`selectedId`），不受滚轮位置影响 |
| 格式 | 单行，用全角 `｜` 分隔 |
| 字段 | 任务名、NPC、接取地点、坐标 |
| 反馈 | 按钮短暂显示「已复制」；失败显示「复制失败」 |
| 剪贴板 | `navigator.clipboard.writeText`，失败回退到 `textarea + execCommand` |
| 共享实现 | `src/lib/questCopy.ts` + `src/components/CopyTaskButton.vue` |

## 实现

### 1. 文案与剪贴板：`src/lib/questCopy.ts`

```ts
export function formatQuestCopy(source: QuestCopySource): string {
  const position = source.position;
  if (!position || position.length < 2) return "";
  const [x, y] = position;
  return `任务：${source.name}｜NPC：${source.npc || "资料待补充"}｜接取地点：${source.map} (X:${x}, Y:${y})`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  // 优先 Clipboard API；失败时 textarea + execCommand
}
```

- 所有复制入口共用同一份格式，避免卡片栏和地图标题出现不同文案。
- 剪贴板回退沿用 `PartyModal.vue` 的既有模式，并把 textarea 移出屏幕避免闪烁。

### 2. 共享按钮：`src/components/CopyTaskButton.vue`

- Props：`text`。
- 内部维护 `idle / copied / failed` 状态，1.5 秒后恢复。
- 按钮文案和 `aria-label` 随状态变化；`disabled` 绑定 `!text`。
- 样式与卡片栏原按钮一致：28px 高、52px 最小宽度、金色文字、悬停反色、成功绿色、失败红色。
- 卸载时清理反馈定时器。

### 3. 卡片栏：`src/components/QuestCardBar.vue`

```ts
const selectedStep = computed(() => {
  if (props.selectedId === null) return undefined;
  return props.steps.find(step => step.id === props.selectedId);
});

const copyText = computed(() => {
  const step = selectedStep.value;
  if (!step?.target) return "";
  return formatQuestCopy({
    name: step.name,
    npc: step.npc,
    map: step.target.map,
    position: step.target.positions[0]
  });
});
```

- 在 `.bar-head` 的计数和右箭头之间渲染 `<CopyTaskButton :text="copyText" />`。
- 使用 `step.target`：末步副本解锁任务的 target 已按接取记录覆盖，与地图/卡片显示一致。
- 不调用 `select`、不修改 `selectedId`；滚轮位置也不变。

### 4. 单步流程：`src/components/MapModal.vue`

```ts
const singleStep = computed(() => steps.value.length === 1 ? steps.value[0] : undefined);
const copyText = computed(() => {
  const step = singleStep.value;
  if (!step?.target) return "";
  return formatQuestCopy({ ... });
});
```

- 在 `.map-info-main` 标题右侧渲染 `<CopyTaskButton v-if="!hasCards && copyText" :text="copyText" />`。
- `hasCards` 为 `steps.length > 1`；单步流程没有卡片栏，因此按钮出现在地图标题旁。
- 无流程的野怪/刷新点地图、图腾兑换地图没有任务信息，不显示按钮。

### 5. 单步流程修复记录

- 第一版只把按钮放在 `QuestCardBar`；单步流程 `steps.length === 1` 会隐藏卡片栏，导致没有复制按钮。
- 修复方式：把复制逻辑抽成 `questCopy.ts` + `CopyTaskButton.vue`，在 `MapModal` 标题旁为单步流程复用同一按钮。
- 卡片栏多步流程的行为和文案保持不变。

## 边界情况

- **选中任务 vs 滚动位置**：即使卡片条被滚轮滚到别处，复制的仍是 `selectedId` 对应的任务。
- **末步副本解锁任务**：target 使用接取记录覆盖后的地图/坐标，与卡片显示一致。
- **置灰卡**：不可选中，因此不会成为复制目标。
- **任务名/地名较长**：不截断，完整复制；单行格式由游戏聊天框自行处理。
- **NPC 缺失**：回退为「资料待补充」；当前可选中步骤都有 NPC。
- **剪贴板 API 不可用**：自动走 `execCommand` 回退；两者都失败时按钮显示「复制失败」。
- **静态详情页**：共享组件，复制按钮同样可用。
- **弹窗关闭**：复制状态定时器在卸载时清理。
- **无任务地图**：野怪、狩猎、FATE、图腾地图不显示复制按钮。

## 验证

1. `yarn typecheck`。
2. `yarn dev`，`/?action=11406&method=1&map=quest`：
   - 选中第 2 张「神秘的调查员」，点击卡片栏「复制」，剪贴板为：
     `任务：神秘的调查员｜NPC：维蒙德｜接取地点：乌尔达哈现世回廊 (X:9.9, Y:8.7)`
   - 按钮显示「已复制」，约 1.5 秒后恢复。
   - 选中末步「随风而逝的结局」，复制为该任务的名称/NPC/地点/坐标。
   - 滚轮把卡片条滚到最左但不改选中，复制内容仍对应选中任务。
3. 单步流程 `/?action=11404&method=0&map=quest`（怒视 / 黄金之谷）：
   - 没有卡片栏，但地图标题右侧有「复制」按钮。
   - 复制内容：`任务：黄金之谷｜NPC：奈德里克·艾恩哈特｜接取地点：西萨纳兰 (X:12, Y:14.4)`。
4. 模拟 `navigator.clipboard.writeText` 失败，确认 `execCommand` 回退拿到相同文本；两者都失败时显示「复制失败」。
5. 野怪地图 `/?action=11404&method=2&map=encounter` 与图腾地图 `/?action=11411&method=0&map=totem`：无复制按钮。
6. 静态页 `/spell/11406/`、`/spell/11404/` 检查复制按钮与文案；390×844 检查不重叠、不换行。
7. `yarn build`、`yarn verify:hydration`。

## 不做的事

- 不提供多行详情、每张卡独立复制按钮或「单行/详情」菜单。
- 不在复制内容里加入角色、步骤、副本名或技能名。
- 不修改地图加载、卡片选中、滚轮或滚动锁定逻辑。
- 不修改 `PartyModal.vue` 的既有复制实现。
