export function isHeic(file) {
  return /\.(heic|heif)$/i.test(file.name) || /^image\/hei[cf](?:-sequence)?$/i.test(file.type);
}

function decodeHeic(file, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    // Release all decoder memory before the AI model starts loading.
    const worker = new Worker(new URL('./heic-worker.mjs?v=23', import.meta.url), {type: 'module'});
    const finish = (callback, value) => {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', cancel);
      worker.terminate();
      callback(value);
    };
    const cancel = () => finish(reject, signal.reason || new DOMException('已取消', 'AbortError'));
    const timeout = setTimeout(() => finish(reject, Error('HEIC 转换超时，请重试。')), 90000);
    signal?.addEventListener('abort', cancel, {once: true});
    worker.onmessage = ({data}) => data.blob
      ? finish(resolve, data.blob)
      : finish(reject, Error(data.error || 'HEIC 转换失败，请重试。'));
    worker.onerror = worker.onmessageerror = () => finish(reject, Error('HEIC 解码器运行失败，请刷新页面后重试。'));
    try { worker.postMessage({file}); }
    catch (error) { finish(reject, error); }
  });
}

async function nativePng(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext('2d').drawImage(image, 0, 0);
    return await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('HEIC 转换失败')), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

// Normalize once, so thumbnails, the AI worker and retouch all use the same pixels.
export async function prepareImageFile(file, {signal} = {}) {
  if (!isHeic(file)) return file;
  signal?.throwIfAborted();
  let blob;
  try { blob = await nativePng(file); }
  catch {
    blob = await decodeHeic(file, signal);
  }
  signal?.throwIfAborted();
  if (!blob?.size) throw Error('HEIC/HEIF 转换未返回图片，请重试。');
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.png', {type: 'image/png', lastModified: file.lastModified});
}
