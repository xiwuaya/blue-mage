# 图腾分类与兑换地点地图 · 计划

日期：2026-12-12
状态：已按此计划实施（交付细节见 `result.md`）

## 背景与目标

`tools/data/spells.json` 原有 14 条 `type: "special"` 途径：

- No.1「水炮」的 `text` 是「自动习得」，是唯一的自动习得途径。
- 其余 13 条都是「天青图腾」兑换：学习技能数、通关假面狂欢数或等级达标后，从乌尔达哈来生回廊的异男子嘎希迦处获得天青图腾。

这 13 条兑换地点完全相同，但 `special` 类型不携带地图。目标是：

1. 新增 `totem` 分类，迁入 13 条兑换途径；No.1 保留 `special`。
2. 为 Totem 途径增加「图腾兑换」地图入口，显示共享的兑换地点。
3. 过滤器仍把 Totem 归到 `carnivale`，不新增过滤开关。
4. 主页与静态详情页共用同一套地图组件和链接解析。

## 数据来源

- 英文 `tools/data/spells.csv` 的 Wayward Gaheel Ja 行：`Ul'dah — Steps of Thal (x12.5,y12.9)`。
- `tools/data/duty-unlocks.json` 中同一地图写作「乌尔达哈来生回廊 · 来生回廊」，`mapKey: 14`。
- 因此共享兑换地点为：NPC 异男子嘎希迦、天青图腾、地图「乌尔达哈来生回廊 · 来生回廊」、坐标 X:12.5, Y:12.9。

## 设计决策

| 决策点 | 结论 |
| --- | --- |
| 内部类型 | `SpellType.Totem = "totem"` |
| 展示名称 | 中文「图腾」；地图入口文案「图腾兑换」 |
| 迁移范围 | 13 条天青图腾兑换途径；No.1「水炮」保留 `special` |
| 兑换地点 | 新建共享表 `tools/data/totem-exchange.json`，13 条共用 |
| 地图入口 | 复用现有 `MapButton` + `MapModal`，不新建地图组件 |
| 过滤器 | `getFilterKey` 把 `totem` 归到 `carnivale` |
| 类型图标 | 复用 special 图标；通过 `typeIcon()` 映射，不复制相同字节的文件 |
| 静态详情页 | 增加「图腾」徽标、文本和 `&map=totem` 链接 |
| 搜索 | 不把 `text` 加入搜索关键词，保持与 special 一致 |

## 实现方案

### 1. 共享兑换地点

新建 `tools/data/totem-exchange.json`：

```json
{
  "npc": "异男子嘎希迦",
  "item": "天青图腾",
  "map": "乌尔达哈来生回廊 · 来生回廊",
  "mapKey": 14,
  "position": [12.5, 12.9]
}
```

### 2. 迁移 `spells.json`

用脚本遍历 `spells.json`，把 `type === "special"` 且 `text` 包含「天青图腾」的 13 条途径改为 `totem`，保持 2 空格缩进和键顺序；No.1 不动。提交前确认 diff 只有 13 处 `type`。

### 3. 类型与渲染

- `src/lib/spell.ts`：增加 `SpellType.Totem`、`SpellMethodTotem`、联合类型和 `renderSpellMethod` 分支。
- `questMap` / `encounterMap` 不改：Totem 没有 `name`/`map`，自然返回 `undefined`。

### 4. 兑换地图

新建 `src/lib/totem.ts`，把共享记录转换为现有 `MethodMapTarget`：

```ts
totemMap(method) => {
  label: `图腾兑换 · ${exchange.npc}`,
  map: exchange.map,
  mapKey: exchange.mapKey,
  positions: [exchange.position]
}
```

### 5. 入口与深链

- `src/components/Method.vue`：Totem 行增加 `MapButton`，点击后走现有 `openMap` 事件链。
- `src/lib/mapLink.ts`：增加 `map === "totem"` 分支，静态页和主应用共用。
- 静态页链接格式：`?action=<action>&method=<index>&map=totem`。

### 6. 过滤器

- `src/components/SpellList.vue` 和 `src/components/PartyModal.vue` 的 `getFilterKey` 都把 `totem` 与 `special` 一起返回 `carnivale`。
- `FilterTypes` / `TypeFilter` 不变，不增加第七个过滤图标。

### 7. 静态详情页与 llms

- `tools/pagegen/spell-page-template.js`：
  - `TYPE_LABELS` 增加 `totem: "图腾"`。
  - `methodText` 的 special/totem 都返回 `m.text`。
  - `methodMapLinks` 为 Totem 输出 `&map=totem` 链接。
- `generate-spell-pages.js` 的 `llms-full.txt` 自动带出 `[图腾]` 标签。

### 8. 类型图标

复用 `type_special.png`，在 `src/icon.ts` 中把 `totem` 映射为 `special`。不复制 `type_totem.png`：两个文件字节相同时 Vite 会把它们去重成同一份产物，SSR 预渲染却会引用带 `totem` 名字的 hash，导致构建失败。

### 9. 工具链与文档

- `tools/update/update-methods.js`：`typeMap` 增加 `'图腾': 'totem'`，`required` 增加 `totem: ['text']`。
- `tools/oneoff/parse.js`：Wayward Gaheel Ja 分支输出 `type: 'totem'`；`Default` 仍为 `special`。
- `tools/README.md`：补充图腾兑换地点与 CSV 类型说明。
- `CONTEXT.md`：增加「图腾途径」术语。

## 边界情况

- No.1「水炮」保留 `special`，没有图腾地图按钮。
- 白风（No.13）、死亡宣告（No.42）、力场（No.117）同时有 totem 和其他途径；Totem 行单独显示地图按钮。
- 关闭 carnivale 时 Totem 与 Special 一起隐藏；开启时一起显示。
- `&map=totem` 指向非 Totem 途径时 `totemMap` 返回 `undefined`，链接不打开。
- 静态页禁用 JS 时兑换文字仍可见；地图弹窗与现有地图入口一样依赖脚本。
- 搜索模式原本就忽略类型过滤；验证过滤器归类时需要清空搜索框或直接使用默认列表。

## 验证计划

1. 数据统计：`special` 只剩 No.1；`totem` 共 13 条且都有 `text`。
2. `yarn typecheck`。
3. `yarn dev`：检查破防（纯 Totem）、白风（混合途径）、地图头部与坐标、过滤器开关、图标。
4. 静态页 `/spell/11411/`：徽标「图腾」、兑换文本、`&map=totem` 链接与地图弹窗。
5. 390×844 与 1280×800 检查布局。
6. `yarn build`、`yarn verify:hydration`；抽查 `dist/llms-full.txt`。

## 不做的事

- 不新增过滤器开关或修改 `FilterTypes`。
- 不改动 No.1 的锁定逻辑与自动习得行为。
- 不把兑换文本加入搜索关键词。
- 不新写地图组件，只复用现有 `MapButton` / `MapModal`。
