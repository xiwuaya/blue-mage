const fs = require('fs');
const readCsv = require('./read-csv');

const spellsPath = './tools/data/spells.json'; 
const csvPath = './tools/data/method_updates.csv';

if (!fs.existsSync(csvPath)) {
  console.log(`未找到增量更新文件 ${csvPath}，跳过更新。`);
  process.exit(0);
}

// 1. 类型中文映射表
const typeMap = {
  '野怪': 'map',
  '大型': 'raid',
  '迷宫': 'dungeon',
  '讨伐': 'trail',
  'fate': 'fate',
  '文本': 'special',
  '图腾': 'totem',
  '寻宝': 'treasure',
  '行会令': 'guildhests',
  '狩猎': 'hunt',
  '假面狂欢': 'carnivale',
  '理符': 'levequests',
  '职业任务': 'jobquest'
};

// 2. 颜色中文映射表
const colorMap = {
  '金': 'yellow',
  '红': 'red',
  '灰': 'grey'
};

const oldFields = ['no', 'operation', 'pos', 'type', 'position', 'rank', 'map', 'name', 'mob', 'level', 'note', 'color', 'status'];
const fields = [...oldFields.slice(0, -1), 'text', 'questNpc', 'questMap', 'questPosition', 'quest', 'questId', 'questMapKey', 'mainScenario', 'status'];
const required = {
  map: ['map', 'mob'], hunt: ['map', 'mob'], levequests: ['map', 'mob'],
  fate: ['map', 'name', 'mob'], special: ['text'], totem: ['text'],
  ...Object.fromEntries(['raid', 'dungeon', 'trail', 'treasure', 'guildhests', 'carnivale', 'jobquest'].map(type => [type, ['name', 'mob']]))
};

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function integer(value, field, min = 1) {
  const number = Number(value);
  check(value && Number.isSafeInteger(number) && number >= min, field + ' 必须是有效整数');
  return number;
}

function point(value, field) {
  const parts = value.split(',').map(v => v.trim());
  check([2, 3].includes(parts.length) && parts.every(v => v && Number.isFinite(Number(v))), field + ' 必须填写 X,Y 或 X,Y,Z');
  return parts.map(Number);
}

const fates = require('../data/fate-spawns.json');
const hunts = require('../data/hunt-spawns.json');

function makeMethod(row) {
  const type = typeMap[row.type] || row.type;
  check(Object.hasOwn(required, type), '未知的途径类型 ' + row.type);
  const method = { type, level: integer(row.level, 'level') };
  for (const field of required[type]) {
    check(row[field], '缺少 ' + field);
    method[field] = row[field];
  }
  if (row.note) method.note = row.note;
  if (row.color) method.color = colorMap[row.color] || row.color;
  if (row.rank) method.rank = row.rank;
  if (row.position) {
    check(['map', 'hunt', 'fate', 'levequests'].includes(type), type + ' 不使用 position');
    method.position = point(row.position, 'position');
  }
  if (type === 'hunt') {
    const spawn = hunts[row.mob];
    check((spawn?.map === row.map && spawn.positions?.length) || method.position,
      '请先在 hunt-spawns.json 登记同名同图的刷新点，或填写单点 position');
  }
  if (type === 'fate') {
    const spawn = fates[row.name];
    check((spawn?.map === row.map && spawn.positions?.length) || method.position,
      '请先在 fate-spawns.json 登记同名同图的刷新点，或填写旧格式单点 position');
  }
  if (row.mainScenario || row.questNpc || row.questMap || row.questPosition || row.quest || row.questId || row.questMapKey) {
    check(row.questNpc && row.questMap && row.questPosition, '任务接取点须同时填写 questNpc、questMap、questPosition');
    const start = { npc: row.questNpc, map: row.questMap, position: point(row.questPosition, 'questPosition') };
    if (row.quest) start.quest = row.quest;
    if (row.questId) start.questId = integer(row.questId, 'questId');
    if (row.questMapKey) start.mapKey = integer(row.questMapKey, 'questMapKey');
    if (row.mainScenario) {
      check(['true', 'false'].includes(row.mainScenario), 'mainScenario 须为 true 或 false');
      if (row.mainScenario === 'true') start.mainScenario = true;
    }
    method.questStart = start;
  }
  return method;
}

const csv = fs.readFileSync(csvPath, 'utf8');
const rows = readCsv(csv).filter(cells => cells.some(value => value.trim()));
// Older headerless instructions always used the original column order.
const columns = rows[0]?.includes('operation') ? rows.shift() : oldFields;
check(columns.includes('no') && columns.includes('operation') &&
  columns.every(key => fields.includes(key)) && new Set(columns).size === columns.length,
  'CSV 表头缺失、重复或含未知列');
const spells = JSON.parse(fs.readFileSync(spellsPath, 'utf8'));
let changed = false;
const updates = rows.map((cells, index) => {
  check(cells.length <= columns.length, '第 ' + (index + 2) + ' 行列数超出表头，请用双引号包住坐标');
  const row = Object.fromEntries(columns.map((key, i) => [key, cells[i]?.trim() || '']));
  if (row.status?.startsWith('成功：')) return row;
  try {
    const no = integer(row.no, 'no');
    const spell = spells.find(s => Number(s.no) === no);
    check(spell, '未找到技能 #' + no);
    const pos = integer(row.pos || '0', 'pos', 0);
    if (row.operation === '+') {
      check(pos <= spell.method.length, '插入位置越界');
      spell.method.splice(pos, 0, makeMethod(row));
    } else {
      check(row.operation === '-', 'operation 须为 + 或 -');
      const indexToDelete = Math.max(0, pos - 1);
      check(indexToDelete < spell.method.length, '删除位置越界');
      spell.method.splice(indexToDelete, 1);
    }
    changed = true;
    row.status = '成功：' + (row.operation === '+' ? '已插入' : '已删除');
  } catch (err) {
    row.status = '失败：' + err.message;
    console.error('第 ' + (index + 2) + ' 行 ' + row.status);
    process.exitCode = 1;
  }
  return row;
});
function escapeCell(value = '') {
  return /[",\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
}
const result = [fields.join(','), ...updates.map(row => fields.map(key => escapeCell(row[key])).join(','))].join('\n');
if (changed) fs.writeFileSync(spellsPath, JSON.stringify(spells, null, 2));
if (csv !== result) fs.writeFileSync(csvPath, result);
