const $ = (sel, root = document) => root.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const icon = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const I = {
  dashboard: icon('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
  reports: icon('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>'),
  actions: icon('<path d="M10 6h11M10 12h11M10 18h11M3 6l1.500 1.500L7 5M3 12l1.500 1.500L7 11M3 18l1.500 1.500L7 17"/>'),
  analytics: icon('<path d="M4 20V11M10 20V4M16 20v-7M22 20H2"/>'),
  settings: icon('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'),
  plus: icon('<path d="M12 5v14M5 12h14"/>'),
  upload: icon('<path d="M12 16V4M7 9l5-5 5 5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>'),
  download: icon('<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>'),
  trash: icon('<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/>'),
  copy: icon('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>'),
  up: icon('<path d="m6 15 6-6 6 6"/>'),
  down: icon('<path d="m6 9 6 6 6-6"/>'),
  close: icon('<path d="M6 6l12 12M18 6 6 18"/>'),
  sun: icon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M5 19l1.500-1.500M17.500 6.500 19 5"/>'),
  moon: icon('<path d="M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z"/>'),
  pencil: icon('<path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"/>'),
  camera: icon('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/>'),
  search: icon('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>')
};

const NAV = [['dashboard', 'Dashboard'], ['reports', 'Reports'], ['actions', 'Actions'], ['analytics', 'Analytics'], ['settings', 'Settings']];
const DIMENSIONS = [['Actions by project / client', 'project'], ['Actions by product', 'product'], ['Actions by equipment', 'equip']];

let reports = [], lists = { products: [], equipments: [] }, photoTarget = null;
const filters = { q: '', status: '', project: '', product: '' };
const photoUrls = new WeakMap();
const photoUrl = p => photoUrls.get(p) || photoUrls.set(p, URL.createObjectURL(new Blob([p.buf]))).get(p);

const route = () => { const [name = 'dashboard', id] = location.hash.slice(2).split('/'); return { name: name || 'dashboard', id }; };
const current = () => reports.find(r => r.id === route().id);
const rowsOf = list => list.flatMap(report => report.lines.map((line, index) => ({ report, line, index })));
const count = (lines, status) => lines.filter(l => l.status === status).length;
const projects = () => [...new Set(rowsOf(reports).map(x => x.line.project.trim()).filter(Boolean))].sort();
const sorted = () => [...reports].sort((a, b) => b.updated - a.updated);
const matches = (...texts) => !filters.q || texts.join(' ').toLowerCase().includes(filters.q.toLowerCase());
const filteredRows = () => rowsOf(sorted()).filter(({ report, line }) =>
  (!filters.status || line.status === filters.status) &&
  (!filters.project || line.project.trim() === filters.project) &&
  (!filters.product || line.product === filters.product) &&
  matches(report.num, report.tech, ...Object.keys(FIELDS).map(k => line[k])));

/* ---------- persistence ---------- */
const pending = new Map();
let saveTimer;
function touch(report) {
  report.updated = Date.now();
  pending.set(report.id, report);
  setSaveState('Saving…');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 350);
}
async function flush() {
  clearTimeout(saveTimer);
  const batch = [...pending.values()];
  pending.clear();
  try {
    await Promise.all(batch.map(Store.put));
    setSaveState('All changes saved');
  } catch {
    batch.forEach(r => pending.set(r.id, r));
    setSaveState('Not saved');
    toast('Could not save. Browser storage may be full or blocked.', { type: 'error' });
  }
}
function setSaveState(text) { const el = $('#savestate'); if (el) el.textContent = text; }

/* ---------- feedback ---------- */
function toast(message, { type = 'ok', action, onAction } = {}) {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${esc(message)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  $('#toasts').append(el);
  if (action) $('button', el).onclick = () => { onAction(); el.remove(); };
  setTimeout(() => el.remove(), action ? 7000 : 3800);
}

function ask(title, message, buttons) {
  const dialog = $('#dialog');
  dialog.innerHTML = `<form method="dialog"><h3>${esc(title)}</h3><p>${esc(message)}</p><div>${buttons.map(([value, label, cls = '']) => `<button class="btn ${cls}" value="${value}">${esc(label)}</button>`).join('')}</div></form>`;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true }));
}

function download(data, name, type = XLSX_TYPE) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/* ---------- report operations ---------- */
// Continues the series of the most recently edited numbered report: Leoni-Badr-001 -> Leoni-Badr-002.
function nextNumber(like) {
  const split = num => num?.match(/^(.*?)(\d+)$/);
  const base = split(like) || sorted().map(r => split(r.num)).find(Boolean);
  if (!base) return '';
  const used = reports.map(r => split(r.num)).filter(m => m?.[1] === base[1]).map(m => +m[2]);
  return base[1] + String(Math.max(+base[2], ...used) + 1).padStart(base[2].length, '0');
}

function createReport(data = {}) {
  const report = { id: newId(), tech: localStorage.getItem('ncr-tech') || '', num: data.num ?? nextNumber(), lines: [blankLine()], ...data, updated: Date.now() };
  reports.push(report);
  touch(report);
  return report;
}

async function exportReport(report, format = 'xlsx') {
  const pdf = format === 'pdf', label = pdf ? 'PDF' : 'Excel';
  try {
    const data = await (pdf ? buildPdf : buildReport)(report);
    download(data, `NCR_${(report.num || 'report').replace(/[^\w.-]+/g, '_')}.${format}`, pdf ? 'application/pdf' : XLSX_TYPE);
    toast(`${label} report generated`);
  } catch (e) {
    console.error(e);
    toast(`Could not generate the ${label} file.`, { type: 'error' });
  }
}

async function removeReport(report) {
  reports = reports.filter(r => r !== report);
  pending.delete(report.id);
  await Store.remove(report.id);
  if (route().id === report.id) location.hash = '#/reports'; else render();
  toast(`Deleted ${report.num || 'untitled report'}`, { action: 'Undo', onAction: () => { reports.push(report); touch(report); render(); } });
}

async function importFiles(files) {
  let imported = 0, last;
  for (const file of files) {
    try {
      if (/\.json$/i.test(file.name)) {
        const restored = parseBackup(await file.text());
        const clashes = restored.filter(r => reports.some(x => x.id === r.id)).length;
        if (clashes && await ask('Restore backup?', `${plural(clashes, 'report')} already here will be overwritten by the backup version.`, [['', 'Cancel'], ['yes', 'Restore', 'primary']]) !== 'yes') continue;
        for (const r of restored) {
          reports = reports.filter(x => x.id !== r.id);
          reports.push(r);
          await Store.put(r);
          imported++;
        }
        continue;
      }
      const data = await parseReport(await file.arrayBuffer());
      const twin = data.num && reports.find(r => r.num === data.num);
      if (twin) {
        const choice = await ask(`Report ${data.num} already exists`, 'Do you want to replace it or keep both copies?', [['', 'Skip'], ['both', 'Keep both'], ['replace', 'Replace', 'primary']]);
        if (!choice) continue;
        if (choice === 'replace') { Object.assign(twin, data); touch(twin); last = twin; imported++; continue; }
      }
      last = createReport(data);
      imported++;
    } catch (e) {
      console.error(e);
      toast(`${file.name} is not a readable NCR report.`, { type: 'error' });
    }
  }
  if (!imported) return;
  await flush();
  toast(`Imported ${plural(imported, 'report')}`);
  if (imported === 1 && last) location.hash = `#/report/${last.id}`;
  render();
}

async function addPhotos(report, lineId, files) {
  const line = report.lines.find(l => l.id === lineId);
  for (const file of files) {
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * k);
      cv.height = Math.round(bmp.height * k);
      const g = cv.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(bmp, 0, 0, cv.width, cv.height);
      const blob = await new Promise(resolve => cv.toBlob(resolve, 'image/jpeg', .85));
      line.photos.push({ buf: new Uint8Array(await blob.arrayBuffer()), ext: 'jpeg', w: cv.width, h: cv.height });
    } catch {
      toast(`${file.name || 'Image'} could not be read.`, { type: 'error' });
    }
  }
  touch(report);
  render();
}

async function drawOn(report, line, index) {
  const original = line.photos[index], edited = await annotatePhoto(original);
  if (!edited) return;
  const swap = (from, to) => {
    const i = line.photos.indexOf(from);
    if (i < 0) return;
    line.photos[i] = to;
    touch(report);
    render();
  };
  swap(original, edited);
  toast('Drawing saved', { action: 'Undo', onAction: () => swap(edited, original) });
}

/* ---------- components ---------- */
const badge = s => `<span class="badge" style="--c:${STATUS_COLOR[s]}">${s}</span>`;
const progress = lines => `<div class="progress">${STATUSES.map(s => `<i style="flex:${count(lines, s)};background:${STATUS_COLOR[s]}"></i>`).join('')}</div>`;
const option = (value, selected, label = value) => `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`;
const choices = (values, selected, placeholder) => option('', selected, placeholder) +
  values.map(v => Array.isArray(v) ? option(v[0], selected, `${v[0]} – ${v[1]}`) : option(v, selected)).join('') +
  (selected && !values.some(v => (Array.isArray(v) ? v[0] : v) === selected) ? option(selected, selected) : '');

const emptyState = () => `<section class="hero">
  <div class="hero-mark">${I.reports}</div>
  <h2>Create your first non-conformity report</h2>
  <p>Fill it in here and download the official EMDEP Excel file, photos included. Already have reports? Drop the .xlsx files anywhere on this page.</p>
  <div class="row center"><button class="btn primary" data-act="new">${I.plus}New report</button><button class="btn" data-act="import">${I.upload}Import Excel</button></div>
</section>`;

const reportCard = r => `<article class="card report">
  <a href="#/report/${r.id}">
    <div class="row between"><h3>${esc(r.num || 'Untitled report')}</h3><span class="muted small">${new Date(r.updated).toLocaleDateString('en-GB')}</span></div>
    <p class="muted">${esc(r.tech || 'No technician')}</p>
    <p class="small clip">${esc([...new Set(r.lines.map(l => l.project.trim()).filter(Boolean))].join(', ') || 'No project yet')}</p>
    ${progress(r.lines)}
    <div class="row small muted">${STATUSES.map(s => `<span class="dot" style="--c:${STATUS_COLOR[s]}">${count(r.lines, s)} ${s}</span>`).join('')}</div>
  </a>
  <div class="row card-actions">
    <button class="btn small" data-act="export" data-id="${r.id}">${I.download}Excel</button>
    <button class="btn small" data-act="pdf" data-id="${r.id}">PDF</button>
    <button class="icon-btn" data-act="clone" data-id="${r.id}" title="Duplicate report">${I.copy}</button>
    <button class="icon-btn danger" data-act="delete" data-id="${r.id}" title="Delete report">${I.trash}</button>
  </div>
</article>`;

function group(rows, key) {
  const map = new Map();
  for (const { line } of rows) {
    const label = line[key].trim() || 'Not specified';
    if (!map.has(label)) map.set(label, [0, 0, 0]);
    map.get(label)[STATUSES.indexOf(line.status)]++;
  }
  const total = v => v[0] + v[1] + v[2];
  return [...map].sort((a, b) => total(b[1]) - total(a[1])).slice(0, 10);
}

function bars(title, data) {
  const max = Math.max(1, ...data.map(([, v]) => v[0] + v[1] + v[2]));
  return `<section class="card"><h3>${title}</h3>${data.map(([label, v]) => `<div class="bar-row">
    <span class="clip" title="${esc(label)}">${esc(label)}</span>
    <div class="bar">${v.map((n, i) => n ? `<i style="width:${n / max * 100}%;background:${STATUS_COLOR[STATUSES[i]]}" title="${STATUSES[i]}: ${n}">${n}</i>` : '').join('')}</div>
    <b>${v[0] + v[1] + v[2]}</b></div>`).join('') || '<p class="muted">No data yet.</p>'}</section>`;
}

function donut(lines) {
  const total = lines.length || 1;
  let at = 0;
  const stops = STATUSES.map(s => `${STATUS_COLOR[s]} ${at}% ${at += count(lines, s) / total * 100}%`);
  return `<section class="card donut-card"><h3>Status overview</h3>
    <div class="donut" style="background:conic-gradient(${stops},var(--line) ${at}% 100%)"><div><b>${Math.round(count(lines, 'Closed') / total * 100)}%</b><span>closed</span></div></div>
    <div class="row center small">${STATUSES.map(s => `<span class="dot" style="--c:${STATUS_COLOR[s]}">${s} · ${count(lines, s)}</span>`).join('')}</div></section>`;
}

/* ---------- views ---------- */
const views = {
  dashboard() {
    if (!reports.length) return emptyState();
    const lines = rowsOf(reports).map(x => x.line);
    const kpi = (label, value, color, status = '') => `<button class="card kpi" style="--c:${color}" data-act="kpi" data-status="${status}"><span>${label}</span><b>${value}</b></button>`;
    return `<div class="kpis">${kpi('Reports', reports.length, 'var(--brand)')}${kpi('Total actions', lines.length, '#8b5cf6')}${STATUSES.map(s => kpi(s, count(lines, s), STATUS_COLOR[s], s)).join('')}</div>
      <div class="split">${donut(lines)}${bars(DIMENSIONS[0][0], group(rowsOf(reports), 'project'))}</div>
      <div class="row between section-title"><h2>Recent reports</h2><a href="#/reports">View all</a></div>
      <div class="grid">${sorted().slice(0, 3).map(reportCard).join('')}</div>`;
  },

  reports() {
    if (!reports.length) return emptyState();
    return `<div class="toolbar"><label class="search">${I.search}<input data-filter="q" value="${esc(filters.q)}" placeholder="Search number, technician, work order, project…"></label></div><div id="results">${results.reports()}</div>`;
  },

  actions() {
    return `<div class="toolbar">
      <label class="search">${I.search}<input data-filter="q" value="${esc(filters.q)}" placeholder="Search all actions…"></label>
      <select data-filter="status" aria-label="Status">${choices(STATUSES, filters.status, 'All statuses')}</select>
      <select data-filter="project" aria-label="Project">${choices(projects(), filters.project, 'All projects')}</select>
      <select data-filter="product" aria-label="Product">${choices(lists.products, filters.product, 'All products')}</select>
    </div><div id="results">${results.actions()}</div>`;
  },

  analytics() {
    const rows = rowsOf(reports);
    if (!rows.length) return emptyState();
    return `<div class="row between section-title"><p class="muted">${plural(rows.length, 'action')} across ${plural(reports.length, 'report')}</p><button class="btn primary" data-act="stats">${I.download}Export to Excel</button></div>
      <div class="split">${donut(rows.map(x => x.line))}${DIMENSIONS.map(([title, key]) => bars(title, group(rows, key))).join('')}</div>`;
  },

  settings() {
    return `<div class="settings">
      <section class="card"><h3>Appearance</h3><div class="segmented">${[['light', 'Light'], ['dark', 'Dark'], ['system', 'System']].map(([v, l]) => `<button class="${Theme.get() === v ? 'on' : ''}" data-act="theme" data-value="${v}">${l}</button>`).join('')}</div></section>
      <section class="card"><h3>Default technician</h3><p class="muted">Filled in automatically on every new report.</p><input id="deftech" value="${esc(localStorage.getItem('ncr-tech') || '')}" placeholder="Your name"></section>
      <section class="card"><h3>Backup</h3><p class="muted">Your reports are stored only in this browser, on this device. Download a backup regularly, or to move them to another computer.</p>
        <div class="row"><button class="btn primary" data-act="backup">${I.download}Download backup</button><button class="btn" data-act="import">${I.upload}Restore backup</button></div></section>
      <section class="card"><h3>Danger zone</h3><p class="muted">Permanently removes every report from this browser.</p><button class="btn danger" data-act="wipe">${I.trash}Erase all data</button></section>
    </div>`;
  },

  report() {
    const report = current();
    if (!report) return `<section class="hero"><h2>Report not found</h2><a class="btn" href="#/reports">Back to reports</a></section>`;
    return `<section class="card report-head">
        <label>Report Nº<input data-head="num" value="${esc(report.num)}" placeholder="e.g. Leoni-Badr-001"></label>
        <label>Technician<input data-head="tech" value="${esc(report.tech)}" placeholder="Full name"></label>
        <div class="summary">${progress(report.lines)}<span class="small muted">${plural(report.lines.length, 'item')} of ${MAX_LINES} max</span></div>
      </section>
      ${report.lines.map((line, i) => lineCard(line, i, report.lines.length)).join('')}
      <button class="add-line" data-act="addline"${report.lines.length >= MAX_LINES ? ' disabled' : ''}>${I.plus}${report.lines.length >= MAX_LINES ? `The template holds ${MAX_LINES} items maximum` : 'Add item'}</button>`;
  }
};

function lineCard(line, i, total) {
  const input = (key, label, extra = '') => `<label>${label}<input data-key="${key}" value="${esc(line[key])}" ${extra}></label>`;
  const area = (key, label, rows = 4) => `<label>${label}<textarea data-key="${key}" rows="${rows}">${esc(line[key])}</textarea></label>`;
  return `<article class="card line" data-line="${line.id}" style="--c:${STATUS_COLOR[line.status]}">
    <header>
      <span class="num">${i + 1}</span>
      <div class="segmented status">${STATUSES.map(s => `<button class="${line.status === s ? 'on' : ''}" style="--c:${STATUS_COLOR[s]}" data-act="status" data-value="${s}">${s}</button>`).join('')}</div>
      <span class="spacer"></span>
      <button class="icon-btn" data-act="move" data-dir="-1" title="Move up"${i ? '' : ' disabled'}>${I.up}</button>
      <button class="icon-btn" data-act="move" data-dir="1" title="Move down"${i < total - 1 ? '' : ' disabled'}>${I.down}</button>
      <button class="icon-btn" data-act="dupline" title="Duplicate item"${total < MAX_LINES ? '' : ' disabled'}>${I.copy}</button>
      <button class="icon-btn danger" data-act="delline" title="Delete item">${I.trash}</button>
    </header>
    <div class="fields four">
      <label>Product<select data-key="product">${choices(lists.products, line.product, 'Select…')}</select></label>
      <label>Equipment<select data-key="equip">${choices(lists.equipments, line.equip, 'Select…')}</select></label>
      ${input('wo', 'Work order / reference')}
      ${input('project', 'Project / client', 'list="projects"')}
    </div>
    <div class="fields two">${area('problem', 'Problem')}${area('action', 'Corrective action / proposal')}</div>
    <div class="photos">
      ${line.photos.map((p, k) => `<figure><img src="${photoUrl(p)}" alt="Photo ${k + 1}" data-act="zoom" data-photo="${k}"><button data-act="delphoto" data-photo="${k}" title="Remove photo">${I.close}</button><button class="draw-btn" data-act="draw" data-photo="${k}" title="Draw on photo">${I.pencil}</button></figure>`).join('')}
      <button class="add-photo" data-act="addphoto">${I.camera}<span>Add photos</span><small>click, drop or paste</small></button>
    </div>
    <div class="fields two">${input('valid', 'Validated (by and date)')}${area('comment', 'Technician comment', 2)}</div>
  </article>`;
}

const results = {
  reports() {
    const list = sorted().filter(r => matches(r.num, r.tech, ...r.lines.flatMap(l => [l.wo, l.project])));
    return list.length ? `<div class="grid">${list.map(reportCard).join('')}</div>` : '<p class="muted pad">No report matches your search.</p>';
  },
  actions() {
    const rows = filteredRows();
    return `<div class="row between section-title"><p class="muted">${plural(rows.length, 'action')}</p><button class="btn" data-act="stats"${rows.length ? '' : ' disabled'}>${I.download}Export list</button></div>
    <div class="card table-wrap"><table><thead><tr><th>Report</th><th>Product</th><th>Work order</th><th>Project</th><th>Problem</th><th>Corrective action</th><th>Status</th></tr></thead><tbody>
    ${rows.map(({ report, line, index }) => `<tr data-act="goto" data-id="${report.id}" data-target="${line.id}">
      <td data-l="Report"><a href="#/report/${report.id}">${esc(report.num || 'Untitled')}</a> <span class="muted">#${index + 1}</span></td>
      <td data-l="Product">${esc(line.product)}<div class="muted small">${esc(line.equip)}</div></td>
      <td data-l="Work order">${esc(line.wo)}</td><td data-l="Project">${esc(line.project)}</td>
      <td data-l="Problem" class="wrap">${esc(line.problem)}</td><td data-l="Corrective action" class="wrap">${esc(line.action)}</td>
      <td data-l="Status">${badge(line.status)}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No actions found.</td></tr>'}
    </tbody></table></div>`;
  }
};

/* ---------- shell ---------- */
function renderShell() {
  const { name } = route(), active = name === 'report' ? 'reports' : name, report = current();
  const open = rowsOf(reports).filter(x => x.line.status !== 'Closed').length;
  $('#sidebar').innerHTML = `<a class="brand" href="#/dashboard"><img src="assets/icon.svg" alt=""><div><b>NCR Studio</b><span>EMDEP Testboards</span></div></a>
    <nav>${NAV.map(([id, label]) => `<a href="#/${id}" class="${active === id ? 'on' : ''}">${I[id]}<span>${label}</span>${id === 'actions' && open ? `<em>${open}</em>` : ''}</a>`).join('')}</nav>
    <div class="side-foot"><div class="logo"><img src="assets/logo.png" alt="EMDEP"></div></div>`;
  const dark = document.documentElement.dataset.theme === 'dark';
  const title = name === 'report' ? report?.num || 'New report' : NAV.find(n => n[0] === name)?.[1] || 'Dashboard';
  $('#topbar').innerHTML = `<div class="title"><h1 id="title">${esc(title)}</h1>${name === 'report' && report ? '<span class="small muted" id="savestate">All changes saved</span>' : ''}</div>
    <button class="icon-btn${name === 'report' ? ' on-report' : ''}" data-act="toggle" title="Switch light / dark">${dark ? I.sun : I.moon}</button>
    ${name === 'report' && report
      ? `<button class="icon-btn danger" data-act="delete" data-id="${report.id}" title="Delete report">${I.trash}</button><button class="btn" data-act="pdf" data-id="${report.id}" title="Download PDF">PDF</button><button class="btn primary" data-act="export" data-id="${report.id}" title="Download Excel">${I.download}<span>Download </span>Excel</button>`
      : `<button class="btn" data-act="import">${I.upload}<span>Import</span></button><button class="btn primary" data-act="new">${I.plus}<span>New report</span></button>`}`;
}

function render() {
  const { name } = route();
  renderShell();
  $('#view').innerHTML = (views[name] || views.dashboard)();
  $('#projects').innerHTML = projects().map(p => option(p)).join('');
}

/* ---------- events ---------- */
const actions = {
  new: () => { location.hash = `#/report/${createReport().id}`; },
  import: () => $('#filepick').click(),
  export: el => exportReport(reports.find(r => r.id === el.dataset.id)),
  pdf: el => exportReport(reports.find(r => r.id === el.dataset.id), 'pdf'),
  delete: el => removeReport(reports.find(r => r.id === el.dataset.id)),
  clone(el) {
    const source = reports.find(r => r.id === el.dataset.id);
    const lines = source.lines.map(l => ({ ...l, id: newId(), photos: [...l.photos] }));
    createReport({ tech: source.tech, num: nextNumber(source.num), lines });
    render();
  },
  kpi(el) {
    Object.assign(filters, { q: '', project: '', product: '', status: el.dataset.status });
    location.hash = el.textContent.startsWith('Reports') ? '#/reports' : '#/actions';
  },
  goto(el) {
    location.hash = `#/report/${el.dataset.id}`;
    setTimeout(() => $(`[data-line="${el.dataset.target}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
  },
  async stats() {
    const rows = route().name === 'actions' ? filteredRows() : rowsOf(sorted());
    download(await buildStats(rows, DIMENSIONS.map(([title, key]) => [title, group(rows, key)])), 'NCR_Statistics.xlsx');
  },
  theme: el => { Theme.set(el.dataset.value); render(); },
  toggle: () => { Theme.set(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); render(); },
  async backup() {
    await flush();
    download(await serializeBackup(reports), `NCR_backup_${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
  },
  async wipe() {
    if (await ask('Erase all data?', `This permanently deletes ${plural(reports.length, 'report')}. It cannot be undone.`, [['', 'Cancel'], ['yes', 'Erase everything', 'danger']]) !== 'yes') return;
    pending.clear();
    await Store.clear();
    reports = [];
    render();
    toast('All data erased');
  }
};

const lineActions = {
  addline: report => report.lines.push(blankLine()),
  status: (report, line, el) => { line.status = el.dataset.value; },
  move(report, line, el) {
    const i = report.lines.indexOf(line), j = i + +el.dataset.dir;
    [report.lines[i], report.lines[j]] = [report.lines[j], report.lines[i]];
  },
  dupline: (report, line) => report.lines.splice(report.lines.indexOf(line) + 1, 0, { ...line, id: newId(), photos: [...line.photos] }),
  delline(report, line) {
    const i = report.lines.indexOf(line);
    report.lines.splice(i, 1);
    toast(`Item ${i + 1} deleted`, { action: 'Undo', onAction: () => { report.lines.splice(i, 0, line); touch(report); render(); } });
  },
  delphoto: (report, line, el) => line.photos.splice(+el.dataset.photo, 1)
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || (el.dataset.act === 'goto' && e.target.closest('a'))) return;
  const act = el.dataset.act, report = current(), lineId = el.closest('[data-line]')?.dataset.line;
  const line = report?.lines.find(l => l.id === lineId);
  if (lineActions[act]) {
    lineActions[act](report, line, el);
    touch(report);
    render();
  } else if (act === 'addphoto') {
    photoTarget = lineId;
    $('#photopick').click();
  } else if (act === 'draw') {
    drawOn(report, line, +el.dataset.photo);
  } else if (act === 'zoom') {
    const dialog = $('#dialog');
    dialog.innerHTML = `<form method="dialog" class="zoom"><button class="icon-btn" title="Close">${I.close}</button><img src="${photoUrl(line.photos[+el.dataset.photo])}" alt=""></form>`;
    dialog.showModal();
  } else actions[act]?.(el);
});

document.addEventListener('input', e => {
  const t = e.target, report = current();
  if (t.dataset.filter) {
    filters[t.dataset.filter] = t.value;
    $('#results').innerHTML = results[route().name]();
  } else if (t.id === 'deftech') {
    localStorage.setItem('ncr-tech', t.value);
  } else if (report && t.dataset.head) {
    report[t.dataset.head] = t.value;
    if (t.dataset.head === 'num') $('#title').textContent = t.value || 'New report';
    touch(report);
  } else if (report && t.dataset.key) {
    report.lines.find(l => l.id === t.closest('[data-line]').dataset.line)[t.dataset.key] = t.value;
    touch(report);
  }
});

$('#filepick').addEventListener('change', async e => { await importFiles([...e.target.files]); e.target.value = ''; });
$('#photopick').addEventListener('change', async e => { await addPhotos(current(), photoTarget, [...e.target.files]); e.target.value = ''; });

let dragDepth = 0;
const hasFiles = e => e.dataTransfer?.types.includes('Files');
const veil = on => $('#dropveil').classList.toggle('on', on);
addEventListener('dragenter', e => { if (hasFiles(e)) { dragDepth++; veil(true); } });
addEventListener('dragleave', e => { if (hasFiles(e) && !--dragDepth) veil(false); });
addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('drop', e => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  veil(false);
  const files = [...e.dataTransfer.files], images = files.filter(f => f.type.startsWith('image/'));
  const lineId = e.target.closest?.('[data-line]')?.dataset.line;
  if (images.length && lineId) addPhotos(current(), lineId, images);
  else if (images.length) toast('Drop photos onto an item of a report.', { type: 'error' });
  const documents = files.filter(f => /\.(xlsx|json)$/i.test(f.name));
  if (documents.length) importFiles(documents);
});

addEventListener('paste', e => {
  const images = [...e.clipboardData.files].filter(f => f.type.startsWith('image/'));
  const report = current();
  if (!images.length || !report) return;
  const lineId = document.activeElement?.closest('[data-line]')?.dataset.line || report.lines.at(-1)?.id;
  if (lineId) { e.preventDefault(); addPhotos(report, lineId, images); }
});

addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && current()) { e.preventDefault(); exportReport(current()); }
});
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
addEventListener('visibilitychange', () => { if (document.hidden && pending.size) flush(); });

(async () => {
  try {
    [lists, reports] = await Promise.all([loadLists(), Store.all()]);
  } catch (e) {
    console.error(e);
    toast('Storage is unavailable. Your work will not be saved.', { type: 'error' });
  }
  render();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
