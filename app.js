(() => {
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  const state = {
    width: 1200,
    height: 800,
    background: '',
    backgroundKind: 'image',
    backgroundVideoUrl: '',
    backgroundVideoDuration: 0,
    backgroundFileName: '',
    elements: [],
    selectedId: null,
    zoom: 0.75,
    panX: 0,
    panY: 0,
    tool: 'select',
    history: [],
    historyIndex: -1,
    interaction: null,
    snapGuides: { x: null, y: null },
    logoReplaceTargetId: null,
    badgeReplaceTargetId: null,
  };

  const refs = {
    stage: $('#stage'),
    viewport: $('#canvasViewport'),
    elementsLayer: $('#elementsLayer'),
    backgroundImage: $('#backgroundImage'),
    backgroundVideo: $('#backgroundVideo'),
    layerList: $('#layerList'),
    layerCount: $('#layerCount'),
    inspector: $('#inspector'),
    inspectorEmpty: $('#inspectorEmpty'),
    dynamicControls: $('#dynamicContentControls'),
    bgInput: $('#backgroundInput'),
    bgStatus: $('#backgroundStatus'),
    canvasSize: $('#canvasSize'),
    zoomLabel: $('#zoomLabel'),
    toast: $('#toast'),
    dropHint: $('#dropHint'),
    logoPicker: $('#logoPicker'),
    badgePicker: $('#badgePicker'),
    searchPicker: $('#searchPicker'),
    logoUploadInput: $('#logoUploadInput'),
    badgeUploadInput: $('#badgeUploadInput'),
  };

  const typeMeta = {
    logo: { icon: '◆', name: '品牌 Logo' },
    badge: { icon: '◤', name: '左下角标' },
    search: { icon: '⌕', name: '搜索框' },
  };

  const logoOptions = [
    { src: 'assets/logos/weidian-logo.png', label: '微店 Logo' },
    { src: 'assets/logos/weidian-logo-reverse.png', label: '微店 Logo 反白', dark: true },
    { src: 'assets/logos/weidian-logo-full-white.png', label: '微店 Logo 全反白', dark: true },
    { src: 'assets/logos/weidian-cn-en.png', label: '中英组合' },
    { src: 'assets/logos/weidian-cn-en-reverse.png', label: '中英组合反白', dark: true },
    { src: 'assets/logos/weidian-cn-en-full-white.png', label: '中英组合全反白', dark: true },
    { src: 'assets/logos/weidian-english.png', label: '英文 Logo' },
    { src: 'assets/logos/weidian-en-reverse.png', label: '英文 Logo 反白', dark: true },
    { src: 'assets/logos/weidian-en-full-white.png', label: '英文 Logo 全反白', dark: true },
    { src: 'assets/logos/weidian-park.png', label: '微店 Park' },
    { src: 'assets/logos/weidian-park-compact.png', label: '微店 Park 紧凑版' },
  ];

  const searchVariantNames = {
    white: '纯白底',
    whiteOpaque: '白底半透明',
    black: '黑底',
  };
  const DEFAULT_BADGE_COLOR = '#FFD34E';
  const BADGE_FONT_STACK = '"MO UD ShinGo SC", "PingFang SC", sans-serif';
  const badgeOptions = [
    { src: 'assets/badges/gold-badge-1.png', label: '金色角标 1' },
    { src: 'assets/badges/gold-badge-2.png', label: '金色角标 2' },
  ];
  const SEARCH_FONT_FAMILY = '"MO UD ShinGo Gb4", "PingFang SC", sans-serif';
  const SEARCH_ASPECT_RATIO = 1878 / 166;
  const SAFE_EDGE_MARGIN = 24;
  const SEARCH_FRAME = {
    height: 39,
    fontSize: 21,
    iconScale: 1.16,
    logoScale: 1.3,
    letterSpacing: 0,
    paddingX: 26,
    gap: 4,
    logoTextExtraGap: 1,
    logoRatio: 1380 / 730,
    radius: 16 / 166,
    border: 3 / 166,
  };
  const BADGE_TEMPLATE_SRC = badgeOptions[0].src;
  const BADGE_ASPECT_RATIO = 1.65;
  const DEFAULT_LOGO_RATIO = 1380 / 730;
  const BADGE_TEXT_ANGLE = -20;
  const BADGE_TEXT_ORIGIN_Y = 0.52;
  const BADGE_TEXT_GAP = 3;
  const BADGE_TEXT_SCALE = 0.88;
  const BADGE_LINE1_SCALE = 1.08;
  const BADGE_LINE2_SCALE = 0.92;
  const BADGE_TEXT_LAYOUT = { line1: { x: 0.48, maxWidth: 0.54 }, line2: { x: 0.48, maxWidth: 0.46 } };

  const uid = () => `el_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const formatDuration = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  const selected = () => state.elements.find((item) => item.id === state.selectedId);
  const deepCopy = (data) => JSON.parse(JSON.stringify(data));

  function captureInitialTransform(item) {
    item.initialTransform = {
      x: item.x,
      y: item.y,
      w: item.w,
      h: item.h,
      rotation: item.rotation,
      scale: item.type === 'search' ? getSearchScale(item) : null,
    };
    item.initialRotation = item.rotation;
    return item;
  }

  function createSampleBackground() {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 1200, 800);
    gradient.addColorStop(0, '#f5f1ea');
    gradient.addColorStop(.45, '#e5dad0');
    gradient.addColorStop(1, '#9a7e6d');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1200, 800);

    ctx.fillStyle = 'rgba(255,255,255,.58)';
    ctx.beginPath(); ctx.arc(890, 310, 270, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d8c1ad';
    ctx.beginPath(); ctx.ellipse(870, 390, 165, 280, -.22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b38c76';
    ctx.beginPath(); ctx.ellipse(870, 285, 110, 112, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#332922';
    ctx.beginPath(); ctx.arc(870, 258, 114, Math.PI, Math.PI * 2); ctx.fill();

    ctx.fillStyle = 'rgba(77,54,41,.17)';
    ctx.fillRect(0, 660, 1200, 140);
    ctx.fillStyle = 'rgba(255,255,255,.42)';
    ctx.fillRect(54, 74, 520, 490);
    ctx.strokeStyle = 'rgba(92,70,57,.1)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.arc(80 + i * 145, 690 - (i % 2) * 20, 100 + i * 6, Math.PI * 1.05, Math.PI * 1.87);
      ctx.stroke();
    }
    return canvas.toDataURL('image/jpeg', .9);
  }

  function createElement(type, overrides = {}) {
    const base = {
      id: uid(), type, name: typeMeta[type].name,
      x: 70, y: 70, w: 220, h: 90,
      rotation: 0, initialRotation: 0, opacity: 1, hidden: false, locked: false,
      props: {},
    };
    const presets = {
      logo: { w: 41 * DEFAULT_LOGO_RATIO, h: 41, props: { src: 'assets/logos/weidian-logo.png', label: '微店 Logo', aspectRatio: DEFAULT_LOGO_RATIO } },
      badge: {
        w: 220, h: 220 / BADGE_ASPECT_RATIO,
        props: {
          label: badgeOptions[0].label,
          templateSrc: BADGE_TEMPLATE_SRC,
          aspectRatio: BADGE_ASPECT_RATIO,
          line1: '微店10月生日热爱榜',
          line2: 'TOP3奖励',
          color: DEFAULT_BADGE_COLOR,
          fontWeight: 700,
        },
      },
    search: { w: 440, h: SEARCH_FRAME.height, props: { variant: 'whiteOpaque', personName: '赵丽颖', aspectRatio: SEARCH_ASPECT_RATIO, scale: 1 } },
    };
    return { ...base, ...presets[type], ...overrides, props: { ...presets[type].props, ...(overrides.props || {}) } };
  }

  function applyInitialPlacement(item) {
    if (item.type === 'logo') {
      item.x = Math.round((state.width - item.w) / 2);
      item.y = 24;
    } else if (item.type === 'search') {
      item.x = Math.round((state.width - item.w) / 2);
      item.y = Math.round(state.height - 30 - item.h);
    } else if (item.type === 'badge') {
      item.x = 0;
      item.y = Math.round(state.height - item.h);
    }
    return captureInitialTransform(item);
  }

  function init() {
    state.background = createSampleBackground();
    state.elements = [createElement('logo'), createElement('badge'), createElement('search')].map(applyInitialPlacement);
    resizeSearchToContent(state.elements.find((item) => item.type === 'search'), true);
    state.elements.forEach(captureInitialTransform);
    state.selectedId = state.elements[2].id;
    buildLogoPicker();
    bindEvents();
    renderAll();
    fitCanvas();
    commitHistory();
    document.fonts?.ready?.then(() => {
      state.elements.filter((item) => item.type === 'search').forEach((item) => {
        resizeSearchToContent(item, true);
        constrainToSafeArea(item, true);
      });
      renderAll();
      commitHistory();
    });
  }

  function bindEvents() {
    $('#backgroundUploadBtn').addEventListener('click', () => refs.bgInput.click());
    refs.bgInput.addEventListener('change', (event) => loadBackground(event.target.files[0]));
    $$('.asset-card[data-add]').forEach((button) => button.addEventListener('click', () => addAsset(button.dataset.add)));
    $('#logoAssetBtn').addEventListener('click', (event) => {
      event.stopPropagation();
      state.logoReplaceTargetId = findReplacementTarget('logo')?.id || null;
      toggleAssetPopover(refs.logoPicker, event.currentTarget);
    });
    $('#badgeAssetBtn').addEventListener('click', (event) => {
      event.stopPropagation();
      state.badgeReplaceTargetId = findReplacementTarget('badge')?.id || null;
      toggleAssetPopover(refs.badgePicker, event.currentTarget);
    });
    $('#logoUploadBtn').addEventListener('click', () => refs.logoUploadInput.click());
    $('#badgeUploadBtn').addEventListener('click', () => refs.badgeUploadInput.click());
    $$('.badge-template-choice').forEach((button) => button.addEventListener('click', () => {
      const option = badgeOptions[Number(button.dataset.badgeTemplate)];
      if (option) addBadgeFromLibrary(option);
    }));
    refs.logoUploadInput.addEventListener('change', (event) => loadOverlayAsset('logo', event.target.files[0]));
    refs.badgeUploadInput.addEventListener('change', (event) => loadOverlayAsset('badge', event.target.files[0]));
    $('#searchAssetBtn').addEventListener('click', (event) => {
      event.stopPropagation();
      toggleAssetPopover(refs.searchPicker, event.currentTarget);
    });
    $$('.search-choice').forEach((button) => button.addEventListener('click', () => addSearchFromLibrary(button.dataset.searchVariant)));

    $('#undoBtn').addEventListener('click', undo);
    $('#redoBtn').addEventListener('click', redo);
    $('#deleteBtn').addEventListener('click', deleteSelected);
    $('#newBtn').addEventListener('click', resetDesign);
    $('#fitBtn').addEventListener('click', fitCanvas);
    $('#zoomInBtn').addEventListener('click', () => setZoom(state.zoom + .1));
    $('#zoomOutBtn').addEventListener('click', () => setZoom(state.zoom - .1));

    $('#selectTool').addEventListener('click', () => setTool('select'));
    $('#handTool').addEventListener('click', () => setTool('hand'));

    $('#exportBtn').addEventListener('click', (event) => {
      event.stopPropagation();
      $('#exportMenu').classList.toggle('open');
    });
    $$('#exportMenu button').forEach((button) => button.addEventListener('click', () => {
      if (button.dataset.format === 'video') exportVideo();
      else exportImage(button.dataset.format);
    }));
    document.addEventListener('click', () => {
      $('#exportMenu').classList.remove('open');
      closeAssetPopovers();
    });
    $$('.asset-popover').forEach((popover) => popover.addEventListener('click', (event) => event.stopPropagation()));

    $('#elementName').addEventListener('change', (event) => updateSelected({ name: event.target.value }, true));
    $('#quickAlignGrid').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-position]');
      if (button) alignSelectedToPreset(button.dataset.position);
    });

    refs.viewport.addEventListener('wheel', handleWheel, { passive: false });
    refs.viewport.addEventListener('pointerdown', handleViewportPointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('resize', fitCanvas);
    window.addEventListener('keydown', handleKeydown);

    ['dragenter', 'dragover'].forEach((name) => refs.viewport.addEventListener(name, (event) => {
      event.preventDefault(); refs.dropHint.classList.add('visible');
    }));
    ['dragleave', 'drop'].forEach((name) => refs.viewport.addEventListener(name, (event) => {
      event.preventDefault(); refs.dropHint.classList.remove('visible');
    }));
    refs.viewport.addEventListener('drop', (event) => loadBackground(event.dataTransfer.files[0]));
  }

  function setTool(tool) {
    state.tool = tool;
    $('#selectTool').classList.toggle('active', tool === 'select');
    $('#handTool').classList.toggle('active', tool === 'hand');
    refs.viewport.style.cursor = tool === 'hand' ? 'grab' : 'default';
  }

  function addAsset(type) {
    const replaceTarget = findReplacementTarget(type);
    if (replaceTarget) {
      const preset = createElement(type);
      replaceTarget.name = preset.name;
      replaceTarget.props = preset.props;
      replaceTarget.hidden = false;
      resizeSearchToContent(replaceTarget, true);
      state.selectedId = replaceTarget.id;
      state.badgeReplaceTargetId = null;
      closeAssetPopovers();
      renderAll();
      commitHistory();
      showToast(`已替换${typeMeta[type].name}`);
      return;
    }
    const element = applyInitialPlacement(createElement(type));
    state.elements.push(element);
    state.selectedId = element.id;
    renderAll();
    commitHistory();
    showToast(`已添加${typeMeta[type].name}`);
  }

  function findReplacementTarget(type, explicitId = null) {
    const explicit = explicitId && state.elements.find((item) => item.id === explicitId && item.type === type);
    if (explicit) return explicit;
    const current = selected();
    if (current?.type === type) return current;
    return [...state.elements].reverse().find((item) => item.type === type) || null;
  }

  function buildLogoPicker() {
    const grid = $('#logoChoiceGrid');
    grid.innerHTML = '';
    logoOptions.forEach((option) => {
      const button = document.createElement('button');
      button.className = `logo-choice${option.dark ? ' dark-preview' : ''}`;
      button.title = option.label;
      button.innerHTML = `<img src="${option.src}" alt="${escapeAttr(option.label)}" />`;
      button.addEventListener('click', () => addLogoFromLibrary(option));
      grid.append(button);
    });
  }

  function toggleAssetPopover(popover, anchor) {
    const wasOpen = popover.classList.contains('open');
    closeAssetPopovers();
    if (wasOpen) return;
    popover.classList.add('open');
    popover.setAttribute('aria-hidden', 'false');
    const rect = anchor.getBoundingClientRect();
    const width = popover.offsetWidth;
    const height = popover.offsetHeight;
    popover.style.left = `${Math.min(rect.right + 12, window.innerWidth - width - 12)}px`;
    popover.style.top = `${clamp(rect.top - 8, 12, window.innerHeight - height - 12)}px`;
  }

  function closeAssetPopovers() {
    $$('.asset-popover').forEach((popover) => {
      popover.classList.remove('open');
      popover.setAttribute('aria-hidden', 'true');
    });
  }

  function addLogoFromLibrary(option) {
    const image = new Image();
    image.onload = () => {
      const replaceTarget = findReplacementTarget('logo', state.logoReplaceTargetId);
      const h = replaceTarget ? replaceTarget.h : 41;
      const w = h * image.naturalWidth / image.naturalHeight;
      let element;
      if (replaceTarget) {
        const centerX = replaceTarget.x + replaceTarget.w / 2;
        const centerY = replaceTarget.y + replaceTarget.h / 2;
        Object.assign(replaceTarget, { x: centerX - w / 2, y: centerY - h / 2, w, h, name: option.label, props: { src: option.src, label: option.label, aspectRatio: image.naturalWidth / image.naturalHeight } });
        element = replaceTarget;
      } else {
        element = applyInitialPlacement(createElement('logo', {
          w, h,
          name: option.label,
          props: { src: option.src, label: option.label, aspectRatio: image.naturalWidth / image.naturalHeight }
        }));
        state.elements.push(element);
      }
      constrainToSafeArea(element, true);
      state.selectedId = element.id;
      state.logoReplaceTargetId = null;
      closeAssetPopovers();
      renderAll(); commitHistory(); showToast(`${replaceTarget ? '已更换为' : '已添加'}${option.label}`);
    };
    image.src = option.src;
  }

  function addBadgeFromLibrary(option) {
    const replaceTarget = findReplacementTarget('badge', state.badgeReplaceTargetId);
    const ratio = BADGE_ASPECT_RATIO;
    let element;
    if (replaceTarget) {
      const previous = replaceTarget.props || {};
      const centerX = replaceTarget.x + replaceTarget.w / 2;
      const centerY = replaceTarget.y + replaceTarget.h / 2;
      const w = replaceTarget.w;
      const h = w / ratio;
      Object.assign(replaceTarget, {
        x: centerX - w / 2,
        y: centerY - h / 2,
        w,
        h,
        name: option.label,
        hidden: false,
        props: {
          label: option.label,
          templateSrc: option.src,
          aspectRatio: ratio,
          line1: previous.line1 || '微店10月生日热爱榜',
          line2: previous.line2 || 'TOP3奖励',
          color: previous.color || DEFAULT_BADGE_COLOR,
          fontWeight: Number(previous.fontWeight) || 700,
        },
      });
      element = replaceTarget;
    } else {
      element = applyInitialPlacement(createElement('badge', {
        name: option.label,
        props: { label: option.label, templateSrc: option.src, aspectRatio: ratio },
      }));
      state.elements.push(element);
    }
    state.selectedId = element.id;
    state.badgeReplaceTargetId = null;
    closeAssetPopovers();
    renderAll();
    commitHistory();
    showToast(`${replaceTarget ? '已更换为' : '已添加'}${option.label}`);
  }

  function loadOverlayAsset(type, file) {
    const input = type === 'logo' ? refs.logoUploadInput : refs.badgeUploadInput;
    if (!file) return;
    const supportedExtension = /\.(png|jpe?g|webp|svg)$/i.test(file.name);
    if (!file.type.startsWith('image/') && !supportedExtension) {
      input.value = '';
      return showToast('请选择 PNG、JPG、WEBP 或 SVG 图片');
    }
    if (file.size > 20 * 1024 * 1024) {
      input.value = '';
      return showToast('素材图片不能超过 20 MB');
    }

    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const processed = type === 'logo' ? trimTransparentImage(image) : {
          src: reader.result,
          width: image.naturalWidth,
          height: image.naturalHeight,
        };
        const targetId = type === 'logo' ? state.logoReplaceTargetId : state.badgeReplaceTargetId;
        const replaceTarget = findReplacementTarget(type, targetId);
        const bounds = type === 'logo' ? { w: 320, h: 100 } : { w: 260, h: 190 };
        const scale = Math.min(1, bounds.w / processed.width, bounds.h / processed.height);
        const h = replaceTarget ? replaceTarget.h : Math.max(8, Math.round(processed.height * scale));
        const w = replaceTarget && type === 'logo'
          ? h * processed.width / processed.height
          : replaceTarget ? replaceTarget.w : Math.max(8, Math.round(processed.width * scale));
        const label = `${type === 'logo' ? '上传 Logo' : '上传角标'} · ${file.name}`;
        let element;

        if (replaceTarget) {
          const centerX = replaceTarget.x + replaceTarget.w / 2;
          const centerY = replaceTarget.y + replaceTarget.h / 2;
          Object.assign(replaceTarget, {
            x: type === 'logo' ? centerX - w / 2 : replaceTarget.x,
            y: type === 'logo' ? centerY - h / 2 : replaceTarget.y,
            w, h, name: label,
            props: { src: processed.src, label, uploaded: true, aspectRatio: processed.width / processed.height },
          });
          element = replaceTarget;
        } else {
          element = applyInitialPlacement(createElement(type, {
            w, h, name: label,
            props: { src: processed.src, label, uploaded: true, aspectRatio: processed.width / processed.height },
          }));
          state.elements.push(element);
        }

        constrainToSafeArea(element, true);
        state.selectedId = element.id;
        state.logoReplaceTargetId = null;
        state.badgeReplaceTargetId = null;
        input.value = '';
        closeAssetPopovers();
        renderAll(); commitHistory(); showToast(`${replaceTarget ? '已替换' : '已添加'}${type === 'logo' ? ' Logo' : '角标'}素材`);
      };
      image.onerror = () => {
        input.value = '';
        showToast('无法读取这张素材图片');
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function trimTransparentImage(image) {
    const source = document.createElement('canvas');
    source.width = image.naturalWidth;
    source.height = image.naturalHeight;
    const sourceContext = source.getContext('2d', { willReadFrequently: true });
    sourceContext.drawImage(image, 0, 0);
    const pixels = sourceContext.getImageData(0, 0, source.width, source.height).data;
    let left = source.width, top = source.height, right = -1, bottom = -1;
    for (let y = 0; y < source.height; y++) {
      for (let x = 0; x < source.width; x++) {
        if (pixels[(y * source.width + x) * 4 + 3] === 0) continue;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
    if (right < left || bottom < top) return { src: image.src, width: image.naturalWidth, height: image.naturalHeight };
    const width = right - left + 1;
    const height = bottom - top + 1;
    const output = document.createElement('canvas');
    output.width = width;
    output.height = height;
    output.getContext('2d').drawImage(source, left, top, width, height, 0, 0, width, height);
    return { src: output.toDataURL('image/png'), width, height };
  }

  function addSearchFromLibrary(variant) {
    const replaceTarget = findReplacementTarget('search');
    if (replaceTarget) {
      replaceTarget.name = `搜索框 · ${searchVariantNames[variant]}`;
      replaceTarget.props = {
        ...replaceTarget.props,
        variant,
        personName: replaceTarget.props.personName || '赵丽颖',
        aspectRatio: SEARCH_ASPECT_RATIO,
        scale: Number(replaceTarget.props.scale) > 0 ? replaceTarget.props.scale : 1,
      };
      replaceTarget.hidden = false;
      state.selectedId = replaceTarget.id;
      resizeSearchToContent(replaceTarget, true);
      constrainToSafeArea(replaceTarget, true);
      closeAssetPopovers();
      renderAll(); commitHistory(); showToast(`已替换为${searchVariantNames[variant]}搜索框`);
      return;
    }
    const element = createElement('search', { name: `搜索框 · ${searchVariantNames[variant]}`, props: { variant, personName: '赵丽颖', aspectRatio: SEARCH_ASPECT_RATIO, scale: 1 } });
    applyInitialPlacement(element);
    resizeSearchToContent(element, true);
    constrainToSafeArea(element, true);
    captureInitialTransform(element);
    state.elements.push(element);
    state.selectedId = element.id;
    closeAssetPopovers();
    renderAll(); commitHistory(); showToast(`已添加${searchVariantNames[variant]}搜索框`);
  }

  function loadBackground(file) {
    if (!file) return;
    const extension = file.name.split('.').pop().toLowerCase();
    const isVideo = file.type.startsWith('video/') || ['mp4', 'mov'].includes(extension);
    if (isVideo) {
      if (!['mp4', 'mov'].includes(extension) && !['video/mp4', 'video/quicktime'].includes(file.type)) {
        return showToast('目前支持 MP4 或 MOV 视频');
      }
      const objectUrl = URL.createObjectURL(file);
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.onloadedmetadata = () => {
        if (!probe.videoWidth || !probe.videoHeight) {
          URL.revokeObjectURL(objectUrl);
          return showToast('无法读取视频尺寸');
        }
        const scale = Math.min(1, 1800 / Math.max(probe.videoWidth, probe.videoHeight));
        state.width = Math.round(probe.videoWidth * scale);
        state.height = Math.round(probe.videoHeight * scale);
        state.backgroundKind = 'video';
        state.backgroundVideoUrl = objectUrl;
        state.backgroundVideoDuration = Number.isFinite(probe.duration) ? probe.duration : 0;
        state.backgroundFileName = file.name;
        state.background = '';
        refs.bgStatus.textContent = `${state.width} × ${state.height} · ${formatDuration(state.backgroundVideoDuration)}`;
        state.elements.forEach((item) => constrainToSafeArea(item, true));
        renderAll(); fitCanvas(); commitHistory();
        showToast('视频背景已加载 · 播放预览中');
        probe.removeAttribute('src');
        probe.load();
      };
      probe.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        showToast('无法读取此视频，请确认是有效的 MP4 或 MOV');
      };
      probe.src = objectUrl;
      refs.bgInput.value = '';
      return;
    }
    if (!file.type.startsWith('image/') && !['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(extension)) {
      refs.bgInput.value = '';
      return showToast('请选择图片、MP4 或 MOV 文件');
    }
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight));
        state.width = Math.round(image.naturalWidth * scale);
        state.height = Math.round(image.naturalHeight * scale);
        state.background = reader.result;
        state.backgroundKind = 'image';
        state.backgroundVideoDuration = 0;
        state.backgroundFileName = file.name;
        refs.bgStatus.textContent = `${state.width} × ${state.height}`;
        state.elements.forEach((item) => constrainToSafeArea(item, true));
        renderAll(); fitCanvas(); commitHistory(); showToast('背景图片已更新');
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
    refs.bgInput.value = '';
  }

  function renderAll() {
    renderStage();
    renderLayers();
    renderInspector();
    updateHistoryButtons();
  }

  function renderStage() {
    refs.stage.style.width = `${state.width}px`;
    refs.stage.style.height = `${state.height}px`;
    refs.backgroundImage.style.display = state.backgroundKind === 'video' ? 'none' : 'block';
    refs.backgroundVideo.style.display = state.backgroundKind === 'video' ? 'block' : 'none';
    if (state.backgroundKind === 'video') {
      if (refs.backgroundVideo.src !== state.backgroundVideoUrl) {
        refs.backgroundVideo.src = state.backgroundVideoUrl;
        refs.backgroundVideo.currentTime = 0;
        refs.backgroundVideo.load();
      }
      refs.backgroundVideo.play().catch(() => {});
    } else {
      refs.backgroundImage.src = state.background;
      refs.backgroundVideo.pause();
    }
    $('#exportVideoOption').hidden = state.backgroundKind !== 'video';
    $('#exportBtn > span:first-child').textContent = state.backgroundKind === 'video' ? '导出图片 / 视频' : '导出图片';
    refs.canvasSize.textContent = `${state.width} × ${state.height} px`;
    refs.bgStatus.textContent = `${state.width} × ${state.height}`;
    refs.elementsLayer.innerHTML = '';

    state.elements.forEach((item) => {
      const node = document.createElement('div');
      node.className = `design-element element-${item.type}`;
      if (item.id === state.selectedId) node.classList.add('selected');
      if (item.hidden) node.classList.add('hidden');
      if (item.locked) node.classList.add('locked');
      node.dataset.id = item.id;
      Object.assign(node.style, {
        left: `${item.x}px`, top: `${item.y}px`, width: `${item.w}px`, height: `${item.h}px`,
        transform: `rotate(${item.rotation}deg)`, opacity: item.opacity,
      });

      const content = document.createElement('div');
      content.className = 'element-content';
      renderElementContent(item, content);
      node.append(content);

      ['top-left', 'top-right', 'bottom-left', 'bottom-right'].forEach((corner) => {
        const resize = document.createElement('div');
        resize.className = `resize-handle handle-${corner}`;
        resize.dataset.action = 'resize';
        resize.dataset.corner = corner;
        resize.title = '拖动等比例缩放';
        const rotate = document.createElement('div');
        rotate.className = `rotate-handle handle-${corner}`;
        rotate.dataset.action = 'rotate';
        rotate.dataset.corner = corner;
        rotate.title = '拖动旋转';
        rotate.textContent = '↻';
        node.append(resize, rotate);
      });
      node.addEventListener('pointerdown', handleElementPointerDown);
      refs.elementsLayer.append(node);
    });

    renderSnapGuides();

    positionStage();
  }

  function renderSnapGuides() {
    const { x, y } = state.snapGuides;
    if (Number.isFinite(x)) {
      const guide = document.createElement('div');
      guide.className = 'snap-guide snap-guide-vertical';
      guide.style.left = `${x}px`;
      refs.elementsLayer.append(guide);
    }
    if (Number.isFinite(y)) {
      const guide = document.createElement('div');
      guide.className = 'snap-guide snap-guide-horizontal';
      guide.style.top = `${y}px`;
      refs.elementsLayer.append(guide);
    }
  }

  function renderElementContent(item, content) {
    const p = item.props;
    if (item.type === 'logo') {
      const img = document.createElement('img'); img.src = p.src; img.alt = item.name; content.append(img);
    } else if (item.type === 'badge') {
      if (p.src) {
        const img = document.createElement('img'); img.src = p.src; img.alt = item.name; content.append(img);
        return;
      }
      const sizes = getBadgeTextSizes(item);
      const textPositions = getBadgeTextPositions(item, sizes);
      content.innerHTML = `<div class="badge-art" aria-label="${escapeAttr(p.label || '左下角标')}" style="--badge-line1-size:${sizes.line1}px;--badge-line2-size:${sizes.line2}px;--badge-text-angle:${BADGE_TEXT_ANGLE}deg;--badge-text-origin-y:${BADGE_TEXT_ORIGIN_Y * 100}%;--badge-line1-x:${BADGE_TEXT_LAYOUT.line1.x * 100}%;--badge-line1-y:${textPositions.line1}px;--badge-line2-x:${BADGE_TEXT_LAYOUT.line2.x * 100}%;--badge-line2-y:${textPositions.line2}px">
        <img class="badge-template" src="${escapeAttr(p.templateSrc || BADGE_TEMPLATE_SRC)}" alt="" />
        <div class="badge-copy">
          <span class="badge-line-1">${escapeHtml(p.line1 || '微店10月生日热爱榜')}</span>
          <strong class="badge-line-2" style="font-weight:${Number(p.fontWeight) || 700}">${escapeHtml(p.line2 || 'TOP3奖励')}</strong>
        </div>
      </div>`;
    } else if (item.type === 'search') {
      const fontSize = getSearchFontSize(item);
      const logoHeight = fontSize * SEARCH_FRAME.logoScale;
      const logoSrc = p.variant === 'black' ? 'assets/logos/weidian-logo-reverse.png' : 'assets/logos/weidian-logo.png';
      const scale = getSearchScale(item);
      content.innerHTML = `<div class="search-frame variant-${p.variant}" style="--search-size:${fontSize}px;--search-icon-size:${fontSize * SEARCH_FRAME.iconScale}px;--search-logo-height:${logoHeight}px;--search-letter-spacing:${SEARCH_FRAME.letterSpacing * scale}px;--search-gap:${SEARCH_FRAME.gap * scale}px;--search-logo-extra-gap:${SEARCH_FRAME.logoTextExtraGap * scale}px;--search-radius:${item.h * SEARCH_FRAME.radius}px;--search-border:${item.h * SEARCH_FRAME.border}px;--search-padding-x:${SEARCH_FRAME.paddingX * scale}px">
        <img class="search-brand" src="${logoSrc}" alt="微店" />
        <span class="search-fixed">上微店App</span>
        <span class="search-magnify" style="font-size:${fontSize * 1.16}px">🔍</span>
        <span class="search-name">「${escapeHtml(p.personName)}」</span>
        <span class="search-more">查看更多</span>
      </div>`;
    }
  }

  function renderLayers() {
    refs.layerList.innerHTML = '';
    [...state.elements].reverse().forEach((item) => {
      const node = document.createElement('div');
      node.className = `layer-item${item.id === state.selectedId ? ' selected' : ''}`;
      node.dataset.id = item.id;
      node.innerHTML = `
        <span class="layer-icon">${typeMeta[item.type].icon}</span>
        <span class="layer-name">${escapeHtml(item.name)}</span>
        <button class="layer-action reset-layer-btn" title="还原${escapeAttr(item.name)}的位置、大小和旋转">还原</button>
        <button class="layer-action delete-layer-btn" title="删除${escapeAttr(item.name)}">删除</button>`;
      node.addEventListener('click', () => selectElement(item.id));
      node.querySelector('.reset-layer-btn').addEventListener('click', (event) => {
        event.stopPropagation(); resetElementTransform(item.id);
      });
      node.querySelector('.delete-layer-btn').addEventListener('click', (event) => {
        event.stopPropagation(); deleteElementById(item.id);
      });
      refs.layerList.append(node);
    });
    refs.layerCount.textContent = `${state.elements.length} 个元素`;
  }

  function renderInspector() {
    const item = selected();
    refs.inspector.classList.toggle('visible', Boolean(item));
    refs.inspectorEmpty.style.display = item ? 'none' : 'block';
    if (!item) return;

    $('#elementName').value = item.name;
    $('#quickAlignSection').classList.toggle('badge-align', item.type === 'badge');
    renderQuickAlignControls(item);
    renderDynamicControls(item);
  }

  function renderQuickAlignControls(item) {
    const grid = $('#quickAlignGrid');
    const positions = item.type === 'badge'
      ? [
          ['top-left', '左上'], ['top-right', '右上'],
          ['bottom-left', '左下'], ['bottom-right', '右下'],
        ]
      : [
          ['top-left', '左上'], ['top-center', '上居中'], ['top-right', '右上'],
          ['bottom-left', '左下'], ['bottom-center', '下居中'], ['bottom-right', '右下'],
        ];
    grid.innerHTML = positions.map(([value, label]) => `<button data-position="${value}" title="${label}">${label}</button>`).join('');
  }

  function renderDynamicControls(item) {
    const p = item.props;
    let html = '';
    if (item.type === 'logo') {
      html = `<div class="library-note"><span>当前 Logo</span><b>${escapeHtml(p.label || item.name)}</b></div><div class="button-row"><button class="outline-btn" id="replaceLogo">从规范库更换</button><button class="outline-btn" id="uploadLogoReplacement">上传素材替换</button></div>`;
    } else if (item.type === 'badge') {
      if (p.src) {
        html = `<div class="library-note"><span>当前角标</span><b>${escapeHtml(p.label || item.name)}</b></div><button class="outline-btn" id="uploadBadgeReplacement" style="width:100%">重新上传角标素材</button>`;
      } else {
      html = `<div class="content-field"><span>角标背景</span><div class="badge-template-grid inspector-badge-templates">
          ${badgeOptions.map((option, index) => `<button class="badge-template-choice badge-background-choice${p.templateSrc === option.src ? ' active' : ''}" data-badge-template="${index}"><img src="${option.src}" alt="${escapeAttr(option.label)}" /><b>${escapeHtml(option.label)}</b></button>`).join('')}
        </div></div>
        <label class="content-field"><span>第一行文字</span><input id="badgeLine1" type="text" maxlength="20" value="${escapeAttr(p.line1 || '微店10月生日热爱榜')}" /></label>
        <label class="content-field"><span>第二行文字</span><input id="badgeLine2" type="text" maxlength="12" value="${escapeAttr(p.line2 || 'TOP3奖励')}" /></label>
        <label class="content-field"><span>第二行字重</span><select id="badgeFontWeight">
          <option value="500" ${Number(p.fontWeight) === 500 ? 'selected' : ''}>Medium</option>
          <option value="600" ${Number(p.fontWeight) === 600 ? 'selected' : ''}>DemiBold</option>
          <option value="700" ${Number(p.fontWeight || 700) === 700 ? 'selected' : ''}>Bold</option>
        </select></label>
        <div class="field-help" style="margin-top:9px">文字会自动缩小并限制在金色牌面内，保持居中和原有倾斜角度。</div>
        <button class="outline-btn" id="uploadBadgeReplacement" style="width:100%">上传素材替换角标</button>`;
      }
    } else if (item.type === 'search') {
      html = `<label class="content-field"><span>搜索框文字</span><input id="searchPersonName" type="text" value="${escapeAttr(p.personName)}" placeholder="请输入人名" /></label>
        <div class="field-help">人名字数不限，使用森泽 UD 新黑 Gb4 Med；正常状态字号和字间距固定，背景框会随内容变长并保持整体居中。拖动右下角可等比例缩放整组。</div>
        <div class="search-variant-controls">
          ${Object.entries(searchVariantNames).map(([value, label]) => `<button data-variant="${value}" class="${p.variant === value ? 'active' : ''}">${label}</button>`).join('')}
        </div>`;
    }
    refs.dynamicControls.innerHTML = html;

    const bindings = {
      searchPersonName: ['personName', 'text'],
      badgeLine1: ['line1', 'text'],
      badgeLine2: ['line2', 'text'],
      badgeFontWeight: ['fontWeight', 'number'],
    };
    Object.entries(bindings).forEach(([id, [key, kind]]) => {
      const control = $(`#${id}`);
      if (!control) return;
      if (id === 'textAlign') control.value = p.align;
      control.addEventListener('input', (event) => {
        const current = selected(); if (!current) return;
        const nextValue = event.target.value;
        current.props[key] = kind === 'number' ? Number(nextValue) : nextValue;
        if (current.type === 'search' && key === 'personName') {
          resizeSearchToContent(current, true);
          constrainToSafeArea(current, true);
        }
        renderStage(); renderLayers();
      });
      control.addEventListener('change', commitHistory);
    });
    $('#replaceLogo')?.addEventListener('click', (event) => {
      event.stopPropagation();
      state.logoReplaceTargetId = item.id;
      toggleAssetPopover(refs.logoPicker, event.currentTarget);
    });
    $('#uploadLogoReplacement')?.addEventListener('click', () => {
      state.logoReplaceTargetId = item.id;
      refs.logoUploadInput.click();
    });
    $('#uploadBadgeReplacement')?.addEventListener('click', () => {
      state.badgeReplaceTargetId = item.id;
      refs.badgeUploadInput.click();
    });
    $$('.badge-background-choice').forEach((button) => button.addEventListener('click', () => {
      state.badgeReplaceTargetId = item.id;
      const option = badgeOptions[Number(button.dataset.badgeTemplate)];
      if (option) addBadgeFromLibrary(option);
    }));
    $$('.search-variant-controls button').forEach((button) => button.addEventListener('click', () => {
      const current = selected(); if (!current || current.type !== 'search') return;
      current.props.variant = button.dataset.variant;
      current.name = `搜索框 · ${searchVariantNames[button.dataset.variant]}`;
      resizeSearchToContent(current, true);
      constrainToSafeArea(current, true);
      renderAll(); commitHistory();
    }));
    if (item.type === 'badge' && !p.src) bindBadgeTextControls(item);
  }

  function bindBadgeTextControls(item) {
    const line1 = $('#badgeLine1');
    const line2 = $('#badgeLine2');
    const fontWeight = $('#badgeFontWeight');
    [[line1, 'line1'], [line2, 'line2'], [fontWeight, 'fontWeight']].forEach(([control, key]) => {
      if (!control) return;
      control.addEventListener('input', (event) => {
        const current = selected();
        if (!current || current.id !== item.id || current.type !== 'badge') return;
        current.props[key] = key === 'fontWeight' ? Number(event.target.value) : event.target.value;
        renderStage(); renderLayers();
      });
      control.addEventListener('change', commitHistory);
    });
  }

  function getSearchFontSize(item) {
    const scale = clamp(Number(item?.props?.scale) || 1, .3, 8);
    return SEARCH_FRAME.fontSize * scale;
  }

  function getSearchScale(item) {
    return clamp(Number(item?.props?.scale) || 1, .3, 8);
  }

  function getSearchContentWidth(item) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const scale = getSearchScale(item);
    const fontSize = SEARCH_FRAME.fontSize * scale;
    const name = `「${item?.props?.personName || ''}」`;
    ctx.font = `400 ${fontSize}px ${SEARCH_FONT_FAMILY}`;
    const fixedW = ctx.measureText('上微店App').width;
    ctx.font = `500 ${fontSize}px ${SEARCH_FONT_FAMILY}`;
    const nameW = ctx.measureText(name).width;
    ctx.font = `400 ${fontSize}px ${SEARCH_FONT_FAMILY}`;
    const moreW = ctx.measureText('查看更多').width;
    ctx.font = `${fontSize * SEARCH_FRAME.iconScale}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    const iconW = ctx.measureText('🔍').width;
    const logoW = fontSize * SEARCH_FRAME.logoScale * SEARCH_FRAME.logoRatio;
    return Math.ceil(
      SEARCH_FRAME.paddingX * scale * 2 + logoW + fixedW + iconW + nameW + moreW + SEARCH_FRAME.gap * scale * 4 + SEARCH_FRAME.logoTextExtraGap * scale,
    );
  }

  function resizeSearchToContent(item, preserveCenter = true) {
    if (!item || item.type !== 'search') return;
    const centerX = item.x + item.w / 2;
    item.props.scale = getSearchScale(item);
    item.h = SEARCH_FRAME.height * item.props.scale;
    item.w = getSearchContentWidth(item);
    if (preserveCenter) item.x = Math.round(centerX - item.w / 2);
  }

  function constrainToSafeArea(item, shrinkToFit = false) {
    if (!item || !['logo', 'search'].includes(item.type)) return;
    const availableW = Math.max(1, state.width - SAFE_EDGE_MARGIN * 2);
    const availableH = Math.max(1, state.height - SAFE_EDGE_MARGIN * 2);
    const rotatedSize = () => {
      const radians = (Number(item.rotation) || 0) * Math.PI / 180;
      const cos = Math.abs(Math.cos(radians));
      const sin = Math.abs(Math.sin(radians));
      return { w: item.w * cos + item.h * sin, h: item.w * sin + item.h * cos };
    };
    let bounds = rotatedSize();
    if (shrinkToFit && (bounds.w > availableW || bounds.h > availableH)) {
      const factor = Math.min(availableW / bounds.w, availableH / bounds.h);
      if (item.type === 'search') {
        item.props.scale = clamp(getSearchScale(item) * factor, .3, 8);
        resizeSearchToContent(item, false);
      } else {
        item.w *= factor;
        item.h *= factor;
      }
      bounds = rotatedSize();
    }
    let centerX = item.x + item.w / 2;
    let centerY = item.y + item.h / 2;
    const minCenterX = SAFE_EDGE_MARGIN + bounds.w / 2;
    const maxCenterX = state.width - SAFE_EDGE_MARGIN - bounds.w / 2;
    const minCenterY = SAFE_EDGE_MARGIN + bounds.h / 2;
    const maxCenterY = state.height - SAFE_EDGE_MARGIN - bounds.h / 2;
    centerX = minCenterX <= maxCenterX ? clamp(centerX, minCenterX, maxCenterX) : state.width / 2;
    centerY = minCenterY <= maxCenterY ? clamp(centerY, minCenterY, maxCenterY) : state.height / 2;
    item.x = centerX - item.w / 2;
    item.y = centerY - item.h / 2;
  }

  function getBadgeTextSizes(item) {
    const line1 = item.props.line1 || '微店10月生日热爱榜';
    const line2 = item.props.line2 || 'TOP3奖励';
    const ctx = document.createElement('canvas').getContext('2d');
    return {
      line1: fitBadgeText(ctx, line1, item.w * BADGE_TEXT_LAYOUT.line1.maxWidth * .92, item.h * .09, 500) * BADGE_TEXT_SCALE * BADGE_LINE1_SCALE,
      line2: fitBadgeText(ctx, line2, item.w * BADGE_TEXT_LAYOUT.line2.maxWidth * .92, item.h * .16, Number(item.props.fontWeight) || 700) * BADGE_TEXT_SCALE * BADGE_LINE2_SCALE,
    };
  }

  function getBadgeTextPositions(item, sizes) {
    const centerY = item.h * BADGE_TEXT_ORIGIN_Y;
    const totalHeight = sizes.line1 + BADGE_TEXT_GAP + sizes.line2;
    return {
      line1: centerY - totalHeight / 2 + sizes.line1 / 2,
      line2: centerY + totalHeight / 2 - sizes.line2 / 2,
    };
  }

  function textField(id, label, value) {
    return `<label class="content-field"><span>${label}</span><input id="${id}" type="text" value="${escapeAttr(value)}" /></label>`;
  }

  function numberField(id, label, value, min, max) {
    return `<label class="content-field"><span>${label}</span><input id="${id}" type="range" min="${min}" max="${max}" value="${value}" /></label>`;
  }

  function colorPair(id1, label1, value1, id2, label2, value2) {
    return `<div class="color-row"><label class="color-field"><input id="${id1}" type="color" value="${value1}"/><span>${label1}</span></label>${id2 ? `<label class="color-field"><input id="${id2}" type="color" value="${value2}"/><span>${label2}</span></label>` : ''}</div>`;
  }

  function bindBadgeColorControls(item) {
    const svPicker = $('#badgeSvPicker');
    const hueInput = $('#badgeHue');
    const hexInput = $('#badgeHex');
    if (!svPicker || !hueInput || !hexInput) return;
    let hsv = hexToHsv(normalizeHex(item.props.color) || DEFAULT_BADGE_COLOR);

    const refreshControls = () => {
      const color = hsvToHex(hsv.h, hsv.s, hsv.v);
      svPicker.style.setProperty('--picker-hue', `hsl(${hsv.h} 100% 50%)`);
      $('#badgeSvMarker').style.left = `${hsv.s}%`;
      $('#badgeSvMarker').style.top = `${100 - hsv.v}%`;
      hueInput.value = Math.round(hsv.h);
      hexInput.value = color;
      $('#badgeColorSwatch').style.setProperty('--swatch', color);
      $('#badgeHsvOutput').value = `H ${Math.round(hsv.h)}° · S ${Math.round(hsv.s)}% · B ${Math.round(hsv.v)}%`;
    };

    const applyColor = (commit = false) => {
      const current = selected();
      if (!current || current.id !== item.id || current.type !== 'badge') return;
      current.props.color = hsvToHex(hsv.h, hsv.s, hsv.v);
      refreshControls();
      renderStage();
      if (commit) commitHistory();
    };

    const updateSaturationValue = (event) => {
      const rect = svPicker.getBoundingClientRect();
      hsv.s = clamp((event.clientX - rect.left) / rect.width * 100, 0, 100);
      hsv.v = clamp(100 - (event.clientY - rect.top) / rect.height * 100, 0, 100);
      applyColor();
    };

    svPicker.addEventListener('pointerdown', (event) => {
      svPicker.setPointerCapture(event.pointerId);
      updateSaturationValue(event);
    });
    svPicker.addEventListener('pointermove', (event) => {
      if (svPicker.hasPointerCapture(event.pointerId)) updateSaturationValue(event);
    });
    svPicker.addEventListener('pointerup', (event) => {
      if (svPicker.hasPointerCapture(event.pointerId)) svPicker.releasePointerCapture(event.pointerId);
      applyColor(true);
    });
    hueInput.addEventListener('input', (event) => {
      hsv.h = Number(event.target.value);
      applyColor();
    });
    hueInput.addEventListener('change', () => applyColor(true));
    hexInput.addEventListener('change', (event) => {
      const color = normalizeHex(event.target.value);
      if (!color) {
        refreshControls();
        showToast('请输入有效的 HEX 颜色');
        return;
      }
      hsv = hexToHsv(color);
      applyColor(true);
    });
  }

  function normalizeHex(value) {
    let hex = String(value || '').trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(hex)) hex = hex.split('').map((char) => char + char).join('');
    return /^[0-9a-f]{6}$/i.test(hex) ? `#${hex.toUpperCase()}` : null;
  }

  function hexToRgb(value) {
    const hex = normalizeHex(value) || DEFAULT_BADGE_COLOR;
    return {
      r: parseInt(hex.slice(1, 3), 16),
      g: parseInt(hex.slice(3, 5), 16),
      b: parseInt(hex.slice(5, 7), 16),
    };
  }

  function rgbToHex(r, g, b) {
    const channel = (value) => Math.round(clamp(value, 0, 255)).toString(16).padStart(2, '0');
    return `#${channel(r)}${channel(g)}${channel(b)}`.toUpperCase();
  }

  function hexToHsv(value) {
    const { r, g, b } = hexToRgb(value);
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn), delta = max - min;
    let h = 0;
    if (delta) {
      if (max === rn) h = 60 * (((gn - bn) / delta) % 6);
      else if (max === gn) h = 60 * ((bn - rn) / delta + 2);
      else h = 60 * ((rn - gn) / delta + 4);
    }
    if (h < 0) h += 360;
    return { h, s: max ? delta / max * 100 : 0, v: max * 100 };
  }

  function hsvToHex(h, s, v) {
    const saturation = clamp(s, 0, 100) / 100;
    const value = clamp(v, 0, 100) / 100;
    const c = value * saturation;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = value - c;
    let rgb = [0, 0, 0];
    if (h < 60) rgb = [c, x, 0];
    else if (h < 120) rgb = [x, c, 0];
    else if (h < 180) rgb = [0, c, x];
    else if (h < 240) rgb = [0, x, c];
    else if (h < 300) rgb = [x, 0, c];
    else rgb = [c, 0, x];
    return rgbToHex((rgb[0] + m) * 255, (rgb[1] + m) * 255, (rgb[2] + m) * 255);
  }

  function mixHex(colorA, colorB, amount) {
    const a = hexToRgb(colorA), b = hexToRgb(colorB);
    return rgbToHex(
      a.r + (b.r - a.r) * amount,
      a.g + (b.g - a.g) * amount,
      a.b + (b.b - a.b) * amount,
    );
  }

  function getBadgePalette(value) {
    const base = normalizeHex(value) || DEFAULT_BADGE_COLOR;
    const hsv = hexToHsv(base);
    return {
      base,
      highlight: mixHex(base, '#FFFFFF', .68),
      light: mixHex(base, '#FFFFFF', .42),
      dark: hsvToHex(hsv.h, Math.min(100, hsv.s + 7), Math.max(0, hsv.v * .95)),
    };
  }

  function selectElement(id) {
    state.selectedId = id;
    state.snapGuides = { x: null, y: null };
    renderAll();
  }

  function updateSelected(patch, commit = false) {
    const item = selected(); if (!item) return;
    Object.assign(item, patch);
    renderStage(); renderLayers();
    if (commit) commitHistory();
  }

  function handleElementPointerDown(event) {
    event.stopPropagation();
    const id = event.currentTarget.dataset.id;
    const item = state.elements.find((entry) => entry.id === id);
    if (!item) return;
    state.selectedId = id;
    state.snapGuides = { x: null, y: null };
    renderAll();
    if (item.locked || state.tool !== 'select') return;

    const point = canvasPoint(event);
    const action = event.target.dataset.action || 'move';
    const centerX = item.x + item.w / 2;
    const centerY = item.y + item.h / 2;
    state.interaction = {
      action, id, startX: point.x, startY: point.y,
      original: deepCopy(item),
      centerX, centerY,
      corner: event.target.dataset.corner || 'bottom-right',
      startAngle: Math.atan2(point.y - centerY, point.x - centerX),
      startRadius: Math.max(1, Math.hypot(point.x - centerX, point.y - centerY)),
    };
  }

  function handleViewportPointerDown(event) {
    if (event.target.closest('.design-element')) return;
    state.snapGuides = { x: null, y: null };
    if (state.tool === 'hand' || event.button === 1 || event.code === 'Space') {
      state.interaction = { action: 'pan', startClientX: event.clientX, startClientY: event.clientY, panX: state.panX, panY: state.panY };
      refs.viewport.style.cursor = 'grabbing';
    } else {
      state.selectedId = null; renderAll();
    }
  }

  function handlePointerMove(event) {
    const interaction = state.interaction; if (!interaction) return;
    if (interaction.action === 'pan') {
      state.panX = interaction.panX + event.clientX - interaction.startClientX;
      state.panY = interaction.panY + event.clientY - interaction.startClientY;
      positionStage(); return;
    }
    const item = state.elements.find((entry) => entry.id === interaction.id); if (!item) return;
    const point = canvasPoint(event);
    const dx = point.x - interaction.startX;
    const dy = point.y - interaction.startY;
    if (interaction.action === 'move') {
      const rawX = interaction.original.x + dx;
      const rawY = interaction.original.y + dy;
      if (event.altKey) {
        item.x = rawX;
        item.y = rawY;
        state.snapGuides = { x: null, y: null };
      } else {
        const snapped = snapElementPosition(item, rawX, rawY);
        item.x = snapped.x;
        item.y = snapped.y;
        state.snapGuides = { x: snapped.guideX, y: snapped.guideY };
      }
      constrainToSafeArea(item);
    } else if (interaction.action === 'resize') {
      state.snapGuides = { x: null, y: null };
      const distance = Math.hypot(point.x - interaction.centerX, point.y - interaction.centerY);
      const scale = clamp(distance / interaction.startRadius, .1, 10);
      if (item.type === 'search') {
        item.props.scale = clamp(getSearchScale(interaction.original) * scale, .3, 8);
        resizeSearchToContent(item, false);
      } else {
        item.w = Math.max(20, interaction.original.w * scale);
        item.h = Math.max(12, interaction.original.h * scale);
      }
      item.x = interaction.centerX - item.w / 2;
      item.y = interaction.centerY - item.h / 2;
      constrainToSafeArea(item, true);
    } else if (interaction.action === 'rotate') {
      state.snapGuides = { x: null, y: null };
      const angle = Math.atan2(point.y - interaction.centerY, point.x - interaction.centerX);
      const delta = Math.atan2(Math.sin(angle - interaction.startAngle), Math.cos(angle - interaction.startAngle));
      item.rotation = interaction.original.rotation + delta * 180 / Math.PI;
      constrainToSafeArea(item, true);
    }
    renderStage(); renderInspector();
  }

  function snapElementPosition(item, x, y) {
    const hasSafeMargin = ['logo', 'search'].includes(item.type);
    const verticalTargets = hasSafeMargin ? [SAFE_EDGE_MARGIN, state.width / 2, state.width - SAFE_EDGE_MARGIN] : [0, state.width / 2, state.width];
    const horizontalTargets = hasSafeMargin ? [SAFE_EDGE_MARGIN, state.height / 2, state.height - SAFE_EDGE_MARGIN] : [0, state.height / 2, state.height];
    state.elements.forEach((other) => {
      if (other.id === item.id || other.hidden) return;
      verticalTargets.push(other.x, other.x + other.w / 2, other.x + other.w);
      horizontalTargets.push(other.y, other.y + other.h / 2, other.y + other.h);
    });

    const threshold = 7 / Math.max(state.zoom, .1);
    const snappedX = snapAxis(x, item.w, verticalTargets, threshold);
    const snappedY = snapAxis(y, item.h, horizontalTargets, threshold);
    return {
      x: snappedX.position,
      y: snappedY.position,
      guideX: snappedX.guide,
      guideY: snappedY.guide,
    };
  }

  function snapAxis(position, size, targets, threshold) {
    const anchors = [0, size / 2, size];
    let bestDistance = threshold + 1;
    let bestOffset = 0;
    let bestGuide = null;
    targets.forEach((target) => {
      anchors.forEach((anchor) => {
        const offset = target - (position + anchor);
        const distance = Math.abs(offset);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestOffset = offset;
          bestGuide = target;
        }
      });
    });
    return bestDistance <= threshold
      ? { position: position + bestOffset, guide: bestGuide }
      : { position, guide: null };
  }

  function handlePointerUp() {
    if (!state.interaction) return;
    const changed = state.interaction.action !== 'pan';
    state.interaction = null;
    state.snapGuides = { x: null, y: null };
    refs.viewport.style.cursor = state.tool === 'hand' ? 'grab' : 'default';
    renderStage();
    if (changed) commitHistory();
  }

  function canvasPoint(event) {
    const rect = refs.stage.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / state.zoom, y: (event.clientY - rect.top) / state.zoom };
  }

  function positionStage() {
    const viewW = refs.viewport.clientWidth;
    const viewH = refs.viewport.clientHeight;
    const left = (viewW - state.width * state.zoom) / 2 + state.panX;
    const top = (viewH - state.height * state.zoom) / 2 + state.panY;
    refs.stage.style.left = `${left}px`;
    refs.stage.style.top = `${top}px`;
    refs.stage.style.transform = `scale(${state.zoom})`;
    refs.zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
  }

  function fitCanvas() {
    const availableW = Math.max(300, refs.viewport.clientWidth - 70);
    const availableH = Math.max(250, refs.viewport.clientHeight - 70);
    state.zoom = clamp(Math.min(availableW / state.width, availableH / state.height), .1, 1.4);
    state.panX = 0; state.panY = 0; positionStage();
  }

  function setZoom(value) {
    state.zoom = clamp(value, .1, 2.5); positionStage();
  }

  function handleWheel(event) {
    event.preventDefault();
    if (event.ctrlKey || event.metaKey) setZoom(state.zoom + (event.deltaY < 0 ? .08 : -.08));
    else { state.panX -= event.deltaX; state.panY -= event.deltaY; positionStage(); }
  }

  function handleKeydown(event) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    const item = selected();
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === 'z') { event.preventDefault(); event.shiftKey ? redo() : undo(); return; }
    if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); deleteSelected(); return; }
    if (!item || item.locked) return;
    const step = event.shiftKey ? 10 : 1;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[event.key]) {
      event.preventDefault(); item.x += moves[event.key][0]; item.y += moves[event.key][1]; constrainToSafeArea(item); renderAll(); commitHistory();
    }
  }

  function alignSelectedToPreset(position) {
    const item = selected(); if (!item) return;
    const isBadge = item.type === 'badge';
    const horizontalMargin = isBadge ? -50 : 24;
    const verticalMargin = isBadge ? 0 : 24;
    const [vertical, horizontal] = position.split('-');

    if (horizontal === 'left') item.x = horizontalMargin;
    if (horizontal === 'center' && !isBadge) item.x = (state.width - item.w) / 2;
    if (horizontal === 'right') item.x = state.width - item.w - horizontalMargin;
    if (vertical === 'top') item.y = verticalMargin;
    if (vertical === 'bottom') item.y = state.height - item.h - verticalMargin;
    constrainToSafeArea(item, true);

    const guideX = horizontal === 'left'
      ? horizontalMargin
      : horizontal === 'right'
        ? state.width - horizontalMargin
        : state.width / 2;
    const guideY = vertical === 'top' ? verticalMargin : state.height - verticalMargin;
    state.snapGuides = {
      x: guideX,
      y: guideY,
    };
    renderAll();
    setTimeout(() => {
      state.snapGuides = { x: null, y: null };
      renderStage();
    }, 450);
    commitHistory();
  }

  function reorderSelected(delta) {
    const index = state.elements.findIndex((item) => item.id === state.selectedId);
    const next = clamp(index + delta, 0, state.elements.length - 1);
    if (index < 0 || index === next) return;
    const [item] = state.elements.splice(index, 1);
    state.elements.splice(next, 0, item);
    renderAll(); commitHistory();
  }

  function deleteSelected() {
    if (!state.selectedId) return;
    deleteElementById(state.selectedId);
  }

  function resetElementTransform(id) {
    const item = state.elements.find((entry) => entry.id === id);
    if (!item) return;
    if (!item.initialTransform) captureInitialTransform(item);
    const initial = item.initialTransform;
    Object.assign(item, {
      x: initial.x,
      y: initial.y,
      w: initial.w,
      h: initial.h,
      rotation: initial.rotation,
    });
    if (item.type === 'search' && Number(initial.scale) > 0) item.props.scale = initial.scale;
    state.selectedId = item.id;
    renderAll();
    commitHistory();
    showToast(`${item.name}已还原`);
  }

  function deleteElementById(id) {
    const item = state.elements.find((entry) => entry.id === id);
    if (!item) return;
    state.elements = state.elements.filter((entry) => entry.id !== id);
    if (state.selectedId === id) state.selectedId = null;
    renderAll(); commitHistory(); showToast(`${item.name}已删除`);
  }

  function resetDesign() {
    state.width = 1200; state.height = 800; state.background = createSampleBackground();
    state.backgroundKind = 'image'; state.backgroundVideoUrl = ''; state.backgroundVideoDuration = 0; state.backgroundFileName = '';
    state.elements = []; state.selectedId = null; state.panX = 0; state.panY = 0;
    state.logoReplaceTargetId = null; state.badgeReplaceTargetId = null;
    renderAll(); fitCanvas(); commitHistory(); showToast('已创建空白设计');
  }

  function commitHistory() {
    const snapshot = JSON.stringify({ width: state.width, height: state.height, background: state.background, backgroundKind: state.backgroundKind, backgroundVideoUrl: state.backgroundVideoUrl, backgroundVideoDuration: state.backgroundVideoDuration, backgroundFileName: state.backgroundFileName, elements: state.elements, selectedId: state.selectedId });
    if (state.history[state.historyIndex] === snapshot) return;
    state.history = state.history.slice(0, state.historyIndex + 1);
    state.history.push(snapshot);
    if (state.history.length > 30) state.history.shift();
    state.historyIndex = state.history.length - 1;
    updateHistoryButtons();
  }

  function restoreSnapshot(snapshot) {
    Object.assign(state, JSON.parse(snapshot));
    state.snapGuides = { x: null, y: null };
    renderAll();
  }

  function undo() {
    if (state.historyIndex <= 0) return;
    state.historyIndex--; restoreSnapshot(state.history[state.historyIndex]); updateHistoryButtons();
  }

  function redo() {
    if (state.historyIndex >= state.history.length - 1) return;
    state.historyIndex++; restoreSnapshot(state.history[state.historyIndex]); updateHistoryButtons();
  }

  function updateHistoryButtons() {
    $('#undoBtn').disabled = state.historyIndex <= 0;
    $('#redoBtn').disabled = state.historyIndex >= state.history.length - 1;
  }

  async function exportImage(format) {
    $('#exportMenu').classList.remove('open');
    showToast('正在生成高清图片…');
    try {
      await waitForExportFonts();
      const canvas = document.createElement('canvas');
      canvas.width = state.width; canvas.height = state.height;
      const ctx = canvas.getContext('2d');
      if (state.backgroundKind === 'video') {
        const video = refs.backgroundVideo;
        if (video.readyState < 2) await new Promise((resolve, reject) => {
          video.addEventListener('loadeddata', resolve, { once: true });
          video.addEventListener('error', () => reject(new Error('视频背景尚未就绪')), { once: true });
        });
        ctx.drawImage(video, 0, 0, state.width, state.height);
      } else {
        const bg = await loadImage(state.background);
        ctx.drawImage(bg, 0, 0, state.width, state.height);
      }
      for (const item of state.elements) {
        if (!item.hidden) await drawElement(ctx, item);
      }
      const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
      const extension = format === 'jpeg' ? 'jpg' : 'png';
      const blob = await canvasToBlob(canvas, mime, .94);
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = `pixellayer-design-${Date.now()}.${extension}`;
      link.href = downloadUrl;
      link.style.display = 'none';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500);
      showToast(`✓ 导出成功：${format.toUpperCase()} 图片已保存`, 'success');
    } catch (error) {
      console.error('Export failed', error);
      showToast(`导出失败：${error?.message || '请刷新后重试'}`);
    }
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('无法生成图片文件'));
      }, mime, quality);
    });
  }

  async function exportVideo() {
    $('#exportMenu').classList.remove('open');
    const video = refs.backgroundVideo;
    if (state.backgroundKind !== 'video' || !video.src) return showToast('请先加载视频背景');
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
      return showToast('当前浏览器暂不支持视频导出，请使用 Chrome 或 Edge');
    }
    if (!Number.isFinite(video.duration) || video.duration <= 0) return showToast('无法读取视频时长');

    const canvas = document.createElement('canvas');
    canvas.width = state.width;
    canvas.height = state.height;
    const ctx = canvas.getContext('2d');
    const overlayCanvases = [];
    try {
      showToast('正在准备视频素材…');
      await waitForExportFonts();
      for (const item of state.elements) {
        if (item.hidden) continue;
        const overlay = document.createElement('canvas');
        overlay.width = state.width;
        overlay.height = state.height;
        await drawElement(overlay.getContext('2d'), item);
        overlayCanvases.push(overlay);
      }

      const canvasStream = canvas.captureStream(30);
      const recordingTracks = [...canvasStream.getVideoTracks()];
      const captureVideo = video.captureStream?.() || video.mozCaptureStream?.();
      const audioTracks = captureVideo?.getAudioTracks?.() || [];
      audioTracks.forEach((track) => recordingTracks.push(track));
      const stream = new MediaStream(recordingTracks);
      const mp4Mime = [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4;codecs=avc1.42E01E',
        'video/mp4;codecs=avc1',
        'video/mp4',
      ].find((type) => MediaRecorder.isTypeSupported(type));
      const mime = mp4Mime || [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ].find((type) => MediaRecorder.isTypeSupported(type));
      if (!mime) throw new Error('浏览器没有可用的视频编码格式');

      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 16000000 });
      const chunks = [];
      const originalMuted = video.muted;
      const originalLoop = video.loop;
      let animationFrame = 0;
      recorder.ondataavailable = (event) => { if (event.data?.size) chunks.push(event.data); };
      recorder.onerror = (event) => showToast(`视频录制失败：${event.error?.message || '浏览器录制出错'}`);
      recorder.onstop = () => {
        cancelAnimationFrame(animationFrame);
        recordingTracks.forEach((track) => track.stop());
        if (captureVideo && captureVideo !== video.srcObject) captureVideo.getTracks().forEach((track) => track.stop());
        video.pause();
        video.loop = originalLoop;
        video.muted = originalMuted;
        try { video.currentTime = 0; } catch {}
        video.play().catch(() => {});
        const blob = new Blob(chunks, { type: recorder.mimeType || mime });
        if (!blob.size) return showToast('视频导出失败：没有生成有效的视频文件');
        const ext = /mp4/i.test(blob.type) ? 'mp4' : 'webm';
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const baseName = state.backgroundFileName.replace(/\.[^.]+$/, '') || 'video-background';
        link.href = url;
        link.download = `${baseName}_加素材.${ext}`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        showToast(`✓ 导出成功：${ext.toUpperCase()} 视频已保存${audioTracks.length ? '（含声音）' : ''} · ${(blob.size / 1048576).toFixed(1)} MB`, 'success');
      };

      video.pause();
      video.loop = false;
      video.muted = audioTracks.length === 0 ? true : false;
      if (video.readyState < 2) await new Promise((resolve, reject) => {
        video.addEventListener('loadeddata', resolve, { once: true });
        video.addEventListener('error', () => reject(new Error('无法解码此视频，请确认 MP4/MOV 编码受浏览器支持')), { once: true });
      });
      if (video.currentTime > 0) await new Promise((resolve) => {
        video.addEventListener('seeked', resolve, { once: true });
        video.currentTime = 0;
      });
      await video.play();
      const drawFrame = () => {
        if (recorder.state !== 'recording') return;
        ctx.drawImage(video, 0, 0, state.width, state.height);
        overlayCanvases.forEach((overlay) => ctx.drawImage(overlay, 0, 0));
        if (!video.ended) animationFrame = requestAnimationFrame(drawFrame);
      };
      recorder.start(1000);
      drawFrame();
      video.addEventListener('ended', () => {
        if (recorder.state === 'recording') recorder.stop();
      }, { once: true });
      showToast('正在录制视频…完成前请保持页面打开');
    } catch (error) {
      console.error('Video export failed', error);
      video.pause();
      video.loop = true;
      video.muted = true;
      video.play().catch(() => {});
      showToast(`视频导出失败：${error?.message || '请使用 Chrome 或 Edge'}`);
    }
  }

  async function waitForExportFonts() {
    const fontLoads = [
      ...[400, 500].map((weight) => document.fonts.load(`${weight} 32px ${SEARCH_FONT_FAMILY}`)),
      ...[500, 600, 700].map((weight) => document.fonts.load(`${weight} 32px "MO UD ShinGo SC"`)),
    ];
    await Promise.race([
      Promise.allSettled([...fontLoads, document.fonts.ready]),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const resolvedSrc = window.PIXELLAYER_INLINE_ASSETS?.[src] || src;
      const timer = setTimeout(() => reject(new Error(`图片加载超时：${src}`)), 5000);
      image.onload = () => { clearTimeout(timer); resolve(image); };
      image.onerror = () => { clearTimeout(timer); reject(new Error(`图片加载失败：${src}`)); };
      image.src = resolvedSrc;
    });
  }

  async function drawElement(ctx, item) {
    const p = item.props;
    ctx.save();
    ctx.globalAlpha = item.opacity;
    ctx.translate(item.x + item.w / 2, item.y + item.h / 2);
    ctx.rotate(item.rotation * Math.PI / 180);
    ctx.translate(-item.w / 2, -item.h / 2);

    if (item.type === 'logo') {
      const image = await loadImage(p.src);
      const ratio = Math.min(item.w / image.width, item.h / image.height);
      const w = image.width * ratio, h = image.height * ratio;
      ctx.drawImage(image, (item.w - w) / 2, (item.h - h) / 2, w, h);
    } else if (item.type === 'badge') {
      if (p.src) {
        const image = await loadImage(p.src);
        const ratio = Math.min(item.w / image.width, item.h / image.height);
        const w = image.width * ratio, h = image.height * ratio;
        ctx.drawImage(image, (item.w - w) / 2, (item.h - h) / 2, w, h);
      } else {
        const template = await loadImage(p.templateSrc || BADGE_TEMPLATE_SRC);
        drawBadge(ctx, item, template);
      }
    } else if (item.type === 'search') {
      const isBlack = p.variant === 'black';
      const background = p.variant === 'white' ? '#FFFFFF' : p.variant === 'whiteOpaque' ? 'rgba(255,255,255,.50)' : 'rgba(89,89,89,.65)';
      const radius = item.h * SEARCH_FRAME.radius;
      const borderWidth = item.h * SEARCH_FRAME.border;
      roundedRect(ctx, 0, 0, item.w, item.h, radius); ctx.fillStyle = background; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.89)';
      ctx.lineWidth = borderWidth;
      roundedRect(ctx, borderWidth / 2, borderWidth / 2, item.w - borderWidth, item.h - borderWidth, Math.max(0, radius - borderWidth / 2)); ctx.stroke();

      const fontSize = getSearchFontSize(item);
      const textColor = isBlack ? '#ffffff' : '#5c5b67';
      const logo = await loadImage(isBlack ? 'assets/logos/weidian-logo-reverse.png' : 'assets/logos/weidian-logo.png');
      const logoH = fontSize * SEARCH_FRAME.logoScale;
      const logoW = logoH * (logo.width / logo.height);
      const fixedText = '上微店App';
      const nameText = `「${p.personName}」`;
      const moreText = '查看更多';
      const scale = getSearchScale(item);
      const gap = SEARCH_FRAME.gap * scale;

      ctx.textBaseline = 'middle';
      ctx.font = `400 ${fontSize}px ${SEARCH_FONT_FAMILY}`;
      const fixedW = ctx.measureText(fixedText).width;
      ctx.font = `500 ${fontSize}px ${SEARCH_FONT_FAMILY}`;
      const nameW = ctx.measureText(nameText).width;
      ctx.font = `400 ${fontSize}px ${SEARCH_FONT_FAMILY}`;
      const moreW = ctx.measureText(moreText).width;
      ctx.font = `${fontSize * 1.16}px "Apple Color Emoji", sans-serif`;
      const iconW = ctx.measureText('🔍').width;
      const paddingX = SEARCH_FRAME.paddingX * scale;
      const totalW = paddingX * 2 + logoW + fixedW + iconW + nameW + moreW + gap * 4 + SEARCH_FRAME.logoTextExtraGap * scale;
      let x = (item.w - totalW) / 2;
      const centerY = item.h / 2;

      x += paddingX;
      ctx.drawImage(logo, x, centerY - logoH / 2, logoW, logoH); x += logoW + gap + SEARCH_FRAME.logoTextExtraGap * scale;
      ctx.fillStyle = textColor; ctx.textAlign = 'left';
      ctx.font = `400 ${fontSize}px ${SEARCH_FONT_FAMILY}`;
      ctx.fillText(fixedText, x, centerY); x += fixedW + gap;
      ctx.font = `${fontSize * 1.16}px "Apple Color Emoji", sans-serif`;
      ctx.fillText('🔍', x, centerY); x += iconW + gap;
      ctx.font = `500 ${fontSize}px ${SEARCH_FONT_FAMILY}`;
      ctx.fillText(nameText, x, centerY); x += nameW + gap;
      ctx.font = `400 ${fontSize}px ${SEARCH_FONT_FAMILY}`;
      ctx.fillText(moreText, x, centerY);
    }
    ctx.restore();
  }

  function drawBadge(ctx, item, template) {
    const p = item.props;
    const w = item.w, h = item.h;
    const sizes = getBadgeTextSizes(item);
    const textPositions = getBadgeTextPositions(item, sizes);
    ctx.drawImage(template, 0, 0, w, h);

    ctx.save();
    ctx.translate(w * .5, h * BADGE_TEXT_ORIGIN_Y);
    ctx.rotate(BADGE_TEXT_ANGLE * Math.PI / 180);
    ctx.translate(-w * .5, -h * BADGE_TEXT_ORIGIN_Y);
    ctx.fillStyle = '#4E4033';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const line1 = p.line1 || '微店10月生日热爱榜';
    const line2 = p.line2 || 'TOP3奖励';
    ctx.font = `500 ${sizes.line1}px ${BADGE_FONT_STACK}`;
    ctx.fillText(line1, w * BADGE_TEXT_LAYOUT.line1.x, textPositions.line1, w * BADGE_TEXT_LAYOUT.line1.maxWidth);
    const weight = Number(p.fontWeight) || 700;
    ctx.font = `${weight} ${sizes.line2}px ${BADGE_FONT_STACK}`;
    ctx.fillText(line2, w * BADGE_TEXT_LAYOUT.line2.x, textPositions.line2, w * BADGE_TEXT_LAYOUT.line2.maxWidth);
    ctx.restore();
  }

  function drawPolygon(ctx, points) {
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
  }

  function fitBadgeText(ctx, text, maxWidth, preferredSize, weight) {
    let size = preferredSize;
    while (size > 2) {
      ctx.font = `${weight} ${size}px ${BADGE_FONT_STACK}`;
      if (ctx.measureText(text).width <= maxWidth) break;
      size -= .5;
    }
    return size;
  }

  function roundedRect(ctx, x, y, w, h, radius) {
    const r = Math.min(radius, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function drawText(ctx, text, x, y, size, color, weight, align, baseline) {
    ctx.fillStyle = color; ctx.font = `${weight} ${size}px Inter, sans-serif`; ctx.textAlign = align; ctx.textBaseline = baseline; ctx.fillText(text, x, y);
  }

  function showToast(message, kind = 'info') {
    refs.toast.textContent = message;
    refs.toast.classList.toggle('success', kind === 'success');
    refs.toast.classList.add('show');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => refs.toast.classList.remove('show', 'success'), kind === 'success' ? 5000 : 1800);
  }

  function escapeHtml(value = '') {
    return String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#039;', '"': '&quot;' }[char]));
  }

  function escapeAttr(value = '') { return escapeHtml(value).replace(/\n/g, '&#10;'); }

  init();
})();
