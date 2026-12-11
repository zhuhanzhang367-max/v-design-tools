import createLibheif from './vendor/libheif-1.23.7.mjs';

self.onmessage = async ({data: {file}}) => {
  try {
    const libheif = await createLibheif();
    const decoder = new libheif.HeifDecoder();
    const images = decoder.decode(new Uint8Array(await file.arrayBuffer()));
    if (!images.length) throw Error('HEIC 文件无法解码，请确认图片完整。');
    // A photo can contain thumbnails, depth maps and auxiliary images. Decode
    // only the primary image, rather than letting an auxiliary image fail it.
    const image = images.find(item => item.is_primary()) || images[0];
    const width = image.get_width(), height = image.get_height();
    if (!width || !height) throw Error('HEIC 图片尺寸无效。');
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    const pixels = await new Promise((resolve, reject) => {
      image.display(context.createImageData(width, height), decoded => decoded
        ? resolve(decoded) : reject(Error('HEIC 主图解码失败，请重试。')));
    });
    context.putImageData(pixels, 0, 0);
    const blob = await canvas.convertToBlob({type: 'image/png'});
    self.postMessage({blob});
  } catch (error) {
    self.postMessage({error: error.message || 'HEIC 转换失败，请重试。'});
  }
};
