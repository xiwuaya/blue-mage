// Return rows, or map columns to field names for the historical importers.
module.exports = function readCsv(content, fields) {
  const rows = [];
  let row = [], value = '', quoted = false;
  content = content.replace(/^\uFEFF/, '');
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (ch === '"') {
      if (quoted && content[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && ch === ',') {
      row.push(value);
      value = '';
    } else if (!quoted && (ch === '\n' || ch === '\r')) {
      if (ch === '\r' && content[i + 1] === '\n') i++;
      row.push(value);
      rows.push(row);
      row = [];
      value = '';
    } else {
      value += ch;
    }
  }
  if (quoted) throw new Error('CSV 引号未闭合');
  if (row.length || value) rows.push([...row, value]);
  if (!fields) return rows;
  return rows.map(cells => Object.fromEntries(fields.flatMap((field, i) =>
    field ? [[field, cells[i]]] : [])));
};
