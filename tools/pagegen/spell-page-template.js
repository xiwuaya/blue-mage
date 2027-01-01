// 技能详情页 HTML 模板 —— 纯函数模块，不落盘、不读构建产物。
//
// 两个消费方：
//   1. tools/pagegen/generate-spell-pages.js —— 构建期写 dist/spell/<id>/index.html
//      （resolveIcon 反查 dist/assets 里带 content hash 的文件名）；
//   2. vite.config.ts 的 spellPagesInDev 中间件 —— yarn dev 下按需渲染，
//      因为构建产物在 dev 服务器里不存在，点击「详情页」会被 SPA fallback
//      兜回壳页（resolveIcon 直接指 /src/ 源文件路径）。
//
// 途经文本的渲染格式与 src/lib/spell.ts 的 renderSpellMethod 保持一致 ——
// 那边是唯一事实来源，改动渲染格式时两处要一起改。

const fs = require("fs");
const path = require("path");

// 与 Method.vue 的 colorAliasMap 一致（缺省白色）
const COLOR_ALIAS = {
  red: "#ca3a3a",
  blue: "#0000ff",
  green: "#00ff00",
  yellow: "#ffff00",
  grey: "#666",
};

// 类型徽标文案。以 tools/update/update-methods.js 的 typeMap（CSV 中文列）为基准，
// fate / special 补常用叫法。
const TYPE_LABELS = {
  map: "野怪",
  raid: "大型任务",
  dungeon: "迷宫",
  trail: "讨伐战",
  fate: "危命任务",
  special: "特殊",
  totem: "图腾",
  treasure: "寻宝",
  guildhests: "行会令",
  hunt: "怪物狩猎",
  carnivale: "假面狂欢",
  levequests: "理符任务",
  jobquest: "职业任务",
};

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}

// 与 update-date.js 相同的北京时间偏移（避免 UTC 差一天）
function beijingToday() {
  const now = new Date(new Date().getTime() + 8 * 60 * 60 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${now.getUTCFullYear()}-${p(now.getUTCMonth() + 1)}-${p(now.getUTCDate())}`;
}

function truncate(s, max) {
  return s.length > max ? s.slice(0, max) + "…" : s;
}

function methodText(m) {
  switch (m.type) {
    case "map":
    case "hunt":
    case "levequests": {
      const pos = m.position;
      const posText =
        pos && pos.length
          ? typeof pos === "string"
            ? `(${pos})`
            : `(x:${pos[0]}, y:${pos[1]}${pos[2] ? `, z:${pos[2]}` : ""})`
          : "";
      return `${m.map} ${m.rank ? `[${m.rank}]` : ""}${posText} - ${m.mob}`;
    }
    case "raid":
    case "dungeon":
    case "trail":
    case "treasure":
    case "guildhests":
    case "carnivale":
    case "jobquest":
      return `${m.name} - ${m.mob}`;
    case "fate":
      return `${m.map} - ${m.name} - ${m.mob}`;
    case "special":
    case "totem":
      return `${m.text}`;
    default:
      return m.name || m.map || m.text || "";
  }
}

// 途径的「地点短语」（meta description / llms 索引用）
function methodLocation(m) {
  return m.name || m.map || m.text || "";
}

function methodColor(m) {
  if (!m.color) return "#ffffff";
  return COLOR_ALIAS[m.color.toLowerCase()] || m.color;
}

const dutyUnlocks = require("../data/duty-unlocks.json");
const questFlows = require("../data/quest-flows.json");
const totemExchange = require("../data/totem-exchange.json");

// 角色/前置判定与 src/lib/questFlow.ts 的 questFlowSteps 重复，
// 修改时两处要保持一致（同 methodText 与 renderSpellMethod 的既有约定）。
function questFlowDetails(pickup, url) {
  const steps = !pickup?.mainScenario && questFlows.flows[pickup?.questId];
  if (!steps) return "";
  const nodes = questFlows.nodes;
  const alternatives = new Set(steps.flatMap(id => nodes[id].join === "any" ? nodes[id].parents : []));
  const firstSideId = steps.find(id => {
    const q = nodes[id];
    return id !== steps[steps.length - 1] && !q.main
      && !alternatives.has(id) && q.parents.length;
  });
  const items = steps.map(id => {
    const q = nodes[id];
    const role = id === steps[steps.length - 1] ? "副本解锁任务" : q.main ? "主线进度要求" :
      alternatives.has(id) ? "备选前置" : id === firstSideId ? "支线任务开端" :
      q.parents.length ? "支线任务" : "从这里开始";
    const condition = q.parents.length > 1 ? `<div>${q.join === "any" ? "完成其一" : "均需完成"}：${q.parents.map(p => `第${steps.indexOf(p) + 1}步「${esc(nodes[p].name)}」`).join("、")}</div>` : "";
    const map = q.position ? `<a data-detail-map aria-haspopup="dialog" href="${esc(url)}&amp;questStep=${id}">${esc(q.map)} (X:${esc(q.position[0])}, Y:${esc(q.position[1])})</a>` : "";
    return `<li><small>${role}</small> 任务名称：${esc(q.name)}${steps.length === 1 ? "<div>无前置任务</div>" : ""}${condition}<div>开始NPC：${esc(q.npc || "资料待补充")}</div>${map}</li>`;
  });
  return `<details class="quest-flow"><summary>解锁流程</summary><ol>${items.join("")}</ol></details>`;
}

const fateSpawns = require("../data/fate-spawns.json");
const huntSpawns = require("../data/hunt-spawns.json");

function methodMapLinks(method, url) {
  const links = [];
  const pickup = method.questStart || dutyUnlocks[method.name?.trim()];
  if (pickup) {
    const purpose = method.questStart || pickup.quest ? "任务接取" : "对话解锁";
    const label = [purpose, pickup.quest, pickup.npc, pickup.map].filter(Boolean).join(" · ");
    links.push(`<a data-detail-map aria-haspopup="dialog" href="${esc(url)}&amp;map=quest">${esc(label)} (X:${esc(pickup.position[0])}, Y:${esc(pickup.position[1])})</a>`);
  }
  if (method.type === "map" && method.position?.length >= 2) {
    links.push(`<a data-detail-map aria-haspopup="dialog" href="${esc(url)}&amp;map=encounter">查看野怪位置</a>`);
  }
  if (method.type === "hunt" || method.type === "fate") {
    const spawn = method.type === "fate" ? fateSpawns[method.name] : huntSpawns[method.mob];
    const count = spawn && spawn.map === method.map ? spawn.positions.length : method.position?.length >= 2 ? 1 : 0;
    if (count) links.push(`<a data-detail-map aria-haspopup="dialog" href="${esc(url)}&amp;map=encounter">查看刷新点（${count}）</a>`);
  }
  if (method.type === "totem") {
    links.push(`<a data-detail-map aria-haspopup="dialog" href="${esc(url)}&amp;map=totem">图腾兑换 · ${esc(totemExchange.npc)} · ${esc(totemExchange.map)} (X:${esc(totemExchange.position[0])}, Y:${esc(totemExchange.position[1])})</a>`);
  }
  return links.join(" ") + questFlowDetails(pickup, url);
}

const spellbook = require("../data/spellbook.json").descriptions;
const archive = require("../data/spell-history.json");
const summaries = require("../data/spell-history-summaries.json");
const notes51 = "https://na.finalfantasyxiv.com/lodestone/topics/detail/3a23a8ba13b2c4152681ec4fa5716915b851002f";

function renderHistory(action) {
  const entries = archive.spells[action];
  if (!entries?.length) return "";
  const rows = [...entries].reverse().map(({ from, to, parts }) => {
    const confirmed = action === 11385 && to === "5.1";
    const version = confirmed ? to : `最早见于 ${to}`;
    const summary = summaries[action]?.[to] || "描述文本变更";
    function compare(side) {
      return parts.map(p => {
        if (typeof p === "string") return esc(p);
        return p[side] ? `<mark>${esc(p[side])}</mark>` : "";
      }).join("");
    }
    function snapshot(patch) {
      const url = `https://github.com/thewakingsands/ffxiv-datamining-cn/blob/${archive.versions[patch]}/ActionTransient.csv`;
      return `<a href="${url}">国服 ${esc(patch)} 快照</a>`;
    }
    const type = confirmed ? "技能效果调整" : "描述文本变更";
    const html = `<li><strong>${esc(version)}</strong> · ${type}
      <p>${esc(summary)}</p>
      <div class="history-comparison">
        <div><p>改动前 · ${esc(from)}</p><div class="old wording">${compare(0)}</div></div>
        <div><p>改动后 · ${esc(to)}</p><div class="wording">${compare(1)}</div></div>
      </div>
      <p class="sources">${snapshot(from)} · ${snapshot(to)}${confirmed ? ` · <a href="${notes51}">官方更新笔记</a>` : ""}</p></li>`;
    return {html, version, summary};
  });
  return `<details class="history"><summary><strong>历史变更（${rows.length} 条）</strong>
    <span>${esc(rows[0].version)} · ${esc(rows[0].summary)}</span></summary>
    <ol>${rows.map(r => r.html).join("")}</ol></details>`;
}

const PAGE_CSS = `
:root {
  color-scheme: dark;
  --gold: #ffbe31;
  --muted: #c2beba;
  --panel: #313131;
  --edge: #484541;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: #252525;
  color: #faf8f4;
  font-family: "Avenir", Helvetica, Arial, sans-serif;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
main, .crumbs { max-width: 80rem; margin-inline: auto; padding-inline: clamp(12px, 3vw, 40px); }
main { padding-bottom: 32px; }
a, h2, .history > summary strong { color: var(--gold); }
a { text-underline-offset: .2em; }
a:focus-visible, summary:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
.crumbs { padding-top: 8px; font-size: .85rem; color: var(--muted); }
.crumbs a, .method a, footer a, .sources a { display: inline-block; padding-block: 8px; }
.head { display: flex; align-items: center; gap: 14px; padding-block: 14px 22px; }
.icon { width: clamp(48px, 6vw, 64px); height: auto; border-radius: 6px; flex: none; }
h1 { margin: 0; font-size: clamp(1.45rem, 3vw, 2.2rem); line-height: 1.2; }
.facts { margin: 6px 0 0; font-size: .9rem; color: var(--muted); }
.overview, .spell-info, .methods { display: grid; gap: 12px; }
.panel, .history {
  min-width: 0;
  padding: clamp(14px, 2vw, 24px);
  background: var(--panel);
  border: 1px solid var(--edge);
  border-radius: 10px;
}
h2 { margin: 0 0 12px; font-size: 1.1rem; }
.spell-info { min-width: 0; align-content: start; }
.spell-info p { margin: 0; }
.spellbook p { white-space: pre-line; }
#detail-map-dialog { width: min(900px, calc(100% - 24px)); max-height: calc(100% - 24px); padding: 0; border: 1px solid var(--edge); border-radius: 8px; background: var(--panel); color: inherit; }
#detail-map-dialog::backdrop { background: rgb(0 0 0 / 65%); }
html:has(#detail-map-dialog[open]) { overflow: hidden; }
#detail-map-dialog .map-modal { width: 100%; position: relative; }
#detail-map-dialog .close-btn { position: absolute; top: 6px; right: 8px; cursor: pointer; font-size: 1.25rem; }
.map-status { padding: 1rem; }
.quest-flow summary { cursor: pointer; color: #ffce77; padding-block: 6px; }
.quest-flow ol { padding-left: 1.5rem; }
.quest-flow li { margin-block: .7rem; }
.methods { list-style: none; margin: 0; padding: 0; }
.method { min-width: 0; padding: 12px 14px; background: #282828; border-radius: 6px; }
.badge { display: table; color: var(--muted); font-size: .78rem; margin-bottom: 4px; }
.method a { display: block; width: fit-content; max-width: 100%; font-size: .9rem; }
sup { white-space: nowrap; }
.note { margin: 6px 0 0; color: var(--muted); font-size: .9rem; }
.history { margin-top: 12px; padding-block: 4px; }
.history summary { cursor: pointer; padding-block: 10px; }
.history > summary span { margin-inline-start: .5em; color: var(--muted); font-size: .9rem; }
.history ol { list-style: none; padding: 0; }
.history li { border-left: 2px solid #666; padding-inline: 12px; margin-block: 18px; }
.history p { margin: 4px 0; }
.history-comparison {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
  gap: 12px;
}
.sources { font-size: .85rem; }
.wording { white-space: pre-wrap; background: #202020; padding: 8px 12px; }
.wording mark { color: #efffd9; background: #355138; }
.old mark { color: #ffe6dd; background: #633e38; }
.pager { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 20px; }
.pager a { display: flex; align-items: center; min-height: 44px; padding: 8px 12px; border: 1px solid var(--edge); border-radius: 6px; }
.pager [rel="next"] { justify-content: flex-end; text-align: end; }
footer { border-top: 1px solid var(--edge); margin-top: 20px; font-size: .9rem; }
.meta { color: var(--muted); font-size: .8rem; }
@media (min-width: 56rem) {
  .overview { grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); align-items: start; gap: 18px; }
  .methods { grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); }
}
@media (max-width: 35rem) {
  .history > summary span { display: block; margin-inline-start: 1.1em; }
  .method a, .sources a { padding-block: 11px; }
}
`;

/**
 * 渲染一个技能详情页的完整 HTML。
 *
 * @param {object} opts
 * @param {object} opts.spell         tools/data/spells.json 里的一条
 * @param {string} [opts.descriptionHtml]
 *     官方效果描述的 HTML 版本（tools/data/descriptions.json 的 html 字段，
 *     由 API 的 Description@as(html) 变换生成：内联颜色 span + <br>，
 *     全量数据只含 span/br 两种标签）。与 kit-tooltip 一样按可信内容
 *     直接注入，不做转义 —— 转义会失去着色效果。
 * @param {string} [opts.origin]      绝对地址 origin（如 https://bluemagic.badend.cn），
 *                                    dev 传空串，canonical / og 退化为相对路径
 * @param {string} [opts.base]        部署 base，恒以 / 结尾（"/" 或 "/blue-mage/"）
 * @param {object|null} [opts.prev]   上一篇（按 no 排序）
 * @param {object|null} [opts.next]   下一篇
 * @param {(iconName: string) => string} opts.resolveIcon
 *     把 spells.json 里的图标文件名（072237.png）解析成可访问的 URL。
 *     构建期反查 dist/assets 的 hash 文件名；dev 指向 /src/ 源文件。
 * @param {string} [opts.buildDate]   页脚展示的构建日期
 */
function renderSpellPage({
  spell,
  descriptionHtml = "",
  origin = "",
  base = "/",
  prev = null,
  next = null,
  resolveIcon,
  mapScript,
  buildDate = beijingToday(),
}) {
  if (typeof resolveIcon !== "function") {
    throw new Error("renderSpellPage 需要 resolveIcon 函数（构建期与 dev 的图标解析方式不同）。");
  }

  const urlPath = `${base}spell/${spell.action}/`;
  const absUrl = `${origin}${urlPath}`;
  const locationList = [...new Set(spell.method.map(methodLocation).filter(Boolean))];
  const metaDesc = truncate(
    `${spell.spell}（No.${spell.no}，Lv.${spell.level}，${spell.patch} 版本）的获取途径共 ` +
      `${spell.method.length} 条：${locationList.slice(0, 3).join("、")}。含掉落怪物、等级与打法备注。`,
    155
  );
  const title = `${spell.spell} - FF14青魔法获取途径与学习地点`;

  const answerText =
    `${spell.spell}（No.${spell.no}，Lv.${spell.level}）是最终幻想14青魔法师技能，共 ${spell.method.length} 条获取途径：\n` +
    spell.method
      .map((m, i) => {
        const label = TYPE_LABELS[m.type] || m.type;
        const lv = m.level ? `（Lv.${m.level}）` : "";
        const note = m.note ? ` 备注：${m.note}` : "";
        return `${i + 1}. [${label}] ${methodText(m)}${lv}${note}`;
      })
      .join("\n");

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "青魔法来源查询",
            item: `${origin}${base}`,
          },
          { "@type": "ListItem", position: 2, name: spell.spell, item: absUrl },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: `FF14 ${spell.spell}怎么学？有哪些获取途径？`,
            acceptedAnswer: { "@type": "Answer", text: answerText },
          },
        ],
      },
    ],
  };

  const iconUrl = resolveIcon(spell.icon_book);
  const iconSrcset = `${iconUrl} 1x, ${resolveIcon(spell.icon_book_hr1)} 2x`;

  const methodsHtml = spell.method
    .map(
      (m, index) => `
      <li class="method">
        <span class="badge">${esc(TYPE_LABELS[m.type] || m.type)}</span>
        <span style="color:${esc(methodColor(m))}">${esc(methodText(m))} <sup>Lv.${esc(m.level ?? "")}</sup></span>
        ${methodMapLinks(m, `${base}?search=${encodeURIComponent(spell.spell)}&action=${spell.action}&method=${index}`)}
        ${m.note ? `<p class="note">${esc(m.note)}</p>` : ""}
      </li>`
    )
    .join("");

  const bookText = spellbook[spell.action];
  if (!bookText) throw new Error(`No.${spell.no} ${spell.spell} 缺少青魔法书描述，请运行 import-spellbook.py。`);

  const descHtml = descriptionHtml
    ? `<section class="panel effect"><h2>效果</h2><p>${descriptionHtml}</p></section>`
    : "";

  const pager = `
    <nav class="pager" aria-label="相邻技能">
      ${prev ? `<a href="${base}spell/${prev.action}/" rel="prev">« No.${esc(prev.no)} ${esc(prev.spell)}</a>` : "<span></span>"}
      ${next ? `<a href="${base}spell/${next.action}/" rel="next">No.${esc(next.no)} ${esc(next.spell)} »</a>` : "<span></span>"}
    </nav>`;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(metaDesc)}">
<link rel="canonical" href="${esc(absUrl)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="青魔法来源查询">
<meta property="og:locale" content="zh_CN">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(metaDesc)}">
<meta property="og:url" content="${esc(absUrl)}">
<meta property="og:image" content="${origin}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(metaDesc)}">
<meta name="twitter:image" content="${origin}/og-image.png">
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
<script defer src="https://stats-js.badend.cn/script.js" data-website-id="cc892898-1957-4da4-8db1-8ac4319824a3" data-host-url="https://stats-api.badend.cn"></script>
<style>${PAGE_CSS}</style>
</head>
<body>
<nav class="crumbs" aria-label="面包屑"><a href="${base}">首页</a> › <a href="${base}">青魔法一览</a> › ${esc(spell.spell)}</nav>
<main>
<header class="head">
  <img class="icon" src="${iconUrl}" srcset="${iconSrcset}" alt="${esc(spell.spell)}图标" width="64" height="64">
  <div>
    <h1>${esc(spell.spell)}</h1>
    <p class="facts">No.${esc(spell.no)} · Lv.${esc(spell.level)} · ${esc(spell.patch)} 版本 · 最终幻想14 青魔法师技能</p>
  </div>
</header>
<div class="overview">
<div class="spell-info">
${descHtml}
<section class="panel spellbook"><h2>背景与风味描述</h2><p>${esc(bookText)}</p></section>
</div>
<section class="panel">
<h2>获取途径（${spell.method.length} 条）</h2>
<ol class="methods">${methodsHtml}
</ol>
</section>
</div>
${renderHistory(spell.action)}
${pager}
<footer>
<p><a href="${base}?search=${encodeURIComponent(spell.spell)}">在查询工具中打开「${esc(spell.spell)}」</a>（可按副本 / 地图筛选，标记学习进度）</p>
<p class="meta">青魔法来源查询 · 构建于 ${esc(buildDate)} · 游戏数据来源：最终幻想14</p>
</footer>
</main>
${mapScript && methodsHtml.includes("data-detail-map") ? `<dialog id="detail-map-dialog" aria-label="技能获取地点地图">
  <div class="map-status"><span role="status">地图加载中…</span> <button type="button" autofocus>关闭</button></div>
  <div class="map-host"></div>
</dialog>
<script type="module" src="${esc(mapScript)}"></script>` : ""}
</body>
</html>
`;
}

// dev 中间件用：按 action id 找技能、取描述、算上/下一篇，
// 与 generate-spell-pages.js 的 main() 保持同一套取数逻辑。
function loadSpellContext(actionId) {
  const spellsPath = path.resolve(__dirname, "../data/spells.json");
  const descriptionsPath = path.resolve(__dirname, "../data/descriptions.json");
  const spells = JSON.parse(fs.readFileSync(spellsPath, "utf-8"));
  const descriptions = fs.existsSync(descriptionsPath)
    ? JSON.parse(fs.readFileSync(descriptionsPath, "utf-8"))
    : {};
  const sorted = [...spells].sort((a, b) => Number(a.no) - Number(b.no));
  const index = sorted.findIndex((s) => String(s.action) === String(actionId));
  if (index < 0) return null;
  const descEntry = descriptions[sorted[index].action];
  return {
    spell: sorted[index],
    descriptionHtml: (descEntry && descEntry.html) || "",
    prev: sorted[index - 1] || null,
    next: sorted[index + 1] || null,
  };
}

module.exports = {
  COLOR_ALIAS,
  TYPE_LABELS,
  esc,
  beijingToday,
  methodText,
  methodLocation,
  renderSpellPage,
  loadSpellContext,
};
