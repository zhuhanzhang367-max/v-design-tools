import './subject-segmentation.js';
import {detectFrame} from './frame-detection.mjs';
import {featherAlpha} from './edge-feather.mjs?v=16';

const notify = message => postMessage({message});
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function selectionPixels(rect, width, height) {
  if (rect == null) return null;
  const {x, y, width: fractionWidth, height: fractionHeight} = rect;
  const right = x + fractionWidth;
  const bottom = y + fractionHeight;
  if (![x, y, fractionWidth, fractionHeight].every(Number.isFinite) ||
      x < 0 || y < 0 || right > 1 + 1e-6 || bottom > 1 + 1e-6 ||
      fractionWidth <= 0 || fractionHeight <= 0) {
    throw new Error('选框无效，请重新框选完整主体');
  }
  const left = Math.floor(x * width);
  const top = Math.floor(y * height);
  const selectedWidth = Math.min(width, Math.ceil(right * width)) - left;
  const selectedHeight = Math.min(height, Math.ceil(bottom * height)) - top;
  if (selectedWidth < 5 || selectedHeight < 5) {
    throw new Error('请扩大选框，将完整主体框在里面');
  }
  return {x: left, y: top, width: selectedWidth, height: selectedHeight};
}

function trimToSelection(context, rect, width, height) {
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  context.clearRect(0, 0, width, rect.y);
  context.clearRect(0, bottom, width, height - bottom);
  context.clearRect(0, rect.y, rect.x, rect.height);
  context.clearRect(right, rect.y, width - right, rect.height);
}

function checkTransparentSelection(pixels, width, rect) {
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  for (let y = rect.y; y < bottom; y++) {
    for (let x = rect.x; x < right; x++) {
      if (pixels[(y * width + x) * 4 + 3] > 8) return;
    }
  }
  throw new Error('选框内没有可见内容，请重新框选完整主体');
}

function hasTransparentBackground(pixels, width, height) {
  let transparent = 0;
  let visible = false;
  let transparentBorder = 0;
  for (let y = 0, p = 3; y < height; y++) {
    for (let x = 0; x < width; x++, p += 4) {
      const alpha = pixels[p];
      if (alpha > 8) visible = true;
      if (alpha > 8) continue;
      transparent++;
      if (x === 0 || x === width - 1 || y === 0 || y === height - 1) transparentBorder++;
    }
  }
  if (!visible) throw new Error('图片中没有清晰可见的内容');
  return transparent >= width * height * 0.08 ||
    (transparent >= 2 && transparentBorder >= (2 * (width + height) - 4) * 0.15);
}

const nearbyOffsets = [];
for (let dy = -4; dy <= 4; dy++) {
  for (let dx = -4; dx <= 4; dx++) {
    const squared = dx * dx + dy * dy;
    if (squared > 0 && squared <= 16) nearbyOffsets.push({dx, dy, squared});
  }
}
nearbyOffsets.sort((a, b) => a.squared - b.squared);

function nearbyColors(pixels, mask, x, y, width, height) {
  let foreground = -1;
  let background = -1;
  for (const {dx, dy} of nearbyOffsets) {
    const px = x + dx;
    const py = y + dy;
    if (px < 0 || px >= width || py < 0 || py >= height) continue;
    const index = py * width + px;
    if (pixels[index * 4 + 3] < 245) continue;
    if (foreground < 0 && mask[index] >= 242) foreground = index * 4;
    if (background < 0 && mask[index] <= 6) background = index * 4;
    if (foreground >= 0 && background >= 0) break;
  }
  return {foreground, background};
}

function cleanMatte(pixels, mask, width, height) {
  // Preserve the soft range so semitransparent strands and antialiasing survive.
  // Trim the very bottom of the matte where low-level background haze occurs.
  const alpha = mask.map(value => clamp((value - 4) * 255 / 247, 0, 255));
  const result = globalThis.SubjectSegmentation.composite(pixels, alpha);
  for (let y = 0, p = 0; y < height; y++) {
    for (let x = 0; x < width; x++, p++) {
      const edge = p * 4;
      const coverage = alpha[p] / 255;
      if (coverage < 0.04 || coverage > 0.97 || pixels[edge + 3] < 245) continue;
      const {foreground, background} = nearbyColors(pixels, alpha, x, y, width, height);
      if (foreground < 0 || background < 0) continue;
      let contrast = 0;
      let projection = 0;
      for (let channel = 0; channel < 3; channel++) {
        const delta = pixels[foreground + channel] - pixels[background + channel];
        contrast += delta * delta;
        projection += (pixels[edge + channel] - pixels[background + channel]) * delta;
      }
      if (contrast < 1200) continue;
      const estimated = clamp(projection / contrast, 0, 1);
      let residual = 0;
      for (let channel = 0; channel < 3; channel++) {
        const start = pixels[background + channel];
        const expected = start + estimated * (pixels[foreground + channel] - start);
        residual += (pixels[edge + channel] - expected) ** 2;
      }
      if (residual > contrast * 0.065) continue;

      // A clean local color transition can sharpen coverage. Cap its influence
      // so uncertain source colors cannot make a thin feature disappear.
      const adjusted = clamp(coverage + clamp((estimated - coverage) * 0.45, -0.13, 0.17), coverage * 0.72, 1);
      result[edge + 3] = Math.round(adjusted * pixels[edge + 3]);
      for (let channel = 0; channel < 3; channel++) {
        const source = pixels[edge + channel];
        const interior = pixels[foreground + channel];
        const color = (source - (1 - adjusted) * pixels[background + channel]) / adjusted;
        const corrected = clamp(color, Math.min(source, interior), Math.max(source, interior));
        result[edge + channel] = source + (corrected - source) * 0.8;
      }
    }
  }
  return result;
}

function checkMask(alpha, width, height, rect) {
  const region = rect || {x: 0, y: 0, width, height};
  let foreground = 0, background = 0;
  const minimum = Math.min(16, Math.max(2, region.width * region.height * 0.002));
  for (let y = region.y; y < region.y + region.height; y++) {
    for (let x = region.x; x < region.x + region.width; x++) {
      const coverage = alpha[y * width + x];
      if (coverage >= 128) foreground++;
      if (coverage <= 8) background++;
      if (foreground >= minimum && background >= minimum) return;
    }
  }
  const error = new Error(rect
    ? '选框内没有清晰的主体边界，请框住完整主体并留出少量背景'
    : '未找到清晰的主体边界，请试试框选主体');
  error.name = 'UncertainMatteError';
  throw error;
}

function crossesSelectionEdge(alpha, width, height, rect, stride = 1, offset = 0) {
  if (!rect) return false;
  const right = rect.x + rect.width - 1;
  const bottom = rect.y + rect.height - 1;
  let count = 0;
  for (let x = rect.x; x <= right; x++) {
    if (rect.y > 0 && alpha[(rect.y * width + x) * stride + offset] > 128) count++;
    if (bottom < height - 1 && alpha[(bottom * width + x) * stride + offset] > 128) count++;
  }
  for (let y = rect.y + 1; y < bottom; y++) {
    if (rect.x > 0 && alpha[(y * width + rect.x) * stride + offset] > 128) count++;
    if (right < width - 1 && alpha[(y * width + right) * stride + offset] > 128) count++;
  }
  return count >= 3;
}

globalThis.onmessage = async ({data: {file, rect, polygon}}) => {
  let bitmap;
  let resetWorker = false;
  const started = performance.now();
  const diagnostics = {};
  try {
    bitmap = await createImageBitmap(file);
    const {width, height} = bitmap;
    if (width < 3 || height < 3 || width * height > 24000000) {
      throw new Error('请选择至少 3 × 3 且不超过 2400 万像素的图片');
    }
    const selection = selectionPixels(rect, width, height);
    const canvas = new OffscreenCanvas(width, height);
    const output = canvas.getContext('2d', {willReadFrequently: true});
    output.drawImage(bitmap, 0, 0);
    const pixels = output.getImageData(0, 0, width, height).data;
    const hasTransparency = hasTransparentBackground(pixels, width, height);
    let engine = 'transparent';
    diagnostics.selected = Boolean(selection);
    diagnostics.preserveSubject = true;
    diagnostics.decodeMs = Math.round(performance.now() - started);
    if (!polygon && selection && !hasTransparency) {
      notify('正在检查选区内的画框边缘…');
      const scale = Math.min(1, 480 / Math.max(selection.width, selection.height));
      const sample = new OffscreenCanvas(Math.max(1, Math.round(selection.width * scale)), Math.max(1, Math.round(selection.height * scale)));
      const sampleContext = sample.getContext('2d', {willReadFrequently: true});
      sampleContext.drawImage(bitmap, selection.x, selection.y, selection.width, selection.height, 0, 0, sample.width, sample.height);
      const corners = detectFrame(sampleContext.getImageData(0, 0, sample.width, sample.height));
      if (corners) {
        const center = corners.reduce((sum, point) => ({x: sum.x + point.x / 4, y: sum.y + point.y / 4}), {x: 0, y: 0});
        polygon = corners.map(point => ({
          x: (selection.x + clamp(center.x + (point.x - center.x) * 1.02, 0, 1) * selection.width) / width,
          y: (selection.y + clamp(center.y + (point.y - center.y) * 1.02, 0, 1) * selection.height) / height
        }));
        diagnostics.frameDetected = true;
      }
    }
    if (polygon) {
      if (!Array.isArray(polygon) || polygon.length !== 4 || polygon.some(point =>
        !Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1)) {
        throw new Error('图案四角无效，请重新选择');
      }
      output.clearRect(0, 0, width, height);
      output.save();
      output.beginPath();
      output.moveTo(polygon[0].x * width, polygon[0].y * height);
      for (const point of polygon.slice(1)) output.lineTo(point.x * width, point.y * height);
      output.closePath();
      output.clip();
      output.drawImage(bitmap, 0, 0);
      output.restore();
      engine = 'polygon';
    } else if (hasTransparency && selection) {
      checkTransparentSelection(pixels, width, selection);
      diagnostics.clippedBySelection = crossesSelectionEdge(pixels, width, height, selection, 4, 3);
      trimToSelection(output, selection, width, height);
    } else if (!hasTransparency) {
      let alpha;
      let mark = performance.now();
      try {
        let source = file;
        let originX = 0;
        let originY = 0;
        if (selection) {
          const crop = new OffscreenCanvas(selection.width, selection.height);
          crop.getContext('2d').drawImage(bitmap, selection.x, selection.y,
            selection.width, selection.height, 0, 0, selection.width, selection.height);
          source = await crop.convertToBlob({type: 'image/png'});
          originX = selection.x;
          originY = selection.y;
        }
        const {segment} = await import('./imgly-cutout.mjs?v=16');
        const result = await segment({image: source, progress: notify});
        const resultBitmap = await createImageBitmap(result.blob);
        const resultCanvas = new OffscreenCanvas(resultBitmap.width, resultBitmap.height);
        const resultContext = resultCanvas.getContext('2d', {willReadFrequently: true});
        resultContext.drawImage(resultBitmap, 0, 0);
        const resultPixels = resultContext.getImageData(0, 0, resultBitmap.width, resultBitmap.height).data;
        if (resultBitmap.width !== (selection?.width || width) ||
            resultBitmap.height !== (selection?.height || height)) {
          throw new Error('AI 结果尺寸异常，请重新处理');
        }
        alpha = new Uint8Array(width * height);
        for (let y = 0, p = 0; y < resultBitmap.height; y++) {
          for (let x = 0; x < resultBitmap.width; x++, p++) {
            let coverage = resultPixels[p * 4 + 3];
            if (diagnostics.preserveSubject) coverage = Math.min(255, Math.round(coverage * 1.12));
            alpha[(y + originY) * width + x + originX] = coverage;
          }
        }
        resultBitmap.close();
        checkMask(alpha, width, height, selection);
        if (selection) {
          let total = 0;
          for (let y = selection.y; y < selection.y + selection.height; y++) {
            for (let x = selection.x; x < selection.x + selection.width; x++) total += alpha[y * width + x];
          }
          if (total / (selection.width * selection.height * 255) < 0.12) {
            const uncertain = new Error('选区内的主体识别不可靠。请重新框选完整主体并留出少量背景。');
            uncertain.name = 'UncertainMatteError';
            throw uncertain;
          }
        }
        diagnostics.imglyMs = result.elapsedMs;
        diagnostics.detailRefined = result.detailRefined;
        engine = 'imgly-isnet-fp16';
      } catch (error) {
        if (error.name === 'UncertainMatteError') throw error;
        console.warn('IMG.LY cutout failed', error);
        resetWorker = true;
        const reason = String(error?.message || error);
        if (/fetch|network|resource unavailable|metadata unavailable|download|HTTP|abort/i.test(reason)) {
          throw new Error('模型资源加载失败，请稍后重试；已下载的模型会缓存，无需重新下载全部资源。');
        }
        throw new Error('抠图引擎运行失败：' + reason.slice(0, 180));
      }
      diagnostics.clippedBySelection = crossesSelectionEdge(alpha, width, height, selection);
      diagnostics.segmentationMs = Math.round(performance.now() - mark);
      notify('正在清理边缘残色…');
      mark = performance.now();
      output.putImageData(new ImageData(cleanMatte(pixels, alpha, width, height), width, height), 0, 0);
      if (selection) trimToSelection(output, selection, width, height);
      diagnostics.edgesMs = Math.round(performance.now() - mark);
    }
    notify('正在生成透明 PNG…');
    const encodingStarted = performance.now();
    if (engine !== 'transparent') featherAlpha(output, 1.5);
    const blob = await canvas.convertToBlob({type: 'image/png'});
    diagnostics.encodeMs = Math.round(performance.now() - encodingStarted);
    diagnostics.totalMs = Math.round(performance.now() - started);
    postMessage({blob, engine, diagnostics, resetWorker});
  } catch (error) {
    postMessage({error: error.message || '抠图未完成', resetWorker: resetWorker || error instanceof WebAssembly.RuntimeError});
  } finally {
    bitmap?.close();
  }
};
