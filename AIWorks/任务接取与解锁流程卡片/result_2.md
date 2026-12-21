# 任务卡片栏滚轮滚动与地图弹窗滚动锁定 · 交付结果

日期：2026-12-13
基线：`d20aadc`（v6.8）
提交：`c8a9f66`
状态：已实现并验证

本文记录滚轮横向滚动和后续的主界面滚动锁定。第二版是在第一版滚轮行为基础上的修改，因此合并记录在本文。Review 入口见文末。

## 交付摘要

- 鼠标滚轮在 `.quest-bar` 面板上横向滚动 `.cards`，不切换选中任务。
- 卡片栏区域始终消费滚轮；到最左/最右后不滚动主界面，也不滚动地图弹窗。
- 地图弹窗打开时通过 `html:has(.map-modal)` 锁定主界面滚动，关闭后恢复。
- 鼠标移出卡片栏后，地图弹窗自身仍可上下滚动。
- 去掉 `scroll-snap-type`，避免滚轮停止后吸附到某张卡。

## 交付文件

| 文件 | 改动 |
| --- | --- |
| `src/components/QuestCardBar.vue` | 新增 `onWheel`；`.quest-bar` 绑定 `@wheel`；`preventDefault` 提前；`scroll-snap-type: none`。 |
| `src/components/MapModal.vue` | 增加 `:global(html:has(.map-modal)) { overflow: hidden; }`。 |

没有修改地图加载、卡片顺序、选中逻辑、深链或静态页生成。

## 实际行为

- **滚轮方向**：`deltaY`（普通滚轮）和 `deltaX`（触控板横向手势）都转成 `.cards.scrollLeft`；`deltaMode` 1/2 会分别换算为行/页。
- **只滚动不切换**：滚轮不调用 `selectIndex()`、不修改 `selectedId`。选中卡、`第 N / M 步`、进度轨、地图目标保持不变。
- **边缘行为**：`preventDefault()` 在入口处调用；到最左/最右后 `scrollLeft` 不再变化，事件也不会落到主界面或弹窗。
- **主界面锁定**：`.map-modal` 存在时 `html` 计算样式为 `overflow: hidden`；关闭后恢复 `visible`，滚动位置保留。
- **弹窗自身滚动**：`.map-modal` 仍是 `overflow: auto`；鼠标移到标题/地图/坐标区时可上下滚动。
- **静态页**：共享组件；原有 `html:has(#detail-map-dialog[open])` 锁定与新规则叠加。
- **触屏**：没有 wheel 事件，原生横向触摸滚动不变。

## 验证证据

### 自动化

| 命令 | 结果 |
| --- | --- |
| `yarn typecheck` | 通过 |
| `yarn build` | 通过；124 个静态页、sitemap 125 条 URL 正常生成 |
| `yarn verify:hydration` | 37 项全部通过 |

### 主应用真实鼠标滚轮

测试路径：`/?action=11406&method=1&map=quest`（22 步流程）。

| 步骤 | 结果 |
| --- | --- |
| 主界面 `window.scrollY=300`，打开地图弹窗 | `html.overflow=hidden`，`scrollY` 保持 300 |
| 卡片栏 `scrollLeft=1000`，滚轮向上 300 | `scrollLeft=700`；`scrollY=300`；`selected=21`；计数 22/22；`modal.scrollTop=0` |
| 卡片栏到最左（0）后继续滚轮向上 | `scrollLeft=0`；`scrollY=300`；`modal.scrollTop=0` |
| 卡片栏到最右（4616）后继续滚轮向下 | `scrollLeft=4616`；`scrollY=300`；`modal.scrollTop=0` |
| 关闭弹窗 | `html.overflow=visible`；`scrollY=300` |

### 短视口与静态页

- **1280×500**：`.map-modal` 可滚动（`scrollHeight=517`，`clientHeight=466`）；鼠标移到标题区域滚轮，`modal.scrollTop` 0 → 51，`window.scrollY` 保持 0，卡片 `scrollLeft` 与选中卡不变。
- **静态页 `/spell/11406/`**：dialog 打开时页面锁定；`scrollLeft` 1000 → 700，`selected` 保持 21，`dialog.scrollTop` 保持 0；到两端后页面/dialog 不动；关闭后恢复。
- **390×844**：卡片栏和地图布局不变，按钮/计数不换行。

## Review 指引

### 建议的 diff 命令

```bash
git show c8a9f66 --stat
git show c8a9f66 -- src/components/QuestCardBar.vue
git show c8a9f66 -- src/components/MapModal.vue
```

该功能已提交为 `c8a9f66`，基线为 `d20aadc`（v6.8）。

### 检查清单

1. `onWheel` 是否只修改 `.cards.scrollLeft`，没有调用 select 或修改 `selectedId`。
2. `preventDefault()` 是否在滚动逻辑之前，边缘分支不会提前 return 到默认滚动。
3. `.cards` 的 `scroll-snap-type` 是否为 `none`，`.card-wrap` 是否不再有 `scroll-snap-align`。
4. `MapModal.vue` 是否有 `:global(html:has(.map-modal)) { overflow: hidden; }`。
5. `.map-modal` 的 `overflow: auto` 是否保留，避免卡片栏外无法滚动弹窗。
6. 静态页是否仍保留自己的 `html:has(#detail-map-dialog[open])` 锁定。

### 容易踩的坑

- **`preventDefault` 需要非 passive 监听**：Vue 3.2 的 `@wheel` 默认非 passive；不要加 `.passive`。
- **不要把边缘处理改回「交还页面」**：当前需求是卡片栏区域始终消费滚轮。
- **不要重新加回 `scroll-snap-type`**：会重新出现滚轮停止后吸附到某张卡的「切换任务」错觉。
- **`html:has(.map-modal)` 只锁主界面**：不要误给 `.map-modal` 加 `overflow: hidden`，否则弹窗自身无法滚动。
- **静态页已有 dialog 锁定**：新增规则是叠加，不是替代。
- **关闭弹窗的滚动位置**：`overflow: hidden` 会保留 `scrollY`；验证时要在关闭后检查原位置是否还在。

## 备注

- 本次改动已提交为 `c8a9f66`，基线为 `d20aadc`（v6.8）；`yarn build` 的 `prebuild` 会把 `src/App.vue` 的帮助文案日期自动更新为构建当天。
- 本功能与复制按钮、支线任务标题调整相互独立；后两者分别见 `plan_3.md` / `result_3.md` 和 `plan.md` / `result.md`。
