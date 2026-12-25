// Opens the drawing editor; resolves with a new photo, or null when cancelled.
async function annotatePhoto(photo) {
  const image = await createImageBitmap(new Blob([photo.buf]));
  const dialog = document.querySelector('#dialog');
  const tools = [['circle', 'Circle'], ['arrow', 'Arrow'], ['pen', 'Pen']];
  const colors = ['#ff2d2d', '#ffe100', '#22c55e'];
  dialog.innerHTML = `<form method="dialog" class="draw">
    <div class="draw-tools">
      <span class="segmented">${tools.map(([id, label]) => `<button type="button" data-tool="${id}">${label}</button>`).join('')}</span>
      <span class="swatches">${colors.map(c => `<button type="button" data-color="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join('')}</span>
      <button type="button" class="btn small" data-undo>Undo</button>
    </div>
    <canvas width="${image.width}" height="${image.height}"></canvas>
    <div><button class="btn" value="">Cancel</button><button class="btn primary" value="save">Save</button></div>
  </form>`;
  const canvas = dialog.querySelector('canvas'), g = canvas.getContext('2d'), shapes = [];
  let tool = 'circle', color = colors[0], shape = null;

  function paint() {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(image, 0, 0);
    g.lineWidth = Math.max(4, Math.max(canvas.width, canvas.height) / 130);
    g.lineCap = g.lineJoin = 'round';
    for (const { type, color, points } of shapes) {
      const [x1, y1] = points[0], [x2, y2] = points.at(-1);
      g.strokeStyle = color;
      g.beginPath();
      if (type === 'circle') g.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2);
      else if (type === 'pen') points.forEach(([x, y]) => g.lineTo(x, y));
      else {
        const angle = Math.atan2(y2 - y1, x2 - x1), head = g.lineWidth * 5;
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        for (const side of [-.5, .5]) {
          g.moveTo(x2, y2);
          g.lineTo(x2 - head * Math.cos(angle + side), y2 - head * Math.sin(angle + side));
        }
      }
      g.stroke();
    }
  }
  const select = () => dialog.querySelectorAll('[data-tool], [data-color]').forEach(b => b.classList.toggle('on', b.dataset.tool === tool || b.dataset.color === color));
  const point = e => {
    const box = canvas.getBoundingClientRect();
    return [(e.clientX - box.left) * canvas.width / box.width, (e.clientY - box.top) * canvas.height / box.height];
  };

  dialog.querySelector('.draw-tools').onclick = e => {
    const data = e.target.closest('button')?.dataset;
    if (!data) return;
    if (data.tool) tool = data.tool;
    if (data.color) color = data.color;
    if ('undo' in data) { shapes.pop(); paint(); }
    select();
  };
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    shape = { type: tool, color, points: [point(e)] };
    shapes.push(shape);
  };
  canvas.onpointermove = e => { if (shape) { shape.points.push(point(e)); paint(); } };
  canvas.onpointerup = canvas.onpointercancel = () => {
    if (shape?.points.length < 2) shapes.pop();
    shape = null;
  };

  paint();
  select();
  dialog.returnValue = '';
  dialog.showModal();
  await new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
  if (dialog.returnValue !== 'save' || !shapes.length) return null;
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .9));
  return { buf: new Uint8Array(await blob.arrayBuffer()), ext: 'jpeg', w: canvas.width, h: canvas.height };
}
