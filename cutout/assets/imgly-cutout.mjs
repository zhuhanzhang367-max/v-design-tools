import {chooseDetailRegion, mergeDetailAlpha} from './subject-detail.mjs?v=16';
const sdkUrl = new URL('./imgly/vendor/imgly-sdk.mjs?v=14', import.meta.url).href;
const modelPath = new URL('./imgly/data/', import.meta.url).href;

let sdkPromise;

async function getSdk() {
  if (!sdkPromise) {
    sdkPromise = import(sdkUrl).catch(error => {
      sdkPromise = null;
      throw error;
    });
  }
  return sdkPromise;
}

export async function segment({image, progress}) {
  const sdk = await getSdk();
  const started = performance.now();
  const options = {
    publicPath: modelPath,
    model: 'isnet_fp16',
    device: 'cpu',
    output: {format: 'image/png', quality: 1},
    progress(key, current, total) {
      if (!progress) return;
      const percent = total > 0 ? Math.round(current / total * 100) : 0;
      if (key.startsWith('fetch:')) {
        progress(`正在载入抠图模型 ${percent}%…`);
      } else if (key === 'compute:inference') {
        progress('正在识别主体边缘…');
      } else if (key === 'compute:decode') {
        progress('正在读取图片…');
      } else if (key === 'compute:mask') {
        progress('正在细化透明蒙版…');
      } else if (key === 'compute:encode') {
        progress('正在生成透明 PNG…');
      }
    }
  };
  let blob = await sdk.removeBackground(image, options);
  let detailRefined = false;
  let coarseBitmap, originalBitmap, detailBitmap;
  try {
    coarseBitmap = await createImageBitmap(blob);
    const {width, height} = coarseBitmap;
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d', {willReadFrequently:true});
    context.drawImage(coarseBitmap, 0, 0);
    const pixels = context.getImageData(0, 0, width, height);
    const region = chooseDetailRegion(pixels.data, width, height);
    if (region) {
      progress?.('正在放大识别主体细节…');
      originalBitmap = await createImageBitmap(image);
      const crop = new OffscreenCanvas(region.width, region.height);
      crop.getContext('2d').drawImage(originalBitmap, region.x, region.y, region.width, region.height, 0, 0, region.width, region.height);
      const cropBlob = await crop.convertToBlob({type:'image/png'});
      const detailBlob = await sdk.removeBackground(cropBlob, {...options, progress(key) {
        if (key === 'compute:inference') progress?.('正在细化人物与物体边缘…');
      }});
      detailBitmap = await createImageBitmap(detailBlob);
      if (detailBitmap.width === region.width && detailBitmap.height === region.height) {
        const detailCanvas = new OffscreenCanvas(region.width, region.height);
        const detailContext = detailCanvas.getContext('2d', {willReadFrequently:true});
        detailContext.drawImage(detailBitmap, 0, 0);
        const detail = detailContext.getImageData(0, 0, region.width, region.height).data;
        detailRefined = mergeDetailAlpha(pixels.data, width, height, detail, region);
        if (detailRefined) {
          context.putImageData(pixels, 0, 0);
          blob = await canvas.convertToBlob({type:'image/png'});
        }
      }
    }
  } catch (error) {
    // A failed detail pass must not discard a valid initial cutout or stop a batch.
    console.warn('Subject detail pass skipped; keeping initial result', error);
  } finally {
    coarseBitmap?.close(); originalBitmap?.close(); detailBitmap?.close();
  }
  return {blob, detailRefined, elapsedMs: Math.round(performance.now() - started)};
}
