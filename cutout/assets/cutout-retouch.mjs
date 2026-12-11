import {featherAlpha as softenAlpha} from './edge-feather.mjs?v=16';
import {refineEdges as refineOriginalEdges} from './retouch-edges.mjs?v=21';
import {stabilizePoint} from './brush-stability.mjs?v=21';

function refineEdges(context, original, region, snap = false) {
  // A few local passes let the erased boundary follow a nearby color edge.
  // Never expand alpha: a brush erasure always takes priority over automatic cleanup.
  if (region && snap) {
    let changed = 0;
    for (let pass = 0; pass < 3; pass++) {
      const count = refineOriginalEdges(context, original, region, {allowExpansion: false, snapToEdges: true});
      changed += count;
      if (!count) break;
    }
    return changed;
  }
  return refineOriginalEdges(context, original, region, {allowExpansion: false});
}

function brushPath(points, width, height, radius) {
  const path = new Path2D();
  let left = width, right = 0, top = height, bottom = 0;
  let previous;
  for (const point of points) {
    const x = point.x * width, y = point.y * height;
    left = Math.min(left, x - radius);
    right = Math.max(right, x + radius);
    top = Math.min(top, y - radius);
    bottom = Math.max(bottom, y + radius);
    path.moveTo(x + radius, y);
    path.arc(x, y, radius, 0, Math.PI * 2);
    if (previous) {
      const dx = x - previous.x, dy = y - previous.y;
      const length = Math.hypot(dx, dy);
      if (length) {
        const nx = dy * radius / length, ny = -dx * radius / length;
        path.moveTo(previous.x + nx, previous.y + ny);
        path.lineTo(x + nx, y + ny);
        path.lineTo(x - nx, y - ny);
        path.lineTo(previous.x - nx, previous.y - ny);
        path.closePath();
      }
    }
    previous = {x, y};
  }
  const x = Math.max(0, Math.floor(left)), y = Math.max(0, Math.floor(top));
  return {path, x, y, width: Math.min(width, Math.ceil(right)) - x, height: Math.min(height, Math.ceil(bottom)) - y};
}

function paint(context, original, stroke) {
  const {width, height} = context.canvas;
  const radius = Math.min(width, height) * stroke.diameter / 200;
  const brush = brushPath(stroke.points, width, height, radius);
  context.save();
  if (stroke.mode === 'erase') {
    context.globalCompositeOperation = 'destination-out';
    context.fill(brush.path);
  } else {
    context.clip(brush.path);
    context.globalCompositeOperation = 'copy';
    const sx = original.naturalWidth / width, sy = original.naturalHeight / height;
    context.drawImage(original, brush.x * sx, brush.y * sy, brush.width * sx, brush.height * sy,
      brush.x, brush.y, brush.width, brush.height);
  }
  context.restore();
  return brush;
}

function imageOf(src) {
  const image = new Image();
  image.src = src;
  return image;
}

export async function openCutoutRetouch(panel, sourceUrl, result) {
  const original = imageOf(sourceUrl);
  const cutout = imageOf(result);
  await Promise.all([original.decode(), cutout.decode()]);
  if (!panel.isConnected) return null;

  const dialog = document.createElement('dialog');
  dialog.className = 'sd-cutout-dialog sd-retouch-dialog';
  dialog.setAttribute('aria-labelledby', 'sd-retouch-title');
  dialog.innerHTML = `
    <header class="sd-retouch-heading">
      <h2 id="sd-retouch-title">精修工作台</h2>
      <span class="sd-retouch-auto"><span aria-hidden="true">✦</span> 自动精修已开启</span>
    </header>
    <p class="sd-retouch-intro">铅笔找回细节，橡皮擦掉多余。笔刷稳定度 20%，抬笔后自动贴合边缘。</p>
    <div class="sd-retouch-tools sd-retouch-toolbar">
      <fieldset class="sd-brush-picker">
        <legend class="sd-sr-only">笔刷</legend>
        <label class="sd-brush-tool" title="铅笔：恢复主体" aria-label="铅笔，恢复主体"><input type="radio" name="sd-retouch-brush" value="restore"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16.5 10.8-10.8a2.1 2.1 0 0 1 3 0l1 1a2.1 2.1 0 0 1 0 3L8 20.5 3 21zM13 7.5l4 4M3 21l5-1"/></svg><span class="sd-sr-only">铅笔</span></label>
        <label class="sd-brush-tool" title="橡皮：擦除多余部分" aria-label="橡皮，擦除多余部分"><input type="radio" name="sd-retouch-brush" value="erase" checked><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m13.8 3 7.2 7.2-9.8 9.8A5.1 5.1 0 0 1 4 12.8L13.8 3ZM5.5 11.3l7.2 7.2M16.2 5.4l-8.3 8.3"/></svg><span class="sd-sr-only">橡皮</span></label>
      </fieldset>
      <label class="sd-retouch-size"><span>笔刷大小</span><input type="range" min="1" max="20" value="5" data-retouch-size><output>5%</output></label>
      <label class="sd-retouch-size"><span>边缘羽化</span><input type="range" min="0" max="3" value="0" data-retouch-feather><output>0 px</output></label>
      <label class="sd-retouch-toggle"><input type="checkbox" data-retouch-guide><span>原图参照</span></label>
    </div>
    <div class="sd-retouch-tools sd-retouch-secondary">
      <span class="af-muted" data-retouch-zoom-label>滚动缩放 · ⌘/Ctrl + / - 调整 · ⌘/Ctrl + 0 适应窗口</span>
      <fieldset class="sd-retouch-backgrounds" aria-label="预览背景">
        <legend class="sd-sr-only">预览背景</legend>
        <label title="棋盘格背景"><input type="radio" name="sd-retouch-background" value="grid" checked aria-label="棋盘格背景"><span class="sd-background-swatch" data-swatch="grid" aria-hidden="true"></span></label>
        <label title="白色背景"><input type="radio" name="sd-retouch-background" value="light" aria-label="白色背景"><span class="sd-background-swatch" data-swatch="light" aria-hidden="true"></span></label>
        <label title="黑色背景"><input type="radio" name="sd-retouch-background" value="dark" aria-label="黑色背景"><span class="sd-background-swatch" data-swatch="dark" aria-hidden="true"></span></label>
      </fieldset>
      <div class="sd-retouch-history">
        <button type="button" class="af-btn" data-retouch-undo title="撤销（⌘/Ctrl Z）" aria-label="撤销"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12" transform="translate(0 -2)"/></svg></button>
        <button type="button" class="af-btn" data-retouch-redo title="重做（⇧⌘/Ctrl Z）" aria-label="重做"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 5 5-5 5m5-5H10a6 6 0 0 0 0 12" transform="translate(0 -2)"/></svg></button>
      </div>
    </div>
    <div class="sd-retouch-viewport" data-retouch-viewport data-background="grid" tabindex="0" role="region" aria-label="修边画布，放大后可滚动查看">
      <div class="sd-retouch-stage" data-retouch-stage>
        <canvas role="img" aria-label="可用笔刷编辑的透明抠图"></canvas>
        <span class="sd-retouch-cursor" hidden aria-hidden="true"></span>
      </div>
    </div>
    <div class="sd-cutout-region-footer">
      <p class="af-muted" role="status"></p>
      <div class="af-row">
        <button type="button" class="af-btn" data-retouch-cancel>取消</button>
        <button type="button" class="af-btn primary" data-retouch-apply disabled>应用修改</button>
      </div>
    </div>`;
  const viewport = dialog.querySelector('[data-retouch-viewport]');
  const stage = viewport.querySelector('[data-retouch-stage]');
  const canvas = stage.querySelector('canvas');
  const cursor = stage.querySelector('.sd-retouch-cursor');
  const guide = dialog.querySelector('[data-retouch-guide]');
  const brushSize = dialog.querySelector('[data-retouch-size]');
  const feather = dialog.querySelector('[data-retouch-feather]');
  const zoomLabel = dialog.querySelector('[data-retouch-zoom-label]');
  const undo = dialog.querySelector('[data-retouch-undo]');
  const redo = dialog.querySelector('[data-retouch-redo]');
  const apply = dialog.querySelector('[data-retouch-apply]');
  const cancel = dialog.querySelector('[data-retouch-cancel]');
  const status = dialog.querySelector('[role="status"]');
  original.alt = '';
  original.className = 'sd-retouch-original';
  original.hidden = !guide.checked;
  stage.prepend(original);

  const width = cutout.naturalWidth;
  const height = cutout.naturalHeight;
  const scale = Math.min(1, 1600 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d', {willReadFrequently: true});
  const source = new OffscreenCanvas(canvas.width, canvas.height);
  source.getContext('2d').drawImage(original, 0, 0, source.width, source.height);

  const operations = [];
  let applied = 0;
  let active, beforeStroke, busy = false, resolvedBlob;
  let zoomFactor = 1;

  function controls() {
    const locked = busy || !!active;
    undo.disabled = locked || applied === 0;
    redo.disabled = locked || applied >= operations.length;
    apply.disabled = locked || (applied === 0 && Number(feather.value) === 0);
    cancel.disabled = busy;
    brushSize.disabled = feather.disabled = guide.disabled = locked;
    dialog.querySelectorAll('[name="sd-retouch-brush"]').forEach(input => { input.disabled = locked; });
  }

  function replay(target, base, originalPixels) {
    const {width: w, height: h} = target.canvas;
    target.clearRect(0, 0, w, h);
    target.drawImage(base, 0, 0, w, h);
    for (let i = 0; i < applied; i++) {
      const operation = operations[i];
      if (operation.mode === 'refine') refineEdges(target, originalPixels);
      else {
        const region = paint(target, original, operation);
        if (operation.assist) refineEdges(target, originalPixels, region, operation.mode === 'erase');
      }
    }
  }

  function record(operation) {
    operations.splice(applied, Infinity, operation);
    applied++;
    controls();
  }

  function history(step) {
    if (busy || active || applied + step < 0 || applied + step > operations.length) return;
    applied += step;
    replay(context, cutout, source);
    status.textContent = step < 0 ? '已撤销' : '已重做';
    controls();
  }

  function sizeStage(keepCenter = false) {
    const bounds = stage.getBoundingClientRect();
    const visible = viewport.getBoundingClientRect();
    const x = keepCenter && bounds.width ? (visible.left + viewport.clientWidth / 2 - bounds.left) / bounds.width : .5;
    const y = keepCenter && bounds.height ? (visible.top + viewport.clientHeight / 2 - bounds.top) / bounds.height : .5;
    const fit = Math.min(viewport.clientWidth / width, viewport.clientHeight / height, 1);
    const ratio = fit * zoomFactor;
    stage.style.width = width * ratio + 'px';
    stage.style.height = height * ratio + 'px';
    const next = stage.getBoundingClientRect();
    viewport.scrollBy(next.left + x * next.width - visible.left - viewport.clientWidth / 2,
      next.top + y * next.height - visible.top - viewport.clientHeight / 2);
    cursor.hidden = true;
  }

  function pointAt(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.x) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.y) / rect.height))
    };
  }

  let cursorPoint;
  function showCursor() {
    if (!cursorPoint) return;
    const diameter = Math.min(canvas.clientWidth, canvas.clientHeight) * Number(brushSize.value) / 100;
    cursor.style.left = cursorPoint.x * 100 + '%';
    cursor.style.top = cursorPoint.y * 100 + '%';
    cursor.style.width = cursor.style.height = Math.max(2, diameter) + 'px';
    cursor.hidden = false;
  }

  function continueStroke(point, finish = false) {
    const last = active.points.at(-1);
    if (!finish) point = stabilizePoint(last, point);
    if (point.x === last.x && point.y === last.y) return;
    active.points.push(point);
    paint(context, original, {...active, points: [last, point]});
  }

  canvas.addEventListener('pointerdown', event => {
    if (active || busy || !event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    beforeStroke = context.getImageData(0, 0, canvas.width, canvas.height);
    const mode = dialog.querySelector('input[name="sd-retouch-brush"]:checked').value;
    active = {pointerId: event.pointerId, mode, assist: true, diameter: Number(brushSize.value), points: [pointAt(event)]};
    controls();
    status.textContent = '';
    paint(context, original, active);
  });
  canvas.addEventListener('pointermove', event => {
    const point = pointAt(event);
    if (event.pointerType !== 'touch') {
      cursorPoint = point;
      showCursor();
    }
    if (active?.pointerId === event.pointerId) {
      const samples = event.getCoalescedEvents?.();
      for (const sample of samples?.length ? samples : [event]) continueStroke(pointAt(sample));
      cursorPoint = active.points.at(-1);
      showCursor();
    }
  });
  function finishStroke() {
    if (!active) return;
    const operation = active;
    active = null;
    context.putImageData(beforeStroke, 0, 0);
    beforeStroke = null;
    const region = paint(context, original, operation);
    if (operation.assist) refineEdges(context, source, region, operation.mode === 'erase');
    record(operation);
    status.textContent = '边缘已自动精修';
  }
  canvas.addEventListener('pointerup', event => {
    if (active?.pointerId !== event.pointerId) return;
    continueStroke(pointAt(event), true);
    finishStroke();
  });
  canvas.addEventListener('pointerleave', () => {
    cursor.hidden = true;
    cursorPoint = null;
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (active?.pointerId !== event.pointerId) return;
    finishStroke();
  });
  canvas.addEventListener('pointercancel', event => {
    if (active?.pointerId === event.pointerId) finishStroke();
  });
  function updateRange(input, unit) {
    input.nextElementSibling.value = input.value + unit;
    input.style.setProperty('--range-fill', (Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min)) * 100 + '%');
  }
  updateRange(brushSize, '%');
  updateRange(feather, ' px');
  brushSize.addEventListener('input', () => {
    updateRange(brushSize, '%');
    showCursor();
  });
  feather.addEventListener('input', () => {
    updateRange(feather, ' px');
    controls();
  });
  function changeZoom(next, x = .5, y = .5) {
    if (active || busy) return;
    const before = stage.getBoundingClientRect();
    const pointX = (viewport.scrollLeft + x * viewport.clientWidth - (before.left - viewport.getBoundingClientRect().left)) / before.width;
    const pointY = (viewport.scrollTop + y * viewport.clientHeight - (before.top - viewport.getBoundingClientRect().top)) / before.height;
    zoomFactor = Math.max(.25, Math.min(8, next));
    zoomLabel.textContent = zoomFactor === 1 ? '适应窗口 · 滚动或 ⌘/Ctrl + / - 缩放' : `${Math.round(zoomFactor * 100)}% · ⌘/Ctrl + 0 适应窗口`;
    sizeStage();
    const after = stage.getBoundingClientRect();
    viewport.scrollTo(after.left - viewport.getBoundingClientRect().left + pointX * after.width - x * viewport.clientWidth,
      after.top - viewport.getBoundingClientRect().top + pointY * after.height - y * viewport.clientHeight);
  }
  viewport.addEventListener('wheel', event => {
    event.preventDefault();
    const rect = viewport.getBoundingClientRect();
    changeZoom(zoomFactor * (event.deltaY < 0 ? 1.12 : 1 / 1.12), (event.clientX - rect.left) / viewport.clientWidth, (event.clientY - rect.top) / viewport.clientHeight);
  }, {passive: false});
  guide.addEventListener('change', () => { original.hidden = !guide.checked; });
  dialog.querySelectorAll('[name="sd-retouch-background"]').forEach(input => {
    input.addEventListener('change', () => { viewport.dataset.background = input.value; });
  });
  undo.addEventListener('click', () => history(-1));
  redo.addEventListener('click', () => history(1));
  function shortcut(event) {
    if (!dialog.open || !(event.metaKey || event.ctrlKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (['+', '=', '-', '0'].includes(key)) {
      event.preventDefault();
      changeZoom(key === '0' ? 1 : zoomFactor * (key === '-' ? 1 / 1.25 : 1.25));
      return;
    }
    if (key !== 'z') return;
    event.preventDefault();
    event.stopPropagation();
    history(event.shiftKey ? 1 : -1);
  }
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  apply.addEventListener('click', async () => {
    if (busy || active || (!applied && Number(feather.value) === 0)) return;
    busy = true;
    controls();
    status.textContent = '正在自动贴合边缘并保存原尺寸 PNG…';
    try {
      await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
      const output = new OffscreenCanvas(width, height);
      const target = output.getContext('2d', {willReadFrequently: true});
      replay(target, cutout, original);
      refineEdges(target, original);
      softenAlpha(target, Number(feather.value));
      resolvedBlob = await output.convertToBlob({type: 'image/png'});
      dialog.close();
    } catch (error) {
      console.warn('Unable to save retouch', error);
      status.textContent = '保存失败，请重试。';
      busy = false;
      controls();
    }
  });
  replay(context, cutout, source);
  if (refineEdges(context, source)) {
    record({mode: 'refine'});
    status.textContent = '边缘已自动精修';
  }
  controls();
  panel.append(dialog);
  return new Promise(resolve => {
    const resize = new ResizeObserver(() => sizeStage(true));
    dialog.addEventListener('close', () => {
      document.removeEventListener('keydown', shortcut, true);
      resize.disconnect();
      dialog.remove();
      resolve(resolvedBlob || null);
    }, {once: true});
    dialog.showModal();
    document.addEventListener('keydown', shortcut, true);
    sizeStage();
    resize.observe(viewport);
  });
}
