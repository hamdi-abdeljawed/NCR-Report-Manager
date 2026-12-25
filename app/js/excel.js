const STATUSES = ['Open', 'On-going', 'Closed'];
const STATUS_COLOR = { Open: '#e5484d', 'On-going': '#f59e0b', Closed: '#22a06b' };
const STATUS_FILL = { Open: 'FFF8D7DA', 'On-going': 'FFFFE5B4', Closed: 'FFD4EDDA' };
const FIELDS = { product: 'B', equip: 'C', wo: 'D', project: 'E', problem: 'G', action: 'H', valid: 'I', comment: 'J' };
const MAX_LINES = 21;
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const newId = () => crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
const blankLine = () => ({ id: newId(), product: '', equip: '', wo: '', project: '', problem: '', action: '', valid: '', comment: '', status: 'Open', photos: [] });

const templateBuffer = () => Uint8Array.from(atob(TPL_B64), c => c.charCodeAt(0)).buffer;

function cellText(cell) {
  let v = cell.value;
  if (v?.richText) v = v.richText.map(t => t.text).join('');
  else if (v?.result !== undefined) v = v.result;
  else if (v?.text !== undefined) v = v.text;
  if (v instanceof Date) return v.toLocaleDateString('en-GB', { timeZone: 'UTC' });
  return v == null ? '' : String(v);
}

async function loadLists() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(templateBuffer());
  const info = wb.getWorksheet('Info');
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return {
    products: range(2, 8).map(r => [cellText(info.getCell('A' + r)), cellText(info.getCell('B' + r))]).filter(p => p[0]),
    equipments: range(2, 25).map(r => cellText(info.getCell('C' + r))).filter(Boolean)
  };
}

function rowHeight(ws, line) {
  const textLines = (text, col) => text.split('\n').reduce((n, s) => n + Math.max(1, Math.ceil(s.length / (ws.getColumn(col).width * .95))), 0);
  const tallest = Math.max(...Object.entries(FIELDS).map(([k, col]) => textLines(line[k], col)));
  return Math.min(409, Math.max(line.height || (line.photos.length ? 168 : 90), tallest * 16 + 16));
}

function placePhotos(wb, ws, row, photos) {
  const cellW = ws.getColumn(6).width * 7 + 5, cellH = ws.getRow(row).height * 4 / 3, n = photos.length;
  let best = null;
  for (let cols = 1; cols <= n; cols++) {
    const w = cellW / cols, h = cellH / Math.ceil(n / cols);
    const scales = photos.map(p => Math.min((w - 8) / p.w, (h - 8) / p.h));
    const area = scales.reduce((sum, s, i) => sum + s * s * photos[i].w * photos[i].h, 0);
    if (!best || area > best.area) best = { area, cols, w, h, scales };
  }
  photos.forEach((p, i) => {
    const width = p.w * best.scales[i], height = p.h * best.scales[i];
    const x = (i % best.cols) * best.w + (best.w - width) / 2;
    const y = Math.floor(i / best.cols) * best.h + (best.h - height) / 2;
    ws.addImage(wb.addImage({ buffer: p.buf, extension: p.ext }), {
      tl: { nativeCol: 5, nativeColOff: Math.round(x * 9525), nativeRow: row - 1, nativeRowOff: Math.round(y * 9525) },
      ext: { width, height }, editAs: 'oneCell'
    });
  });
}

async function buildReport(report) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(templateBuffer());
  const ws = wb.getWorksheet('NCR');
  wb.getWorksheet('Info').conditionalFormattings = [];
  const first = ws.getImages()[0], logo = first && wb.getImage(+first.imageId);
  ws._media = [];
  if (logo) ws.addImage(wb.addImage({ buffer: logo.buffer, extension: logo.extension }),
    { tl: { nativeCol: 0, nativeColOff: 275860, nativeRow: 0, nativeRowOff: 131970 }, ext: { width: 343, height: 82 }, editAs: 'oneCell' });
  const copyStyle = (from, to) => { ws.getCell(to).style = JSON.parse(JSON.stringify(ws.getCell(from).style)); };
  ws.getColumn(11).width = 14;
  copyStyle('J5', 'K5');
  ws.getCell('K5').value = 'Status';
  ws.pageSetup.printArea = 'A1:K26';
  ws.pageSetup.scale = 45;
  ws.getCell('F3').value = report.tech || null;
  ws.getCell('H3').value = report.num || null;
  for (let i = 0; i < MAX_LINES; i++) {
    const r = 6 + i, line = report.lines[i];
    ws.getCell('A' + r).value = line ? i + 1 : null;
    copyStyle('J' + r, 'K' + r);
    const status = ws.getCell('K' + r);
    status.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: line ? STATUS_FILL[line.status] : 'FFFFFFFF' } };
    status.dataValidation = { type: 'list', allowBlank: true, formulae: [`"${STATUSES.join(',')}"`] };
    ws.getCell('B' + r).dataValidation = { type: 'list', allowBlank: true, formulae: ['Info!$A$2:$A$8'] };
    ws.getCell('C' + r).dataValidation = { type: 'list', allowBlank: true, formulae: ['Info!$C$2:$C$25'] };
    if (!line) continue;
    status.value = line.status;
    for (const [key, col] of Object.entries(FIELDS)) ws.getCell(col + r).value = line[key] || null;
    ws.getRow(r).height = rowHeight(ws, line);
    for (const p of line.photos) if (!p.w) Object.assign(p, await imageSize(p));
    if (line.photos.length) placePhotos(wb, ws, r, line.photos);
  }
  return wb.xlsx.writeBuffer();
}

async function imageSize(photo) {
  const bmp = await createImageBitmap(new Blob([photo.buf]));
  return { w: bmp.width, h: bmp.height };
}

async function parseReport(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.getWorksheet('NCR') || wb.worksheets[0];
  if (!ws || !/item/i.test(cellText(ws.getCell('A5')))) throw new Error('not an NCR report');
  const hasStatus = /status/i.test(cellText(ws.getCell('K5')));
  const images = {};
  for (const img of ws.getImages()) {
    const row = Math.floor(img.range.tl.nativeRow) + 1;
    if (row < 6) continue;
    const media = wb.getImage(+img.imageId);
    const ext = media.extension === 'jpg' ? 'jpeg' : media.extension;
    if (!['jpeg', 'png', 'gif'].includes(ext)) continue;
    (images[row] ||= []).push({ buf: new Uint8Array(media.buffer), ext, order: img.range.tl.row * 1000 + img.range.tl.col });
  }
  const lines = [];
  for (let r = 6; r < 6 + MAX_LINES; r++) {
    const line = blankLine();
    for (const [key, col] of Object.entries(FIELDS)) line[key] = cellText(ws.getCell(col + r)).trim();
    const photos = (images[r] || []).sort((a, b) => a.order - b.order);
    if (!photos.length && !Object.keys(FIELDS).some(k => line[k])) continue;
    for (const { buf, ext } of photos) line.photos.push({ buf, ext, ...await imageSize({ buf }).catch(() => ({ w: 400, h: 300 })) });
    const status = hasStatus ? cellText(ws.getCell('K' + r)).trim() : '';
    line.status = STATUSES.includes(status) ? status : line.valid ? 'Closed' : 'Open';
    line.height = ws.getRow(r).height;
    lines.push(line);
  }
  return { tech: cellText(ws.getCell('F3')).trim(), num: cellText(ws.getCell('H3')).trim(), lines };
}

function chartImage(title, data) {
  const cv = document.createElement('canvas');
  const W = cv.width = 760, H = cv.height = 340, g = cv.getContext('2d');
  const total = v => v.reduce((a, b) => a + b, 0);
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#111'; g.font = 'bold 15px sans-serif'; g.fillText(title, 12, 22);
  const max = Math.max(1, ...data.map(d => total(d[1]))), step = Math.ceil(max / 5);
  const bw = (W - 60) / Math.max(data.length, 1), base = H - 80, height = base - 45;
  g.font = '11px sans-serif';
  for (let t = 0; t <= max; t += step) {
    const y = base - height * t / max;
    g.fillStyle = '#ddd'; g.fillRect(40, y, W - 50, 1);
    g.fillStyle = '#555'; g.fillText(t, 16, y + 4);
  }
  STATUSES.forEach((s, i) => {
    g.fillStyle = STATUS_COLOR[s]; g.fillRect(W - 260 + i * 85, 10, 10, 10);
    g.fillStyle = '#333'; g.fillText(s, W - 246 + i * 85, 19);
  });
  data.forEach(([label, values], i) => {
    let y = base;
    values.forEach((n, s) => {
      const h = height * n / max;
      g.fillStyle = STATUS_COLOR[STATUSES[s]]; g.fillRect(54 + i * bw, y - h, bw - 8, h);
      if (n && h > 13) { g.fillStyle = '#fff'; g.fillText(n, 50 + i * bw + bw / 2 - 3, y - h / 2 + 4); }
      y -= h;
    });
    g.fillStyle = '#333'; g.save(); g.translate(50 + i * bw + bw / 2, base + 8); g.rotate(.5); g.fillText(label.slice(0, 20), 0, 6); g.restore();
  });
  return cv.toDataURL('image/png');
}

async function buildStats(rows, groups) {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Statistics');
  ws.getCell('A1').value = 'NCR Statistics';
  ws.getCell('A1').font = { bold: true, size: 14 };
  let r = 3;
  for (const [title, data] of groups) {
    ws.getCell('A' + r).value = title;
    ws.getCell('A' + r).font = { bold: true };
    ws.getRow(r + 1).values = ['Name', ...STATUSES, 'Total'];
    ws.getRow(r + 1).font = { bold: true };
    data.forEach(([label, v], n) => {
      const q = r + 2 + n;
      ws.getRow(q).values = [label, ...v, { formula: `SUM(B${q}:D${q})`, result: v[0] + v[1] + v[2] }];
    });
    if (data.length) ws.addImage(wb.addImage({ base64: chartImage(title, data), extension: 'png' }), { tl: { col: 6, row: r - 1 }, ext: { width: 760, height: 340 } });
    r += 19;
  }
  ws.getColumn(1).width = 26;
  [2, 3, 4, 5].forEach(c => { ws.getColumn(c).width = 11; });
  const list = wb.addWorksheet('Actions');
  list.addRow(['Report', 'Item', 'Product', 'Equipment', 'Work order', 'Project', 'Problem', 'Corrective action', 'Validated', 'Status']).font = { bold: true };
  rows.forEach(({ report, line, index }) => list.addRow([report.num, index + 1, line.product, line.equip, line.wo, line.project, line.problem, line.action, line.valid, line.status]));
  list.columns.forEach((c, i) => { c.width = i === 6 || i === 7 ? 45 : 16; c.alignment = { wrapText: true, vertical: 'top' }; });
  return wb.xlsx.writeBuffer();
}
