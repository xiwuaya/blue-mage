# 图腾分类与兑换地点地图 · 交付结果

日期：2026-12-12
基线：`39d7f52`（上一功能提交）
状态：已实现并验证

本文是这次改动的交付记录与 review 入口。实现计划见同目录 `plan.md`。

## 交付摘要

- 新增内部类型 `totem`，迁移 13 条天青图腾兑换途径；No.1「水炮」保留 `special`。
- 新增共享兑换地点 `tools/data/totem-exchange.json`：乌尔达哈来生回廊 · 来生回廊的异男子嘎希迦，坐标 X:12.5, Y:12.9。
- Totem 途径行增加「图腾兑换」地图按钮，复用现有 `MapButton` / `MapModal`。
- 静态详情页增加「图腾」徽标、兑换文本和 `&map=totem` 链接。
- 过滤器把 `totem` 归到 `carnivale`，不新增过滤开关。
- 类型图标复用 `type_special.png`，通过 `typeIcon()` 映射，不复制重复资源。

## 改动文件

| 文件 | 类型 | 改动 |
| --- | --- | --- |
| `tools/data/spells.json` | 修改 | 13 条兑换途径的 `type` 由 `special` 改为 `totem`；只有 13 处增删。 |
| `tools/data/totem-exchange.json` | 新增 | 共享兑换地点：NPC、天青图腾、地图、mapKey、坐标。 |
| `src/lib/spell.ts` | 修改 | `SpellType.Totem`、`SpellMethodTotem`、联合类型、`renderSpellMethod` 分支。 |
| `src/lib/totem.ts` | 新增 | `totemMap()`：共享记录 → `MethodMapTarget`。 |
| `src/components/Method.vue` | 修改 | Totem 行增加 `MapButton`。 |
| `src/lib/mapLink.ts` | 修改 | 支持 `&map=totem`。 |
| `src/components/SpellList.vue` | 修改 | `getFilterKey` 把 `totem` 归到 `carnivale`。 |
| `src/components/PartyModal.vue` | 修改 | 同上；两份 `getFilterKey` 必须同步。 |
| `src/icon.ts` | 修改 | `typeIcon("totem")` 映射到 `type_special.png`。 |
| `tools/pagegen/spell-page-template.js` | 修改 | 「图腾」徽标、文本渲染、`&map=totem` 链接。 |
| `tools/update/update-methods.js` | 修改 | 增量 CSV 支持 `图腾` / `totem`。 |
| `tools/oneoff/parse.js` | 修改 | 历史解析的 Wayward Gaheel Ja 分支输出 `totem`。 |
| `CONTEXT.md` | 修改 | 增加「图腾途径」术语。 |
| `tools/README.md` | 修改 | 图腾兑换地点与 CSV 类型说明。 |
| `AIWorks/图腾分类/plan.md` | 新增 | 本次计划。 |
| `AIWorks/图腾分类/result.md` | 新增 | 本文。 |

没有修改 `App.vue`、`FilterTypes`、`TypeFilter` 或地图组件本身。

## 数据迁移清单

13 条迁移途径（“其他途径”表示同一技能还保留了哪些非 totem 途径）：

| No. | action | 技能 | 其他途径 | 兑换条件文本 |
| --- | --- | --- | --- | --- |
| 13 | 11406 | 白风 | trail, raid | 学习 10 个技能后可从[乌尔达哈来生回廊]的[异男子嘎希迦]处获得[天青图腾] |
| 20 | 11411 | 破防 | - | 学习 5 个技能后可从[乌尔达哈来生回廊]的[异男子嘎希迦]处获得[天青图腾] |
| 22 | 11409 | 融合 | - | 学习 20 个技能后可从[乌尔达哈来生回廊]的[异男子嘎希迦]处获得[天青图腾] |
| 30 | 11417 | 强力守护 | - | 学习 10 个技能后可从[乌尔达哈来生回廊]的[异男子嘎希迦]处获得[天青图腾] |
| 39 | 11415 | 月之笛 | - | 完成 10 种假面狂欢关卡后可从[乌尔达哈来生回廊]的[异男子嘎希迦]处获得[天青图腾] |
| 42 | 11416 | 死亡宣告 | raid | 完成 20 种假面狂欢关卡后可从[乌尔达哈来生回廊]的[异男子嘎希迦]处获得[天青图腾] |
| 71 | 18316 | 复仇冲击 | - | 学习 50 个技能后可从[乌尔达哈来生回廊]的[异男子嘎希迦]处获得[天青图腾] |
| 72 | 18317 | 天使低语 | - | 完成 30 种假面狂欢关卡后可从[乌尔达哈来生回廊]的[异男子嘎希迦]处获得[天青图腾] |
| 88 | 23272 | 天使的点心 | - | 达到 70 级后可从[乌尔达哈来生回廊]的[异男子嘎希迦]处获得[天青图腾] |
| 95 | 23280 | 龙之力 | - | 学习 100 个技能后可从[乌尔达哈来生回廊]的[异男子嘎希迦]处获得[天青图腾] |
| 100 | 23285 | 马特拉魔术 | - | 学习 100 个技能后可从[乌尔达哈来生回廊]的[异男子嘎希迦]处获得[天青图腾] |
| 109 | 34567 | 魔法吐息 | - | 达到 80 级后可从[乌尔达哈来生回廊]的[异男子嘎希迦]处获得[天青图腾] |
| 117 | 34575 | 力场 | trail | 学习 120 个技能后可从[乌尔达哈来生回廊]的[异男子嘎希迦]处获得[天青图腾] |

No.1 `11385`「水炮」仍是 `special`，文本「自动习得」。

数据核对结果：

- `special` 途径：1 条（仅 No.1）。
- `totem` 途径：13 条，全部带 `text`。
- `totem` 技能中，纯 Totem 的 10 条；白风、死亡宣告、力场各有其他途径。

## 共享兑换地点

`tools/data/totem-exchange.json`：

```json
{
  "npc": "异男子嘎希迦",
  "item": "天青图腾",
  "map": "乌尔达哈来生回廊 · 来生回廊",
  "mapKey": 14,
  "position": [12.5, 12.9]
}
```

来源与核对：

- 英文 `tools/data/spells.csv` 的 Wayward Gaheel Ja 行给出 `Ul'dah — Steps of Thal (x12.5,y12.9)`。
- `tools/data/duty-unlocks.json` 中同一地图使用「乌尔达哈来生回廊 · 来生回廊」与 `mapKey: 14`。
- `position` 是游戏显示坐标，`MapModal` 直接传给 `simpleMarker`，不需要换算。

## 关键实现

### 类型与渲染

`src/lib/spell.ts`：

```ts
export enum SpellType {
  // ...
  Special = "special",
  Totem = "totem",
  // ...
}

export interface SpellMethodTotem extends SpellMethodBase {
  type: SpellType.Totem;
  text: string;
}
```

`renderSpellMethod` 的 `case SpellType.Special` 与 `case SpellType.Totem` 共用 `return method.text`。

### 地图入口

`src/lib/totem.ts` 的 `totemMap(method)` 只在 `method.type === SpellType.Totem` 时返回：

```ts
{
  label: `图腾兑换 · ${exchange.npc}`,
  map: exchange.map,
  mapKey: exchange.mapKey,
  positions: [exchange.position]
}
```

`Method.vue` 在任务接取按钮之后渲染：

```html
<MapButton v-if="totem" :target="totem" @open="emit('openMap', $event)" />
```

地图弹窗头部因此显示「破防 · 图腾兑换 · 异男子嘎希迦」，副标题显示地图名与坐标。

### 深链

静态页链接格式：

```text
/?search=破防&action=11411&method=0&map=totem
```

`src/lib/mapLink.ts` 增加 `map === "totem"` 分支；`map=quest` / `map=encounter` 的行为不变。

### 过滤器

`SpellList.vue` 与 `PartyModal.vue` 的 `getFilterKey` 都改为：

```ts
if (method.type === 'special' || method.type === 'totem') {
  return 'carnivale';
}
```

关闭「假面狂欢」过滤时，Totem 与 Special 一起隐藏；没有新增过滤图标或 `FilterTypes` 键。

### 静态页与 llms

`spell-page-template.js`：

- `TYPE_LABELS.totem = "图腾"`。
- `methodText` 的 `totem` 返回 `m.text`。
- `methodMapLinks` 输出 `&map=totem` 链接，文本为「图腾兑换 · 异男子嘎希迦 · 乌尔达哈来生回廊 · 来生回廊 (X:12.5, Y:12.9)」。
- `dist/llms-full.txt` 自动出现 `[图腾]` 标签。

### 类型图标与 Vite 资源去重（重要）

用户选择复用 special 图标。最初复制了 `type_totem.png`，但构建失败：

```text
[prerender] 失败：HTML 引用了不存在的资源 /assets/type_totem.7f2db38e.png
```

原因是两个文件字节完全相同，客户端构建把两个名字去重成同一份 `type_special.<hash>.png`，而 SSR 预渲染引用了 `type_totem.<hash>.png`。最终改为在 `src/icon.ts` 中映射：

```ts
const iconName = type === "totem" ? "special" : type;
```

不再保留 `type_totem.png`。如果以后要换成独立的图腾图标，必须保证新文件字节与 `type_special.png` 不同，或调整这段映射。

## 行为与边界

- No.1「水炮」：仍是 special，不显示图腾地图按钮。
- 白风、死亡宣告、力场：Totem 行与副本/讨伐行的地图按钮互不影响。
- 纯 Totem 技能（如破防）：行内只有图腾兑换地图按钮。
- `&map=totem` 指向非 Totem 途径：`totemMap` 返回 `undefined`，链接不打开。
- 静态页禁用 JS：兑换文字和链接仍在，地图弹窗依赖脚本（与现有地图入口一致）。
- 搜索：搜索模式原本就忽略类型过滤，因此验证过滤器归类时要清空搜索框或直接看默认列表。
- 静态页 URL 用技能 `action`，不是 No.。例如 No.20 破防是 `/spell/11411/`，`/spell/20/` 会 404。

## 验证证据

### 自动化

| 命令 | 结果 |
| --- | --- |
| `yarn typecheck` | 通过 |
| `yarn build` | 通过；124 个静态详情页、sitemap 125 条 URL、`llms.txt` / `llms-full.txt` 正常生成 |
| `yarn verify:hydration` | 37 项全部通过 |

`dist/llms-full.txt` 示例：

```text
1. [图腾] 学习 5 个技能后可从[乌尔达哈来生回廊]的[异男子嘎希迦]处获得[天青图腾]（Lv.1）
```

### 手工验证

| 场景 | 结果 |
| --- | --- |
| `/?search=破防` | 行内显示图腾图标、兑换文本；1 个地图按钮；预览为「图腾兑换 · 异男子嘎希迦 · 乌尔达哈来生回廊 · 来生回廊 (X:12.5, Y:12.9)」。 |
| 点击破防地图按钮 | 弹窗头部「破防 · 图腾兑换 · 异男子嘎希迦」，副标题地图与坐标正确；无卡片栏；Map 加载成功，无 console error。 |
| 关闭「假面狂欢」过滤 | 破防（Totem）与水炮（Special）一起隐藏；重新开启后恢复。 |
| `/?search=白风` | 白风行有 Totem 与 trail 两条途径，两个地图按钮互不影响。 |
| 开发态 `/spell/11411/` | 徽标「图腾」，兑换文本与 `&map=totem` 链接存在；点击后弹窗正常打开。 |
| 构建产物 `/spell/11411/`（390×844） | 弹窗、地图、关闭按钮均可达；无横向溢出；无 console error。 |
| 构建产物主列表 `/?search=破防` | 图标解析为 `/assets/type_special.7f2db38e.png`，加载正常。 |

## Review 指引

### 建议的 diff 命令

```bash
git diff 39d7f52 --stat
git diff 39d7f52 -- tools/data/spells.json
git diff 39d7f52 -- src/lib/spell.ts src/lib/totem.ts src/components/Method.vue src/lib/mapLink.ts
git diff 39d7f52 -- src/components/SpellList.vue src/components/PartyModal.vue src/icon.ts
git diff 39d7f52 -- tools/pagegen/spell-page-template.js tools/update/update-methods.js tools/oneoff/parse.js
```

如果改动已经提交，把 `39d7f52` 换成对应提交的父提交，或直接用 `git show <commit>`。

> 当前新文件（`src/lib/totem.ts`、`tools/data/totem-exchange.json`、本目录的 `plan.md` / `result.md`）可能还未被 Git 跟踪，`git diff` 不会列出它们。Review 时先看 `git status --short`，或执行 `git add -N` 后再 diff；提交后这些文件会包含在 `git show` 中。

### Review 检查清单

1. **数据迁移**：`tools/data/spells.json` 是否只有 13 处 `type` 由 `special` 变 `totem`；No.1 是否仍为 `special`。
2. **类型**：`SpellType.Totem`、`SpellMethodTotem` 是否加入联合类型；`renderSpellMethod` 是否覆盖。
3. **地图数据**：`totem-exchange.json` 的 `mapKey: 14`、坐标 `12.5, 12.9` 是否与来源一致。
4. **入口**：`Method.vue` 的 Totem 按钮是否只在 `totemMap()` 有值时出现；混合途径技能是否互相影响。
5. **深链**：`mapLink.ts` 的 `map=totem` 分支是否与 `map=quest` / `map=encounter` 隔离。
6. **过滤器**：`SpellList.vue` 与 `PartyModal.vue` 两份 `getFilterKey` 是否都改了；`FilterTypes` 是否保持 6 个键。
7. **静态页**：徽标、文本和 `&map=totem` 链接是否都生成；`dist/llms-full.txt` 是否有 `[图腾]`。
8. **图标**：`icon.ts` 是否映射 `totem → special`；仓库里是否没有重复的 `type_totem.png`。
9. **工具链**：`update-methods.js` 的 `typeMap` / `required` 是否支持 `图腾` / `totem`；`parse.js` 是否只在 Wayward Gaheel Ja 分支输出 totem。

### 容易踩的坑

- **不要重新加一份与 `type_special.png` 字节相同的 `type_totem.png`**：会触发 Vite 资源去重与 SSR hash 不一致，构建在 prerender 阶段失败。
- **搜索模式不做类型过滤**：这是既有行为；验证过滤器归类时要清空搜索。
- **静态页 URL 用 action**：`/spell/<action>/`，不是 `/spell/<no>/`。
- **No.1 不要迁移**：`special` 仍然需要存在，锁定逻辑和「自动习得」文本都依赖它。
- **地图名有子区域后缀**：行内文本写「乌尔达哈来生回廊」，地图记录写「乌尔达哈来生回廊 · 来生回廊」，两者是同一地点的不同粒度。

## 维护指引

- **新增一个图腾技能**：在 `spells.json` 对应技能的 `method` 中增加 `{ "type": "totem", "text": "...", "level": ... }`，不需要填 `map` / `position`；地图入口会自动复用共享记录。
- **兑换地点变化**：只改 `tools/data/totem-exchange.json`，主应用、静态详情页和深链都会跟随。
- **未来某个图腾使用不同兑换地点**：当前模型假设所有 totem 共用一个地点；需要给该途径增加覆盖字段或改成按技能 key 的共享表。
- **重新解析历史源码**：`tools/oneoff/parse.js` 已把 Wayward Gaheel Ja 分支输出为 totem；`Default` 仍为 special。
- **增量 CSV**：`type` 可填 `图腾` 或 `totem`，`text` 必填；地图仍由共享表提供。

## 已知限制 / 本次未做

- 搜索不匹配 `text`，搜索「图腾」不会命中；这是 special 的既有行为，本次未改。
- 没有新增 Totem 专用过滤开关；Totem 完全受 `carnivale` 控制。
- 所有 Totem 共用一个兑换地点，没有逐技能覆盖。
- 类型图标与 special 相同；如需独立图腾图标，按上面「图标」注意事项替换。
