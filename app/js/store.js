const Store = (() => {
  const db = new Promise((resolve, reject) => {
    const open = indexedDB.open('ncr_studio', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('reports', { keyPath: 'id' });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  const run = async (mode, fn) => {
    const tx = (await db).transaction('reports', mode);
    const request = fn(tx.objectStore('reports'));
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(request?.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  };
  return {
    all: () => run('readonly', s => s.getAll()),
    put: report => run('readwrite', s => s.put(report)),
    remove: id => run('readwrite', s => s.delete(id)),
    clear: () => run('readwrite', s => s.clear())
  };
})();

const toBase64 = bytes => new Promise(resolve => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
  reader.readAsDataURL(new Blob([bytes]));
});

async function serializeBackup(reports) {
  const out = [];
  for (const report of reports) {
    const lines = [];
    for (const line of report.lines) {
      const photos = [];
      for (const p of line.photos) photos.push({ ext: p.ext, w: p.w, h: p.h, data: await toBase64(p.buf) });
      lines.push({ ...line, photos });
    }
    out.push({ ...report, lines });
  }
  return JSON.stringify({ app: 'ncr-studio', version: 1, reports: out });
}

function parseBackup(text) {
  const data = JSON.parse(text);
  if (data.app !== 'ncr-studio' || !Array.isArray(data.reports)) throw new Error('not a backup');
  const safeId = id => /^[\w-]+$/.test(id) ? id : newId();
  return data.reports.map(r => ({
    id: safeId(r.id), tech: String(r.tech ?? ''), num: String(r.num ?? ''), updated: +r.updated || Date.now(),
    lines: (r.lines || []).slice(0, MAX_LINES).map(source => {
      const line = blankLine();
      for (const key of Object.keys(FIELDS)) line[key] = String(source[key] ?? '');
      line.id = safeId(source.id);
      line.height = +source.height || undefined;
      line.status = STATUSES.includes(source.status) ? source.status : 'Open';
      line.photos = (source.photos || []).filter(p => ['jpeg', 'png', 'gif'].includes(p.ext))
        .map(p => ({ ext: p.ext, w: +p.w, h: +p.h, buf: Uint8Array.from(atob(p.data), c => c.charCodeAt(0)) }));
      return line;
    })
  }));
}
