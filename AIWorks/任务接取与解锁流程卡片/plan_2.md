# 任务卡片栏滚轮滚动与地图弹窗滚动锁定 · 计划

记录日期：2026-12-13
状态：已实施并验证

本文记录同一功能的两次连续调整：先让鼠标滚轮在解锁流程面板上横向滚动卡片条；随后锁定地图弹窗打开时的主界面滚动，并让卡片栏在到达两端后继续消费滚轮。第二次是在第一版滚轮行为基础上的修改，因此合并更新本文件。

## 背景与目标

卡片栏原本只能通过左右箭头、键盘方向键或拖动横向滚动条浏览。鼠标滚轮在卡片栏上默认会滚动背后的主界面列表，玩家很难直接横向浏览任务链。

目标：

- 鼠标悬停在 `.quest-bar` 面板上时，滚轮横向滚动 `.cards` 卡片条。
- 滚轮只改变滚动位置，不改变当前选中任务、地图目标、步骤计数。
- 地图弹窗打开期间锁定主界面滚动。
- 卡片条滚到最左/最右后，继续滚轮也不滚动主界面或地图弹窗。
- 鼠标移到卡片栏之外（地图、标题、坐标区）时，地图弹窗自身仍可上下滚动。

## 设计决策

| 决策点 | 结论 |
| --- | --- |
| 交互范围 | 整个 `.quest-bar` 面板（卡片、计数、进度轨、箭头）都响应滚轮 |
| 滚动目标 | 只改 `.cards.scrollLeft`，不调用 `select` / 不修改 `selectedId` |
| 滚轮方向 | 纵向 `deltaY` 转横向滚动；触控板 `deltaX` 也支持；处理 `deltaMode` |
| 边缘行为 | 卡片栏区域始终 `preventDefault()`；到两端后什么都不滚 |
| 主界面锁定 | `MapModal` 打开时 `html:has(.map-modal) { overflow: hidden }` |
| 弹窗自身滚动 | `.map-modal` 保持 `overflow: auto`；鼠标移出卡片栏后可滚 |
| 吸附 | 去掉 `scroll-snap-type`，避免滚轮停止后吸附到某张卡造成切换任务的错觉 |
| 静态页 | 共享 `QuestCardBar` / `MapModal`；静态页原有 dialog 锁定与新规则叠加 |

## 实现

### 1. 卡片栏滚轮：`src/components/QuestCardBar.vue`

```ts
function onWheel(event: WheelEvent) {
  const list = listEl.value;
  if (!list) return;

  // 卡片栏区域始终吃掉滚轮
  event.preventDefault();

  let delta = Math.abs(event.deltaX) > Math.abs(event.deltaY)
    ? event.deltaX
    : event.deltaY;
  if (!delta) return;

  if (event.deltaMode === 1) delta *= 16;
  else if (event.deltaMode === 2) delta *= list.clientWidth;

  const max = list.scrollWidth - list.clientWidth;
  if (max <= 0) return;

  list.scrollLeft = Math.max(0, Math.min(max, list.scrollLeft + delta));
}
```

- 模板在 `.quest-bar` 根节点绑定 `@wheel="onWheel"`。
- `preventDefault()` 提前，不判断 `atStart` / `atEnd`；到边缘后 `scrollLeft` 不变，滚轮被吞掉。
- 不调用 `selectIndex()`、不修改 `selectedId`，选中卡、计数、进度轨和地图目标不变。
- 卡片条无溢出时也吞掉滚轮。

### 2. 去掉滚动吸附

`.cards`：

```css
/* 滚轮横向滚动后不吸附到某张卡，避免看起来像切换了选中任务 */
scroll-snap-type: none;
```

同时移除 `.card-wrap` 的 `scroll-snap-align`。选中卡仍由 `scrollToSelected()` 居中。

### 3. 锁定主界面：`src/components/MapModal.vue`

```css
/* 地图弹窗打开时锁定主界面滚动；弹窗移除后自动解除。 */
:global(html:has(.map-modal)) {
  overflow: hidden;
}
```

- `.map-modal` 打开时存在，关闭后随 `v-if` 移除，锁定自动解除。
- 只锁主界面滚动，不影响 `.map-modal` 自身的 `overflow: auto`。
- 静态页原本已有 `html:has(#detail-map-dialog[open]) { overflow: hidden; }`，两条规则同时命中时结果一致。

## 边界情况

- **卡片条没有溢出**：仍然 `preventDefault()`，什么都不滚。
- **卡片条到最左/最右**：`scrollLeft` 不变；主界面和弹窗都不动。
- **触控板横向滑动**：优先使用 `deltaX`，不会被 `deltaY` 覆盖。
- **触屏**：没有 wheel 事件，原生 Touch 横向滑动不受影响。
- **地图弹窗需要纵向滚动**：把鼠标移到地图、标题或坐标区再滚；卡片栏内不会触发弹窗滚动。
- **关闭弹窗**：`html` 的 `overflow: hidden` 失效；主界面滚动位置保持原值。
- **静态详情页**：原 dialog 锁定继续生效，新的 `html:has(.map-modal)` 规则叠加。
- **滚轮选中风险**：handler 不触发任何 select 逻辑，滚轮不会切换任务。

## 验证

1. `yarn typecheck`。
2. `yarn dev`，打开 `/?action=11406&method=1&map=quest`：
   - 主界面滚到 `window.scrollY = 300`，鼠标移到卡片栏滚轮：`scrollLeft` 1000 → 700，`scrollY` 保持 300，`selected` 保持 21，计数保持 22/22。
   - 卡片条滚到最左/最右后继续滚轮：`scrollLeft` 分别保持 0 / 4616，`scrollY` 保持 300，弹窗 `scrollTop` 保持 0。
   - 关闭弹窗后 `html` 恢复 `overflow: visible`，`scrollY` 保持 300。
3. 短视口（1280×500）：弹窗内容可滚动；鼠标移到标题区域滚轮，弹窗 `scrollTop` 0 → 51，`window.scrollY` 保持 0。
4. 静态页 `/spell/11406/` 打开卡片地图：页面锁定；卡片栏滚轮正常；边缘不滚动页面或 dialog；关闭后恢复。
5. 390×844 与 1280×800 检查布局。
6. `yarn build`、`yarn verify:hydration`。

## 后续调整记录

- 第一版在卡片条到两端时不拦截滚轮，交还给页面滚动。
- 第二版改为卡片栏始终消费滚轮，并增加 `html:has(.map-modal)` 锁定主界面；本文件已合并为最终行为。

## 不做的事

- 不让滚轮切换选中任务。
- 不改地图加载、卡片顺序、箭头、键盘或深链逻辑。
- 不改 `MapModal` 的 `overflow` 设置；只锁主界面。
- 不为其它弹窗（帮助、组队）添加滚动锁定。
