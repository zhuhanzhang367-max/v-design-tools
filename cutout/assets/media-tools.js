(() => {
  const base = new URL('.', document.currentScript.src);
  const toolsPage = document.getElementById('factory-studio');
  let job = {};
  const jobs = [];
  let nextJobId = 1;
  let queueRunning = false;
  let queuePaused = false;
  let exporting = false;
  let batchNotice = '';
  let hasCompletedRound = false;
  let cutoutWorker;
  let cutoutIdleTimer;
  let regionPicker;

  function cutoutPage() {
    return `<section class="af-panel sd-media-tool sd-cutout" data-factory-media="cutout" lang="zh-CN" aria-labelledby="sd-cutout-title">
      <header class="sd-cutout-heading">
        <h1 id="sd-cutout-title">抠图处理</h1>
        <p class="af-muted">一键去背景，留下主体。支持批量上传，自动逐张抠图，导出透明 PNG。</p>
      </header>
      <div class="sd-cutout-drop" data-media-drop>
        <label class="sd-cutout-picker">
          <input type="file" multiple data-media-input accept=".png,.jpg,.jpeg,.webp,.heic,.heif,image/heic,image/heif" aria-describedby="sd-cutout-formats">
          <span class="af-btn" data-media-pick>选择图片</span>
        </label>
        <p class="sd-cutout-drop-hint">拖入一张或多张图片，自动开始抠图</p>
        <p class="af-muted" id="sd-cutout-formats">PNG、JPG、WebP、HEIC / HEIF，单张最多 25 MB</p>
        <p data-media-file hidden></p>
      </div>
      <div class="sd-batch-header" data-batch-header hidden>
        <p class="af-muted" data-batch-status role="status" aria-live="polite"></p>
        <button type="button" class="af-btn" data-batch-pause>暂停队列</button>
      </div>
      <div class="sd-batch-list" data-batch-list role="list" aria-label="图片处理队列" hidden></div>
      <p class="af-muted" data-batch-notice role="status" hidden></p>
      <div class="sd-cutout-actions">
        <div class="af-row sd-cutout-action-row">
          <div class="sd-cutout-followup" data-media-followup hidden>
            <div class="sd-cutout-subject-actions">
              <button type="button" class="af-btn" data-media-region disabled>手动选择</button>
              <button type="button" class="af-btn" data-media-region-clear hidden>恢复自动识别</button>
            </div>
            <span class="sd-sr-only" data-media-mode>当前：自动识别</span>
          </div>
          <button type="button" class="af-btn primary sd-cutout-start" data-media-start disabled>开始抠图</button>
          <button type="button" class="af-btn" data-media-cancel hidden>取消</button>
        </div>
        <p class="af-muted" data-media-status role="status" aria-live="polite"></p>
      </div>
      <div class="sd-media-previews sd-cutout-previews" data-media-previews hidden></div>
      <div class="sd-cutout-result-actions" data-media-result-actions hidden>
        <button type="button" class="af-btn primary sd-retouch-open" data-media-retouch>手动精修</button>
        <div class="sd-cutout-download-actions">
          <button type="button" class="af-btn" data-media-download>下载图片</button>
          <button type="button" class="af-btn primary" data-batch-export>全部导出 ZIP</button>
        </div>
      </div>
      <dialog class="sd-cutout-dialog" data-media-region-dialog aria-labelledby="sd-cutout-region-title">
        <h2 id="sd-cutout-region-title">手动选择</h2>
        <p id="sd-cutout-region-hint">在图上拖出选框，圈住完整主体，发丝和衣角也留一点空间。框内由 AI 去背景，框外变透明，导出尺寸和主体位置保持不变。</p>
        <div class="sd-cutout-region-wrap">
          <div class="sd-cutout-region-stage" data-media-region-stage tabindex="0" role="group" aria-label="主体框选画布" aria-describedby="sd-cutout-region-hint sd-cutout-region-keyboard">
            <img alt="用于框选主体的原图" draggable="false">
            <span class="sd-cutout-region-box" data-media-region-box hidden></span>
            <span class="sd-cutout-region-cursor" data-media-region-cursor aria-hidden="true"></span>
          </div>
        </div>
        <p class="sd-cutout-region-keys af-muted" id="sd-cutout-region-keyboard">键盘操作：方向键移动光标，按住 Shift 可加快移动。两次按空格确定两个角。</p>
        <div class="sd-cutout-region-footer">
          <p class="af-muted" data-media-region-status role="status"></p>
          <form method="dialog" class="af-row">
            <button class="af-btn" value="cancel">取消</button>
            <button class="af-btn primary" value="apply" data-media-region-apply disabled>重新抠图</button>
          </form>
        </div>
      </dialog>
    </section>`;
  }

  function size(bytes) {
    return bytes >= 1048576 ? (bytes / 1048576).toFixed(2) + ' MB' : (bytes / 1024).toFixed(1) + ' KB';
  }

  function preview(parent, src, title, rect) {
    const figure = document.createElement('figure');
    const image = new Image();
    const caption = document.createElement('figcaption');
    image.alt = caption.textContent = title;
    const viewport = document.createElement('div');
    viewport.className = 'sd-cutout-viewport';
    viewport.tabIndex = 0;
    viewport.setAttribute('role', 'region');
    viewport.setAttribute('aria-label', title + '预览');
    viewport.dataset.mediaViewport = '';
    if (parent.children.length) {
      viewport.classList.add('sd-cutout-result');
      figure.classList.add('sd-cutout-result-figure');
    }
    else if (rect) {
      const tag = document.createElement('span');
      tag.className = 'sd-cutout-preview-tag';
      tag.textContent = '已框选主体';
      caption.append(tag);
    }
    image.addEventListener('load', () => {
      image.style.setProperty('--image-width', image.naturalWidth + 'px');
    }, {once: true});
    if (viewport.classList.contains('sd-cutout-result')) {
      viewport.title = '双击查看大图';
      viewport.addEventListener('dblclick', () => openImageViewer(image.src, job.background || 'grid'));
    }
    viewport.append(image);
    figure.append(caption, viewport);
    image.src = src;
    parent.append(figure);
  }

  async function openImageViewer(src, background) {
    if (toolsPage.querySelector('.sd-cutout-image-viewer[open]')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'sd-cutout-dialog sd-cutout-image-viewer';
    dialog.setAttribute('aria-label', '抠图结果大图预览');
    dialog.innerHTML = `<button type="button" class="af-btn sd-cutout-viewer-close" aria-label="关闭预览" title="关闭（Esc）">×</button>
      <div class="sd-cutout-viewer-viewport" tabindex="0" role="region" aria-label="可缩放的抠图结果"><div class="sd-cutout-viewer-stage"><img alt="抠图结果大图" draggable="false"></div></div>
      <div class="sd-cutout-viewer-controls"><button type="button" class="af-btn" data-viewer-zoom="out" aria-label="缩小">−</button><span data-viewer-label>适应窗口</span><button type="button" class="af-btn" data-viewer-zoom="in" aria-label="放大">+</button><button type="button" class="af-btn" data-viewer-zoom="fit">适应窗口</button></div>`;
    const viewport = dialog.querySelector('.sd-cutout-viewer-viewport');
    const stage = viewport.querySelector('.sd-cutout-viewer-stage');
    const image = viewport.querySelector('img');
    let zoom = 1;
    viewport.dataset.background = background;
    function setZoom(value, x = viewport.clientWidth / 2, y = viewport.clientHeight / 2, preserveAnchor = true) {
      if (!image.naturalWidth || !dialog.open) return;
      const bounds = viewport.getBoundingClientRect();
      const old = image.getBoundingClientRect();
      const pointX = old.width ? (bounds.left + viewport.clientLeft + x - old.left) / old.width : .5;
      const pointY = old.height ? (bounds.top + viewport.clientTop + y - old.top) / old.height : .5;
      zoom = value === 'fit' ? 1 : Math.max(.25, Math.min(8, value));
      const fit = Math.min((viewport.clientWidth - 32) / image.naturalWidth, (viewport.clientHeight - 32) / image.naturalHeight, 1);
      const width = Math.max(1, image.naturalWidth * fit * zoom);
      const height = Math.max(1, image.naturalHeight * fit * zoom);
      image.style.width = width + 'px';
      image.style.height = height + 'px';
      stage.style.width = Math.max(viewport.clientWidth, width + 32) + 'px';
      stage.style.height = Math.max(viewport.clientHeight, height + 32) + 'px';
      if (value === 'fit' || !preserveAnchor) viewport.scrollTo(0, 0);
      else {
        const next = image.getBoundingClientRect();
        viewport.scrollBy(next.left + pointX * next.width - bounds.left - viewport.clientLeft - x,
          next.top + pointY * next.height - bounds.top - viewport.clientTop - y);
      }
      dialog.querySelector('[data-viewer-label]').textContent = zoom === 1 ? '适应窗口' : Math.round(zoom * 100) + '%';
    }
    // Decode before showing the modal so it paints at the fitted size on its
    // first frame, without a visible intrinsic-size-to-fit resize.
    dialog.querySelector('[data-viewer-zoom="in"]').addEventListener('click', () => setZoom(zoom * 1.25));
    dialog.querySelector('[data-viewer-zoom="out"]').addEventListener('click', () => setZoom(zoom / 1.25));
    dialog.querySelector('[data-viewer-zoom="fit"]').addEventListener('click', () => setZoom('fit'));
    dialog.querySelector('.sd-cutout-viewer-close').addEventListener('click', () => dialog.close());
    viewport.addEventListener('wheel', event => {
      event.preventDefault();
      if (!event.deltaY) return;
      const bounds = viewport.getBoundingClientRect();
      setZoom(zoom * (event.deltaY < 0 ? 1.12 : 1 / 1.12), event.clientX - bounds.left, event.clientY - bounds.top);
    }, {passive: false});
    dialog.addEventListener('keydown', event => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || !['+', '=', '-', '0'].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      setZoom(event.key === '0' ? 'fit' : zoom * (event.key === '-' ? 1 / 1.25 : 1.25));
    });
    dialog.addEventListener('close', () => dialog.remove(), {once: true});
    image.src = src;
    try { await image.decode(); }
    catch (error) { console.warn('Unable to open result preview', error); return; }
    toolsPage.querySelector('[data-factory-media]').append(dialog);
    dialog.showModal();
    setZoom(.8, viewport.clientWidth / 2, viewport.clientHeight / 2, false);
    viewport.focus();
  }

  function syncCutoutPreview(panel, job) {
    const previews = panel.querySelector('[data-media-previews]');
    previews.dataset.zoom = 'fit';
    previews.dataset.background = 'grid';
  }

  function syncCutoutOptions(panel, job) {
    const select = panel.querySelector('[data-media-region]');
    const clear = panel.querySelector('[data-media-region-clear]');
    select.disabled = !job.source || !!job.controller || !!job.retouching || job.state === 'queued';
    select.textContent = '手动选择';
    clear.hidden = !job.rect;
    clear.disabled = select.disabled;
    panel.querySelector('[data-media-followup]').hidden = !hasCompletedRound;
    panel.querySelector('[data-media-mode]').textContent = job.rect ? '当前：框选主体' : '当前：自动识别';
    panel.querySelector('[data-media-start]').textContent = job.rect ? '重新处理选区' : job.file ? '重新抠图' : '开始抠图';
    panel.querySelector('[data-media-start]').hidden = hasCompletedRound && !!job.source;
  }

  function updateCutoutOptions(options, message) {
    if (job.controller || job.retouching || job.state === 'queued') return;
    Object.assign(job, options);
    job.message = message;
    sync();
  }

  function openRegionPicker(panel) {
    const dialog = panel.querySelector('[data-media-region-dialog]');
    const stage = dialog.querySelector('[data-media-region-stage]');
    const img = stage.querySelector('img');
    if (!job.source || job.controller || job.retouching || job.state === 'queued' || dialog.open) return;
    const picker = {dialog, stage, img, rect: job.rect, cursor: {x: .5, y: .5}};
    regionPicker = picker;
    dialog.returnValue = '';
    dialog.querySelector('[data-media-region-status]').textContent = '';
    img.src = job.source;
    dialog.addEventListener('close', () => {
      regionPicker = null;
      img.removeAttribute('src');
      if (dialog.returnValue === 'apply' && picker.rect) {
        updateCutoutOptions({rect: picker.rect}, '已选定主体范围，正在重新抠图。');
        process();
      }
    }, {once: true});
    dialog.showModal();
    stage.focus();
    renderRegion(picker);
  }

  const unit = value => Math.min(1, Math.max(0, value));

  function pointerPoint(picker, event) {
    const bounds = picker.img.getBoundingClientRect();
    return {
      x: unit((event.clientX - bounds.left) / bounds.width),
      y: unit((event.clientY - bounds.top) / bounds.height)
    };
  }

  function regionBetween(a, b) {
    return {x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y)};
  }

  function renderRegion(picker) {
    const box = picker.stage.querySelector('[data-media-region-box]');
    const cursor = picker.stage.querySelector('[data-media-region-cursor]');
    const rect = picker.anchor ? regionBetween(picker.anchor, picker.cursor) : picker.rect;
    box.hidden = !rect;
    if (rect) {
      for (const [property, key] of [['left', 'x'], ['top', 'y'], ['width', 'width'], ['height', 'height']]) {
        box.style[property] = rect[key] * 100 + '%';
      }
    }
    cursor.style.left = picker.cursor.x * 100 + '%';
    cursor.style.top = picker.cursor.y * 100 + '%';
    picker.dialog.querySelector('[data-media-region-apply]').disabled = !picker.rect || !!picker.anchor;
  }

  function finishRegion(picker) {
    const rect = regionBetween(picker.anchor, picker.cursor);
    const valid = rect.width * picker.img.naturalWidth >= 8 && rect.height * picker.img.naturalHeight >= 8;
    picker.anchor = null;
    if (valid) picker.rect = rect;
    picker.dialog.querySelector('[data-media-region-status]').textContent = valid
      ? '已选定主体。可以重画或点击重新抠图。'
      : '选区太小，请拖出一个能圈住完整主体的范围。';
    renderRegion(picker);
  }

  function sync() {
    const panel = toolsPage.querySelector('[data-factory-media]');
    if (!panel) return;
    syncBatch(panel);
    const fileLabel = panel.querySelector('[data-media-file]');
    const download = panel.querySelector('[data-media-download]');
    const previews = panel.querySelector('[data-media-previews]');
    fileLabel.hidden = !job.file;
    fileLabel.textContent = job.file ? job.file.name + ' · ' + size(job.file.size) : '';
    panel.querySelector('[data-media-input]').disabled = false;
    panel.querySelector('[data-media-start]').disabled = !job.file || !!job.controller || !!job.retouching || job.state === 'queued';
    panel.querySelector('[data-media-cancel]').hidden = !job.controller;
    const status = panel.querySelector('[data-media-status]');
    if (status.textContent !== (job.message || '')) status.textContent = job.message || '';
    panel.querySelector('[data-media-drop]').setAttribute('aria-disabled', 'false');
    panel.querySelector('[data-media-pick]').textContent = jobs.length ? '添加图片' : '选择图片';
    syncCutoutPreview(panel, job);
    syncCutoutOptions(panel, job);
    download.hidden = !job.outputURL;
    download.disabled = !!(job.retouching || job.controller);
    panel.querySelector('[data-media-result-actions]').hidden = !job.outputURL;
    const previewKey = job.source ? job.source + (job.outputURL || '') + (job.rect ? JSON.stringify(job.rect) : '') : '';
    if (previews.dataset.key !== previewKey) {
      previews.replaceChildren();
      previews.dataset.key = previewKey;
      previews.hidden = !previewKey;
      if (previewKey) {
        preview(previews, job.source, '原图', job.rect);
        if (job.outputURL) preview(previews, job.outputURL, '抠图结果');
      }
    }
    panel.querySelectorAll('[data-media-retouch]').forEach(button => {button.hidden = !job.outputURL; button.disabled = !!(job.retouching || job.controller || job.state === 'queued');});
  }

  function recordResult(item, blob, message) {
    // The main preview and selected thumbnail always follow the latest
    // completed result, while the queue is free to process the next item.
    job = item;
    if (item.outputURL) URL.revokeObjectURL(item.outputURL);
    item.blob = blob;
    item.outputURL = URL.createObjectURL(blob);
    item.message = message;
    item.state = 'done';
    sync();
  }

  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function downloadResult() {
    if (job.blob) saveBlob(job.blob, job.file.name.replace(/\.[^.]+$/, '') + '-透明.png');
  }

  function syncBatch(panel) {
    const header = panel.querySelector('[data-batch-header]');
    header.hidden = !jobs.length;
    const done = jobs.filter(item => item.blob).length;
    const pending = jobs.filter(item => item.state === 'queued').length;
    const failed = jobs.filter(item => item.state === 'error').length;
    const running = jobs.find(item => item.state === 'processing');
    panel.querySelector('[data-batch-status]').textContent = `共 ${jobs.length} 张 · 已完成 ${done} 张` +
      (running ? ` · 正在处理第 ${jobs.indexOf(running) + 1} 张` : pending ? ` · 等待 ${pending} 张` : '') +
      (failed ? ` · 失败 ${failed} 张（可选中后重试）` : '') + (queuePaused ? ' · 已暂停' : '');
    const pause = panel.querySelector('[data-batch-pause]');
    pause.hidden = !pending && !running;
    pause.textContent = queuePaused ? '继续队列' : '暂停队列';
    const exportButton = panel.querySelector('[data-batch-export]');
    exportButton.disabled = exporting || !done || jobs.some(item => item.retouching);
    exportButton.textContent = exporting ? '正在打包…' : pending || running ? `导出已完成 ${done} 张` : `全部导出 ZIP（${done}）`;
    const list = panel.querySelector('[data-batch-list]');
    list.hidden = !jobs.length;
    for (const item of jobs) {
      let card = item.card;
      if (!card) {
        card = document.createElement('button');
        card.type = 'button'; card.className = 'sd-batch-card'; card.dataset.batchSelect = item.id;
        const image = new Image(); image.alt = ''; image.loading = 'lazy';
        const name = document.createElement('span'); name.className = 'sd-batch-name'; name.textContent = item.file.name;
        const state = document.createElement('span'); state.className = 'sd-batch-state';
        card.append(image, name, state); list.append(card); item.card = card;
      }
      const url = item.outputURL || item.source;
      if (url && card.querySelector('img').getAttribute('src') !== url) card.querySelector('img').src = url;
      card.setAttribute('aria-pressed', String(item === job));
      card.dataset.state = item.state;
      const message = item.state === 'processing' ? item.message : ({queued:'等待处理', done:'已完成', error:'处理失败', cancelled:'已取消'}[item.state] || '');
      card.querySelector('.sd-batch-state').textContent = message;
      card.title = item.file.name + ' · ' + message;
    }
    const notice = panel.querySelector('[data-batch-notice]');
    notice.hidden = !batchNotice; notice.textContent = batchNotice;
  }

  async function exportBatch() {
    if (exporting || jobs.some(item => item.retouching)) return;
    const results = jobs.filter(item => item.blob).map(item => ({name:item.file.name, blob:item.blob}));
    if (!results.length) return;
    exporting = true; batchNotice = ''; sync();
    try {
      const {createBatchZip} = await import(new URL('batch-export.mjs?v=15', base));
      const archive = await createBatchZip(results);
      saveBlob(archive, '抠图结果-' + results.length + '张.zip');
    } catch (error) { batchNotice = '打包失败，请重试或单张下载。'; console.warn(error); }
    finally { exporting = false; sync(); }
  }

  function processInWorker(file, signal, status, options) {
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();
      clearTimeout(cutoutIdleTimer);
      const worker = cutoutWorker ||= new Worker(new URL('cutout-worker.mjs?v=26', base), {type: 'module'});
      function finish(callback, value, reset = false) {
        signal.removeEventListener('abort', cancel);
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        const stop = () => {
          worker.terminate();
          cutoutWorker = null;
        };
        if (reset) stop();
        else cutoutIdleTimer = setTimeout(stop, 5 * 60 * 1000);
        callback(value);
      }
      const cancel = () => finish(reject, Error('已取消处理'), true);
      signal.addEventListener('abort', cancel, {once: true});
      worker.onmessage = ({data}) => {
        if (data.message) status(data.message);
        else if (data.error) finish(reject, Error(data.error), data.resetWorker);
        else finish(resolve, data);
      };
      worker.onerror = worker.onmessageerror = () => finish(reject, Error('抠图引擎加载失败，请重试'), true);
      try {
        worker.postMessage({file, ...options});
      } catch (error) {
        finish(reject, error, true);
      }
    });
  }

  async function processItem(item) {
    const panel = toolsPage.querySelector('[data-factory-media]');
    const controller = new AbortController();
    item.controller = controller; item.state = 'processing';
    const status = message => { item.message = message; sync(); };
    status(item.rect ? '正在读取选区…' : '正在读取图片…');
    try {
      if (!item.source) {
        status('正在转换 HEIC / HEIF…');
        const {prepareImageFile} = await import(new URL('image-import.mjs?v=23', base));
        item.inputFile = await prepareImageFile(item.file, {signal:controller.signal});
        item.source = URL.createObjectURL(item.inputFile);
        sync();
      }
      controller.signal.throwIfAborted();
      const {blob, engine, diagnostics} = await processInWorker(item.inputFile || item.file, controller.signal, status,
        {rect:item.rect, preserveSubject:true});
      if (!blob?.size) throw Error('抠图未返回结果，请重试。');
      const description = engine === 'transparent' ? '已保留透明区域' : '自动抠图完成 · 轻柔边缘';
      const guidance = diagnostics?.clippedBySelection ? ' · 可扩大选区重试' : '';
      recordResult(item, blob, description + ' · ' + size(blob.size) + guidance);
      requestAnimationFrame(() => panel.querySelector('[data-media-previews]')?.scrollIntoView({behavior:'auto', block:'start'}));
    } catch (error) {
      item.state = controller.signal.aborted ? 'cancelled' : 'error';
      item.message = controller.signal.aborted ? '已取消，点击重新抠图可重试' : error.message;
    } finally { item.controller = null; sync(); }
  }

  async function drainQueue() {
    if (queueRunning || queuePaused) return;
    queueRunning = true;
    try {
      while (!queuePaused) {
        const next = jobs.find(item => item.state === 'queued' && !item.retouching);
        if (!next) break;
        await processItem(next);
      }
    } finally {
      queueRunning = false;
      if (jobs.length && !jobs.some(item => item.state === 'queued' || item.state === 'processing')) hasCompletedRound = true;
      sync();
    }
  }

  function process() {
    if (!job.file || job.controller || job.retouching) return;
    job.state = 'queued'; job.message = '等待重新处理'; queuePaused = false;
    sync(); drainQueue();
  }

  async function retouchCutout(panel) {
    const item = job;
    if (!item.outputURL || item.retouching || item.controller || item.state === 'queued') return;
    item.retouching = true; sync();
    try {
      const {openCutoutRetouch} = await import(new URL('cutout-retouch.mjs?v=21', base));
      const blob = await openCutoutRetouch(panel, item.source, item.outputURL);
      if (blob) recordResult(item, blob, '已应用精修 · ' + size(blob.size));
    } catch (error) { console.warn(error); item.message = '精修工具未能打开，请重试。'; }
    finally { item.retouching = false; sync(); drainQueue(); }
  }

  function selectFiles(files) {
    const incoming = Array.from(files || []);
    let invalid = 0; let first;
    for (const file of incoming) {
      const heic = /\.(heic|heif)$/i.test(file.name) || /^image\/hei[cf](?:-sequence)?$/i.test(file.type);
      if ((!/\.(png|jpe?g|webp)$/i.test(file.name) && !heic) || !file.size || file.size > 25 * 1048576) { invalid++; continue; }
      const item = {id:String(nextJobId++), file, source:heic ? null : URL.createObjectURL(file), state:'queued', message:'等待处理'};
      jobs.push(item); first ||= item;
    }
    if (first && !job.file) job = first;
    batchNotice = invalid ? `已跳过 ${invalid} 个文件，请使用 25 MB 以内的 PNG、JPG、WebP 或 HEIC / HEIF。` : '';
    sync(); drainQueue();
  }

  toolsPage.addEventListener('change', event => {
    const target = event.target;
    if (target.matches('[data-media-input]')) {
      selectFiles(target.files);
      target.value = '';
    }
  });

  toolsPage.addEventListener('dragover', event => {
    const drop = event.target.closest('[data-media-drop]');
    if (!drop || !event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    drop.classList.add('is-dragging');
  });

  toolsPage.addEventListener('dragleave', event => {
    const drop = event.target.closest('[data-media-drop]');
    if (drop && !drop.contains(event.relatedTarget)) drop.classList.remove('is-dragging');
  });

  toolsPage.addEventListener('drop', event => {
    const drop = event.target.closest('[data-media-drop]');
    if (!drop || !event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    drop.classList.remove('is-dragging');
    selectFiles(event.dataTransfer.files);
  });

  toolsPage.addEventListener('pointerdown', event => {
    const picker = regionPicker;
    if (!picker?.stage.contains(event.target) || !picker.img.naturalWidth || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    picker.stage.focus({preventScroll: true});
    picker.stage.setPointerCapture(event.pointerId);
    picker.pointerId = event.pointerId;
    picker.anchor = picker.cursor = pointerPoint(picker, event);
    renderRegion(picker);
  });

  toolsPage.addEventListener('pointermove', event => {
    const picker = regionPicker;
    if (picker?.pointerId !== event.pointerId) return;
    picker.cursor = pointerPoint(picker, event);
    renderRegion(picker);
  });

  toolsPage.addEventListener('pointerup', event => {
    const picker = regionPicker;
    if (picker?.pointerId !== event.pointerId) return;
    picker.pointerId = null;
    picker.cursor = pointerPoint(picker, event);
    finishRegion(picker);
  });

  toolsPage.addEventListener('lostpointercapture', event => {
    const picker = regionPicker;
    if (picker?.pointerId !== event.pointerId) return;
    picker.pointerId = null;
    picker.anchor = null;
    renderRegion(picker);
  });

  toolsPage.addEventListener('keydown', event => {
    const picker = regionPicker;
    if (event.target !== picker?.stage || !picker.img.naturalWidth || picker.pointerId != null) return;
    const movements = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
    const direction = movements[event.key];
    if (direction) {
      event.preventDefault();
      const step = event.shiftKey ? .05 : .01;
      picker.cursor = {x: unit(picker.cursor.x + direction[0] * step), y: unit(picker.cursor.y + direction[1] * step)};
      renderRegion(picker);
    } else if (event.key === ' ' && !event.repeat) {
      event.preventDefault();
      if (picker.anchor) finishRegion(picker);
      else {
        picker.anchor = picker.cursor;
        picker.dialog.querySelector('[data-media-region-status]').textContent = '已确定第一个角。移动光标，再按空格确定另一个角。';
        renderRegion(picker);
      }
    }
  });

  toolsPage.addEventListener('click', event => {
    const card = event.target.closest('[data-batch-select]');
    if (card) {
      if (regionPicker || jobs.some(item => item.retouching) || toolsPage.querySelector('dialog[open]')) return;
      const item = jobs.find(item => item.id === card.dataset.batchSelect);
      if (item) { job = item; sync(); }
      return;
    }
    if (event.target.closest('[data-batch-export]')) { exportBatch(); return; }
    if (event.target.closest('[data-batch-pause]')) { queuePaused = !queuePaused; sync(); if (!queuePaused) drainQueue(); return; }
    const retouch = event.target.closest('[data-media-retouch]');
    if (retouch) {
      retouchCutout(retouch.closest('[data-factory-media]'));
      return;
    }
    const region = event.target.closest('[data-media-region], [data-media-region-clear]');
    if (region) {
      if (region.hasAttribute('data-media-region')) openRegionPicker(region.closest('[data-factory-media]'));
      else {
        updateCutoutOptions({rect: undefined}, '已恢复整图自动识别，正在重新抠图。');
        process();
      }
      return;
    }
    if (event.target.closest('[data-media-download]')) downloadResult();
    if (event.target.closest('[data-media-cancel]')) { queuePaused = true; job.controller?.abort(); }
    if (event.target.closest('[data-media-start]')) process();

  });

  toolsPage.innerHTML = cutoutPage();
  sync();
})();
