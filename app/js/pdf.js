// A4 landscape PDF of a report. Each page is drawn on a canvas (so any language renders correctly) and stored as a JPEG.
const PDF = { width: 842, height: 595, margin: 20, scale: 2.5, lineHeight: 10.5, pad: 4, head: 100, columnHead: 34, bottom: 565 };
const PDF_COLUMNS = [
  ['Item', 26], ['Product', 46, 'product'], ['Equipment', 60, 'equip'], ['Work order / reference', 70, 'wo'], ['Project', 60, 'project'],
  ['Picture', 170], ['Problem', 105, 'problem'], ['Corrective action / proposal', 105, 'action'], ['Validated (by and date)', 55, 'valid'],
  ['Technician comment', 57, 'comment'], ['Status', 48]
];
const pdfFont = (size, bold) => `${bold ? '700 ' : ''}${size}px Calibri, Carlito, Arial, sans-serif`;

function wrapText(g, text, width) {
  const out = [];
  for (const paragraph of String(text).split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      const joined = line ? `${line} ${word}` : word;
      if (g.measureText(joined).width <= width) { line = joined; continue; }
      if (line) out.push(line);
      line = '';
      for (const char of word) {
        if (line && g.measureText(line + char).width > width) { out.push(line); line = ''; }
        line += char;
      }
    }
    out.push(line);
  }
  return out;
}

const photoLayout = photos => {
  const cols = photos.length > 1 ? 2 : 1, width = (170 - PDF.pad * (cols + 1)) / cols;
  const height = photos.length > 2 ? 72 : photos.length === 2 ? 100 : 130;
  return { cols, width, height, total: photos.length ? Math.ceil(photos.length / cols) * (height + PDF.pad) + PDF.pad : 0 };
};

// Splits the rows into pages; a row taller than a page continues on the next one.
function paginate(g, report) {
  const room = PDF.bottom - PDF.head - PDF.columnHead;
  const pages = [[]];
  let used = 0;
  report.lines.forEach((line, index) => {
    g.font = pdfFont(9);
    const texts = PDF_COLUMNS.map(([, width, key]) => key && line[key] ? wrapText(g, line[key], width - PDF.pad * 2) : []);
    let photos = line.photos, first = true;
    do {
      const layout = photoLayout(photos.slice(0, 10));
      const needed = Math.max(34, layout.total, Math.max(...texts.map(t => t.length)) * PDF.lineHeight + PDF.pad * 2);
      const left = room - used;
      if (used && needed > left && (needed <= room || left < Math.max(layout.total, 100))) { pages.push([]); used = 0; }
      const height = Math.min(needed, room - used);
      const fit = Math.floor((height - PDF.pad * 2) / PDF.lineHeight);
      pages.at(-1).push({ line, index, first, height, layout, photos: photos.slice(0, 10), texts: texts.map(t => t.splice(0, fit)) });
      used += height;
      photos = photos.slice(10);
      first = false;
    } while (photos.length || texts.some(t => t.length));
  });
  return pages;
}

function box(g, x, y, width, height, fill) {
  if (fill) { g.fillStyle = fill; g.fillRect(x, y, width, height); }
  g.strokeStyle = '#333';
  g.lineWidth = .6;
  g.strokeRect(x, y, width, height);
}

function label(g, lines, x, y, width, height, { size = 9, bold, color = '#000', align = 'center' } = {}) {
  g.font = pdfFont(size, bold);
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'middle';
  const step = size * 1.2, top = y + height / 2 - (lines.length - 1) * step / 2;
  lines.forEach((text, i) => g.fillText(text, align === 'center' ? x + width / 2 : x + PDF.pad, top + i * step, width - 2));
}

function fitImage(g, image, x, y, width, height) {
  const k = Math.min(width / image.width, height / image.height);
  g.drawImage(image, x + (width - image.width * k) / 2, y + (height - image.height * k) / 2, image.width * k, image.height * k);
}

async function drawPage(g, report, rows, logo, number, total) {
  const { margin, width, head, columnHead, pad } = PDF, full = width - margin * 2;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, width, PDF.height);

  box(g, margin, margin, 170, 72);
  if (logo) fitImage(g, logo, margin + 8, margin + 8, 154, 56);
  box(g, margin + 170, margin, full - 270, 46);
  label(g, ['NON-CONFORMITIES REPORT'], margin + 170, margin + 3, full - 270, 24, { size: 17, bold: true });
  label(g, ['REPORTE DE NO CONFORMIDADES'], margin + 170, margin + 24, full - 270, 20, { size: 13, bold: true, color: '#7030a0' });
  box(g, width - margin - 100, margin, 100, 72);
  label(g, ['FR-TEC-SER-007', 'Rev 00', 'Date: 10/10/2023', 'Updated by: Daniel Maicas'], width - margin - 100, margin, 100, 72, { size: 8.5 });
  const half = (full - 270) / 2;
  [['Technician / Técnico', report.tech], ['Report Nº / Nº Reporte', report.num]].forEach(([title, value], i) => {
    const x = margin + 170 + i * half;
    box(g, x, margin + 46, half, 26);
    label(g, [`${title}:  ${value}`], x, margin + 46, half, 26, { size: 11, bold: true });
  });

  let x = margin;
  for (const [title, w] of PDF_COLUMNS) {
    box(g, x, head, w, columnHead, '#d9d9d9');
    g.font = pdfFont(9, true);
    label(g, wrapText(g, title, w - pad), x, head, w, columnHead, { bold: true });
    x += w;
  }

  let y = head + columnHead;
  for (const row of rows) {
    x = margin;
    for (const [i, [title, w]] of PDF_COLUMNS.entries()) {
      const status = title === 'Status';
      box(g, x, y, w, row.height, status ? '#' + STATUS_FILL[row.line.status].slice(2) : null);
      if (title === 'Item') label(g, [row.first ? String(row.index + 1) : `${row.index + 1}…`], x, y, w, row.height, { bold: true });
      else if (status) label(g, [row.line.status], x, y, w, row.height, { bold: true, color: '#c00000' });
      else if (title === 'Picture') {
        const { cols, width: pw, height: ph } = row.layout;
        for (const [k, photo] of row.photos.entries()) {
          const image = await createImageBitmap(new Blob([photo.buf]));
          fitImage(g, image, x + pad + (k % cols) * (pw + pad), y + pad + Math.floor(k / cols) * (ph + pad), pw, Math.min(ph, row.height - pad * 2));
          image.close();
        }
      } else if (row.texts[i].length) label(g, row.texts[i], x, y, w, row.height);
      x += w;
    }
    y += row.height;
  }

  const footer = (text, at, align) => {
    g.font = pdfFont(8);
    g.fillStyle = '#333';
    g.textAlign = align;
    g.fillText(text, at, PDF.height - 14);
  };
  footer('F07.08.00', margin, 'left');
  footer('www.emdep.com - tsa-eu@emdep.com', width / 2, 'center');
  footer(`${number} / ${total}`, width - margin, 'right');
}

function writePdf(images, pixelWidth, pixelHeight) {
  const encoder = new TextEncoder(), parts = [], offsets = [];
  let length = 0;
  const push = data => {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (id, body, stream) => {
    offsets[id] = length;
    push(`${id} 0 obj\n${body}\n`);
    if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); }
    push('endobj\n');
  };
  push('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${images.length} /Kids [${images.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  images.forEach((jpeg, i) => {
    const page = 3 + i * 3, content = `q ${PDF.width} 0 0 ${PDF.height} 0 0 cm /Im Do Q`;
    object(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF.width} ${PDF.height}] /Resources << /XObject << /Im ${page + 2} 0 R >> >> /Contents ${page + 1} 0 R >>`);
    object(page + 1, `<< /Length ${content.length} >>`, content);
    object(page + 2, `<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
  });
  const xref = length;
  push(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  offsets.slice(1).forEach(o => push(`${String(o).padStart(10, '0')} 00000 n \n`));
  push(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

// The logo comes from the Excel template: loading the .png file would block the canvas when opened from disk.
async function templateLogo() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(templateBuffer());
  const picture = wb.getWorksheet('NCR').getImages()[0];
  return picture && createImageBitmap(new Blob([wb.getImage(+picture.imageId).buffer]));
}

async function buildPdf(report) {
  const canvas = document.createElement('canvas');
  canvas.width = PDF.width * PDF.scale;
  canvas.height = PDF.height * PDF.scale;
  const g = canvas.getContext('2d');
  g.scale(PDF.scale, PDF.scale);
  const logo = await templateLogo(), pages = paginate(g, report), images = [];
  for (const [i, rows] of pages.entries()) {
    await drawPage(g, report, rows, logo, i + 1, pages.length);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .92));
    images.push(new Uint8Array(await blob.arrayBuffer()));
  }
  return writePdf(images, canvas.width, canvas.height);
}
